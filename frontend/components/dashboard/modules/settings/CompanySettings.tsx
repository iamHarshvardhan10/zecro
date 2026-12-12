"use client";

import { Check, Loader2 } from "lucide-react";
import { useState, type FormEvent } from "react";

import { FormError } from "@/components/auth/AuthShell";
import { FormField } from "@/components/dashboard/common/FormField";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { usePermission, useSession } from "@/hooks/useSession";
import { api, ApiError } from "@/lib/api";
import { useAppDispatch } from "@/redux/hooks";
import { organizationUpdated } from "@/redux/slices/authSlice";

const FIELDS = ["name", "industry", "size", "country", "phone", "website", "address"] as const;
type Field = (typeof FIELDS)[number];

export function CompanySettings() {
  const { organization } = useSession();
  const canEdit = usePermission("org.manage");
  const dispatch = useAppDispatch();

  const [values, setValues] = useState<Record<Field, string>>(
    () => Object.fromEntries(FIELDS.map((f) => [f, organization[f] ?? ""])) as Record<Field, string>,
  );
  const [errors, setErrors] = useState<Partial<Record<Field, string>>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);

  const update = (key: Field, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setErrors((prev) => ({ ...prev, [key]: undefined }));
    setSaved(false);
  };

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (values.name.trim().length < 2) return setErrors({ name: "Enter your organization's name" });
    setSaving(true);
    setFormError(null);
    try {
      const org = await api.updateOrganization(
        Object.fromEntries(FIELDS.map((f) => [f, values[f].trim()])),
      );
      dispatch(organizationUpdated(org));
      setSaved(true);
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
        setErrors(err.fieldErrors as Partial<Record<Field, string>>);
      } else {
        setFormError(err instanceof Error ? err.message : "Could not save");
      }
    } finally {
      setSaving(false);
    }
  };

  const field = (key: Field, label: string, props: Partial<React.ComponentProps<typeof Input>> = {}) => (
    <FormField id={`org-${key}`} label={label} error={errors[key]}>
      <Input
        id={`org-${key}`}
        value={values[key]}
        onChange={(e) => update(key, e.target.value)}
        disabled={!canEdit}
        aria-invalid={!!errors[key]}
        {...props}
      />
    </FormField>
  );

  return (
    <SectionCard
      title="Organization profile"
      description={canEdit ? "Shown on invoices, proposals and invitation emails" : "Only admins can edit these details"}
    >
      <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2" noValidate>
        <div className="sm:col-span-2">
          <FormError message={formError} />
        </div>
        {field("name", "Organization name")}
        {field("industry", "Industry")}
        {field("size", "Team size")}
        {field("country", "Country")}
        {field("phone", "Phone", { type: "tel" })}
        {field("website", "Website", { type: "url" })}
        <FormField id="org-address" label="Address" error={errors.address} className="sm:col-span-2">
          <Textarea
            id="org-address"
            rows={3}
            value={values.address}
            onChange={(e) => update("address", e.target.value)}
            disabled={!canEdit}
          />
        </FormField>
        {canEdit && (
          <div className="flex items-center gap-3 sm:col-span-2">
            <Button type="submit" className="rounded-full" disabled={saving}>
              {saving && <Loader2 className="animate-spin" aria-hidden />}
              Save changes
            </Button>
            {saved && (
              <span role="status" className="flex items-center gap-1 text-xs text-[#55700a]">
                <Check className="size-3.5" aria-hidden /> Saved
              </span>
            )}
          </div>
        )}
      </form>
    </SectionCard>
  );
}
