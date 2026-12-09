'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Banner, Button } from '@enerwise/ui';

export function AccountActions() {
  const router = useRouter();
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const handleSignOut = async () => {
    setBusy(true);
    try {
      await fetch('/api/auth/logout', { method: 'POST' });
      router.push('/sign-in');
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  const handleDeleteAccount = async () => {
    setBusy(true);
    setErrorMessage(null);
    try {
      const response = await fetch('/api/account', { method: 'DELETE' });
      if (!response.ok) {
        const body = (await response.json().catch(() => null)) as {
          error?: { message?: string };
        } | null;
        setErrorMessage(body?.error?.message ?? 'Could not delete account');
        return;
      }
      router.push('/');
      router.refresh();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="stack" style={{ marginTop: 24, maxWidth: 620 }}>
      {errorMessage ? (
        <Banner variant="crit" title="Deletion blocked">
          {errorMessage}
        </Banner>
      ) : null}

      <div className="panel stack">
        <h4>Export your data</h4>
        <p>
          Download a JSON snapshot of everything stored about your account, including your profile,
          sessions metadata, memberships, and organisations/properties.
        </p>
        <div className="btnrow">
          <a
            href="/api/account/export"
            className="btn secondary"
            style={{ textDecoration: 'none' }}
          >
            Download JSON export
          </a>
          <Button variant="ghost" onClick={handleSignOut} disabled={busy}>
            Sign out
          </Button>
        </div>
      </div>

      <div className="panel stack">
        <h4>Delete account</h4>
        <p>
          Permanently removes your personal data, active sessions, and organisations where you are
          the sole member. If you are the sole owner of a shared organisation with other members,
          transfer ownership first.
        </p>
        {!confirmingDelete ? (
          <div className="btnrow">
            <Button variant="secondary" onClick={() => setConfirmingDelete(true)} disabled={busy}>
              Delete my account…
            </Button>
          </div>
        ) : (
          <div className="stack">
            <Banner variant="warn" title="Confirm permanent deletion">
              This action cannot be undone. Export your data first if you need a copy.
            </Banner>
            <div className="btnrow">
              <Button variant="primary" onClick={handleDeleteAccount} disabled={busy}>
                {busy ? 'Deleting…' : 'Confirm permanent delete'}
              </Button>
              <Button
                variant="secondary"
                onClick={() => setConfirmingDelete(false)}
                disabled={busy}
              >
                Cancel
              </Button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
