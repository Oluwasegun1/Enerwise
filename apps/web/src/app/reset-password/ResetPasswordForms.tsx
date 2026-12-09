'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import Link from 'next/link';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  PasswordResetConfirmSchema,
  PasswordResetRequestSchema,
  type PasswordResetConfirm,
  type PasswordResetRequest,
} from '@enerwise/contracts';
import { Banner, Button } from '@enerwise/ui';

export function ResetPasswordForms() {
  const [requestStatus, setRequestStatus] = useState<string | null>(null);
  const [requestError, setRequestError] = useState<string | null>(null);
  const [confirmStatus, setConfirmStatus] = useState<string | null>(null);
  const [confirmError, setConfirmError] = useState<string | null>(null);

  const requestForm = useForm<PasswordResetRequest>({
    resolver: zodResolver(PasswordResetRequestSchema),
    defaultValues: { identifier: '' },
  });

  const confirmForm = useForm<PasswordResetConfirm>({
    resolver: zodResolver(PasswordResetConfirmSchema),
    defaultValues: { token: '', newPassword: '' },
  });

  const onRequest = requestForm.handleSubmit(async (values) => {
    setRequestError(null);
    setRequestStatus(null);
    const response = await fetch('/api/auth/password-reset/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      setRequestError(payload?.error?.message ?? 'Could not request reset token');
      return;
    }

    setRequestStatus(
      'If an account matches that email or phone number, a 30-minute reset token has been sent.'
    );
  });

  const onConfirm = confirmForm.handleSubmit(async (values) => {
    setConfirmError(null);
    setConfirmStatus(null);
    const response = await fetch('/api/auth/password-reset/confirm', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      setConfirmError(payload?.error?.message ?? 'Could not reset password');
      return;
    }

    setConfirmStatus('Password updated and previous sessions revoked. You can sign in now.');
    confirmForm.reset();
  });

  return (
    <div className="grid-auto">
      <form className="panel stack" onSubmit={onRequest} noValidate>
        <h4>1. Request a reset token</h4>
        {requestError ? (
          <Banner variant="crit" title="Error">
            {requestError}
          </Banner>
        ) : null}
        {requestStatus ? (
          <Banner variant="info" title="Sent">
            {requestStatus}
          </Banner>
        ) : null}
        <div className="field">
          <label htmlFor="reset-identifier">Email or phone number</label>
          <input id="reset-identifier" type="text" {...requestForm.register('identifier')} />
          <span className="hint">
            {requestForm.formState.errors.identifier?.message ??
              'In local development, tokens print to the server console.'}
          </span>
        </div>
        <Button type="submit" variant="secondary" disabled={requestForm.formState.isSubmitting}>
          Send reset token
        </Button>
      </form>

      <form className="panel stack" onSubmit={onConfirm} noValidate>
        <h4>2. Set new password</h4>
        {confirmError ? (
          <Banner variant="crit" title="Reset failed">
            {confirmError}
          </Banner>
        ) : null}
        {confirmStatus ? (
          <Banner variant="info" title="Updated">
            {confirmStatus} <Link href="/sign-in">Go to sign in</Link>
          </Banner>
        ) : null}
        <div className="field">
          <label htmlFor="reset-token">Reset token</label>
          <input id="reset-token" type="text" {...confirmForm.register('token')} />
          <span className="hint">
            {confirmForm.formState.errors.token?.message ?? 'Paste the token you received.'}
          </span>
        </div>
        <div className="field">
          <label htmlFor="reset-new-password">New password</label>
          <input
            id="reset-new-password"
            type="password"
            autoComplete="new-password"
            {...confirmForm.register('newPassword')}
          />
          <span className="hint">
            {confirmForm.formState.errors.newPassword?.message ?? 'At least 8 characters.'}
          </span>
        </div>
        <Button type="submit" variant="primary" disabled={confirmForm.formState.isSubmitting}>
          Update password
        </Button>
      </form>
    </div>
  );
}
