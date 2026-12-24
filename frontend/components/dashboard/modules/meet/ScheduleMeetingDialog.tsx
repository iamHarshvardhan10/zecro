"use client";

import { Loader2, Plus, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api";
import type { MeetingDetail, MeetingOptions } from "@/types/meet";

const NONE = "none";
const DURATIONS = [15, 30, 45, 60, 90, 120];
const pad = (n: number) => String(n).padStart(2, "0");
const localDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const localTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
const nextSlot = () => {
  const d = new Date(Date.now() + 30 * 60000);
  d.setMinutes(d.getMinutes() < 30 ? 30 : 60, 0, 0);
  return d;
};
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Schedule a meeting (or edit one): when, with which client, who's invited. */
export function ScheduleMeetingDialog({
  open,
  onOpenChange,
  onSaved,
  meeting,
  defaultClientId,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (meeting: MeetingDetail, emailed: number) => void;
  meeting?: MeetingDetail;
  defaultClientId?: string;
}) {
  const editing = !!meeting;
  const start0 = meeting?.scheduledStart ? new Date(meeting.scheduledStart) : nextSlot();
  const [options, setOptions] = useState<MeetingOptions | null>(null);
  const [title, setTitle] = useState(meeting?.title ?? "");
  const [description, setDescription] = useState(meeting?.description ?? "");
  const [clientId, setClientId] = useState(meeting?.client?.id ?? defaultClientId ?? NONE);
  const [dealId, setDealId] = useState(meeting?.deal?.id ?? NONE);
  const [scheduled, setScheduled] = useState(editing ? !!meeting?.scheduledStart : true);
  const [date, setDate] = useState(localDate(start0));
  const [startTime, setStartTime] = useState(localTime(start0));
  const [minutes, setMinutes] = useState(
    meeting?.scheduledStart && meeting.scheduledEnd ? Math.round((new Date(meeting.scheduledEnd).getTime() - new Date(meeting.scheduledStart).getTime()) / 60000) : 30,
  );
  const [memberIds, setMemberIds] = useState<string[]>([]);
  const [contactEmails, setContactEmails] = useState<string[]>([]);
  const [guestText, setGuestText] = useState("");
  const [lobby, setLobby] = useState(meeting?.lobby ?? true);
  const [sendInvites, setSendInvites] = useState(true);
  const [addToCalendar, setAddToCalendar] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open && !options) api.meetingOptions().then(setOptions, (err) => setError(err instanceof Error ? err.message : "Couldn't load options"));
  }, [open, options]);

  const client = options?.clients.find((c) => c.id === clientId);
  const guests = useMemo(() => {
    const typed = guestText
      .split(/[\s,;]+/)
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const contacts = client?.contacts.filter((c) => c.email && contactEmails.includes(c.email)) ?? [];
    return [
      ...contacts.map((c) => ({ email: c.email!.toLowerCase(), name: c.name })),
      ...typed.filter((e) => !contacts.some((c) => c.email?.toLowerCase() === e)).map((email) => ({ email, name: null })),
    ];
  }, [guestText, client, contactEmails]);
  const badEmails = guestText.split(/[\s,;]+/).filter((s) => s && !EMAIL.test(s));

  const save = async () => {
    setSaving(true);
    setError(null);
    try {
      const start = scheduled ? new Date(`${date}T${startTime}`) : null;
      const timing = {
        scheduledStart: start ? start.toISOString() : null,
        scheduledEnd: start ? new Date(start.getTime() + minutes * 60000).toISOString() : null,
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      };
      const links = { clientId: clientId === NONE ? null : clientId, dealId: dealId === NONE || clientId === NONE ? null : dealId };
      if (editing) {
        const r = await api.updateMeeting(meeting.id, { title, description: description || null, ...links, ...timing, lobby, notifyInvitees: sendInvites });
        if (memberIds.length || guests.length) await api.addMeetingInvitees(meeting.id, { memberIds, guests, sendInvites });
        onSaved(memberIds.length || guests.length ? await api.meeting(meeting.id) : r.meeting, r.emailed);
      } else {
        const r = await api.createMeeting({ title, description: description || null, ...links, ...timing, memberIds, guests, lobby, sendInvites, addToCalendar });
        onSaved(r.meeting, r.emailed);
      }
      onOpenChange(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save the meeting");
    } finally {
      setSaving(false);
    }
  };

  const toggle = (list: string[], set: (v: string[]) => void, id: string) => set(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  const invitedAlready = new Set(meeting?.inviteesList.map((i) => i.email) ?? []);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit meeting" : "Schedule a meeting"}</DialogTitle>
          <DialogDescription>Everyone joins from the link in their browser; clients don&apos;t need an account.</DialogDescription>
        </DialogHeader>

        <div className="grid gap-4">
          <FormField id="m-title" label="Title">
            <Input id="m-title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Website kickoff with Acme" maxLength={200} />
          </FormField>

          {options?.canLinkClients && (
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="m-client" label="Client">
                <SelectField
                  id="m-client"
                  value={clientId}
                  onChange={(v) => {
                    setClientId(v);
                    setDealId(NONE);
                    setContactEmails([]);
                  }}
                  options={[{ value: NONE, label: "Internal meeting (no client)" }, ...(options?.clients ?? []).map((c) => ({ value: c.id, label: c.name }))]}
                />
              </FormField>
              <FormField id="m-deal" label="Deal (optional)">
                <SelectField
                  id="m-deal"
                  value={dealId}
                  disabled={!client || !client.deals.length}
                  onChange={setDealId}
                  options={[{ value: NONE, label: client?.deals.length ? "No deal" : "No open deals" }, ...(client?.deals ?? []).map((d) => ({ value: d.id, label: d.title }))]}
                />
              </FormField>
            </div>
          )}

          <div className="space-y-3 rounded-xl border border-border p-3">
            <label className="flex items-center justify-between gap-3 text-sm">
              <span>Set a date and time</span>
              <Switch checked={scheduled} onCheckedChange={setScheduled} />
            </label>
            {scheduled ? (
              <div className="grid gap-3 sm:grid-cols-3">
                <FormField id="m-date" label="Date">
                  <Input id="m-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
                </FormField>
                <FormField id="m-time" label="Start">
                  <Input id="m-time" type="time" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
                </FormField>
                <FormField id="m-dur" label="Duration">
                  <SelectField id="m-dur" value={String(minutes)} onChange={(v) => setMinutes(Number(v))} options={[...new Set([...DURATIONS, minutes])].sort((a, b) => a - b).map((d) => ({ value: String(d), label: d < 60 ? `${d} min` : `${d / 60} h${d % 60 ? ` ${d % 60} min` : ""}` }))} />
                </FormField>
              </div>
            ) : (
              <p className="text-xs text-ink-muted">The link works any time, like a standing meeting room.</p>
            )}
          </div>

          <FormField id="m-agenda" label="Agenda (optional)">
            <Textarea id="m-agenda" value={description} onChange={(e) => setDescription(e.target.value)} rows={3} maxLength={4000} placeholder="What will you cover?" />
          </FormField>

          <div className="space-y-2">
            <p className="text-sm font-medium text-ink">{editing ? "Invite more people" : "Invite people"}</p>
            {client && client.contacts.some((c) => c.email) && (
              <div className="rounded-xl bg-surface p-3">
                <p className="mb-2 text-xs text-ink-muted">{client.name}&apos;s contacts</p>
                <div className="flex flex-wrap gap-3">
                  {client.contacts
                    .filter((c) => c.email && !invitedAlready.has(c.email.toLowerCase()))
                    .map((c) => (
                      <label key={c.id} className="flex cursor-pointer items-center gap-2 text-sm">
                        <Checkbox checked={contactEmails.includes(c.email!)} onCheckedChange={() => toggle(contactEmails, setContactEmails, c.email!)} />
                        {c.name}
                        {c.designation && <span className="text-xs text-ink-subtle">· {c.designation}</span>}
                      </label>
                    ))}
                </div>
              </div>
            )}
            <div className="flex flex-wrap gap-1.5">
              {(options?.members ?? [])
                .filter((m) => !invitedAlready.has(m.email.toLowerCase()))
                .map((m) => {
                  const on = memberIds.includes(m.id);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => toggle(memberIds, setMemberIds, m.id)}
                      className={on ? "flex items-center gap-1 rounded-full bg-ink px-3 py-1 text-xs text-white" : "flex items-center gap-1 rounded-full border border-border px-3 py-1 text-xs text-ink-muted hover:text-ink"}
                    >
                      {on ? <X className="size-3" /> : <Plus className="size-3" />} {m.name}
                    </button>
                  );
                })}
            </div>
            <Textarea value={guestText} onChange={(e) => setGuestText(e.target.value)} rows={2} placeholder="Other guests' emails, separated by commas" />
            {badEmails.length > 0 && <p className="text-xs text-red-600">Not valid: {badEmails.join(", ")}</p>}
          </div>

          <div className="grid gap-2 rounded-xl border border-border p-3 text-sm">
            <label className="flex items-center justify-between gap-3">
              <span>
                Guests ask to join
                <span className="block text-xs text-ink-muted">People outside your team wait until someone admits them.</span>
              </span>
              <Switch checked={lobby} onCheckedChange={setLobby} />
            </label>
            <label className="flex items-center justify-between gap-3">
              <span>
                {editing ? "Email the changes to everyone invited" : "Email the invitation"}
                <span className="block text-xs text-ink-muted">With a calendar invite; sent in your organization&apos;s name.</span>
              </span>
              <Switch checked={sendInvites} onCheckedChange={setSendInvites} />
            </label>
            {!editing && scheduled && (
              <label className="flex items-center justify-between gap-3">
                <span>Add to Scheduling for you and the team members invited</span>
                <Switch checked={addToCalendar} onCheckedChange={setAddToCalendar} />
              </label>
            )}
          </div>
        </div>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button onClick={save} disabled={saving || !title.trim() || badEmails.length > 0}>
            {saving && <Loader2 className="animate-spin" />}
            {editing ? "Save" : scheduled ? "Schedule" : "Create link"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
