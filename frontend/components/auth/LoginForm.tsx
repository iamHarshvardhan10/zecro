"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useState, type FormEvent } from "react";

import { AUTH_INPUT, FormError } from "@/components/auth/AuthShell";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { FormField } from "@/components/dashboard/common/FormField";
import { CtaButton } from "@/components/common/CtaButton";
import { Input } from "@/components/ui/input";
import { api, ApiError, safeNextPath } from "@/lib/api";
import { useAppDispatch } from "@/redux/hooks";
import { sessionLoaded } from "@/redux/slices/authSlice";

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const dispatch = useAppDispatch();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const session = await api.login(email, password);
      dispatch(sessionLoaded(session));
      router.replace(safeNextPath(searchParams.get("next")));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not log in");
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
      <FormError message={error} />
      <FormField id="login-email" label="Work email">
        <Input
          id="login-email"
          type="email"
          autoComplete="email"
          required
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className={AUTH_INPUT}
        />
      </FormField>
      <FormField id="login-password" label="Password">
        <PasswordInput
          id="login-password"
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className={AUTH_INPUT}
        />
      </FormField>
      <Link href="/forgot-password" className="justify-self-start text-xs text-ink underline underline-offset-4">
        Forgot password?
      </Link>
      <CtaButton type="submit" loading={submitting} disabled={!email || !password} className="mt-2 w-full sm:w-auto sm:justify-self-start">
        Log in
      </CtaButton>
      <p className="text-xs text-ink-muted">
        Joining a team? Use the invitation link from your email.{" "}
        <Link href="/signup" className="text-ink underline underline-offset-4">
          Or create an organization
        </Link>
      </p>
    </form>
  );
}
