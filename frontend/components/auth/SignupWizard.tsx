"use client";

import { ArrowLeft, Check } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";

import { AUTH_INPUT, FormError } from "@/components/auth/AuthShell";
import { PASSWORD_HINT, PasswordInput } from "@/components/auth/PasswordInput";
import { CtaButton } from "@/components/common/CtaButton";
import { PlanCard } from "@/components/common/PlanCard";
import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Input } from "@/components/ui/input";
import { api, ApiError } from "@/lib/api";
import { cn } from "@/lib/utils";
import { useAppDispatch } from "@/redux/hooks";
import { sessionLoaded } from "@/redux/slices/authSlice";
import type { Plan } from "@/types/auth";

const STEPS = ["Organization", "Your account", "Plan"] as const;

const INDUSTRIES = [
  "Construction",
  "Consulting",
  "Design & architecture",
  "Education",
  "Finance & accounting",
  "Healthcare",
  "IT & software",
  "Manufacturing",
  "Marketing & agency",
  "Real estate",
  "Retail",
  "Other",
].map((v) => ({ value: v, label: v }));

const SIZES = ["1-10", "11-50", "51-200", "201-500", "500+"].map((v) => ({ value: v, label: `${v} people` }));

type Values = {
  orgName: string;
  industry: string;
  size: string;
  country: string;
  phone: string;
  website: string;
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  planCode: string;
};

type Errors = Partial<Record<keyof Values, string>>;

// API field paths → form fields, so server errors land on the right input.
const API_FIELD_MAP: Record<string, keyof Values> = {
  "organization.name": "orgName",
  "organization.industry": "industry",
  "organization.size": "size",
  "organization.country": "country",
  "organization.phone": "phone",
  "organization.website": "website",
  "user.name": "name",
  "user.email": "email",
  "user.password": "password",
  planCode: "planCode",
};

const STEP_FIELDS: (keyof Values)[][] = [
  ["orgName", "industry", "size", "country", "phone", "website"],
  ["name", "email", "password", "confirmPassword"],
  ["planCode"],
];

function validateStep(step: number, v: Values): Errors {
  const e: Errors = {};
  if (step === 0) {
    if (v.orgName.trim().length < 2) e.orgName = "Enter your organization's name";
    if (v.website && !/^(https?:\/\/)?[^\s.]+\.[^\s]{2,}$/i.test(v.website.trim())) e.website = "Enter a valid website";
  }
  if (step === 1) {
    if (v.name.trim().length < 2) e.name = "Enter your full name";
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) e.email = "Enter a valid email address";
    if (v.password.length < 8 || !/[A-Za-z]/.test(v.password) || !/[0-9]/.test(v.password)) e.password = PASSWORD_HINT;
    if (v.confirmPassword !== v.password) e.confirmPassword = "Passwords don't match";
  }
  if (step === 2 && !v.planCode) e.planCode = "Choose a plan";
  return e;
}

