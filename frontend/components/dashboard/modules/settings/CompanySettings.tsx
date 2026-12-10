"use client";

import { Check } from "lucide-react";
import { useState, type FormEvent } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { SITE } from "@/constants/site";

const CURRENCIES = [
  { value: "USD", label: "USD – US Dollar" },
  { value: "EUR", label: "EUR – Euro" },
  { value: "GBP", label: "GBP – British Pound" },
  { value: "INR", label: "INR – Indian Rupee" },
];

const TIMEZONES = [
  { value: "UTC", label: "UTC" },
  { value: "America/New_York", label: "Eastern Time (US)" },
  { value: "Europe/Berlin", label: "Central European Time" },
  { value: "Asia/Kolkata", label: "India Standard Time" },
];

export function CompanySettings() {
  const [values, setValues] = useState({
    company: `${SITE.name} Inc.`,
    email: "billing@zecro.io",
    taxId: "US-84-2210931",
    currency: "USD",
    timezone: "UTC",
    address: "500 Market St, San Francisco, CA",
  });
  const [saved, setSaved] = useState(false);

  const update = (key: keyof typeof values, value: string) => {
    setValues((prev) => ({ ...prev, [key]: value }));
    setSaved(false);
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    // TODO: persist via API once the backend exists.
    setSaved(true);
  };

  return (
    <SectionCard title="Company profile" description="Shown on invoices, proposals and emails">
      <form onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
        <FormField id="company-name" label="Company name">
          <Input id="company-name" value={values.company} onChange={(e) => update("company", e.target.value)} />
        </FormField>
        <FormField id="company-email" label="Billing email">
          <Input id="company-email" type="email" value={values.email} onChange={(e) => update("email", e.target.value)} />
        </FormField>
        <FormField id="company-tax" label="Tax ID">
          <Input id="company-tax" value={values.taxId} onChange={(e) => update("taxId", e.target.value)} />
        </FormField>
        <FormField id="company-currency" label="Default currency">
          <SelectField id="company-currency" value={values.currency} onChange={(v) => update("currency", v)} options={CURRENCIES} />
        </FormField>
        <FormField id="company-timezone" label="Timezone">
          <SelectField id="company-timezone" value={values.timezone} onChange={(v) => update("timezone", v)} options={TIMEZONES} />
        </FormField>
        <FormField id="company-address" label="Address" className="sm:col-span-2">
          <Textarea id="company-address" rows={3} value={values.address} onChange={(e) => update("address", e.target.value)} />
        </FormField>
        <div className="flex items-center gap-3 sm:col-span-2">
          <Button type="submit" className="rounded-full">Save changes</Button>
          {saved && (
            <span role="status" className="flex items-center gap-1 text-xs text-[#55700a]">
              <Check className="size-3.5" aria-hidden /> Saved
            </span>
          )}
        </div>
      </form>
    </SectionCard>
  );
}
