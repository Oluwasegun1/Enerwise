import Link from 'next/link';
import { notFound, redirect } from 'next/navigation';
import { Banner, Pill } from '@enerwise/ui';
import { AppHeader } from '@/components/AppHeader';
import { roleAllowsAccess } from '@/server/access/permissions';
import { getServerActor } from '@/server/auth/server-actor';
import { getDb } from '@/server/db/client';
import { NotFoundError } from '@/server/errors';
import { getEnergyProfileForActor } from '@/server/services/energy-profile-service';
import { getPropertyJournalForActor } from '@/server/services/journal-service';
import { getOrganisationForActor } from '@/server/services/organisation-service';
import { getPropertyForActor } from '@/server/services/property-service';
import { lagosCalendarDate, listDiscos } from '@/server/services/tariff-service';
import { EnergyProfileForm } from './EnergyProfileForm';
import { JournalWorkspace } from './JournalWorkspace';

export default async function PropertyJournalPage({
  params,
}: {
  params: Promise<{ id: string; propertyId: string }>;
}) {
  const actor = await getServerActor();
  if (!actor) {
    redirect('/sign-in');
  }

  const { id: organisationId, propertyId } = await params;
  const db = getDb();

  let organisation;
  let property;
  let profileData;
  let journalData;
  let discoList;

  try {
    organisation = await getOrganisationForActor(db, actor, organisationId);
    property = await getPropertyForActor(db, actor, propertyId);
    if (property.organisationId !== organisation.id) {
      notFound();
    }
    [profileData, journalData, discoList] = await Promise.all([
      getEnergyProfileForActor(db, actor, property.id),
      getPropertyJournalForActor(db, actor, property.id),
      listDiscos(db),
    ]);
  } catch (err) {
    if (err instanceof NotFoundError) {
      notFound();
    }
    throw err;
  }

  const canWrite = roleAllowsAccess(organisation.role, 'write');
  const tariffStatus = profileData.currentTariffStatus;

  return (
    <>
      <AppHeader
        actor={actor}
        subtitle={`${organisation.name} · ${property.name} · Energy Journal`}
      />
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
              <h2>{property.name}</h2>
              <p className="lead">
                {property.coarseLocation.lgaOrArea}, {property.coarseLocation.state} · Timezone{' '}
                {property.timezone}. Preliminary, needs professional review.
              </p>
            </div>
            <span className="pillrow">
              <Pill>{property.propertyType.replace(/_/g, ' ')}</Pill>
              <Pill variant="warn">Preliminary</Pill>
            </span>
          </div>

          <div style={{ marginTop: 18 }}>
            {!tariffStatus ? (
              <Banner variant="info" title="Complete energy profile">
                Save your DisCo, service band, and meter type below so grid transactions link to
                versioned tariff snapshots.
              </Banner>
            ) : tariffStatus.status === 'verified' ? (
              <Banner variant="info" title="Verified tariff active">
                {tariffStatus.message}
              </Banner>
            ) : tariffStatus.status === 'expired' ? (
              <Banner variant="crit" title="Expired tariff">
                {tariffStatus.message}
              </Banner>
            ) : tariffStatus.status === 'missing' ? (
              <Banner variant="crit" title="Missing tariff">
                {tariffStatus.message}
              </Banner>
            ) : (
              <Banner variant="warn" title="Unverified tariff placeholder">
                {tariffStatus.message}
              </Banner>
            )}
          </div>

          <div style={{ marginTop: 24 }}>
            <EnergyProfileForm
              propertyId={property.id}
              discos={discoList}
              initialProfile={profileData.profile}
              canWrite={canWrite}
            />
          </div>

          <JournalWorkspace
            organisationId={organisation.id}
            propertyId={property.id}
            initialJournal={journalData}
            canWrite={canWrite}
            defaultDate={lagosCalendarDate()}
          />

          <div style={{ marginTop: 28 }}>
            <Link
              href={`/organisations/${organisation.id}`}
              className="btn ghost"
              style={{ textDecoration: 'none' }}
            >
              ← Back to {organisation.name}
            </Link>
          </div>
        </section>
      </main>
    </>
  );
}
