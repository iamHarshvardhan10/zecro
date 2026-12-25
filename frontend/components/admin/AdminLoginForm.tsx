"use client";

import { Loader2, ShieldCheck } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";

import { FormError } from "@/components/auth/AuthShell";
import { PasswordInput } from "@/components/auth/PasswordInput";
import { FormField } from "@/components/dashboard/common/FormField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SITE } from "@/constants/site";
import { adminApi } from "@/lib/adminApi";

export function AdminLoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await adminApi.login(email, password, code);
      router.replace("/admin");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not sign in");
      setCode("");
      setSubmitting(false);
    }
  };

  return (
    <main className="grid min-h-svh place-items-center bg-surface p-6">
      <form onSubmit={handleSubmit} noValidate className="grid w-full max-w-sm gap-4 rounded-2xl bg-white p-6 ring-1 ring-border">
        <div className="space-y-1">
          <ShieldCheck className="size-6 text-ink" aria-hidden />
          <h1 className="text-xl text-ink">{SITE.name} admin</h1>
          <p className="text-sm text-ink-muted">For {SITE.name} staff only.</p>
        </div>
        <FormError message={error} />
        <FormField id="admin-email" label="Email">
          <Input id="admin-email" type="email" autoComplete="username" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
        </FormField>
        <FormField id="admin-password" label="Password">
          <PasswordInput id="admin-password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </FormField>
        <FormField id="admin-code" label="Code from your authenticator app">
          <Input
            id="admin-code"
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={7}
            placeholder="123456"
            value={code}
            onChange={(e) => setCode(e.target.value)}
          />
        </FormField>
        <Button type="submit" className="rounded-full" disabled={submitting || !email || !password || !code}>
          {submitting && <Loader2 className="animate-spin" aria-hidden />}
          Sign in
        </Button>
      </form>
    </main>
  );
}
