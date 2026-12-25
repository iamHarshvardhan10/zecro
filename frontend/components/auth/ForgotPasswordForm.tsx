"use client";

import { useState, type FormEvent } from "react";

import { AUTH_INPUT, FormError } from "@/components/auth/AuthShell";
import { CtaButton } from "@/components/common/CtaButton";
import { FormField } from "@/components/dashboard/common/FormField";
import { Input } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api";

export function ForgotPasswordForm() {
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await api.forgotPassword(email);
      setSentTo(email.trim());
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not send the link");
    } finally {
      setSubmitting(false);
    }
  };

  if (sentTo) {
    return (
      <div role="status" className="grid gap-3 text-sm text-ink-muted">
        <p className="text-ink">Check your email</p>
        <p>
          If <span className="text-ink">{sentTo}</span> has an account, a reset link is on its way. It works for one hour. Check your spam folder
          if you don’t see it.
        </p>
        <button type="button" onClick={() => setSentTo(null)} className="justify-self-start text-ink underline underline-offset-4">
          Use a different email
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
      <FormError message={error} />
      <FormField id="forgot-email" label="Work email">
        <Input
          id="forgot-email"
          type="email"
          autoComplete="email"
          required
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={AUTH_INPUT}
        />
      </FormField>
      <CtaButton type="submit" loading={submitting} disabled={!email.trim()} className="mt-2 w-full sm:w-auto sm:justify-self-start">
        Send reset link
      </CtaButton>
    </form>
  );
}
