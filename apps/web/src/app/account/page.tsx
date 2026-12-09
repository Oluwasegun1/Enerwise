import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import { getServerActor } from '@/server/auth/server-actor';
import { SESSION_POLICY_ASSUMPTIONS } from '@/server/auth/sessions';
import { AccountActions } from './AccountActions';

export default async function AccountPage() {
  const actor = await getServerActor();
  if (!actor) {
    redirect('/sign-in');
  }

  return (
    <>
      <AppHeader actor={actor} subtitle="Identity · Account & data controls" />
      <main className="wrap">
        <section className="sec">
          <h2>Account settings</h2>
          <p className="lead">
            Manage your profile, export your stored records, or delete your account.
          </p>

          <div className="panel" style={{ marginTop: 24, maxWidth: 620 }}>
            <dl className="kv">
              <dt>Display name</dt>
              <dd>{actor.displayName}</dd>
              <dt>Email</dt>
              <dd>{actor.email ?? '—'}</dd>
              <dt>Phone</dt>
              <dd>{actor.phone ?? '—'}</dd>
              <dt>Idle session expiry (assumption)</dt>
              <dd>{SESSION_POLICY_ASSUMPTIONS.idleTimeoutDays} days</dd>
              <dt>Maximum session lifetime (assumption)</dt>
              <dd>{SESSION_POLICY_ASSUMPTIONS.absoluteTimeoutDays} days</dd>
            </dl>
          </div>

          <AccountActions />
        </section>
      </main>
    </>
  );
}
