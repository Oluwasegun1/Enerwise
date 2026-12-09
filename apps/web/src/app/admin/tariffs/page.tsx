import { redirect } from 'next/navigation';
import { Banner, DataValue, Pill } from '@enerwise/ui';
import { AppHeader } from '@/components/AppHeader';
import { getServerActor } from '@/server/auth/server-actor';
import { getDb } from '@/server/db/client';
import { listDiscos, listTariffRates } from '@/server/services/tariff-service';
import { AdminTariffForm } from './AdminTariffForm';

export default async function AdminTariffsPage() {
  const actor = await getServerActor();
  if (!actor) {
    redirect('/sign-in');
  }

  if (!actor.isPlatformAdmin) {
    return (
      <>
        <AppHeader actor={actor} subtitle="Administration · Restricted" />
        <main className="wrap">
          <section className="sec">
            <Banner variant="crit" title="Forbidden">
              Platform administrator privileges are required to enter verified DisCo tariff rates.
            </Banner>
          </section>
        </main>
      </>
    );
  }

  const db = getDb();
  const [discoList, rateRows] = await Promise.all([listDiscos(db), listTariffRates(db)]);

  const verifiedCount = rateRows.filter((r) => r.verificationStatus === 'verified').length;
  const unverifiedCount = rateRows.filter((r) => r.verificationStatus === 'unverified').length;

  return (
    <>
      <AppHeader actor={actor} subtitle="Administration · Versioned DisCo Tariffs" />
      <main className="wrap">
        <section className="sec">
          <h2>Versioned DisCo tariff schedules</h2>
          <p className="lead">
            Tariff rows are immutable snapshots. Entering a verified rate appends a new version and
            never overwrites historical rates.
          </p>

          <div className="grid-auto">
            <DataValue
              label="Verified tariff versions"
              state="measured"
              value={String(verifiedCount)}
              unit="versions"
              note="Published with NERC/DisCo source URL and effective date"
            />
            <DataValue
              label="Unverified placeholders"
              state="estimated"
              value={String(unverifiedCount)}
              unit="slots"
              note="Seeded with null rate so no tariff figure is ever invented"
            />
          </div>

          <div style={{ marginTop: 28 }}>
            <AdminTariffForm discos={discoList} />
          </div>

          <h3>Recent &amp; active tariff versions ({rateRows.length})</h3>
          <div className="tablewrap" style={{ marginTop: 12 }}>
            <table>
              <thead>
                <tr>
                  <th>DisCo</th>
                  <th>Band / Class</th>
                  <th>Version</th>
                  <th>Status</th>
                  <th>Rate</th>
                  <th>Effective window</th>
                  <th>Source</th>
                </tr>
              </thead>
              <tbody>
                {rateRows.slice(0, 60).map((row) => (
                  <tr key={row.id}>
                    <td>{row.discoName}</td>
                    <td>
                      Band {row.band} · {row.customerClass}
                    </td>
                    <td className="num">v{row.version}</td>
                    <td>
                      {row.verificationStatus === 'verified' ? (
                        <Pill variant="ok">Verified</Pill>
                      ) : (
                        <Pill variant="warn">Unverified</Pill>
                      )}
                    </td>
                    <td className="num">
                      {row.rateKoboPerKwh !== null
                        ? `₦${(row.rateKoboPerKwh / 100).toFixed(2)}/kWh`
                        : '— (Placeholder)'}
                    </td>
                    <td className="num">
                      {row.effectiveFrom} → {row.effectiveTo ?? 'open'}
                    </td>
                    <td>
                      {row.sourceUrl ? (
                        <a href={row.sourceUrl} target="_blank" rel="noreferrer">
                          Source
                        </a>
                      ) : (
                        '—'
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </main>
    </>
  );
}
