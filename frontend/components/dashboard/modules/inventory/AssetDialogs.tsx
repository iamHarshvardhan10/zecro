"use client";

import { Loader2 } from "lucide-react";
import { useState } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { ApiError, api } from "@/lib/api";
import type { Asset, AssetCondition, AssetStatus, InventoryMember, Item, Location } from "@/types/inventory";

import { CONDITIONS, decimalInput, errorMessage, numOrNull } from "./inventoryOptions";
import { Banner, LocationSelect } from "./shared";

function useSubmit() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const run = async (fn: () => Promise<void>) => {
    setPending(true);
    setError(null);
    setFieldErrors({});
    try {
      await fn();
    } catch (err) {
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) setFieldErrors(err.fieldErrors);
      else setError(errorMessage(err));
      setPending(false);
    }
  };
  return { pending, error, fieldErrors, setError, run };
}

function Footer({ pending, label, onCancel }: { pending: boolean; label: string; onCancel: () => void }) {
  return (
    <DialogFooter>
      <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
        Cancel
      </Button>
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        {label}
      </Button>
    </DialogFooter>
  );
}

// ---------- Add units ----------

type AddProps = { open: boolean; onOpenChange: (o: boolean) => void; items: Item[]; locations: Location[]; presetItemId?: string | null; onDone: (msg: string) => void };

export function AddAssetsDialog(props: AddProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-xl">{props.open && <AddForm {...props} />}</DialogContent>
    </Dialog>
  );
}

function AddForm({ items, locations, presetItemId, onOpenChange, onDone }: AddProps) {
  const assetItems = items.filter((i) => i.kind === "asset" && !i.archived);
  const [itemId, setItemId] = useState(presetItemId ?? assetItems[0]?.id ?? "");
  const item = assetItems.find((i) => i.id === itemId);
  const [serials, setSerials] = useState("");
  const [count, setCount] = useState("1");
  const [assetTag, setAssetTag] = useState("");
  const [condition, setCondition] = useState<AssetCondition>("new");
  const [locationId, setLocationId] = useState((locations.find((l) => l.isDefault && !l.archived) ?? locations.find((l) => !l.archived))?.id ?? "");
  const [purchaseDate, setPurchaseDate] = useState("");
  const [purchaseCost, setPurchaseCost] = useState(item ? String(item.costPrice || "") : "");
  const [warrantyUntil, setWarrantyUntil] = useState("");
  const [notes, setNotes] = useState("");
  const { pending, error, fieldErrors, setError, run } = useSubmit();

  const serialList = serials.split(/[\n,]/).map((s) => s.trim()).filter(Boolean);
  const units = serialList.length || Number(count) || 1;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!itemId) return setError("Choose an asset item (add one on the Items tab as an Asset)");
    if (!serialList.length && (!Number.isInteger(Number(count)) || Number(count) < 1 || Number(count) > 200)) return setError("Add 1 to 200 units");
    void run(async () => {
      const created = await api.createAssets({
        itemId,
        serialNumbers: serialList.length ? serialList : undefined,
        count: serialList.length ? undefined : Number(count),
        assetTag: units === 1 && assetTag.trim() ? assetTag.trim() : null,
        condition,
        locationId: locationId || null,
        purchaseDate: purchaseDate || null,
        purchaseCost: numOrNull(purchaseCost),
        warrantyUntil: warrantyUntil || null,
        notes: notes.trim() || null,
      });
      onDone(created.length === 1 ? `${created[0].assetTag} added` : `${created.length} units added (${created[0].assetTag} – ${created[created.length - 1].assetTag})`);
      onOpenChange(false);
    });
  };

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <DialogHeader>
        <DialogTitle>Add asset units</DialogTitle>
        <DialogDescription>Each unit gets its own asset tag (for the sticker). Units bought on a purchase order are added when you receive it.</DialogDescription>
      </DialogHeader>
      {assetItems.length === 0 ? (
        <Banner tone="info">First add the kind of asset (e.g. “Dell Latitude 5440”) on the Items tab, choosing “Asset”.</Banner>
      ) : (
        <>
          <FormField id="aa-item" label="Asset item">
            <SelectField
              id="aa-item"
              value={itemId}
              onChange={(id) => {
                setItemId(id);
                setPurchaseCost(String(assetItems.find((i) => i.id === id)?.costPrice || ""));
              }}
              options={assetItems.map((i) => ({ value: i.id, label: `${i.name} (${i.sku})` }))}
            />
          </FormField>
          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="aa-serials" label="Serial numbers" hint="One per line: one unit each. Or leave empty and give a count." className="sm:col-span-2">
              <Textarea id="aa-serials" rows={3} value={serials} onChange={(e) => setSerials(e.target.value)} placeholder={"5CG2341XYZ\n5CG2341XZA"} />
            </FormField>
            {!serialList.length && (
              <FormField id="aa-count" label="How many units">
                <Input id="aa-count" inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value.replace(/\D/g, ""))} />
              </FormField>
            )}
            {units === 1 && (
              <FormField id="aa-tag" label="Asset tag" hint="Leave empty for the next number" error={fieldErrors.assetTag}>
                <Input id="aa-tag" value={assetTag} maxLength={40} onChange={(e) => setAssetTag(e.target.value)} />
              </FormField>
            )}
            <FormField id="aa-cond" label="Condition">
              <SelectField id="aa-cond" value={condition} onChange={setCondition} options={CONDITIONS} />
            </FormField>
            <FormField id="aa-loc" label="Kept at">
              <LocationSelect id="aa-loc" locations={locations} value={locationId} onChange={setLocationId} allowNone />
            </FormField>
            <FormField id="aa-date" label="Purchase date">
              <Input id="aa-date" type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
            </FormField>
            <FormField id="aa-cost" label="Cost per unit (₹)">
              <Input id="aa-cost" inputMode="decimal" value={purchaseCost} onChange={(e) => setPurchaseCost(decimalInput(e.target.value))} />
            </FormField>
            <FormField id="aa-warranty" label="Warranty until">
              <Input id="aa-warranty" type="date" value={warrantyUntil} onChange={(e) => setWarrantyUntil(e.target.value)} />
            </FormField>
            <FormField id="aa-notes" label="Notes" className="sm:col-span-2">
              <Input id="aa-notes" value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} placeholder="e.g. 16 GB RAM, 512 GB SSD" />
            </FormField>
          </div>
        </>
      )}
      {error && <Banner tone="error">{error}</Banner>}
      <Footer pending={pending} label={`Add ${units} unit${units === 1 ? "" : "s"}`} onCancel={() => onOpenChange(false)} />
    </form>
  );
}

