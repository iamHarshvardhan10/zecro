"use client";

import { Check, Loader2, Lock, X } from "lucide-react";
import { useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { UserAvatar } from "@/components/dashboard/common/UserAvatar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { useApiData } from "@/hooks/useApiData";
import { useSession } from "@/hooks/useSession";
import { api, ApiError } from "@/lib/api";
import type { MyProfileInput, TeamMemberDetail } from "@/types/team";

const TEXT_FIELDS = [
  "designation",
  "department",
  "dateOfJoining",
  "phone",
  "location",
  "bio",
  "linkedinUrl",
  "dateOfBirth",
  "emergencyContactName",
  "emergencyContactPhone",
] as const;
type TextField = (typeof TEXT_FIELDS)[number];
type FormValues = Record<TextField, string> & { years: string; months: string; skills: string[] };

const toForm = (m: TeamMemberDetail): FormValues => {
  const total = m.totalExperienceMonths;
  return {
    ...(Object.fromEntries(TEXT_FIELDS.map((f) => [f, (m[f] as string | null | undefined) ?? ""])) as Record<TextField, string>),
    years: total === null ? "" : String(Math.floor(total / 12)),
    months: total === null ? "" : String(total % 12),
    skills: m.skills,
  };
};

const toNumber = (v: string) => (v.trim() === "" ? null : Number(v));

export function ProfileSettings() {
  const { data, error } = useApiData(api.myProfile);

  if (error) {
    return (
      <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
        {error}
      </p>
    );
  }
  if (!data) return <Skeleton className="h-96 w-full rounded-2xl" />;
  return <ProfileForm initial={data} />;
}

function ProfileForm({ initial }: { initial: TeamMemberDetail }) {
  const { user } = useSession();
  const [values, setValues] = useState<FormValues>(() => toForm(initial));
  const [skillDraft, setSkillDraft] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const update = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: "" }));
    setSaved(false);
  };

  const addSkill = () => {
    const skill = skillDraft.trim().replace(/,$/, "");
    if (skill && !values.skills.some((s) => s.toLowerCase() === skill.toLowerCase())) {
      update("skills", [...values.skills, skill]);
    }
    setSkillDraft("");
  };

  const onSkillKey = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter" || event.key === ",") {
      event.preventDefault();
      addSkill();
    } else if (event.key === "Backspace" && !skillDraft && values.skills.length) {
      update("skills", values.skills.slice(0, -1));
    }
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    setFormError(null);
    setErrors({});
    const pendingSkill = skillDraft.trim();
    const skills = pendingSkill && !values.skills.includes(pendingSkill) ? [...values.skills, pendingSkill] : values.skills;
    const input: MyProfileInput = {
      ...(Object.fromEntries(TEXT_FIELDS.map((f) => [f, values[f].trim()])) as Record<TextField, string>),
      experienceYears: toNumber(values.years),
      experienceMonths: toNumber(values.months),
      skills,
    };
    try {
      const updated = await api.updateMyProfile(input);
      setValues(toForm(updated));
      setSkillDraft("");
      setSaved(true);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setErrors(err.fieldErrors);
      else setFormError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  const text = (key: TextField, label: string, props: Partial<React.ComponentProps<typeof Input>> = {}, className?: string) => (
    <FormField id={`profile-${key}`} label={label} error={errors[key]} className={className}>
      <Input
        id={`profile-${key}`}
        value={values[key]}
        onChange={(e) => update(key, e.target.value)}
        aria-invalid={!!errors[key]}
        {...props}
      />
    </FormField>
  );

  return (
    <form onSubmit={handleSubmit} noValidate className="grid gap-6">
      <SectionCard title="My profile" description="Shown to your team on the Team page">
        <div className="flex items-center gap-3">
          <UserAvatar name={user.name} size="lg" />
          <div>
            <p className="text-sm font-medium text-ink">{user.name}</p>
            <p className="text-xs text-ink-subtle">
              {user.email} · {user.role.name}
            </p>
          </div>
        </div>
      </SectionCard>

      <Group title="Work" description="Your position and experience">
        {text("designation", "Designation", { placeholder: "e.g. Frontend Developer" })}
        {text("department", "Department", { placeholder: "e.g. Engineering" })}
        <FormField
          id="profile-years"
          label="Total experience"
          hint="Across your whole career. It updates automatically as time passes."
          error={errors.experienceYears || errors.experienceMonths}
        >
          <div className="flex items-center gap-2">
            <Input
              id="profile-years"
              type="number"
              min={0}
              max={60}
              inputMode="numeric"
              placeholder="0"
              value={values.years}
              onChange={(e) => update("years", e.target.value)}
              className="w-20"
            />
            <span className="text-xs text-ink-muted">years</span>
            <Input
              aria-label="Months"
              type="number"
              min={0}
              max={11}
              inputMode="numeric"
              placeholder="0"
              value={values.months}
              onChange={(e) => update("months", e.target.value)}
              className="w-20"
            />
            <span className="text-xs text-ink-muted">months</span>
          </div>
        </FormField>
        {text("dateOfJoining", "Date of joining this company", { type: "date" })}
        <p className="text-xs text-ink-subtle sm:col-span-2">
          Who you report to is set by an admin on the Team page.
        </p>
      </Group>

      <Group title="Contact">
        {text("phone", "Phone", { type: "tel", placeholder: "+91 98765 43210" })}
        {text("location", "Location", { placeholder: "e.g. Pune, India" })}
        {text("linkedinUrl", "LinkedIn", { type: "url", placeholder: "https://www.linkedin.com/in/…" }, "sm:col-span-2")}
      </Group>

      <Group title="About">
        <FormField id="profile-bio" label="Short bio" error={errors.bio} hint={`${values.bio.length}/500`} className="sm:col-span-2">
          <Textarea
            id="profile-bio"
            rows={3}
            maxLength={500}
            placeholder="A line or two about what you do"
            value={values.bio}
            onChange={(e) => update("bio", e.target.value)}
          />
        </FormField>
        <FormField
          id="profile-skills"
          label="Skills"
          hint="Press Enter or comma to add"
          error={errors.skills ?? Object.entries(errors).find(([k]) => k.startsWith("skills."))?.[1]}
          className="sm:col-span-2"
        >
          <div className="flex min-h-9 flex-wrap items-center gap-1.5 rounded-lg border border-input px-2 py-1.5 focus-within:ring-2 focus-within:ring-ring/50">
            {values.skills.map((skill) => (
              <span key={skill} className="flex items-center gap-1 rounded-full bg-surface py-0.5 pr-1 pl-2.5 text-xs text-ink">
                {skill}
                <button
                  type="button"
                  aria-label={`Remove ${skill}`}
                  onClick={() => update("skills", values.skills.filter((s) => s !== skill))}
                  className="rounded-full p-0.5 hover:bg-background"
                >
                  <X className="size-3" />
                </button>
              </span>
            ))}
            <input
              id="profile-skills"
              value={skillDraft}
              onChange={(e) => setSkillDraft(e.target.value)}
              onKeyDown={onSkillKey}
              onBlur={addSkill}
              maxLength={40}
              placeholder={values.skills.length ? "" : "e.g. React, Figma, Sales"}
              className="min-w-24 flex-1 bg-transparent text-sm outline-none"
            />
          </div>
        </FormField>
      </Group>

      <Group
        title="Personal"
        description={
          <span className="flex items-center gap-1">
            <Lock className="size-3" aria-hidden /> Only you and admins can see these
          </span>
        }
      >
        {text("dateOfBirth", "Date of birth", { type: "date" })}
        <div className="hidden sm:block" />
        {text("emergencyContactName", "Emergency contact name")}
        {text("emergencyContactPhone", "Emergency contact phone", { type: "tel" })}
      </Group>

      {formError && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {formError}
        </p>
      )}
      <div className="flex items-center gap-3">
        <Button type="submit" className="rounded-full" disabled={saving}>
          {saving && <Loader2 className="animate-spin" aria-hidden />}
          Save profile
        </Button>
        {saved && (
          <span role="status" className="flex items-center gap-1 text-xs text-[#55700a]">
            <Check className="size-3.5" aria-hidden /> Saved
          </span>
        )}
      </div>
    </form>
  );
}

function Group({ title, description, children }: { title: string; description?: ReactNode; children: ReactNode }) {
  return (
    <section className="grid gap-4 rounded-2xl border border-border p-5">
      <div>
        <h3 className="text-sm font-medium text-ink">{title}</h3>
        {description && <div className="text-xs text-ink-subtle">{description}</div>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}
