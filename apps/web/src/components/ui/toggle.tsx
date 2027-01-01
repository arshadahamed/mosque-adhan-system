"use client";

import { useId } from "react";

interface YesNoToggleProps {
  value: boolean;
  onChange?: (v: boolean) => void;
  readOnly?: boolean;
  id?: string;
}

export function YesNoToggle({ value, onChange, readOnly = false, id }: YesNoToggleProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={value}
      disabled={readOnly}
      onClick={() => !readOnly && onChange?.(!value)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-default ${
        value ? "bg-primary" : "bg-[var(--field-line)]"
      }`}
    >
      <span
        className={`pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm ring-0 transition duration-200 ease-in-out ${
          value ? "translate-x-5" : "translate-x-0"
        }`}
      />
    </button>
  );
}

interface ToggleFieldProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange?: (v: boolean) => void;
}

export function ToggleField({ label, description, checked, onChange }: ToggleFieldProps) {
  const id = useId();
  return (
    <div className="flex items-start gap-3">
      <YesNoToggle id={id} value={checked} onChange={onChange} />
      <div>
        <label htmlFor={id} className="block cursor-pointer text-sm font-medium text-foreground">{label}</label>
        {description && <p className="text-[13px] text-muted-foreground mt-0.5">{description}</p>}
      </div>
    </div>
  );
}