export function SignupWizard() {
  const router = useRouter();
  const dispatch = useAppDispatch();
  const [step, setStep] = useState(0);
  const [values, setValues] = useState<Values>({
    orgName: "",
    industry: "",
    size: "",
    country: "",
    phone: "",
    website: "",
    name: "",
    email: "",
    password: "",
    confirmPassword: "",
    planCode: "free",
  });
  const [errors, setErrors] = useState<Errors>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [plans, setPlans] = useState<Plan[] | null>(null);
  const [plansError, setPlansError] = useState<string | null>(null);

  useEffect(() => {
    api.plans().then(setPlans, (err) => setPlansError(err.message));
  }, []);

  const update = (key: keyof Values, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
  };

  const goNext = (event: FormEvent) => {
    event.preventDefault();
    const stepErrors = validateStep(step, values);
    setErrors(stepErrors);
    if (Object.keys(stepErrors).length) return;
    if (step < STEPS.length - 1) setStep(step + 1);
    else void submit();
  };

  const submit = async () => {
    setFormError(null);
    setSubmitting(true);
    const website = values.website.trim();
    try {
      const session = await api.register({
        organization: {
          name: values.orgName.trim(),
          industry: values.industry || undefined,
          size: values.size || undefined,
          country: values.country.trim() || undefined,
          phone: values.phone.trim() || undefined,
          website: website ? (/^https?:\/\//i.test(website) ? website : `https://${website}`) : undefined,
        },
        user: { name: values.name.trim(), email: values.email.trim(), password: values.password },
        planCode: values.planCode,
      });
      dispatch(sessionLoaded(session));
      router.replace("/dashboard/settings?tab=team");
    } catch (err) {
      setSubmitting(false);
      if (!(err instanceof ApiError)) return setFormError("Could not create your organization");
      const fieldErrors: Errors = {};
      for (const [path, message] of Object.entries(err.fieldErrors)) {
        const field = API_FIELD_MAP[path];
        if (field) fieldErrors[field] = message;
      }
      // An existing email is a 409 without field errors; show it on the email field.
      if (err.status === 409 && /email/i.test(err.message)) fieldErrors.email = err.message;
      setErrors(fieldErrors);
      const firstStepWithError = STEP_FIELDS.findIndex((fields) => fields.some((f) => fieldErrors[f]));
      if (firstStepWithError >= 0) setStep(firstStepWithError);
      else setFormError(err.message);
    }
  };

  return (
    <div className="grid gap-6">
      <Stepper current={step} />

      <form onSubmit={goNext} className="grid gap-4" noValidate>
        <FormError message={formError} />

        {step === 0 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="org-name" label="Organization name *" error={errors.orgName} className="sm:col-span-2">
              <Input
                id="org-name"
                autoFocus
                autoComplete="organization"
                value={values.orgName}
                onChange={(e) => update("orgName", e.target.value)}
                aria-invalid={!!errors.orgName}
                className={AUTH_INPUT}
              />
            </FormField>
            <FormField id="org-industry" label="Industry">
              <SelectField id="org-industry" value={values.industry} onChange={(v) => update("industry", v)} options={INDUSTRIES} placeholder="Select industry" className={AUTH_INPUT} />
            </FormField>
            <FormField id="org-size" label="Team size">
              <SelectField id="org-size" value={values.size} onChange={(v) => update("size", v)} options={SIZES} placeholder="Select size" className={AUTH_INPUT} />
            </FormField>
            <FormField id="org-country" label="Country" error={errors.country}>
              <Input id="org-country" autoComplete="country-name" value={values.country} onChange={(e) => update("country", e.target.value)} className={AUTH_INPUT} />
            </FormField>
            <FormField id="org-phone" label="Phone" error={errors.phone}>
              <Input id="org-phone" type="tel" autoComplete="tel" value={values.phone} onChange={(e) => update("phone", e.target.value)} className={AUTH_INPUT} />
            </FormField>
            <FormField id="org-website" label="Website" error={errors.website} className="sm:col-span-2">
              <Input
                id="org-website"
                type="url"
                placeholder="example.com"
                value={values.website}
                onChange={(e) => update("website", e.target.value)}
                aria-invalid={!!errors.website}
                className={AUTH_INPUT}
              />
            </FormField>
          </div>
        )}

        {step === 1 && (
          <div className="grid gap-4 sm:grid-cols-2">
            <p className="rounded-xl bg-brand-lime-soft px-4 py-3 text-sm text-ink sm:col-span-2">
              You&apos;ll be the <strong className="font-medium text-ink">Owner</strong> of {values.orgName.trim() || "your organization"}, with full access. You can invite your team next.
            </p>
            <FormField id="user-name" label="Full name *" error={errors.name}>
              <Input id="user-name" autoFocus autoComplete="name" value={values.name} onChange={(e) => update("name", e.target.value)} aria-invalid={!!errors.name} className={AUTH_INPUT} />
            </FormField>
            <FormField id="user-email" label="Work email *" error={errors.email}>
              <Input id="user-email" type="email" autoComplete="email" value={values.email} onChange={(e) => update("email", e.target.value)} aria-invalid={!!errors.email} className={AUTH_INPUT} />
            </FormField>
            <FormField id="user-password" label="Password *" error={errors.password} hint={PASSWORD_HINT}>
              <PasswordInput id="user-password" autoComplete="new-password" value={values.password} onChange={(e) => update("password", e.target.value)} aria-invalid={!!errors.password} className={AUTH_INPUT} />
            </FormField>
            <FormField id="user-password-confirm" label="Confirm password *" error={errors.confirmPassword}>
              <PasswordInput id="user-password-confirm" autoComplete="new-password" value={values.confirmPassword} onChange={(e) => update("confirmPassword", e.target.value)} aria-invalid={!!errors.confirmPassword} className={AUTH_INPUT} />
            </FormField>
          </div>
        )}

        {step === 2 && (
          <fieldset className="grid gap-3">
            <legend className="mb-3 text-sm text-ink-muted">Start free and upgrade any time. Paid plans begin with a free trial.</legend>
            {plansError && <FormError message={plansError} />}
            {!plans && !plansError && <p role="status" className="text-sm text-ink-muted">Loading plans…</p>}
            <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Plans">
              {plans?.map((plan, index) => (
                <PlanCard key={plan.code} index={index} plan={plan} selected={values.planCode === plan.code} onSelect={() => update("planCode", plan.code)} />
              ))}
            </div>
            {errors.planCode && <p role="alert" className="text-xs text-red-600">{errors.planCode}</p>}
          </fieldset>
        )}

        <div className="mt-4 flex flex-col-reverse gap-3 sm:flex-row sm:items-center">
          <CtaButton type="submit" loading={submitting} disabled={step === 2 && !plans} className="w-full sm:w-auto">
            {step < STEPS.length - 1 ? "Continue" : "Create organization"}
          </CtaButton>
          {step > 0 && (
            <button
              type="button"
              onClick={() => setStep(step - 1)}
              disabled={submitting}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-full bg-secondary px-5 text-sm font-medium text-ink transition-colors outline-none hover:bg-surface-strong focus-visible:ring-3 focus-visible:ring-ring/50 disabled:opacity-50"
            >
              <ArrowLeft className="size-4" aria-hidden /> Back
            </button>
          )}
        </div>
      </form>
    </div>
  );
}

function Stepper({ current }: { current: number }) {
  return (
    <ol className="flex flex-wrap items-center gap-2" aria-label="Signup progress">
      {STEPS.map((label, index) => {
        const done = index < current;
        const active = index === current;
        return (
          <li
            key={label}
            aria-current={active ? "step" : undefined}
            className={cn(
              "inline-flex h-9 items-center gap-2 rounded-full py-1 pr-4 pl-1 text-sm transition-colors",
              active && "bg-ink text-white",
              done && "bg-brand-lime-soft text-ink",
              !active && !done && "bg-surface text-ink-muted",
            )}
          >
            <span
              className={cn(
                "grid size-7 shrink-0 place-items-center rounded-full text-xs font-medium",
                active && "bg-white text-ink",
                done && "bg-brand-lime text-ink",
                !active && !done && "bg-white text-ink-muted",
              )}
            >
              {done ? <Check className="size-3.5" aria-hidden /> : index + 1}
            </span>
            {label}
          </li>
        );
      })}
    </ol>
  );
}
