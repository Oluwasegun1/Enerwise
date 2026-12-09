import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Pill } from '@enerwise/ui';
import { AppHeader } from '@/components/AppHeader';
import { roleAllowsAccess } from '@/server/access/permissions';
import { getServerActor } from '@/server/auth/server-actor';
import { getDb } from '@/server/db/client';
import { NotFoundError } from '@/server/errors';
import { getOrganisationForActor } from '@/server/services/organisation-service';
import { listPropertiesForActor } from '@/server/services/property-service';
import { CreatePropertyForm } from './CreatePropertyForm';

export default async function OrganisationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const actor = await getServerActor();
  if (!actor) {
    redirect('/sign-in');
  }

  const { id } = await params;
  const db = getDb();

  let organisation;
  let propertyList;
  try {
    organisation = await getOrganisationForActor(db, actor, id);
    propertyList = await listPropertiesForActor(db, actor, id);
  } catch (err) {
    if (err instanceof NotFoundError) {
      notFound();
    }
    throw err;
  }

  const canWrite = roleAllowsAccess(organisation.role, 'write');

  return (
    <>
      <AppHeader actor={actor} subtitle={`Organisation · ${organisation.name}`} />
      <main className="wrap">
        <section className="sec">
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: 12,
            }}
          >
            <div>
              <h2>{organisation.name}</h2>
              <p className="lead">
                Coarse location and property details for preliminary energy planning. Preliminary,
                needs professional review.
              </p>
            </div>
            <span className="pillrow">
              <Pill>{organisation.type.toUpperCase()}</Pill>
              <Pill variant="measured">Role: {organisation.role}</Pill>
              <Pill variant="warn">Preliminary</Pill>
            </span>
          </div>

          <h3>Properties ({propertyList.length})</h3>
          {propertyList.length === 0 ? (
            <div className="panel" style={{ marginTop: 12 }}>
              <h4>No properties added yet</h4>
              <p>Add your first property below to record location, grid hours, and roof notes.</p>
            </div>
          ) : (
            <div className="grid-auto" style={{ marginTop: 12 }}>
              {propertyList.map((prop) => (
                <article className="scen" key={prop.id}>
                  <header>
                    <h4>{prop.name}</h4>
                    <Pill variant="estimated">Estimated grid</Pill>
                  </header>
                  <dl className="kv">
                    <dt>Type</dt>
                    <dd>{prop.propertyType.replace(/_/g, ' ')}</dd>
                    <dt>Location</dt>
                    <dd>
                      {prop.coarseLocation.lgaOrArea}, {prop.coarseLocation.state}
                    </dd>
                    <dt>Timezone</dt>
                    <dd>{prop.timezone}</dd>
                    <dt>DisCo / Band</dt>
                    <dd>
                      {prop.gridAvailability.disco ?? 'Unspecified'} · Band{' '}
                      {prop.gridAvailability.tariffBand}
                    </dd>
                    <dt>Avg. grid availability</dt>
                    <dd>{prop.gridAvailability.averageHoursPerDay} h/day</dd>
                  </dl>
                  {prop.roofNotes ? <p className="assump">Roof notes: {prop.roofNotes}</p> : null}
                  <Link
                    href={`/organisations/${organisation.id}/properties/${prop.id}`}
                    className="btn secondary"
                    style={{ textDecoration: 'none', textAlign: 'center' }}
                  >
                    Open energy profile &amp; journal →
                  </Link>
                </article>
              ))}
            </div>
          )}

          {canWrite ? (
            <div style={{ marginTop: 28 }}>
              <CreatePropertyForm
                organisationId={organisation.id}
                organisationType={organisation.type}
              />
            </div>
          ) : null}

          <div style={{ marginTop: 24 }}>
            <Link href="/organisations" className="btn ghost" style={{ textDecoration: 'none' }}>
              ← Back to all organisations
            </Link>
          </div>
        </section>
      </main>
    </>
  );
}