// ---------- Assign ----------

type AssignProps = { asset: Asset | null; members: InventoryMember[]; onOpenChange: (o: boolean) => void; onDone: (msg: string) => void };

export function AssignDialog(props: AssignProps) {
  return (
    <Dialog open={!!props.asset} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-md">{props.asset && <AssignForm {...props} asset={props.asset} />}</DialogContent>
    </Dialog>
  );
}

function AssignForm({ asset, members, onOpenChange, onDone }: AssignProps & { asset: Asset }) {
  const [userId, setUserId] = useState("");
  const [dueBackAt, setDueBackAt] = useState("");
  const [condition, setCondition] = useState<AssetCondition>(asset.condition);
  const [note, setNote] = useState("");
  const { pending, error, setError, run } = useSubmit();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!userId) return setError("Choose who gets it");
    void run(async () => {
      const a = await api.assignAsset(asset.id, { userId, dueBackAt: dueBackAt || null, condition, note: note.trim() || null });
      onDone(`${asset.assetTag} given to ${a.assignedTo?.name}`);
      onOpenChange(false);
    });
  };
  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Give {asset.assetTag} to someone</DialogTitle>
        <DialogDescription>
          {asset.item.name}
          {asset.serialNumber ? ` · ${asset.serialNumber}` : ""}. They’ll see it under My assets.
        </DialogDescription>
      </DialogHeader>
      <FormField id="as-user" label="Member">
        <SelectField
          id="as-user"
          value={userId}
          onChange={setUserId}
          placeholder="Choose a member"
          options={members.map((m) => ({ value: m.id, label: `${m.name}${m.designation ? ` · ${m.designation}` : ""}` }))}
        />
      </FormField>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="as-cond" label="Condition when given">
          <SelectField id="as-cond" value={condition} onChange={setCondition} options={CONDITIONS} />
        </FormField>
        <FormField id="as-due" label="Due back (optional)" hint="For loans; leave empty for permanent use">
          <Input id="as-due" type="date" value={dueBackAt} onChange={(e) => setDueBackAt(e.target.value)} />
        </FormField>
      </div>
      <FormField id="as-note" label="Note">
        <Input id="as-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="e.g. with charger and bag" />
      </FormField>
      {error && <Banner tone="error">{error}</Banner>}
      <Footer pending={pending} label="Give" onCancel={() => onOpenChange(false)} />
    </form>
  );
}

