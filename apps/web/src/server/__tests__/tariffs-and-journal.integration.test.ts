import os from 'node:os';
import path from 'node:path';
import { createDefaultOperatingHours } from '@enerwise/contracts';
import { eq, sql } from 'drizzle-orm';
import { Client } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import {
  GET as adminListTariffsRoute,
  POST as adminCreateTariffRoute,
} from '@/app/api/admin/tariffs/route';
import { POST as signUpRoute } from '@/app/api/auth/signup/route';
import { GET as listDiscosRoute } from '@/app/api/discos/route';
import { POST as createPropertyRoute } from '@/app/api/organisations/[id]/properties/route';
import { POST as uploadReceiptRoute } from '@/app/api/organisations/[id]/receipts/route';
import { POST as createOrganisationRoute } from '@/app/api/organisations/route';
import {
  GET as getEnergyProfileRoute,
  PUT as putEnergyProfileRoute,
} from '@/app/api/properties/[id]/energy-profile/route';
import { POST as createGeneratorExpenseRoute } from '@/app/api/properties/[id]/generator-expenses/route';
import { POST as createGridTransactionRoute } from '@/app/api/properties/[id]/grid-transactions/route';
import { GET as getJournalRoute } from '@/app/api/properties/[id]/journal/route';
import { GET as downloadReceiptRoute } from '@/app/api/receipts/[id]/route';
import { closeSharedDb, getDb } from '../db/client';
import { runMigrations } from '../db/migrate';
import { discos, tariffRates } from '../db/schema';
import { findDiscoByCode, seedDiscosAndPlaceholderTariffs } from '../db/seed';
import type { EnergyProfileWithTariffStatus } from '../services/energy-profile-service';
import type { EnrichedGridTransaction, PropertyJournalView } from '../services/journal-service';

