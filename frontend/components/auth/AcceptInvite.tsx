"use client";

import { MailX } from "lucide-react";
import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { AUTH_INPUT, AuthShell, FormError, TopBarLink } from "@/components/auth/AuthShell";
import { PASSWORD_HINT, PasswordInput } from "@/components/auth/PasswordInput";
import { FormField } from "@/components/dashboard/common/FormField";
import { CtaButton } from "@/components/common/CtaButton";
import { Mascot } from "@/components/common/Mascot";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useAppDispatch } from "@/redux/hooks";
import { sessionLoaded } from "@/redux/slices/authSlice";
import type { InvitationPreview } from "@/types/auth";

const INVITE_ASIDE = {
  title: "Your team is waiting for you",
  description: "Join your organization’s workspace to collaborate on clients, projects and billing.",
  points: ["One place for your team’s work", "Access set by your role", "Takes less than a minute"],
};

export function AcceptInvite() {
  const { token } = useParams<{ token: string }>();
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [invite, setInvite] = useState<InvitationPreview | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [errors, setErrors] = useState<{ name?: string; password?: string; confirm?: string }>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.invitationByToken(token).then(setInvite, (err) =>
      setLoadError(err instanceof ApiError ? err.message : "Could not load this invitation"),
    );
  }, [token]);

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    const next: typeof errors = {};
    if (name.trim().length < 2) next.name = "Enter your full name";
    if (password.length < 8 || !/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) next.password = PASSWORD_HINT;
    if (confirm !== password) next.confirm = "Passwords don't match";
    setErrors(next);
    if (Object.keys(next).length) return;

    setFormError(null);
    setSubmitting(true);
    try {
      const session = await api.acceptInvitation(token, name.trim(), password);
      dispatch(sessionLoaded(session));
      router.replace("/dashboard");
    } catch (err) {
      setSubmitting(false);
      if (err instanceof ApiError) {
        setErrors({ name: err.fieldErrors.name, password: err.fieldErrors.password });
        if (!err.fieldErrors.name && !err.fieldErrors.password) setFormError(err.message);
      } else {
        setFormError("Could not accept the invitation");
      }
    }
  };

  if (loadError) {
    return (
      <AuthShell
        title="Invitation unavailable"
        topAction={<TopBarLink href="/login">Log in</TopBarLink>}
        aside={INVITE_ASIDE}
      >
        <div className="flex flex-col items-start gap-4">
          <span className="grid size-12 place-items-center rounded-2xl bg-brand-purple-soft text-[#7a3fc4]">
            <MailX className="size-5" aria-hidden />
          </span>
          <p className="text-sm text-ink-muted">{loadError}</p>
          <Link href="/login" className={cn(buttonVariants({ variant: "secondary", size: "lg" }), "h-11 rounded-full px-5")}>
            Go to login
          </Link>
        </div>
      </AuthShell>
    );
  }

  if (!invite) {
    return (
      <main className="grid min-h-svh place-items-center" aria-busy>
        <div className="flex flex-col items-center gap-3">
          <Mascot float className="size-16" />
          <p role="status" className="text-sm text-ink-muted">Loading your invitation…</p>
        </div>
      </main>
    );
  }

  return (
    <AuthShell
      title={`Join ${invite.organization.name}`}
      topAction={<TopBarLink href="/login">Log in</TopBarLink>}
      aside={INVITE_ASIDE}
      description={
        <>
          {invite.invitedBy ? `${invite.invitedBy.name} invited you` : "You've been invited"} to join as{" "}
          <strong className="font-medium text-ink">{invite.role.name}</strong>. Set up your account to continue.
        </>
      }
      footer={
        <>
          Already have an account?{" "}
          <Link href="/login" className="font-medium text-ink underline underline-offset-4">
            Log in
          </Link>
        </>
      }
    >
      <form onSubmit={handleSubmit} className="grid gap-4" noValidate>
        <FormError message={formError} />
        <FormField id="invite-email" label="Email">
          <Input id="invite-email" type="email" value={invite.email} readOnly disabled className={AUTH_INPUT} />
        </FormField>
        <FormField id="invite-name" label="Full name" error={errors.name}>
          <Input id="invite-name" autoFocus autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} aria-invalid={!!errors.name} className={AUTH_INPUT} />
        </FormField>
        <FormField id="invite-password" label="Password" error={errors.password} hint={PASSWORD_HINT}>
          <PasswordInput id="invite-password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} aria-invalid={!!errors.password} className={AUTH_INPUT} />
        </FormField>
        <FormField id="invite-confirm" label="Confirm password" error={errors.confirm}>
          <PasswordInput id="invite-confirm" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} aria-invalid={!!errors.confirm} className={AUTH_INPUT} />
        </FormField>
        <CtaButton type="submit" loading={submitting} className="mt-2 w-full sm:w-auto sm:justify-self-start">
          Accept invitation
        </CtaButton>
      </form>
    </AuthShell>
  );
}
