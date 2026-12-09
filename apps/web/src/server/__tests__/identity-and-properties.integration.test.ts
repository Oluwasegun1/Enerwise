import { createDefaultOperatingHours } from '@enerwise/contracts';
import { eq, sql } from 'drizzle-orm';
import { Client } from 'pg';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { DELETE as deleteAccountRoute } from '@/app/api/account/route';
import { GET as exportAccountRoute } from '@/app/api/account/export/route';
import { POST as loginRoute } from '@/app/api/auth/login/route';
import { POST as logoutRoute } from '@/app/api/auth/logout/route';
import { POST as confirmResetRoute } from '@/app/api/auth/password-reset/confirm/route';
import { POST as requestResetRoute } from '@/app/api/auth/password-reset/request/route';
import { POST as signUpRoute } from '@/app/api/auth/signup/route';
import {
  GET as getOrganisationRoute,
  PATCH as patchOrganisationRoute,
} from '@/app/api/organisations/[id]/route';
import {
  GET as listPropertiesRoute,
  POST as createPropertyRoute,
} from '@/app/api/organisations/[id]/properties/route';
import {
  GET as listOrganisationsRoute,
  POST as createOrganisationRoute,
} from '@/app/api/organisations/route';
import {
  DELETE as deletePropertyRoute,
  GET as getPropertyRoute,
  PATCH as patchPropertyRoute,
} from '@/app/api/properties/[id]/route';
import { clearCapturedOutbox, getCapturedOutbox } from '../auth/senders';
import { closeSharedDb, getDb } from '../db/client';
import { runMigrations } from '../db/migrate';
import {
  authAttempts,
  authTokens,
  memberships,
  organisations,
  properties,
  sessions,
  users,
} from '../db/schema';
import { USER_LINKED_EXPORT_TABLES, type AccountDataExport } from '../services/account-service';