// ---------- Return ----------

type ReturnProps = { asset: Asset | null; locations: Location[]; onOpenChange: (o: boolean) => void; onDone: (msg: string) => void };

export function ReturnDialog(props: ReturnProps) {
  return (
    <Dialog open={!!props.asset} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-md">{props.asset && <ReturnForm {...props} asset={props.asset} />}</DialogContent>
    </Dialog>
  );
}

function ReturnForm({ asset, locations, onOpenChange, onDone }: ReturnProps & { asset: Asset }) {
  const [condition, setCondition] = useState<AssetCondition>(asset.condition);
  const [locationId, setLocationId] = useState(asset.location?.id ?? "");
  const [note, setNote] = useState("");
  const { pending, error, run } = useSubmit();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await api.returnAsset(asset.id, { condition, locationId: locationId || null, note: note.trim() || null });
      onDone(condition === "damaged" ? `${asset.assetTag} returned damaged and sent for repair` : `${asset.assetTag} returned`);
      onOpenChange(false);
    });
  };
  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Take back {asset.assetTag}</DialogTitle>
        <DialogDescription>From {asset.assignedTo?.name}. A damaged unit goes to repair.</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="rt-cond" label="Condition now">
          <SelectField id="rt-cond" value={condition} onChange={setCondition} options={CONDITIONS} />
        </FormField>
        <FormField id="rt-loc" label="Kept at">
          <LocationSelect id="rt-loc" locations={locations} value={locationId} onChange={setLocationId} allowNone />
        </FormField>
      </div>
      <FormField id="rt-note" label="Note">
        <Input id="rt-note" value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} placeholder="e.g. charger missing" />
      </FormField>
      {error && <Banner tone="error">{error}</Banner>}
      <Footer pending={pending} label="Take back" onCancel={() => onOpenChange(false)} />
    </form>
  );
}

// ---------- Status (repair / back in service / retire / lost) ----------

export type StatusChange = { asset: Asset; status: Exclude<AssetStatus, "assigned"> };
const STATUS_COPY: Record<StatusChange["status"], { title: string; button: string; hint: string }> = {
  in_repair: { title: "Send for repair", button: "Send for repair", hint: "If someone has it, it’s taken back from them." },
  available: { title: "Back in service", button: "Make available", hint: "It can be given to someone again." },
  retired: { title: "Retire", button: "Retire", hint: "No longer used (sold, scrapped, too old). History is kept." },
  lost: { title: "Mark as lost", button: "Mark lost", hint: "Lost or stolen. If someone had it, it’s taken off them." },
};

type StatusProps = { change: StatusChange | null; onOpenChange: (o: boolean) => void; onDone: (msg: string) => void };

export function AssetStatusDialog(props: StatusProps) {
  return (
    <Dialog open={!!props.change} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-md">{props.change && <StatusForm {...props} change={props.change} />}</DialogContent>
    </Dialog>
  );
}

function StatusForm({ change, onOpenChange, onDone }: StatusProps & { change: StatusChange }) {
  const { asset, status } = change;
  const copy = STATUS_COPY[status];
  const [condition, setCondition] = useState<AssetCondition>(status === "available" && asset.condition === "damaged" ? "good" : asset.condition);
  const [note, setNote] = useState("");
  const { pending, error, run } = useSubmit();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await api.setAssetStatus(asset.id, { status, condition, note: note.trim() || null });
      onDone(`${asset.assetTag}: ${copy.title.toLowerCase()}`);
      onOpenChange(false);
    });
  };
  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>
          {copy.title} · {asset.assetTag}
        </DialogTitle>
        <DialogDescription>{copy.hint}</DialogDescription>
      </DialogHeader>
      <FormField id="st-cond" label="Condition">
        <SelectField id="st-cond" value={condition} onChange={setCondition} options={CONDITIONS} />
      </FormField>
      <FormField id="st-note" label={status === "in_repair" ? "What’s wrong / where" : "Note"}>
        <Textarea id="st-note" rows={2} value={note} maxLength={500} onChange={(e) => setNote(e.target.value)} />
      </FormField>
      {error && <Banner tone="error">{error}</Banner>}
      <Footer pending={pending} label={copy.button} onCancel={() => onOpenChange(false)} />
    </form>
  );
}