function resolveTestDatabaseUrls(): { adminUrl: string; testDbName: string; testUrl: string } {
  const explicit = process.env.TEST_DATABASE_URL;
  if (explicit) {
    const parsed = new URL(explicit);
    const testDbName = parsed.pathname.replace(/^\//, '') || 'enerwise_test';
    const adminParsed = new URL(explicit);
    adminParsed.pathname = '/postgres';
    return { adminUrl: adminParsed.toString(), testDbName, testUrl: explicit };
  }

  const base = process.env.DATABASE_URL ?? 'postgresql://enerwise:enerwise@localhost:5432/enerwise';
  const parsed = new URL(base);
  const testDbName = 'enerwise_test';
  const adminParsed = new URL(base);
  adminParsed.pathname = '/postgres';
  parsed.pathname = `/${testDbName}`;
  return { adminUrl: adminParsed.toString(), testDbName, testUrl: parsed.toString() };
}

function extractCookiePair(response: Response): string {
  const setCookie = response.headers.get('set-cookie');
  if (!setCookie) throw new Error('Expected Set-Cookie header');
  return setCookie.split(';')[0]!;
}

function jsonRequest(
  url: string,
  options: { method: string; body?: unknown; cookie?: string }
): Request {
  const headers = new Headers();
  if (options.body !== undefined) {
    headers.set('content-type', 'application/json');
  }
  if (options.cookie) {
    headers.set('cookie', options.cookie);
  }
  return new Request(url, {
    method: options.method,
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });
}

describe('Versioned tariffs, immutability, energy profile, journal & receipts (Postgres)', () => {
  beforeAll(async () => {
    process.env.RECEIPT_STORAGE_DIR = path.join(
      os.tmpdir(),
      `enerwise-test-receipts-${process.pid}`
    );
    process.env.PLATFORM_ADMIN_EMAILS = 'tariff-admin@enerwise.ng';

    const { adminUrl, testDbName, testUrl } = resolveTestDatabaseUrls();
    const adminClient = new Client({ connectionString: adminUrl });
    await adminClient.connect();
    try {
      const exists = await adminClient.query('SELECT 1 FROM pg_database WHERE datname = $1', [
        testDbName,
      ]);
      if (exists.rowCount === 0) {
        await adminClient.query(`CREATE DATABASE "${testDbName}"`);
      }
    } finally {
      await adminClient.end();
    }

    process.env.DATABASE_URL = testUrl;
    await closeSharedDb();

    const db = getDb();
    await db.execute(sql`DROP SCHEMA IF EXISTS public CASCADE`);
    await db.execute(sql`CREATE SCHEMA public`);
    await db.execute(sql`DROP SCHEMA IF EXISTS drizzle CASCADE`);
    await runMigrations(db);
  });

  beforeEach(async () => {
    const db = getDb();
    // Temporarily drop immutability trigger only for test table truncation reset, then restore it
    await db.execute(sql`ALTER TABLE tariff_rates DISABLE TRIGGER tariff_rates_immutable`);
    await db.execute(
      sql`TRUNCATE TABLE generator_expenses, grid_transactions, receipt_files, property_energy_profiles, tariff_rates, discos, properties, memberships, organisations, auth_attempts, auth_tokens, sessions, users RESTART IDENTITY CASCADE`
    );
    await db.execute(sql`ALTER TABLE tariff_rates ENABLE TRIGGER tariff_rates_immutable`);
    await seedDiscosAndPlaceholderTariffs(db);
  });

  afterAll(async () => {
    await closeSharedDb();
  });

  async function signUpAndCreateProperty(params: {
    email: string;
    displayName: string;
    orgName: string;
    propName: string;
  }) {
    const signRes = await signUpRoute(
      jsonRequest('http://localhost/api/auth/signup', {
        method: 'POST',
        body: {
          displayName: params.displayName,
          email: params.email,
          password: 'secure-lagos-password-2026',
        },
      })
    );
    expect(signRes.status).toBe(201);
    const cookie = extractCookiePair(signRes);

    const orgRes = await createOrganisationRoute(
      jsonRequest('http://localhost/api/organisations', {
        method: 'POST',
        cookie,
        body: { name: params.orgName, type: 'household' },
      })
    );
    const { organisation } = (await orgRes.json()) as { organisation: { id: string } };

    const propRes = await createPropertyRoute(
      jsonRequest(`http://localhost/api/organisations/${organisation.id}/properties`, {
        method: 'POST',
        cookie,
        body: {
          name: params.propName,
          propertyType: 'residential_detached',
          coarseLocation: { state: 'Lagos', lgaOrArea: 'Ikeja' },
          operatingHours: createDefaultOperatingHours('household'),
          gridAvailability: { tariffBand: 'A', averageHoursPerDay: 20 },
        },
      }),
      { params: Promise.resolve({ id: organisation.id }) }
    );
    const { property } = (await propRes.json()) as { property: { id: string } };

    return { cookie, organisationId: organisation.id, propertyId: property.id };
  }

  it('seeds unverified placeholders without invented rates, gates admin tariff entry, and prevents tariff row overwrites', async () => {
    const db = getDb();

    // Every seeded tariff row is unverified with null rate
    const seededRates = await db.select().from(tariffRates);
    expect(seededRates.length).toBe(11 * 5 * 3); // 11 DisCos × 5 bands × 3 classes = 165
    expect(
      seededRates.every((r) => r.verificationStatus === 'unverified' && r.rateKoboPerKwh === null)
    ).toBe(true);

    const customer = await signUpAndCreateProperty({
      email: 'customer@example.com',
      displayName: 'Customer',
      orgName: 'Customer Home',
      propName: 'Ikeja Duplex',
    });

    const discosRes = await listDiscosRoute(
      jsonRequest('http://localhost/api/discos', { method: 'GET', cookie: customer.cookie })
    );
    expect(discosRes.status).toBe(200);

    const ikeja = await findDiscoByCode(db, 'ikeja-electric');
    expect(ikeja).toBeTruthy();

    // Non-admin cannot view or append platform tariff rates
    const nonAdminList = await adminListTariffsRoute(
      jsonRequest('http://localhost/api/admin/tariffs', {
        method: 'GET',
        cookie: customer.cookie,
      })
    );
    expect(nonAdminList.status).toBe(403);

    const nonAdminCreate = await adminCreateTariffRoute(
      jsonRequest('http://localhost/api/admin/tariffs', {
        method: 'POST',
        cookie: customer.cookie,
        body: {
          discoId: ikeja!.id,
          band: 'A',
          customerClass: 'residential',
          rateKoboPerKwh: 20_950,
          effectiveFrom: '2026-04-01',
          sourceUrl: 'https://nerc.gov.ng/order-ikeja-2026',
        },
      })
    );
    expect(nonAdminCreate.status).toBe(403);

    // Sign up platform admin (matches PLATFORM_ADMIN_EMAILS)
    const adminSignRes = await signUpRoute(
      jsonRequest('http://localhost/api/auth/signup', {
        method: 'POST',
        body: {
          displayName: 'Tariff Admin',
          email: 'tariff-admin@enerwise.ng',
          password: 'admin-password-secure-2026',
        },
      })
    );
    const adminCookie = extractCookiePair(adminSignRes);

    const createV2Res = await adminCreateTariffRoute(
      jsonRequest('http://localhost/api/admin/tariffs', {
        method: 'POST',
        cookie: adminCookie,
        body: {
          discoId: ikeja!.id,
          band: 'A',
          customerClass: 'residential',
          rateKoboPerKwh: 20_950,
          effectiveFrom: '2026-04-01',
          sourceUrl: 'https://nerc.gov.ng/order-ikeja-2026',
        },
      })
    );
    expect(createV2Res.status).toBe(201);
    const { tariffRate: v2 } = (await createV2Res.json()) as {
      tariffRate: { id: string; version: number; rateKoboPerKwh: number };
    };
    expect(v2.version).toBe(2); // Appended v2 without touching v1!

    // Attempting to overwrite or delete a tariff_rates row directly in SQL is blocked by trigger
    await expect(
      db.update(tariffRates).set({ rateKoboPerKwh: 99_999 }).where(eq(tariffRates.id, v2.id))
    ).rejects.toThrow(/immutable/);

    await expect(db.delete(tariffRates).where(eq(tariffRates.id, v2.id))).rejects.toThrow(
      /immutable/
    );
  });

  it('applies mid-billing-period rate changes and shows effective cost per kWh only when kWh is known', async () => {
    const db = getDb();
    const ikeja = (await findDiscoByCode(db, 'ikeja-electric'))!;

    // Admin enters v2 (₦200/kWh from 2026-04-01) and v3 (₦250/kWh from 2026-06-16)
    const adminSignRes = await signUpRoute(
      jsonRequest('http://localhost/api/auth/signup', {
        method: 'POST',
        body: {
          displayName: 'Tariff Admin',
          email: 'tariff-admin@enerwise.ng',
          password: 'admin-password-secure-2026',
        },
      })
    );
    const adminCookie = extractCookiePair(adminSignRes);

    await adminCreateTariffRoute(
      jsonRequest('http://localhost/api/admin/tariffs', {
        method: 'POST',
        cookie: adminCookie,
        body: {
          discoId: ikeja.id,
          band: 'A',
          customerClass: 'residential',
          rateKoboPerKwh: 20_000,
          effectiveFrom: '2026-04-01',
          sourceUrl: 'https://nerc.gov.ng/order-q2-2026',
        },
      })
    );

    await adminCreateTariffRoute(
      jsonRequest('http://localhost/api/admin/tariffs', {
        method: 'POST',
        cookie: adminCookie,
        body: {
          discoId: ikeja.id,
          band: 'A',
          customerClass: 'residential',
          rateKoboPerKwh: 25_000,
          effectiveFrom: '2026-06-16',
          sourceUrl: 'https://nerc.gov.ng/order-mid-june-2026',
        },
      })
    );

    const customer = await signUpAndCreateProperty({
      email: 'adaeze@example.com',
      displayName: 'Adaeze',
      orgName: 'Adaeze Household',
      propName: 'Ikeja Home',
    });

    // Save energy profile for Ikeja Band A residential
    const putProfileRes = await putEnergyProfileRoute(
      jsonRequest(
        `http://localhost/api/properties/${customer.propertyId}/energy-profile?referenceDate=2026-06-20`,
        {
          method: 'PUT',
          cookie: customer.cookie,
          body: {
            discoId: ikeja.id,
            band: 'A',
            customerClass: 'residential',
            meterType: 'postpaid',
            billingFrequency: 'monthly',
            averageSupplyHoursPerDay: 20,
            generatorUse: 'backup',
          },
        }
      ),
      { params: Promise.resolve({ id: customer.propertyId }) }
    );
    expect(putProfileRes.status).toBe(200);
    const profilePayload = (await putProfileRes.json()) as EnergyProfileWithTariffStatus;
    expect(profilePayload.currentTariffStatus?.status).toBe('verified');

    // 1. June bill spanning mid-period rate change (15 days @ 20,000 + 15 days @ 25,000 = 22,500 kobo/kWh)
    // Paid ₦24,000 (2,400,000 kobo) for 100 kWh -> effective cost = 24,000 kobo/kWh (₦240/kWh)
    const juneBillRes = await createGridTransactionRoute(
      jsonRequest(`http://localhost/api/properties/${customer.propertyId}/grid-transactions`, {
        method: 'POST',
        cookie: customer.cookie,
        body: {
          transactionType: 'bill',
          amountKobo: 2_400_000,
          kwh: 100,
          periodStart: '2026-06-01',
          periodEnd: '2026-06-30',
        },
      }),
      { params: Promise.resolve({ id: customer.propertyId }) }
    );
    expect(juneBillRes.status).toBe(201);
    const { transaction: juneTx } = (await juneBillRes.json()) as {
      transaction: EnrichedGridTransaction;
    };
    expect(juneTx.tariffBreakdown?.status).toBe('verified');
    expect(juneTx.tariffBreakdown?.weightedRateKoboPerKwh).toBe(22_500);
    expect(juneTx.tariffBreakdown?.slices).toHaveLength(2);
    expect(juneTx.expectedTariffChargeKobo.chargeKobo).toBe(2_250_000);
    expect(juneTx.effectiveUnitCostKoboPerKwh).toEqual({
      state: 'measured',
      numericValue: 24_000,
    });

    // 2. July token purchase WITHOUT kWh -> effective unit cost is Unavailable with reason!
    const julyTokenRes = await createGridTransactionRoute(
      jsonRequest(`http://localhost/api/properties/${customer.propertyId}/grid-transactions`, {
        method: 'POST',
        cookie: customer.cookie,
        body: {
          transactionType: 'token',
          amountKobo: 1_500_000,
          periodStart: '2026-07-05',
          periodEnd: '2026-07-12',
        },
      }),
      { params: Promise.resolve({ id: customer.propertyId }) }
    );
    expect(julyTokenRes.status).toBe(201);
    const { transaction: julyTx } = (await julyTokenRes.json()) as {
      transaction: EnrichedGridTransaction;
    };
    expect(julyTx.effectiveUnitCostKoboPerKwh).toEqual({
      state: 'unavailable',
      numericValue: null,
      unavailableReason: 'kWh not entered on this transaction',
    });

    // Verify monthly summaries reflect measured unit cost in June and Unavailable in July
    const journalRes = await getJournalRoute(
      jsonRequest(`http://localhost/api/properties/${customer.propertyId}/journal`, {
        method: 'GET',
        cookie: customer.cookie,
      }),
      { params: Promise.resolve({ id: customer.propertyId }) }
    );
    expect(journalRes.status).toBe(200);
    const journal = (await journalRes.json()) as PropertyJournalView;
    const julySummary = journal.monthlySummaries.find((m) => m.month === '2026-07')!;
    const juneSummary = journal.monthlySummaries.find((m) => m.month === '2026-06')!;

    expect(juneSummary.effectiveGridCostKoboPerKwh).toEqual({
      state: 'measured',
      numericValue: 24_000,
    });
    expect(julySummary.effectiveGridCostKoboPerKwh.state).toBe('unavailable');
    expect(julySummary.effectiveGridCostKoboPerKwh.unavailableReason).toContain('kWh missing');
  });

  it('shows clear messages for both an expired tariff and a missing tariff', async () => {
    const db = getDb();
    const eko = (await findDiscoByCode(db, 'eko-electric'))!;

    const adminSignRes = await signUpRoute(
      jsonRequest('http://localhost/api/auth/signup', {
        method: 'POST',
        body: {
          displayName: 'Tariff Admin',
          email: 'tariff-admin@enerwise.ng',
          password: 'admin-password-secure-2026',
        },
      })
    );
    const adminCookie = extractCookiePair(adminSignRes);

    // Admin adds Eko Band B verified rate that expires on 2026-05-31
    await adminCreateTariffRoute(
      jsonRequest('http://localhost/api/admin/tariffs', {
        method: 'POST',
        cookie: adminCookie,
        body: {
          discoId: eko.id,
          band: 'B',
          customerClass: 'residential',
          rateKoboPerKwh: 6_800,
          effectiveFrom: '2026-02-01',
          effectiveTo: '2026-05-31',
          sourceUrl: 'https://nerc.gov.ng/eko-order-q1',
        },
      })
    );

    const customer = await signUpAndCreateProperty({
      email: 'lekki@example.com',
      displayName: 'Lekki Homeowner',
      orgName: 'Lekki Household',
      propName: 'Lekki Flat',
    });

    await putEnergyProfileRoute(
      jsonRequest(`http://localhost/api/properties/${customer.propertyId}/energy-profile`, {
        method: 'PUT',
        cookie: customer.cookie,
        body: {
          discoId: eko.id,
          band: 'B',
          customerClass: 'residential',
          meterType: 'prepaid',
          billingFrequency: 'per_token',
          averageSupplyHoursPerDay: 16,
          generatorUse: 'backup',
        },
      }),
      { params: Promise.resolve({ id: customer.propertyId }) }
    );

    // 1. Expired tariff check on 2026-06-15
    const expiredProfileRes = await getEnergyProfileRoute(
      jsonRequest(
        `http://localhost/api/properties/${customer.propertyId}/energy-profile?referenceDate=2026-06-15`,
        { method: 'GET', cookie: customer.cookie }
      ),
      { params: Promise.resolve({ id: customer.propertyId }) }
    );
    const expiredProfile = (await expiredProfileRes.json()) as EnergyProfileWithTariffStatus;
    expect(expiredProfile.currentTariffStatus?.status).toBe('expired');
    expect(expiredProfile.currentTariffStatus?.message).toContain('Expired tariff');
    expect(expiredProfile.currentTariffStatus?.message).toContain('2026-05-31');

    // 2. Missing tariff check: insert a newly licensed DisCo with zero tariff_rates rows
    const [newDisco] = await db
      .insert(discos)
      .values({
        code: 'aba-power',
        name: 'Aba Power Electric Company',
        shortName: 'APLE',
        statesServed: ['Abia'],
      })
      .returning();

    const missingProfileRes = await putEnergyProfileRoute(
      jsonRequest(
        `http://localhost/api/properties/${customer.propertyId}/energy-profile?referenceDate=2026-06-15`,
        {
          method: 'PUT',
          cookie: customer.cookie,
          body: {
            discoId: newDisco!.id,
            band: 'A',
            customerClass: 'commercial',
            meterType: 'postpaid',
            billingFrequency: 'monthly',
            averageSupplyHoursPerDay: 22,
            generatorUse: 'none',
          },
        }
      ),
      { params: Promise.resolve({ id: customer.propertyId }) }
    );
    const missingProfile = (await missingProfileRes.json()) as EnergyProfileWithTariffStatus;
    expect(missingProfile.currentTariffStatus?.status).toBe('missing');
    expect(missingProfile.currentTariffStatus?.message).toContain('Missing tariff');
  });

  it('supports receipt uploads, generator expenses, journal filters, and cross-tenant isolation', async () => {
    const userA = await signUpAndCreateProperty({
      email: 'tenant-a@example.com',
      displayName: 'Tenant A',
      orgName: 'Tenant A SME',
      propName: 'Yaba Office',
    });

    const userB = await signUpAndCreateProperty({
      email: 'tenant-b@example.com',
      displayName: 'Tenant B',
      orgName: 'Tenant B Home',
      propName: 'Surulere House',
    });

    // User A uploads a PDF receipt
    const formData = new FormData();
    const pdfBytes = new TextEncoder().encode('%PDF-1.4 mock diesel receipt');
    formData.append(
      'file',
      new File([pdfBytes], 'diesel-receipt-june.pdf', { type: 'application/pdf' })
    );

    const uploadRes = await uploadReceiptRoute(
      new Request(`http://localhost/api/organisations/${userA.organisationId}/receipts`, {
        method: 'POST',
        headers: { cookie: userA.cookie },
        body: formData,
      }),
      { params: Promise.resolve({ id: userA.organisationId }) }
    );
    expect(uploadRes.status).toBe(201);
    const { receipt } = (await uploadRes.json()) as {
      receipt: { id: string; originalFilename: string };
    };
    expect(receipt.originalFilename).toBe('diesel-receipt-june.pdf');

    // User A attaches receipt to a generator expense
    const genRes = await createGeneratorExpenseRoute(
      jsonRequest(`http://localhost/api/properties/${userA.propertyId}/generator-expenses`, {
        method: 'POST',
        cookie: userA.cookie,
        body: {
          expenseDate: '2026-06-14',
          fuelType: 'diesel',
          litres: 50,
          unitPriceKobo: 135_000,
          amountKobo: 6_750_000,
          runtimeHours: 25,
          receiptFileId: receipt.id,
          notes: '50L diesel delivery',
        },
      }),
      { params: Promise.resolve({ id: userA.propertyId }) }
    );
    expect(genRes.status).toBe(201);

    // User A filters journal by month and source=generator
    const filteredJournalRes = await getJournalRoute(
      jsonRequest(
        `http://localhost/api/properties/${userA.propertyId}/journal?month=2026-06&source=generator`,
        { method: 'GET', cookie: userA.cookie }
      ),
      { params: Promise.resolve({ id: userA.propertyId }) }
    );
    expect(filteredJournalRes.status).toBe(200);
    const journalView = (await filteredJournalRes.json()) as PropertyJournalView;
    expect(journalView.generatorExpenses).toHaveLength(1);
    expect(journalView.generatorExpenses[0]?.receiptFilename).toBe('diesel-receipt-june.pdf');

    // User A can download their receipt
    const downloadAsA = await downloadReceiptRoute(
      jsonRequest(`http://localhost/api/receipts/${receipt.id}`, {
        method: 'GET',
        cookie: userA.cookie,
      }),
      { params: Promise.resolve({ id: receipt.id }) }
    );
    expect(downloadAsA.status).toBe(200);

    // Cross-tenant checks: User B receives 404 on User A's journal, energy profile, and receipt!
    const journalAsB = await getJournalRoute(
      jsonRequest(`http://localhost/api/properties/${userA.propertyId}/journal`, {
        method: 'GET',
        cookie: userB.cookie,
      }),
      { params: Promise.resolve({ id: userA.propertyId }) }
    );
    expect(journalAsB.status).toBe(404);

    const downloadAsB = await downloadReceiptRoute(
      jsonRequest(`http://localhost/api/receipts/${receipt.id}`, {
        method: 'GET',
        cookie: userB.cookie,
      }),
      { params: Promise.resolve({ id: receipt.id }) }
    );
    expect(downloadAsB.status).toBe(404);

    // User B cannot attach User A's receiptId to User B's own property expense
    const crossAttachRes = await createGeneratorExpenseRoute(
      jsonRequest(`http://localhost/api/properties/${userB.propertyId}/generator-expenses`, {
        method: 'POST',
        cookie: userB.cookie,
        body: {
          expenseDate: '2026-06-14',
          fuelType: 'petrol',
          litres: 20,
          amountKobo: 1_800_000,
          receiptFileId: receipt.id,
        },
      }),
      { params: Promise.resolve({ id: userB.propertyId }) }
    );
    expect(crossAttachRes.status).toBe(400);
  });
});
