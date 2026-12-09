import { AppHeader } from '@/components/AppHeader';
import { getServerActor } from '@/server/auth/server-actor';
import { ResetPasswordForms } from './ResetPasswordForms';

export default async function ResetPasswordPage() {
  const actor = await getServerActor();

  return (
    <>
      <AppHeader actor={actor} subtitle="Identity · Password reset" />
      <main className="wrap">
        <section className="sec">
          <h2>Reset your password</h2>
          <p className="lead">
            Request a one-time reset token via email or SMS, then choose a new password. Confirming
            a reset revokes all active sessions.
          </p>
          <ResetPasswordForms />
        </section>
      </main>
    </>
  );
}
