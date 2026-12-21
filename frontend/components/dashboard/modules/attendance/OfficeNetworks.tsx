"use client";

import { Loader2, Plus, Trash2, Wifi } from "lucide-react";
import { useEffect, useMemo, useState, type FormEvent } from "react";

import { ConfirmDialog } from "@/components/dashboard/common/ConfirmDialog";
import { FormField } from "@/components/dashboard/common/FormField";
import { SectionCard } from "@/components/dashboard/common/SectionCard";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { ApiError, api } from "@/lib/api";
import type { OfficeNetwork, OfficeNetworkSettings } from "@/types/attendance";

const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");

/** The office networks members may check in from, and the office time zone (attendance.manage). */
export function OfficeNetworks({ onChanged }: { onChanged: () => void }) {
  const [data, setData] = useState<OfficeNetworkSettings | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<OfficeNetwork | null>(null);

  useEffect(() => {
    let cancelled = false;
    api.officeNetworks().then(
      (d) => !cancelled && setData(d),
      (err) => !cancelled && setError(errorMessage(err)),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  if (!data) {
    return error ? (
      <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
        {error}
      </p>
    ) : (
      <Skeleton className="h-60 w-full rounded-2xl" />
    );
  }

  const currentIpListed = !!data.currentIp && data.networks.some((n) => n.display === data.currentIp);

  return (
    <div className="grid gap-4 xl:grid-cols-[1.4fr_1fr]">
      <SectionCard
        title="Office networks"
        description="Members can check in and out only while their internet connection comes from one of these public IP addresses."
      >
        {data.notice && (
          <p className="mb-3 rounded-xl bg-amber-50 px-3 py-2.5 text-sm text-amber-900 ring-1 ring-amber-200">{data.notice}</p>
        )}
        {data.networks.length ? (
          <ul className="divide-y divide-border">
            {data.networks.map((n) => (
              <li key={n.id} className="flex items-center gap-3 py-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-brand-purple-soft text-[#7a3fc4]">
                  <Wifi className="size-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">
                    {n.label}
                    {n.display === data.currentIp && <span className="ml-2 text-xs font-normal text-emerald-700">you’re on it</span>}
                  </p>
                  <p className="truncate text-xs text-ink-subtle">
                    <span className="font-mono">{n.display}</span>
                    {n.addedBy && ` · added by ${n.addedBy.name}`}
                  </p>
                  {n.isLocal && n.display !== data.currentIp && (
                    <p className="mt-1 text-xs text-amber-700">
                      This is a local Wi-Fi address (it only exists inside your office). The server sees your office’s
                      public IP instead, so this entry won’t match anyone.
                    </p>
                  )}
                </div>
                <Button variant="ghost" size="icon-sm" aria-label={`Remove ${n.label}`} onClick={() => setRemoving(n)}>
                  <Trash2 />
                </Button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="rounded-xl bg-surface px-4 py-6 text-center text-sm text-ink-muted">
            No office networks yet, so nobody can check in. Add your office’s public IP address.
          </p>
        )}
      </SectionCard>

      <div className="grid content-start gap-4">
        <AddNetworkForm
          currentIp={data.currentIp}
          isLoopback={data.currentIpIsLoopback}
          currentIpListed={currentIpListed}
          onAdded={(network) => {
            setData((d) => d && { ...d, networks: [...d.networks, network] });
            onChanged();
          }}
        />
        <TimeZoneForm
          timeZone={data.timeZone}
          onSaved={(timeZone) => {
            setData((d) => d && { ...d, timeZone });
            onChanged();
          }}
        />
      </div>

      <ConfirmDialog
        open={!!removing}
        onOpenChange={(open) => !open && setRemoving(null)}
        title="Remove office network?"
        description={
          removing
            ? `Members on ${removing.label} (${removing.display}) won’t be able to check in or out any more. Past attendance is kept.`
            : ""
        }
        confirmLabel="Remove"
        destructive
        onConfirm={async () => {
          if (!removing) return;
          await api.removeOfficeNetwork(removing.id);
          setData((d) => d && { ...d, networks: d.networks.filter((n) => n.id !== removing.id) });
          onChanged();
        }}
      />
    </div>
  );
}

function AddNetworkForm({
  currentIp,
  isLoopback,
  currentIpListed,
  onAdded,
}: {
  currentIp: string | null;
  isLoopback: boolean;
  currentIpListed: boolean;
  onAdded: (network: OfficeNetwork) => void;
}) {
  const [label, setLabel] = useState("");
  const [address, setAddress] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      onAdded(await api.addOfficeNetwork(label, address));
      setLabel("");
      setAddress("");
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setFieldErrors(err.fieldErrors);
      else setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <SectionCard title="Add an office network" description="Use the public IP your office Wi-Fi connects to the internet with.">
      <form onSubmit={submit} className="grid gap-3">
        {currentIp && !currentIpListed && (
          <div className="rounded-xl bg-surface px-3 py-2.5 text-sm">
            <p className="text-ink-muted">
              You’re connected from <span className="font-mono text-ink">{currentIp}</span>.
            </p>
            <Button
              type="button"
              variant="link"
              className="h-auto p-0 text-sm"
              onClick={() => {
                setAddress(currentIp);
                if (!label) setLabel("Head office Wi-Fi");
              }}
            >
              Use my current IP
            </Button>
            <p className="mt-1 text-xs text-ink-subtle">
              {isLoopback
                ? "The app is running on this computer, so every request (from any device) looks like this address. Add it to test locally; on the live site you’ll see your office’s public IP here."
                : "Only do this while you’re on the office Wi-Fi."}
            </p>
          </div>
        )}

        <FormField id="network-label" label="Name" error={fieldErrors.label}>
          <Input
            id="network-label"
            placeholder="Head office Wi-Fi"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            required
          />
        </FormField>
        <FormField
          id="network-address"
          label="Public IP address or range"
          hint="The public IP (not 192.168.x.x from your Wi-Fi settings). On the office Wi-Fi, search “what is my IP” to find it. A range like 203.0.113.0/24 also works."
          error={fieldErrors.address}
        >
          <Input
            id="network-address"
            className="font-mono"
            placeholder="203.0.113.7"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            required
          />
        </FormField>

        {error && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
            {error}
          </p>
        )}
        <Button type="submit" className="rounded-full" disabled={pending}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Plus aria-hidden />} Add network
        </Button>
        <p className="text-xs text-ink-subtle">
          Your internet provider needs to give the office a static IP; a changing IP has to be updated here each time.
        </p>
      </form>
    </SectionCard>
  );
}

function TimeZoneForm({ timeZone, onSaved }: { timeZone: string; onSaved: (timeZone: string) => void }) {
  const [value, setValue] = useState(timeZone);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const options = useMemo(() => {
    const zones = Intl.supportedValuesOf("timeZone");
    if (!zones.includes(timeZone)) zones.unshift(timeZone);
    return zones.map((z) => ({ value: z, label: z.replaceAll("_", " ") }));
  }, [timeZone]);

  const save = async () => {
    setPending(true);
    setError(null);
    try {
      onSaved(await api.setAttendanceTimeZone(value));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setPending(false);
    }
  };

  return (
    <SectionCard title="Office time zone" description="Decides when a new attendance day starts.">
      <div className="grid gap-3">
        <SelectField aria-label="Office time zone" value={value} onChange={setValue} options={options} />
        {error && <p className="text-xs text-red-600">{error}</p>}
        {value !== timeZone && (
          <Button variant="outline" className="rounded-full" disabled={pending} onClick={save}>
            {pending && <Loader2 className="animate-spin" aria-hidden />} Save time zone
          </Button>
        )}
      </div>
    </SectionCard>
  );
}
