import { redirect } from 'next/navigation';
import { AppHeader } from '@/components/AppHeader';
import { getServerActor } from '@/server/auth/server-actor';
import { SignUpForm } from './SignUpForm';

export default async function SignUpPage() {
  const actor = await getServerActor();
  if (actor) {
    redirect('/organisations');
  }

  return (
    <>
      <AppHeader actor={null} subtitle="Identity · Create account" />
      <main className="wrap">
        <section className="sec">
          <h2>Create your Enerwise account</h2>
          <p className="lead">
            Sign up with an email address, a Nigerian phone number, or both. You can create a
            household, SME, or installer organisation next.
          </p>
          <div style={{ marginTop: 24 }}>
            <SignUpForm />
          </div>
        </section>
      </main>
    </>
  );
}