// ---------- Edit ----------

type EditProps = { asset: Asset | null; locations: Location[]; onOpenChange: (o: boolean) => void; onDone: (msg: string) => void };

export function EditAssetDialog(props: EditProps) {
  return (
    <Dialog open={!!props.asset} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-lg">{props.asset && <EditForm {...props} asset={props.asset} />}</DialogContent>
    </Dialog>
  );
}

function EditForm({ asset, locations, onOpenChange, onDone }: EditProps & { asset: Asset }) {
  const [assetTag, setAssetTag] = useState(asset.assetTag);
  const [serialNumber, setSerialNumber] = useState(asset.serialNumber ?? "");
  const [condition, setCondition] = useState<AssetCondition>(asset.condition);
  const [locationId, setLocationId] = useState(asset.location?.id ?? "");
  const [purchaseDate, setPurchaseDate] = useState(asset.purchaseDate ?? "");
  const [purchaseCost, setPurchaseCost] = useState(asset.purchaseCost != null ? String(asset.purchaseCost) : "");
  const [warrantyUntil, setWarrantyUntil] = useState(asset.warrantyUntil ?? "");
  const [notes, setNotes] = useState(asset.notes ?? "");
  const { pending, error, fieldErrors, run } = useSubmit();
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await api.updateAsset(asset.id, {
        assetTag: assetTag.trim(),
        serialNumber: serialNumber.trim() || null,
        condition,
        locationId: locationId || null,
        purchaseDate: purchaseDate || null,
        purchaseCost: numOrNull(purchaseCost),
        warrantyUntil: warrantyUntil || null,
        notes: notes.trim() || null,
      });
      onDone(`${assetTag.trim()} saved`);
      onOpenChange(false);
    });
  };
  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>Edit {asset.assetTag}</DialogTitle>
        <DialogDescription>{asset.item.name}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="ed-tag" label="Asset tag" error={fieldErrors.assetTag}>
          <Input id="ed-tag" value={assetTag} maxLength={40} onChange={(e) => setAssetTag(e.target.value)} />
        </FormField>
        <FormField id="ed-serial" label="Serial number">
          <Input id="ed-serial" value={serialNumber} maxLength={100} onChange={(e) => setSerialNumber(e.target.value)} />
        </FormField>
        <FormField id="ed-cond" label="Condition">
          <SelectField id="ed-cond" value={condition} onChange={setCondition} options={CONDITIONS} />
        </FormField>
        <FormField id="ed-loc" label="Kept at">
          <LocationSelect id="ed-loc" locations={locations} value={locationId} onChange={setLocationId} allowNone />
        </FormField>
        <FormField id="ed-date" label="Purchase date">
          <Input id="ed-date" type="date" value={purchaseDate} onChange={(e) => setPurchaseDate(e.target.value)} />
        </FormField>
        <FormField id="ed-cost" label="Purchase cost (₹)">
          <Input id="ed-cost" inputMode="decimal" value={purchaseCost} onChange={(e) => setPurchaseCost(decimalInput(e.target.value))} />
        </FormField>
        <FormField id="ed-warranty" label="Warranty until">
          <Input id="ed-warranty" type="date" value={warrantyUntil} onChange={(e) => setWarrantyUntil(e.target.value)} />
        </FormField>
        <FormField id="ed-notes" label="Notes" className="sm:col-span-2">
          <Textarea id="ed-notes" rows={2} value={notes} maxLength={2000} onChange={(e) => setNotes(e.target.value)} />
        </FormField>
      </div>
      {error && <Banner tone="error">{error}</Banner>}
      <Footer pending={pending} label="Save" onCancel={() => onOpenChange(false)} />
    </form>
  );
}
