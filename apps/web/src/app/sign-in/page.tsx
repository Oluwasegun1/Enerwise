import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import { getServerActor } from '@/server/auth/server-actor';
import { SignInForm } from './SignInForm';

export default async function SignInPage() {
  const actor = await getServerActor();
  if (actor) {
    redirect('/organisations');
  }

  return (
    <>
      <AppHeader actor={null} subtitle="Identity · Sign in" />
      <main className="wrap">
        <section className="sec">
          <h2>Sign in</h2>
          <p className="lead">
            Sign in with your email address or Nigerian phone number. Default session policy
            assumption: 7 days idle, 30 days maximum duration.
          </p>
          <div style={{ marginTop: 24 }}>
            <SignInForm />
          </div>
        </section>
      </main>
    </>
  );
}