function resolveTestDatabaseUrls(): { adminUrl: string; testDbName: string; testUrl: string } {
  const explicit = process.env.TEST_DATABASE_URL;
  if (explicit) {
    const parsed = new URL(explicit);
    const testDbName = parsed.pathname.replace(/^\//, '') || 'enerwise_test';
    const adminParsed = new URL(explicit);
    adminParsed.pathname = '/postgres';
    return {
      adminUrl: adminParsed.toString(),
      testDbName,
      testUrl: explicit,
    };
  }

  const base = process.env.DATABASE_URL ?? 'postgresql://enerwise:enerwise@localhost:5432/enerwise';
  const parsed = new URL(base);
  const testDbName = 'enerwise_test';
  const adminParsed = new URL(base);
  adminParsed.pathname = '/postgres';
  parsed.pathname = `/${testDbName}`;
  return {
    adminUrl: adminParsed.toString(),
    testDbName,
    testUrl: parsed.toString(),
  };
}

function extractCookiePair(response: Response): string {
  const setCookie = response.headers.get('set-cookie');
  if (!setCookie) {
    throw new Error('Expected Set-Cookie header on response');
  }
  const firstSegment = setCookie.split(';')[0];
  if (!firstSegment) {
    throw new Error('Malformed Set-Cookie header');
  }
  return firstSegment;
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

describe('Identity, organisations, properties, tenant isolation, export & deletion (Postgres)', () => {
  beforeAll(async () => {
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

    // Reset schema cleanly on each test suite run so migrations execute from scratch
    const db = getDb();
    await db.execute(sql`DROP SCHEMA IF EXISTS public CASCADE`);
    await db.execute(sql`CREATE SCHEMA public`);
    await db.execute(sql`DROP SCHEMA IF EXISTS drizzle CASCADE`);
    await runMigrations(db);
  });

  beforeEach(async () => {
    clearCapturedOutbox();
    const db = getDb();
    await db.execute(
      sql`TRUNCATE TABLE properties, memberships, organisations, auth_attempts, auth_tokens, sessions, users RESTART IDENTITY CASCADE`
    );
  });

  afterAll(async () => {
    await closeSharedDb();
  });

  it('allows a user to sign up, create a household or business, and add two properties', async () => {
    const signUpRes = await signUpRoute(
      jsonRequest('http://localhost/api/auth/signup', {
        method: 'POST',
        body: {
          displayName: 'Adaeze Okafor',
          email: 'adaeze@example.com',
          phone: '0803 123 4567',
          password: 'lagos-solar-password-2026',
        },
      })
    );
    expect(signUpRes.status).toBe(201);
    const cookie = extractCookiePair(signUpRes);
    const signUpBody = (await signUpRes.json()) as {
      user: { id: string; phone: string; email: string };
    };
    expect(signUpBody.user.phone).toBe('+2348031234567');

    // Create a household organisation
    const createOrgRes = await createOrganisationRoute(
      jsonRequest('http://localhost/api/organisations', {
        method: 'POST',
        cookie,
        body: {
          name: 'Okafor Family Household',
          type: 'household',
        },
      })
    );
    expect(createOrgRes.status).toBe(201);
    const { organisation } = (await createOrgRes.json()) as {
      organisation: { id: string; role: string; type: string };
    };
    expect(organisation.role).toBe('owner');
    expect(organisation.type).toBe('household');

    // Add property 1
    const prop1Res = await createPropertyRoute(
      jsonRequest(`http://localhost/api/organisations/${organisation.id}/properties`, {
        method: 'POST',
        cookie,
        body: {
          name: 'Ikeja Main Residence',
          propertyType: 'residential_detached',
          coarseLocation: { state: 'Lagos', lgaOrArea: 'Ikeja GRA' },
          operatingHours: createDefaultOperatingHours('household'),
          gridAvailability: {
            disco: 'Ikeja Electric',
            tariffBand: 'A',
            averageHoursPerDay: 20,
          },
          roofNotes: 'Unshaded south-facing pitched roof',
        },
      }),
      { params: Promise.resolve({ id: organisation.id }) }
    );
    expect(prop1Res.status).toBe(201);

    // Add property 2
    const prop2Res = await createPropertyRoute(
      jsonRequest(`http://localhost/api/organisations/${organisation.id}/properties`, {
        method: 'POST',
        cookie,
        body: {
          name: 'Surulere Annex Flat',
          propertyType: 'residential_apartment',
          coarseLocation: { state: 'Lagos', lgaOrArea: 'Surulere' },
          operatingHours: createDefaultOperatingHours('household'),
          gridAvailability: {
            disco: 'Eko Electricity Distribution Company',
            tariffBand: 'C',
            averageHoursPerDay: 12,
            typicalOutageNotes: 'Evening outages 19:00–23:00',
          },
          roofNotes: 'Shared apartment roof — landlord consent required',
        },
      }),
      { params: Promise.resolve({ id: organisation.id }) }
    );
    expect(prop2Res.status).toBe(201);

    // List properties and confirm both are persisted with UUIDs and timestamps
    const listPropsRes = await listPropertiesRoute(
      jsonRequest(`http://localhost/api/organisations/${organisation.id}/properties`, {
        method: 'GET',
        cookie,
      }),
      { params: Promise.resolve({ id: organisation.id }) }
    );
    expect(listPropsRes.status).toBe(200);
    const { properties: listed } = (await listPropsRes.json()) as {
      properties: { id: string; name: string; createdAt: string; updatedAt: string }[];
    };
    expect(listed).toHaveLength(2);
    expect(listed.map((p) => p.name)).toEqual(['Ikeja Main Residence', 'Surulere Annex Flat']);

    // Verify DB trigger updates updated_at automatically on PATCH
    const firstProp = listed[0]!;
    await new Promise((r) => setTimeout(r, 15));
    const patchRes = await patchPropertyRoute(
      jsonRequest(`http://localhost/api/properties/${firstProp.id}`, {
        method: 'PATCH',
        cookie,
        body: { roofNotes: 'Updated after satellite check' },
      }),
      { params: Promise.resolve({ id: firstProp.id }) }
    );
    expect(patchRes.status).toBe(200);
    const { property: updatedProp } = (await patchRes.json()) as {
      property: { updatedAt: string };
    };
    expect(new Date(updatedProp.updatedAt).getTime()).toBeGreaterThan(
      new Date(firstProp.updatedAt).getTime()
    );
  });

  it("proves user A cannot read, update, delete, or list user B's organisation or properties through any route", async () => {
    // Sign up User A
    const resA = await signUpRoute(
      jsonRequest('http://localhost/api/auth/signup', {
        method: 'POST',
        body: {
          displayName: 'User A',
          email: 'usera@example.com',
          password: 'password-user-a-123',
        },
      })
    );
    const cookieA = extractCookiePair(resA);

    // Sign up User B
    const resB = await signUpRoute(
      jsonRequest('http://localhost/api/auth/signup', {
        method: 'POST',
        body: {
          displayName: 'User B',
          phone: '08051112222',
          password: 'password-user-b-123',
        },
      })
    );
    const cookieB = extractCookiePair(resB);

    // User A creates Org A
    const orgARes = await createOrganisationRoute(
      jsonRequest('http://localhost/api/organisations', {
        method: 'POST',
        cookie: cookieA,
        body: { name: 'Org A Household', type: 'household' },
      })
    );
    const { organisation: orgA } = (await orgARes.json()) as {
      organisation: { id: string };
    };

    // User B creates Org B (SME) and Property B
    const orgBRes = await createOrganisationRoute(
      jsonRequest('http://localhost/api/organisations', {
        method: 'POST',
        cookie: cookieB,
        body: { name: 'Org B Cold Room SME', type: 'sme' },
      })
    );
    const { organisation: orgB } = (await orgBRes.json()) as {
      organisation: { id: string };
    };

    const propBRes = await createPropertyRoute(
      jsonRequest(`http://localhost/api/organisations/${orgB.id}/properties`, {
        method: 'POST',
        cookie: cookieB,
        body: {
          name: 'Apapa Cold Store',
          propertyType: 'light_industrial',
          coarseLocation: { state: 'Lagos', lgaOrArea: 'Apapa' },
          operatingHours: createDefaultOperatingHours('business'),
          gridAvailability: { tariffBand: 'B', averageHoursPerDay: 16 },
        },
      }),
      { params: Promise.resolve({ id: orgB.id }) }
    );
    const { property: propB } = (await propBRes.json()) as {
      property: { id: string };
    };

    // 1. User A listing /api/organisations sees ONLY Org A, never Org B
    const listOrgsARes = await listOrganisationsRoute(
      jsonRequest('http://localhost/api/organisations', {
        method: 'GET',
        cookie: cookieA,
      })
    );
    expect(listOrgsARes.status).toBe(200);
    const { organisations: orgsVisibleToA } = (await listOrgsARes.json()) as {
      organisations: { id: string }[];
    };
    expect(orgsVisibleToA.map((o) => o.id)).toEqual([orgA.id]);

    // 2. User A reading Org B -> 404
    const getOrgBAsA = await getOrganisationRoute(
      jsonRequest(`http://localhost/api/organisations/${orgB.id}`, {
        method: 'GET',
        cookie: cookieA,
      }),
      { params: Promise.resolve({ id: orgB.id }) }
    );
    expect(getOrgBAsA.status).toBe(404);

    // 3. User A updating Org B -> 404
    const patchOrgBAsA = await patchOrganisationRoute(
      jsonRequest(`http://localhost/api/organisations/${orgB.id}`, {
        method: 'PATCH',
        cookie: cookieA,
        body: { name: 'Hijacked Name' },
      }),
      { params: Promise.resolve({ id: orgB.id }) }
    );
    expect(patchOrgBAsA.status).toBe(404);

    // 4. User A listing Org B's properties -> 404
    const listPropsBAsA = await listPropertiesRoute(
      jsonRequest(`http://localhost/api/organisations/${orgB.id}/properties`, {
        method: 'GET',
        cookie: cookieA,
      }),
      { params: Promise.resolve({ id: orgB.id }) }
    );
    expect(listPropsBAsA.status).toBe(404);

    // 5. User A creating a property inside Org B -> 404
    const createPropInBAsA = await createPropertyRoute(
      jsonRequest(`http://localhost/api/organisations/${orgB.id}/properties`, {
        method: 'POST',
        cookie: cookieA,
        body: {
          name: 'Injected Property',
          propertyType: 'other',
          coarseLocation: { state: 'Lagos', lgaOrArea: 'Yaba' },
          operatingHours: createDefaultOperatingHours('household'),
          gridAvailability: { tariffBand: 'D', averageHoursPerDay: 8 },
        },
      }),
      { params: Promise.resolve({ id: orgB.id }) }
    );
    expect(createPropInBAsA.status).toBe(404);

    // 6. User A reading Property B directly -> 404
    const getPropBAsA = await getPropertyRoute(
      jsonRequest(`http://localhost/api/properties/${propB.id}`, {
        method: 'GET',
        cookie: cookieA,
      }),
      { params: Promise.resolve({ id: propB.id }) }
    );
    expect(getPropBAsA.status).toBe(404);

    // 7. User A updating Property B directly -> 404
    const patchPropBAsA = await patchPropertyRoute(
      jsonRequest(`http://localhost/api/properties/${propB.id}`, {
        method: 'PATCH',
        cookie: cookieA,
        body: { name: 'Tampered Property' },
      }),
      { params: Promise.resolve({ id: propB.id }) }
    );
    expect(patchPropBAsA.status).toBe(404);

    // 8. User A deleting Property B directly -> 404
    const deletePropBAsA = await deletePropertyRoute(
      jsonRequest(`http://localhost/api/properties/${propB.id}`, {
        method: 'DELETE',
        cookie: cookieA,
      }),
      { params: Promise.resolve({ id: propB.id }) }
    );
    expect(deletePropBAsA.status).toBe(404);

    // 9. Unauthenticated requests receive 401
    const unauthRes = await listOrganisationsRoute(
      jsonRequest('http://localhost/api/organisations', { method: 'GET' })
    );
    expect(unauthRes.status).toBe(401);

    // 10. Read-only role (reviewer) added to Org B can GET, but gets 403 on PATCH/POST/DELETE
    const resReviewer = await signUpRoute(
      jsonRequest('http://localhost/api/auth/signup', {
        method: 'POST',
        body: {
          displayName: 'Reviewer User',
          email: 'reviewer@example.com',
          password: 'reviewer-password-123',
        },
      })
    );
    const cookieReviewer = extractCookiePair(resReviewer);
    const { user: reviewerUser } = (await resReviewer.json()) as { user: { id: string } };

    await getDb().insert(memberships).values({
      userId: reviewerUser.id,
      organisationId: orgB.id,
      role: 'reviewer',
    });

    const reviewerReadRes = await getPropertyRoute(
      jsonRequest(`http://localhost/api/properties/${propB.id}`, {
        method: 'GET',
        cookie: cookieReviewer,
      }),
      { params: Promise.resolve({ id: propB.id }) }
    );
    expect(reviewerReadRes.status).toBe(200);

    const reviewerWriteRes = await patchPropertyRoute(
      jsonRequest(`http://localhost/api/properties/${propB.id}`, {
        method: 'PATCH',
        cookie: cookieReviewer,
        body: { name: 'Reviewer Cannot Edit' },
      }),
      { params: Promise.resolve({ id: propB.id }) }
    );
    expect(reviewerWriteRes.status).toBe(403);
  });

  it('supports phone sign-in, password reset, session expiry, and sign-in throttling', async () => {
    await signUpRoute(
      jsonRequest('http://localhost/api/auth/signup', {
        method: 'POST',
        body: {
          displayName: 'Tunde Bakare',
          phone: '0809 555 4444',
          email: 'tunde@example.com',
          password: 'initial-password-123',
        },
      })
    );

    // Sign in using local Nigerian phone format
    const phoneLoginRes = await loginRoute(
      jsonRequest('http://localhost/api/auth/login', {
        method: 'POST',
        body: {
          identifier: '08095554444',
          password: 'initial-password-123',
        },
      })
    );
    expect(phoneLoginRes.status).toBe(200);
    const activeCookie = extractCookiePair(phoneLoginRes);

    // Request password reset via phone SMS
    clearCapturedOutbox();
    const reqResetRes = await requestResetRoute(
      jsonRequest('http://localhost/api/auth/password-reset/request', {
        method: 'POST',
        body: { identifier: '0809 555 4444' },
      })
    );
    expect(reqResetRes.status).toBe(200);
    const outbox = getCapturedOutbox();
    const resetMsg = outbox.find((m) => m.metadata?.purpose === 'password_reset');
    expect(resetMsg?.channel).toBe('sms');
    const resetToken = resetMsg?.metadata?.token;
    expect(resetToken).toBeTruthy();

    // Confirm password reset -> updates password & revokes active sessions
    const confirmRes = await confirmResetRoute(
      jsonRequest('http://localhost/api/auth/password-reset/confirm', {
        method: 'POST',
        body: {
          token: resetToken,
          newPassword: 'brand-new-password-456',
        },
      })
    );
    expect(confirmRes.status).toBe(200);

    // Old session cookie is now rejected (revoked in DB)
    const oldSessionRes = await listOrganisationsRoute(
      jsonRequest('http://localhost/api/organisations', {
        method: 'GET',
        cookie: activeCookie,
      })
    );
    expect(oldSessionRes.status).toBe(401);

    // Sign in with new password works; expire session in DB and confirm 401
    const newLoginRes = await loginRoute(
      jsonRequest('http://localhost/api/auth/login', {
        method: 'POST',
        body: {
          identifier: 'tunde@example.com',
          password: 'brand-new-password-456',
        },
      })
    );
    expect(newLoginRes.status).toBe(200);
    const freshCookie = extractCookiePair(newLoginRes);

    await getDb()
      .update(sessions)
      .set({ idleExpiresAt: new Date(Date.now() - 1000) });

    const expiredCheck = await listOrganisationsRoute(
      jsonRequest('http://localhost/api/organisations', {
        method: 'GET',
        cookie: freshCookie,
      })
    );
    expect(expiredCheck.status).toBe(401);

    // Sign-in throttling: 5 failures return 401, 6th returns 429
    for (let i = 0; i < 5; i += 1) {
      const failRes = await loginRoute(
        jsonRequest('http://localhost/api/auth/login', {
          method: 'POST',
          body: { identifier: 'tunde@example.com', password: 'wrong-password' },
        })
      );
      expect(failRes.status).toBe(401);
    }
    const throttledRes = await loginRoute(
      jsonRequest('http://localhost/api/auth/login', {
        method: 'POST',
        body: { identifier: 'tunde@example.com', password: 'brand-new-password-456' },
      })
    );
    expect(throttledRes.status).toBe(429);

    // Sign-out endpoint clears cookie cleanly
    const logoutRes = await logoutRoute(
      jsonRequest('http://localhost/api/auth/logout', { method: 'POST' })
    );
    expect(logoutRes.status).toBe(200);
  });

  it('exports everything stored about a user (verified against Postgres catalog) and deletes personal data cleanly', async () => {
    const db = getDb();

    // 1. Verify against Postgres catalog that USER_LINKED_EXPORT_TABLES covers every FK to users
    const fkResult = await db.execute<{ table_name: string }>(sql`
      SELECT DISTINCT tc.table_name
      FROM information_schema.table_constraints AS tc
      JOIN information_schema.constraint_column_usage AS ccu
        ON ccu.constraint_name = tc.constraint_name
       AND ccu.table_schema = tc.table_schema
      WHERE tc.constraint_type = 'FOREIGN KEY'
        AND tc.table_schema = 'public'
        AND ccu.table_name = 'users'
    `);
    const referencingTables = fkResult.rows.map((r) => r.table_name).sort();
    for (const tbl of referencingTables) {
      expect(USER_LINKED_EXPORT_TABLES).toContain(tbl);
    }

    // 2. Create User A with organisation + property, plus User B
    const signUpARes = await signUpRoute(
      jsonRequest('http://localhost/api/auth/signup', {
        method: 'POST',
        body: {
          displayName: 'Chidi Nwosu',
          email: 'chidi@example.com',
          phone: '0802 999 8888',
          password: 'chidi-secure-password',
        },
      })
    );
    const cookieA = extractCookiePair(signUpARes);
    const { user: userA } = (await signUpARes.json()) as { user: { id: string } };

    const orgARes = await createOrganisationRoute(
      jsonRequest('http://localhost/api/organisations', {
        method: 'POST',
        cookie: cookieA,
        body: { name: 'Nwosu Bakery SME', type: 'sme' },
      })
    );
    const { organisation: orgA } = (await orgARes.json()) as {
      organisation: { id: string };
    };

    await createPropertyRoute(
      jsonRequest(`http://localhost/api/organisations/${orgA.id}/properties`, {
        method: 'POST',
        cookie: cookieA,
        body: {
          name: 'Yaba Bakery Outlet',
          propertyType: 'commercial_retail',
          coarseLocation: { state: 'Lagos', lgaOrArea: 'Yaba' },
          operatingHours: createDefaultOperatingHours('business'),
          gridAvailability: {
            disco: 'Eko Electricity Distribution Company',
            tariffBand: 'B',
            averageHoursPerDay: 15,
          },
          roofNotes: 'Concrete flat roof',
        },
      }),
      { params: Promise.resolve({ id: orgA.id }) }
    );

    // Sign up User B
    const signUpBRes = await signUpRoute(
      jsonRequest('http://localhost/api/auth/signup', {
        method: 'POST',
        body: {
          displayName: 'Kemi Adeyemi',
          email: 'kemi@example.com',
          password: 'kemi-secure-password',
        },
      })
    );
    const { user: userB } = (await signUpBRes.json()) as { user: { id: string } };

    // 3. Export User A's data via GET /api/account/export
    const exportRes = await exportAccountRoute(
      jsonRequest('http://localhost/api/account/export', {
        method: 'GET',
        cookie: cookieA,
      })
    );
    expect(exportRes.status).toBe(200);
    const rawExportText = await exportRes.text();
    expect(rawExportText).not.toContain('passwordHash');
    expect(rawExportText).not.toContain('tokenHash');

    const exported = JSON.parse(rawExportText) as AccountDataExport;
    expect(exported.user.id).toBe(userA.id);
    expect(exported.user.email).toBe('chidi@example.com');
    expect(exported.user.phone).toBe('+2348029998888');
    expect(exported.sessions.length).toBeGreaterThanOrEqual(1);
    expect(exported.authTokens.length).toBe(2); // email + phone verification tokens
    expect(exported.memberships).toHaveLength(1);
    expect(exported.organisations).toHaveLength(1);
    expect(exported.organisations[0]?.properties).toHaveLength(1);
    expect(exported.organisations[0]?.properties[0]?.name).toBe('Yaba Bakery Outlet');

    // 4. Add User B as a member of Org A -> User A is sole owner, so deletion is blocked with 409
    const [tempMembership] = await db
      .insert(memberships)
      .values({
        userId: userB.id,
        organisationId: orgA.id,
        role: 'member',
      })
      .returning();

    const blockedDeleteRes = await deleteAccountRoute(
      jsonRequest('http://localhost/api/account', {
        method: 'DELETE',
        cookie: cookieA,
      })
    );
    expect(blockedDeleteRes.status).toBe(409);

    // Remove User B from Org A so User A is the sole member again, then delete User A
    await db.delete(memberships).where(eq(memberships.id, tempMembership!.id));

    const deleteRes = await deleteAccountRoute(
      jsonRequest('http://localhost/api/account', {
        method: 'DELETE',
        cookie: cookieA,
      })
    );
    expect(deleteRes.status).toBe(200);

    // 5. Confirm zero personal data remains for User A in any table, and User B still exists
    expect(await db.select().from(users).where(eq(users.id, userA.id))).toHaveLength(0);
    expect(await db.select().from(sessions).where(eq(sessions.userId, userA.id))).toHaveLength(0);
    expect(await db.select().from(authTokens).where(eq(authTokens.userId, userA.id))).toHaveLength(
      0
    );
    expect(
      await db.select().from(authAttempts).where(eq(authAttempts.userId, userA.id))
    ).toHaveLength(0);
    expect(
      await db.select().from(memberships).where(eq(memberships.userId, userA.id))
    ).toHaveLength(0);
    expect(await db.select().from(organisations).where(eq(organisations.id, orgA.id))).toHaveLength(
      0
    );
    expect(
      await db.select().from(properties).where(eq(properties.organisationId, orgA.id))
    ).toHaveLength(0);

    // Old cookie no longer authenticates
    const afterDeleteRes = await exportAccountRoute(
      jsonRequest('http://localhost/api/account/export', {
        method: 'GET',
        cookie: cookieA,
      })
    );
    expect(afterDeleteRes.status).toBe(401);

    // User B is untouched
    expect(await db.select().from(users).where(eq(users.id, userB.id))).toHaveLength(1);
  });
});
