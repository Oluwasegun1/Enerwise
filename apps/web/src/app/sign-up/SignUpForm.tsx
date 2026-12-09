'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { SignUpInputSchema, type SignUpInput } from '@enerwise/contracts';
import { Banner, Button } from '@enerwise/ui';

export function SignUpForm() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<SignUpInput>({
    resolver: zodResolver(SignUpInputSchema),
    defaultValues: {
      displayName: '',
      email: '',
      phone: '',
      password: '',
    },
  });

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    const response = await fetch('/api/auth/signup', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      setServerError(payload?.error?.message ?? 'Could not create your account');
      return;
    }

    router.push('/organisations');
    router.refresh();
  });

  return (
    <form className="panel stack" onSubmit={onSubmit} noValidate style={{ maxWidth: 520 }}>
      {serverError ? (
        <Banner variant="crit" title="Sign-up failed">
          {serverError}
        </Banner>
      ) : null}

      <div className="field">
        <label htmlFor="signup-name">Your name</label>
        <input id="signup-name" type="text" autoComplete="name" {...register('displayName')} />
        <span className="hint">
          {errors.displayName?.message ?? 'Used across your household or business profile.'}
        </span>
      </div>

      <div className="field">
        <label htmlFor="signup-email">Email address (optional if phone supplied)</label>
        <input id="signup-email" type="email" autoComplete="email" {...register('email')} />
        <span className="hint">
          {errors.email?.message ?? 'For password recovery and exported reports.'}
        </span>
      </div>

      <div className="field">
        <label htmlFor="signup-phone">Phone number (optional if email supplied)</label>
        <input
          id="signup-phone"
          type="text"
          inputMode="tel"
          autoComplete="tel"
          placeholder="0803 123 4567"
          {...register('phone')}
        />
        <span className="hint">
          {errors.phone?.message ?? 'Nigerian numbers are normalised to E.164 (+234...).'}
        </span>
      </div>

      <div className="field">
        <label htmlFor="signup-password">Password</label>
        <input
          id="signup-password"
          type="password"
          autoComplete="new-password"
          {...register('password')}
        />
        <span className="hint">{errors.password?.message ?? 'At least 8 characters.'}</span>
      </div>

      <div className="btnrow" style={{ marginTop: 6 }}>
        <Button type="submit" variant="primary" disabled={isSubmitting}>
          {isSubmitting ? 'Creating account…' : 'Create account'}
        </Button>
        <Link href="/sign-in" className="btn secondary" style={{ textDecoration: 'none' }}>
          Sign in instead
        </Link>
      </div>
    </form>
  );
}
