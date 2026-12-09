'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { SignInInputSchema, type SignInInput } from '@enerwise/contracts';
import { Banner, Button } from '@enerwise/ui';

export function SignInForm() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignInInput>({
    resolver: zodResolver(SignInInputSchema),
    defaultValues: {
      identifier: '',
      password: '',
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    const response = await fetch('/api/auth/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      setServerError(payload?.error?.message ?? 'Invalid credentials');
      return;
    }

    router.push('/organisations');
    router.refresh();
  });

  return (
    <form className="panel stack" onSubmit={onSubmit} noValidate style={{ maxWidth: 520 }}>
      {serverError ? (
        <Banner variant="crit" title="Sign-in failed">
          {serverError}
        </Banner>
      ) : null}

      <div className="field">
        <label htmlFor="signin-identifier">Email or phone number</label>
        <input
          id="signin-identifier"
          type="text"
          autoComplete="username"
          placeholder="adaeze@example.com or 0803 123 4567"
          {...register('identifier')}
        />
        <span className="hint">
          {errors.identifier?.message ?? 'Enter the email or phone number on your account.'}
        </span>
      </div>

      <div className="field">
        <label htmlFor="signin-password">Password</label>
        <input
          id="signin-password"
          type="password"
          autoComplete="current-password"
          {...register('password')}
        />
        <span className="hint">{errors.password?.message ?? 'Required.'}</span>
      </div>

      <div className="btnrow" style={{ marginTop: 6 }}>
        <Button type="submit" variant="primary" disabled={isSubmitting}>
          {isSubmitting ? 'Signing in…' : 'Sign in'}
        </Button>
        <Link href="/reset-password" className="btn ghost" style={{ textDecoration: 'none' }}>
          Forgot password?
        </Link>
        <Link href="/sign-up" className="btn secondary" style={{ textDecoration: 'none' }}>
          Create account
        </Link>
      </div>
    </form>
  );
}
