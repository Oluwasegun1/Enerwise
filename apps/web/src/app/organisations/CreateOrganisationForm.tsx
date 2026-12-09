'use client';

import { zodResolver } from '@hookform/resolvers/zod';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import {
  CreateOrganisationInputSchema,
  type CreateOrganisationInput,
  type OrganisationType,
} from '@enerwise/contracts';
import { Banner, Button, SegmentedControl } from '@enerwise/ui';

export function CreateOrganisationForm() {
  const router = useRouter();
  const [serverError, setServerError] = useState<string | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<CreateOrganisationInput>({
    resolver: zodResolver(CreateOrganisationInputSchema),
    defaultValues: {
      name: '',
      type: 'household',
    },
  });

  const selectedType = watch('type');

  const onSubmit = handleSubmit(async (values) => {
    setServerError(null);
    const response = await fetch('/api/organisations', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(values),
    });

    if (!response.ok) {
      const payload = (await response.json().catch(() => null)) as {
        error?: { message?: string };
      } | null;
      setServerError(payload?.error?.message ?? 'Could not create organisation');
      return;
    }

    const data = (await response.json()) as { organisation: { id: string } };
    reset();
    router.push(`/organisations/${data.organisation.id}`);
    router.refresh();
  });

  return (
    <form className="panel stack" onSubmit={onSubmit} noValidate style={{ maxWidth: 560 }}>
      <h4>Create an organisation</h4>
      {serverError ? (
        <Banner variant="crit" title="Could not create">
          {serverError}
        </Banner>
      ) : null}

      <div className="field">
        <span className="label" id="org-type-label">
          Organisation type
        </span>
        <SegmentedControl<OrganisationType>
          labelId="org-type-label"
          value={selectedType}
          onChange={(val) => setValue('type', val, { shouldValidate: true })}
          options={[
            { value: 'household', label: 'Household' },
            { value: 'sme', label: 'Business (SME)' },
            { value: 'installer', label: 'Installer' },
          ]}
        />
        <span className="hint">
          Determines default operating-hour presets for properties you add.
        </span>
      </div>

      <div className="field">
        <label htmlFor="org-name">Name</label>
        <input
          id="org-name"
          type="text"
          placeholder={
            selectedType === 'household'
              ? 'e.g. Okafor Family Household'
              : 'e.g. Surulere Cold-Room Ltd'
          }
          {...register('name')}
        />
        <span className="hint">
          {errors.name?.message ?? 'You will be added automatically with the owner role.'}
        </span>
      </div>

      <div className="btnrow">
        <Button type="submit" variant="primary" disabled={isSubmitting}>
          {isSubmitting ? 'Creating…' : 'Create organisation'}
        </Button>
      </div>
    </form>
  );
}
