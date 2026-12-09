'use client';

import type { InputHTMLAttributes, SelectHTMLAttributes } from 'react';

export interface SelectFieldProps extends SelectHTMLAttributes<HTMLSelectElement> {
  id: string;
  label: string;
  hint: string;
  options: readonly string[];
}

export function SelectField({ id, label, hint, options, ...props }: SelectFieldProps) {
  return (
    <div className="panel field">
      <label htmlFor={id}>{label}</label>
      <select id={id} {...props}>
        {options.map((option) => (
          <option key={option} value={option}>
            {option}
          </option>
        ))}
      </select>
      <span className="hint">{hint}</span>
    </div>
  );
}

export interface InputFieldProps extends InputHTMLAttributes<HTMLInputElement> {
  id: string;
  label: string;
  hint: string;
}

export function InputField({ id, label, hint, ...props }: InputFieldProps) {
  return (
    <div className="panel field">
      <label htmlFor={id}>{label}</label>
      <input id={id} {...props} />
      <span className="hint">{hint}</span>
    </div>
  );
}
