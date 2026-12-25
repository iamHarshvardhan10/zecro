"use client";

import { Check, Loader2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { PASSWORD_HINT, PasswordInput, isStrongPassword } from "@/components/auth/PasswordInput";
import { FormField } from "@/components/dashboard/common/FormField";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { Button } from "@/components/ui/button";
import { api, ApiError } from "@/lib/api";

const EMPTY = { currentPassword: "", newPassword: "", confirm: "" };
type Field = keyof typeof EMPTY;

export function PasswordSettings() {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const next: typeof errors = {};
    if (!values.currentPassword) next.currentPassword = "Enter your current password";
    if (!isStrongPassword(values.newPassword)) next.newPassword = PASSWORD_HINT;
    if (values.confirm !== values.newPassword) next.confirm = "Passwords don't match";
    setErrors(next);
    setFormError(null);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      await api.changePassword(values.currentPassword, values.newPassword);
      setValues(EMPTY);
      setSaved(true);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
      else setFormError(err instanceof Error ? err.message : "Could not change your password");
    } finally {
      setSaving(false);
    }
  };

  const field = (key: Field, label: string, autoComplete: string, hint?: string) => (
    <FormField id={`password-${key}`} label={label} error={errors[key]} hint={hint}>
      <PasswordInput
        id={`password-${key}`}
        autoComplete={autoComplete}
        value={values[key]}
        onChange={(e) => {
          setValues((prev) => ({ ...prev, [key]: e.target.value }));
          setSaved(false);
        }}
        aria-invalid={!!errors[key]}
      />
    </FormField>
  );

  return (
    <SectionCard title="Password" description="Changing it signs you out on your other devices">
      <form onSubmit={handleSubmit} noValidate className="grid max-w-md gap-4">
        {field("currentPassword", "Current password", "current-password")}
        {field("newPassword", "New password", "new-password", PASSWORD_HINT)}
        {field("confirm", "Confirm new password", "new-password")}
        {formError && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
            {formError}
          </p>
        )}
        <div className="flex items-center gap-3">
          <Button type="submit" className="rounded-full" disabled={saving}>
            {saving && <Loader2 className="animate-spin" aria-hidden />}
            Change password
          </Button>
          {saved && (
            <span role="status" className="flex items-center gap-1 text-xs text-[#55700a]">
              <Check className="size-3.5" aria-hidden /> Password changed
            </span>
          )}
        </div>
      </form>
    </SectionCard>
  );
}
