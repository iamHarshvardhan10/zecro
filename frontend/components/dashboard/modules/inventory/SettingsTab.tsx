"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useApiData } from "@/hooks/useApiData";
import { ApiError, api } from "@/lib/api";
import type { InventorySettings } from "@/types/inventory";

import { errorMessage } from "./inventoryOptions";
import { Banner } from "./shared";

export function InventorySettingsTab({ canManage }: { canManage: boolean }) {
  const { data, error } = useApiData(api.inventorySettings);
  if (error) return <Banner tone="error">{error}</Banner>;
  if (!data) return <Skeleton className="h-80 rounded-2xl" />;
  return <SettingsForm settings={data} canManage={canManage} />;
}

function SettingsForm({ settings, canManage }: { settings: InventorySettings; canManage: boolean }) {
  const [lowStockEmails, setLowStockEmails] = useState(settings.lowStockEmails);
  const [alertEmails, setAlertEmails] = useState(settings.alertEmails.join(", "));
  const [expiryAlertDays, setExpiryAlertDays] = useState(String(settings.expiryAlertDays));
  const [gstin, setGstin] = useState(settings.gstin ?? "");
  const [poPrefix, setPoPrefix] = useState(settings.poPrefix);
  const [nextPoNumber, setNextPoNumber] = useState(String(settings.nextPoNumber));
  const [assetPrefix, setAssetPrefix] = useState(settings.assetPrefix);
  const [nextAssetNumber, setNextAssetNumber] = useState(String(settings.nextAssetNumber));
  const [poTerms, setPoTerms] = useState(settings.poTerms ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [notice, setNotice] = useState<{ tone: "success" | "error"; text: string } | null>(null);
  const [pending, setPending] = useState(false);
  const off = !canManage;

  const save = async () => {
    setPending(true);
    setErrors({});
    setNotice(null);
    try {
      await api.updateInventorySettings({
        lowStockEmails,
        alertEmails: alertEmails.split(/[\s,;]+/).map((e) => e.trim()).filter(Boolean),
        expiryAlertDays: Number(expiryAlertDays),
        gstin: gstin.trim() || null,
        poPrefix: poPrefix.trim(),
        nextPoNumber: Number(nextPoNumber),
        assetPrefix: assetPrefix.trim(),
        nextAssetNumber: Number(nextAssetNumber),
        poTerms: poTerms.trim() || null,
      });
      setNotice({ tone: "success", text: "Inventory settings saved." });
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
        setErrors(Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [k.split(".")[0], v])));
        setNotice({ tone: "error", text: err.message });
      } else setNotice({ tone: "error", text: errorMessage(err) });
    } finally {
      setPending(false);
    }
  };

  const example = (prefix: string, n: string) => `${prefix}${String(Number(n) || 1).padStart(4, "0")}`;

  return (
    <div className="grid gap-5 xl:grid-cols-2">
      <SectionCard title="Alerts" description="Emailed to everyone who manages inventory, plus any addresses below.">
        <div className="grid gap-4">
          <label className="flex items-start gap-3">
            <Switch checked={lowStockEmails} onCheckedChange={setLowStockEmails} disabled={off} />
            <span>
              <span className="block text-sm text-ink">Low-stock emails</span>
              <span className="block text-xs text-ink-muted">
                Once when an item falls to its reorder level; again only after it’s been restocked above it and dips again.
              </span>
            </span>
          </label>
          <FormField id="set-days" label="Warn about expiring batches (days before)" error={errors.expiryAlertDays} hint="Each batch is emailed once; it also shows on the Overview.">
            <Input id="set-days" inputMode="numeric" className="w-28" value={expiryAlertDays} disabled={off} onChange={(e) => setExpiryAlertDays(e.target.value.replace(/\D/g, ""))} />
          </FormField>
          <FormField id="set-emails" label="Also email" error={errors.alertEmails} hint="Comma-separated, e.g. a store manager without an account">
            <Input id="set-emails" value={alertEmails} disabled={off} onChange={(e) => setAlertEmails(e.target.value)} />
          </FormField>
        </div>
      </SectionCard>

      <SectionCard title="Numbering" description="Changing the next number doesn’t renumber anything already made.">
        <div className="grid gap-4 sm:grid-cols-2">
          <FormField id="set-po-prefix" label="Purchase order prefix" error={errors.poPrefix}>
            <Input id="set-po-prefix" value={poPrefix} maxLength={10} disabled={off} onChange={(e) => setPoPrefix(e.target.value)} />
          </FormField>
          <FormField id="set-po-next" label="Next PO number" error={errors.nextPoNumber} hint={`Next: ${example(poPrefix, nextPoNumber)}`}>
            <Input id="set-po-next" inputMode="numeric" value={nextPoNumber} disabled={off} onChange={(e) => setNextPoNumber(e.target.value.replace(/\D/g, ""))} />
          </FormField>
          <FormField id="set-asset-prefix" label="Asset tag prefix" error={errors.assetPrefix}>
            <Input id="set-asset-prefix" value={assetPrefix} maxLength={10} disabled={off} onChange={(e) => setAssetPrefix(e.target.value)} />
          </FormField>
          <FormField id="set-asset-next" label="Next asset number" error={errors.nextAssetNumber} hint={`Next: ${example(assetPrefix, nextAssetNumber)}`}>
            <Input id="set-asset-next" inputMode="numeric" value={nextAssetNumber} disabled={off} onChange={(e) => setNextAssetNumber(e.target.value.replace(/\D/g, ""))} />
          </FormField>
        </div>
      </SectionCard>

      <SectionCard title="Purchase orders" description="Printed on every purchase order PDF." className="xl:col-span-2">
        <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
          <FormField id="set-gstin" label="Your GSTIN" error={errors.gstin}>
            <Input id="set-gstin" value={gstin} maxLength={15} disabled={off} onChange={(e) => setGstin(e.target.value.toUpperCase())} placeholder="29ABCDE1234F1Z5" />
          </FormField>
          <FormField id="set-terms" label="Terms & conditions" error={errors.poTerms}>
            <Textarea
              id="set-terms"
              rows={4}
              value={poTerms}
              maxLength={3000}
              disabled={off}
              onChange={(e) => setPoTerms(e.target.value)}
              placeholder={"1. Please quote the PO number on your invoice.\n2. Goods are subject to inspection on delivery."}
            />
          </FormField>
        </div>
      </SectionCard>

      {notice && (
        <div className="xl:col-span-2">
          <Banner tone={notice.tone}>{notice.text}</Banner>
        </div>
      )}
      {canManage && (
        <div className="flex justify-end xl:col-span-2">
          <Button className="rounded-full" onClick={() => void save()} disabled={pending}>
            {pending && <Loader2 className="animate-spin" />}
            Save settings
          </Button>
        </div>
      )}
    </div>
  );
}
