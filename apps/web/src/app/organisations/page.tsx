import Link from 'next/link';
import { redirect } from 'next/navigation';
import { Pill } from '@enerwise/ui';
import { AppHeader } from '@/components/AppHeader';
import { getServerActor } from '@/server/auth/server-actor';
import { getDb } from '@/server/db/client';
import { listUserOrganisations } from '@/server/services/organisation-service';
import { CreateOrganisationForm } from './CreateOrganisationForm';

export default async function OrganisationsPage() {
  const actor = await getServerActor();
  if (!actor) {
    redirect('/sign-in');
  }

  const organisations = await listUserOrganisations(getDb(), actor);

  return (
    <>
      <AppHeader actor={actor} subtitle="Workspace · Organisations" />
      <main className="wrap">
        <section className="sec">
          <h2>Your organisations</h2>
          <p className="lead">
            Properties belong to a household, SME, or installer organisation. Access is checked on
            the server against your membership and role.
          </p>

          {organisations.length === 0 ? (
            <div className="panel" style={{ marginTop: 24, maxWidth: 560 }}>
              <h4>No organisations yet</h4>
              <p>Create your household or business below to begin adding properties.</p>
            </div>
          ) : (
            <div className="grid-auto">
              {organisations.map((org) => (
                <article className="scen" key={org.id}>
                  <header>
                    <h4>{org.name}</h4>
                    <span className="pillrow">
                      <Pill>{org.type.toUpperCase()}</Pill>
                      <Pill variant="measured">{org.role}</Pill>
                    </span>
                  </header>
                  <Link
                    href={`/organisations/${org.id}`}
                    className="btn secondary"
                    style={{ textDecoration: 'none', textAlign: 'center' }}
                  >
                    Manage properties
                  </Link>
                </article>
              ))}
            </div>
          )}

          <div style={{ marginTop: 28 }}>
            <CreateOrganisationForm />
          </div>
        </section>
      </main>
    </>
  );
}
