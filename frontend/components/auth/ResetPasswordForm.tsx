"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState, type FormEvent } from "react";

import { AUTH_INPUT, FormError } from "@/components/auth/AuthShell";
import { PASSWORD_HINT, PasswordInput, isStrongPassword } from "@/components/auth/PasswordInput";
import { CtaButton } from "@/components/common/CtaButton";
import { FormField } from "@/components/dashboard/common/FormField";
import { api, ApiError } from "@/lib/api";
import { useAppDispatch } from "@/redux/hooks";
import { signedOut } from "@/redux/slices/authSlice";

const LINK = "text-ink underline underline-offset-4";

export function ResetPasswordForm() {
  const { token } = useParams<{ token: string }>();
  const dispatch = useAppDispatch();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ password?: string; confirm?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const next: typeof errors = {};
    if (!isStrongPassword(password)) next.password = PASSWORD_HINT;
    if (confirm !== password) next.confirm = "Passwords don't match";
    setErrors(next);
    if (Object.keys(next).length) return;

    setFormError(null);
    setSubmitting(true);
    try {
      await api.resetPassword(token, password);
      dispatch(signedOut());
      setDone(true);
    } catch (err) {
      if (err instanceof ApiError && err.fieldErrors.password) setErrors({ password: err.fieldErrors.password });
      else setFormError(err instanceof ApiError ? err.message : "Could not change your password");
    } finally {
      setSubmitting(false);
    }
  };

  if (done) {
    return (
      <p role="status" className="text-sm text-ink-muted">
        Your password was changed.{" "}
        <Link href="/login" className={LINK}>
          Log in with the new one
        </Link>
      </p>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
      <FormError message={formError} />
      <FormField id="reset-password" label="New password" error={errors.password} hint={PASSWORD_HINT}>
        <PasswordInput
          id="reset-password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          aria-invalid={!!errors.password}
          className={AUTH_INPUT}
        />
      </FormField>
      <FormField id="reset-confirm" label="Confirm new password" error={errors.confirm}>
        <PasswordInput
          id="reset-confirm"
          autoComplete="new-password"
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          aria-invalid={!!errors.confirm}
          className={AUTH_INPUT}
        />
      </FormField>
      <CtaButton type="submit" loading={submitting} className="mt-2 w-full sm:w-auto sm:justify-self-start">
        Change password
      </CtaButton>
      <p className="text-xs text-ink-muted">
        Link expired?{" "}
        <Link href="/forgot-password" className={LINK}>
          Ask for a new one
        </Link>
      </p>
    </form>
  );
}
