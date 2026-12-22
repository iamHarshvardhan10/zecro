"use client";

import { ExternalLink, FileUp, Loader2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { usePermission } from "@/hooks/useSession";
import { ApiError, api } from "@/lib/api";
import type { EmployeeDetail, EmploymentStatus, EmploymentType, ExitType, FileCategory, LetterKind, Ref } from "@/types/hr";
import type { TemplateSummary } from "@/types/documents";

import { Banner } from "../inventory/shared";
import { EMPLOYMENT_TYPES, EXIT_TYPES, FILE_CATEGORIES, LETTERS, STATUSES, addDaysIso, errorMessage, fileSize, todayIso } from "./hrOptions";

// ---------- shared ----------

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
      if (err instanceof ApiError && Object.keys(err.fieldErrors).length) {
        setFieldErrors(Object.fromEntries(Object.entries(err.fieldErrors).map(([k, v]) => [k.split(".").pop()!, v])));
        setError(err.message);
      } else setError(errorMessage(err));
      setPending(false);
    }
  };
  return { pending, error, fieldErrors, setError, run };
}

function Footer({ pending, label, onCancel, disabled }: { pending: boolean; label: string; onCancel: () => void; disabled?: boolean }) {
  return (
    <DialogFooter>
      <Button type="button" variant="outline" onClick={onCancel} disabled={pending}>
        Cancel
      </Button>
      <Button type="submit" disabled={pending || disabled}>
        {pending && <Loader2 className="animate-spin" />}
        {label}
      </Button>
    </DialogFooter>
  );
}

type Base = { employee: EmployeeDetail | null; onOpenChange: (o: boolean) => void; onDone: (e: EmployeeDetail, msg: string) => void };

function Shell({ open, onOpenChange, wide, children }: { open: boolean; onOpenChange: (o: boolean) => void; wide?: boolean; children: React.ReactNode }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={`max-h-[calc(100dvh-2rem)] overflow-y-auto ${wide ? "sm:max-w-3xl" : "sm:max-w-lg"}`}>{open && children}</DialogContent>
    </Dialog>
  );
}

// ---------- Edit record ----------

export function EditRecordDialog(props: Base & { members: Ref[]; departments: string[] }) {
  return (
    <Shell open={!!props.employee} onOpenChange={props.onOpenChange} wide>
      {props.employee && <EditRecordForm {...props} employee={props.employee} />}
    </Shell>
  );
}

function EditRecordForm({ employee: e, members, departments, onOpenChange, onDone }: Base & { employee: EmployeeDetail; members: Ref[]; departments: string[] }) {
  const p = e.private;
  const [f, setF] = useState({
    designation: e.designation ?? "",
    department: e.department ?? "",
    dateOfJoining: e.dateOfJoining ?? "",
    reportsToId: e.manager?.id ?? "",
    employeeCode: e.employeeCode ?? "",
    employmentType: (e.employment.employmentType ?? "full_time") as EmploymentType,
    status: (e.employment.status ?? "probation") as EmploymentStatus,
    probationEndDate: e.employment.probationEndDate ?? "",
    confirmationDate: e.employment.confirmationDate ?? "",
    noticePeriodDays: e.employment.noticePeriodDays != null ? String(e.employment.noticePeriodDays) : "",
    pan: p?.pan ?? "",
    bankName: p?.bankName ?? "",
    bankAccount: p?.bankAccount ?? "",
    ifscCode: p?.ifscCode ?? "",
    uan: p?.uan ?? "",
    esicNumber: p?.esicNumber ?? "",
    aadhaarLast4: p?.aadhaarLast4 ?? "",
    personalEmail: p?.personalEmail ?? "",
    bloodGroup: p?.bloodGroup ?? "",
    currentAddress: p?.currentAddress ?? "",
    permanentAddress: p?.permanentAddress ?? "",
  });
  const set = (k: keyof typeof f) => (v: string) => setF((s) => ({ ...s, [k]: v }));
  const on = (k: keyof typeof f) => (ev: { target: { value: string } }) => set(k)(ev.target.value);
  const { pending, error, fieldErrors: fe, run } = useSubmit();
  const nul = (s: string) => s.trim() || null;

  const submit = (ev: React.FormEvent) => {
    ev.preventDefault();
    void run(async () => {
      const saved = await api.updateHrEmployee(e.id, {
        work: { designation: nul(f.designation), department: nul(f.department), dateOfJoining: nul(f.dateOfJoining), reportsToId: nul(f.reportsToId) },
        ids: { employeeCode: nul(f.employeeCode) },
        employment: {
          employmentType: f.employmentType,
          status: f.status,
          probationEndDate: nul(f.probationEndDate),
          confirmationDate: nul(f.confirmationDate),
          noticePeriodDays: f.noticePeriodDays.trim() ? Number(f.noticePeriodDays) : null,
        },
        ...(e.private
          ? {
              private: {
                pan: nul(f.pan),
                bankName: nul(f.bankName),
                bankAccount: nul(f.bankAccount),
                ifscCode: nul(f.ifscCode),
                uan: nul(f.uan),
                esicNumber: nul(f.esicNumber),
                aadhaarLast4: nul(f.aadhaarLast4),
                personalEmail: nul(f.personalEmail),
                bloodGroup: nul(f.bloodGroup),
                currentAddress: nul(f.currentAddress),
                permanentAddress: nul(f.permanentAddress),
              },
            }
          : {}),
      });
      onDone(saved, `${e.name}’s record saved`);
      onOpenChange(false);
    });
  };

  const managers = [{ value: "", label: "No one" }, ...members.filter((m) => m.id !== e.id).map((m) => ({ value: m.id, label: m.name }))];

  return (
    <form onSubmit={submit} className="grid gap-5" noValidate>
      <DialogHeader>
        <DialogTitle>Employee record · {e.name}</DialogTitle>
        <DialogDescription>Work details also show on Team; the employee ID, PAN and bank details are the ones Payroll prints on salary slips.</DialogDescription>
      </DialogHeader>

      <section className="grid gap-3">
        <h3 className="text-sm font-medium">Work</h3>
        <div className="grid gap-3 sm:grid-cols-3">
          <FormField id="er-code" label="Employee ID" error={fe.employeeCode}>
            <Input id="er-code" value={f.employeeCode} maxLength={40} onChange={on("employeeCode")} placeholder="EMP-001" />
          </FormField>
          <FormField id="er-desig" label="Designation" error={fe.designation}>
            <Input id="er-desig" value={f.designation} maxLength={100} onChange={on("designation")} />
          </FormField>
          <FormField id="er-dept" label="Department" error={fe.department}>
            <Input id="er-dept" list="er-depts" value={f.department} maxLength={100} onChange={on("department")} />
            <datalist id="er-depts">
              {departments.map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </FormField>
          <FormField id="er-doj" label="Date of joining" error={fe.dateOfJoining} hint="Can be in the future for new joiners">
            <Input id="er-doj" type="date" value={f.dateOfJoining} onChange={on("dateOfJoining")} />
          </FormField>
          <FormField id="er-mgr" label="Reports to" error={fe.reportsToId}>
            <SelectField id="er-mgr" value={f.reportsToId} onChange={set("reportsToId")} options={managers} />
          </FormField>
          <FormField id="er-type" label="Employment type">
            <SelectField id="er-type" value={f.employmentType} onChange={(v) => setF((s) => ({ ...s, employmentType: v }))} options={EMPLOYMENT_TYPES} />
          </FormField>
        </div>
      </section>

      <section className="grid gap-3">
        <h3 className="text-sm font-medium">Status</h3>
        <div className="grid gap-3 sm:grid-cols-4">
          <FormField id="er-status" label="Status" hint="Use the buttons on the record to confirm or record an exit">
            <SelectField id="er-status" value={f.status} onChange={(v) => setF((s) => ({ ...s, status: v }))} options={STATUSES} />
          </FormField>
          <FormField id="er-prob" label="Probation ends" error={fe.probationEndDate} hint={`Default: ${e.defaults.probationMonths} months after joining`}>
            <Input id="er-prob" type="date" value={f.probationEndDate} onChange={on("probationEndDate")} />
          </FormField>
          <FormField id="er-conf" label="Confirmed on" error={fe.confirmationDate}>
            <Input id="er-conf" type="date" value={f.confirmationDate} onChange={on("confirmationDate")} />
          </FormField>
          <FormField id="er-notice" label="Notice period (days)" error={fe.noticePeriodDays} hint={`Default ${e.defaults.noticePeriodDays}`}>
            <Input id="er-notice" inputMode="numeric" value={f.noticePeriodDays} onChange={(ev) => set("noticePeriodDays")(ev.target.value.replace(/\D/g, ""))} />
          </FormField>
        </div>
      </section>

      {e.private ? (
        <section className="grid gap-3">
          <h3 className="text-sm font-medium">Private details</h3>
          <p className="-mt-2 text-xs text-ink-muted">Only people who manage HR see these. Only the last 4 digits of the Aadhaar number are kept.</p>
          <div className="grid gap-3 sm:grid-cols-3">
            <FormField id="er-pan" label="PAN" error={fe.pan}>
              <Input id="er-pan" value={f.pan} maxLength={10} onChange={(ev) => set("pan")(ev.target.value.toUpperCase())} />
            </FormField>
            <FormField id="er-aadhaar" label="Aadhaar (last 4 digits)" error={fe.aadhaarLast4}>
              <Input id="er-aadhaar" inputMode="numeric" value={f.aadhaarLast4} maxLength={4} onChange={(ev) => set("aadhaarLast4")(ev.target.value.replace(/\D/g, ""))} />
            </FormField>
            <FormField id="er-uan" label="UAN (PF)" error={fe.uan}>
              <Input id="er-uan" inputMode="numeric" value={f.uan} maxLength={12} onChange={(ev) => set("uan")(ev.target.value.replace(/\D/g, ""))} />
            </FormField>
            <FormField id="er-bank" label="Bank name" error={fe.bankName}>
              <Input id="er-bank" value={f.bankName} maxLength={80} onChange={on("bankName")} />
            </FormField>
            <FormField id="er-acct" label="Account number" error={fe.bankAccount}>
              <Input id="er-acct" value={f.bankAccount} maxLength={40} onChange={on("bankAccount")} />
            </FormField>
            <FormField id="er-ifsc" label="IFSC" error={fe.ifscCode}>
              <Input id="er-ifsc" value={f.ifscCode} maxLength={11} onChange={(ev) => set("ifscCode")(ev.target.value.toUpperCase())} />
            </FormField>
            <FormField id="er-esic" label="ESIC number" error={fe.esicNumber}>
              <Input id="er-esic" value={f.esicNumber} maxLength={20} onChange={on("esicNumber")} />
            </FormField>
            <FormField id="er-pemail" label="Personal email" error={fe.personalEmail}>
              <Input id="er-pemail" type="email" value={f.personalEmail} onChange={on("personalEmail")} />
            </FormField>
            <FormField id="er-blood" label="Blood group" error={fe.bloodGroup}>
              <Input id="er-blood" value={f.bloodGroup} maxLength={5} onChange={(ev) => set("bloodGroup")(ev.target.value.toUpperCase())} placeholder="B+" />
            </FormField>
            <FormField id="er-caddr" label="Current address" error={fe.currentAddress} className="sm:col-span-3 lg:col-span-1">
              <Textarea id="er-caddr" rows={2} value={f.currentAddress} maxLength={500} onChange={on("currentAddress")} />
            </FormField>
            <FormField id="er-paddr" label="Permanent address" error={fe.permanentAddress} className="sm:col-span-3 lg:col-span-2">
              <Textarea id="er-paddr" rows={2} value={f.permanentAddress} maxLength={500} onChange={on("permanentAddress")} />
            </FormField>
          </div>
        </section>
      ) : null}

      {error && <Banner tone="error">{error}</Banner>}
      <Footer pending={pending} label="Save record" onCancel={() => onOpenChange(false)} />
    </form>
  );
}

// ---------- Confirm probation ----------

export function ConfirmProbationDialog(props: Base) {
  return <Shell open={!!props.employee} onOpenChange={props.onOpenChange}>{props.employee && <ConfirmForm {...props} employee={props.employee} />}</Shell>;
}

function ConfirmForm({ employee: e, onOpenChange, onDone }: Base & { employee: EmployeeDetail }) {
  const [date, setDate] = useState(e.employment.probationEndDate && e.employment.probationEndDate < todayIso() ? e.employment.probationEndDate : todayIso());
  const { pending, error, run } = useSubmit();
  return (
    <form
      className="grid gap-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        void run(async () => {
          onDone(await api.confirmEmployee(e.id, date), `${e.name} confirmed. Make the confirmation letter from Letters.`);
          onOpenChange(false);
        });
      }}
    >
      <DialogHeader>
        <DialogTitle>Confirm {e.name}</DialogTitle>
        <DialogDescription>Probation is over and they become a confirmed employee. To extend probation instead, edit the record and change the end date.</DialogDescription>
      </DialogHeader>
      <FormField id="cf-date" label="Confirmed with effect from">
        <Input id="cf-date" type="date" value={date} onChange={(ev) => ev.target.value && setDate(ev.target.value)} />
      </FormField>
      {error && <Banner tone="error">{error}</Banner>}
      <Footer pending={pending} label="Confirm employment" onCancel={() => onOpenChange(false)} />
    </form>
  );
}

// ---------- Record exit ----------

export function ExitDialog(props: Base) {
  return <Shell open={!!props.employee} onOpenChange={props.onOpenChange}>{props.employee && <ExitForm {...props} employee={props.employee} />}</Shell>;
}

function ExitForm({ employee: e, onOpenChange, onDone }: Base & { employee: EmployeeDetail }) {
  const notice = e.employment.noticePeriodDays ?? e.defaults.noticePeriodDays;
  const [exitType, setExitType] = useState<ExitType>("resigned");
  const [resignationDate, setResignationDate] = useState(todayIso());
  const [lastWorkingDay, setLastWorkingDay] = useState(addDaysIso(todayIso(), notice));
  const [exitReason, setExitReason] = useState("");
  const [startChecklist, setStartChecklist] = useState(true);
  const { pending, error, setError, run } = useSubmit();
  return (
    <form
      className="grid gap-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (lastWorkingDay < resignationDate) return setError("The last working day can’t be before the resignation date");
        void run(async () => {
          const saved = await api.startExit(e.id, { exitType, resignationDate, lastWorkingDay, exitReason: exitReason.trim() || null, startChecklist });
          onDone(saved, `${e.name} is serving notice until ${lastWorkingDay}${startChecklist ? "; the offboarding checklist has started" : ""}`);
          onOpenChange(false);
        });
      }}
    >
      <DialogHeader>
        <DialogTitle>Record exit · {e.name}</DialogTitle>
        <DialogDescription>They stay active while serving notice. On the last day, complete the exit to mark them as left (and switch off their login).</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormField id="ex-type" label="Reason for leaving" className="sm:col-span-2">
          <SelectField id="ex-type" value={exitType} onChange={setExitType} options={EXIT_TYPES} />
        </FormField>
        <FormField id="ex-res" label={exitType === "resigned" ? "Resignation date" : "Notice given on"}>
          <Input
            id="ex-res"
            type="date"
            value={resignationDate}
            onChange={(ev) => {
              if (!ev.target.value) return;
              setResignationDate(ev.target.value);
              setLastWorkingDay(addDaysIso(ev.target.value, notice));
            }}
          />
        </FormField>
        <FormField id="ex-lwd" label="Last working day" hint={`${notice}-day notice period`}>
          <Input id="ex-lwd" type="date" min={resignationDate} value={lastWorkingDay} onChange={(ev) => ev.target.value && setLastWorkingDay(ev.target.value)} />
        </FormField>
        <FormField id="ex-reason" label="Details (private)" className="sm:col-span-2">
          <Textarea id="ex-reason" rows={2} value={exitReason} maxLength={1000} onChange={(ev) => setExitReason(ev.target.value)} placeholder="e.g. higher studies, better offer" />
        </FormField>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <Checkbox checked={startChecklist} onCheckedChange={(v) => setStartChecklist(!!v)} /> Start the offboarding checklist
      </label>
      {error && <Banner tone="error">{error}</Banner>}
      <Footer pending={pending} label="Record exit" onCancel={() => onOpenChange(false)} />
    </form>
  );
}

// ---------- Complete exit ----------

export function CompleteExitDialog(props: Base) {
  return <Shell open={!!props.employee} onOpenChange={props.onOpenChange}>{props.employee && <CompleteForm {...props} employee={props.employee} />}</Shell>;
}

function CompleteForm({ employee: e, onOpenChange, onDone }: Base & { employee: EmployeeDetail }) {
  const canDeactivate = usePermission("members.manage");
  const [rehire, setRehire] = useState<"yes" | "no" | "unset">("unset");
  const [deactivate, setDeactivate] = useState(canDeactivate && e.isActive);
  const { pending, error, run } = useSubmit();
  const openOff = e.checklists.find((c) => c.kind === "offboarding" && !c.completedAt);
  return (
    <form
      className="grid gap-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        void run(async () => {
          const saved = await api.completeExit(e.id, { rehireEligible: rehire === "unset" ? null : rehire === "yes", deactivate });
          onDone(saved, `${e.name} has left${deactivate ? " and can no longer log in" : ""}`);
          onOpenChange(false);
        });
      }}
    >
      <DialogHeader>
        <DialogTitle>Complete exit · {e.name}</DialogTitle>
        <DialogDescription>Marks them as left. Their record, letters and files stay here, so you can still issue relieving and experience letters.</DialogDescription>
      </DialogHeader>
      {(openOff || e.assets.length > 0) && (
        <Banner tone="warning">
          {openOff ? `${openOff.total - openOff.done} offboarding task${openOff.total - openOff.done === 1 ? " is" : "s are"} still open. ` : ""}
          {e.assets.length ? `${e.assets.length} company asset${e.assets.length === 1 ? " is" : "s are"} still with them.` : ""}
        </Banner>
      )}
      <FormField id="ce-rehire" label="Eligible for rehire?">
        <SelectField
          id="ce-rehire"
          value={rehire}
          onChange={setRehire}
          options={[
            { value: "unset", label: "Not decided" },
            { value: "yes", label: "Yes" },
            { value: "no", label: "No" },
          ]}
        />
      </FormField>
      <label className="flex items-start gap-2 text-sm">
        <Checkbox checked={deactivate} disabled={!canDeactivate || !e.isActive} onCheckedChange={(v) => setDeactivate(!!v)} className="mt-0.5" />
        <span>
          Switch off their login now
          {!canDeactivate && <span className="block text-xs text-ink-muted">Needs the “deactivate members” permission; ask an admin to do it in Settings → Members.</span>}
        </span>
      </label>
      {error && <Banner tone="error">{error}</Banner>}
      <Footer pending={pending} label="Complete exit" onCancel={() => onOpenChange(false)} />
    </form>
  );
}

// ---------- Letters ----------

export function LetterDialog({
  employee,
  templates,
  defaults,
  onOpenChange,
  onDone,
}: {
  employee: EmployeeDetail | null;
  templates: TemplateSummary[];
  defaults: Partial<Record<LetterKind, string | null>>;
  onOpenChange: (o: boolean) => void;
  onDone: (msg: string) => void;
}) {
  return (
    <Shell open={!!employee} onOpenChange={onOpenChange}>
      {employee && <LetterForm employee={employee} templates={templates} defaults={defaults} onOpenChange={onOpenChange} onDone={onDone} />}
    </Shell>
  );
}

function LetterForm({
  employee: e,
  templates,
  defaults,
  onOpenChange,
  onDone,
}: {
  employee: EmployeeDetail;
  templates: TemplateSummary[];
  defaults: Partial<Record<LetterKind, string | null>>;
  onOpenChange: (o: boolean) => void;
  onDone: (msg: string) => void;
}) {
  const suggested: LetterKind =
    e.status === "exited" ? "experience" : e.status === "notice_period" ? "relieving" : e.status === "confirmed" ? "confirmation" : e.joiningSoon ? "offer" : "appointment";
  const [kind, setKind] = useState<LetterKind>(suggested);
  const [templateId, setTemplateId] = useState(defaults[suggested] ?? "");
  const [result, setResult] = useState<{ documentId: string; unfilled: string[] } | null>(null);
  const { pending, error, run } = useSubmit();
  const usable = templates.filter((t) => ["offer_letter", "letter", "contract", "other"].includes(t.category));

  if (result) {
    return (
      <div className="grid gap-4">
        <DialogHeader>
          <DialogTitle>Letter ready</DialogTitle>
          <DialogDescription>It’s saved as a draft document filled in with {e.name}’s details. Check it, then download or email it from the editor.</DialogDescription>
        </DialogHeader>
        {result.unfilled.length > 0 && <Banner tone="warning">Still to fill in the editor: {result.unfilled.join(", ")}</Banner>}
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Close
          </Button>
          <Button render={<Link href={`/dashboard/documents/${result.documentId}`} />}>
            <ExternalLink /> Open in editor
          </Button>
        </DialogFooter>
      </div>
    );
  }

  return (
    <form
      className="grid gap-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        void run(async () => {
          const r = await api.generateLetter(e.id, kind, templateId || null);
          setResult(r);
          onDone(`${LETTERS.find((l) => l.value === kind)?.label ?? "Letter"} made for ${e.name}`);
        });
      }}
    >
      <DialogHeader>
        <DialogTitle>Make a letter for {e.name}</DialogTitle>
        <DialogDescription>Filled in from their record (name, designation, dates, manager, CTC if you can see payroll). You can edit it before sending.</DialogDescription>
      </DialogHeader>
      <FormField id="lt-kind" label="Letter">
        <SelectField
          id="lt-kind"
          value={kind}
          onChange={(k) => {
            setKind(k);
            setTemplateId(defaults[k] ?? "");
          }}
          options={[...LETTERS.map((l) => ({ value: l.value, label: `${l.label} · ${l.when}` })), { value: "other" as LetterKind, label: "Other letter" }]}
        />
      </FormField>
      <FormField id="lt-tpl" label="Template" hint="Set the usual template for each letter in People → Settings">
        <SelectField
          id="lt-tpl"
          value={templateId}
          onChange={setTemplateId}
          placeholder="Choose a template"
          options={usable.map((t) => ({ value: t.id, label: t.name }))}
        />
      </FormField>
      {usable.length === 0 && <Banner tone="info">No letter templates yet. Create them in People → Settings → Letters (ready-made designs included).</Banner>}
      {error && <Banner tone="error">{error}</Banner>}
      <Footer pending={pending} label="Make letter" onCancel={() => onOpenChange(false)} disabled={!templateId} />
    </form>
  );
}

// ---------- Upload ----------

export function UploadDialog({ employee, onOpenChange, onDone }: { employee: EmployeeDetail | null; onOpenChange: (o: boolean) => void; onDone: (msg: string) => void }) {
  return <Shell open={!!employee} onOpenChange={onOpenChange}>{employee && <UploadForm employee={employee} onOpenChange={onOpenChange} onDone={onDone} />}</Shell>;
}

const ACCEPT = ".pdf,.jpg,.jpeg,.png,.webp,.doc,.docx";
const MAX = 10 * 1024 * 1024;

function UploadForm({ employee: e, onOpenChange, onDone }: { employee: EmployeeDetail; onOpenChange: (o: boolean) => void; onDone: (msg: string) => void }) {
  const [files, setFiles] = useState<File[]>([]);
  const [category, setCategory] = useState<FileCategory>("id_proof");
  const [note, setNote] = useState("");
  const [progress, setProgress] = useState<string | null>(null);
  const { pending, error, setError, run } = useSubmit();

  const pick = (list: FileList | null) => {
    const chosen = [...(list ?? [])];
    const big = chosen.find((f) => f.size > MAX);
    if (big) return setError(`${big.name} is over 10 MB`);
    setError(null);
    setFiles(chosen);
  };

  return (
    <form
      className="grid gap-4"
      onSubmit={(ev) => {
        ev.preventDefault();
        if (!files.length) return setError("Choose a file");
        void run(async () => {
          for (const [i, file] of files.entries()) {
            setProgress(`Uploading ${i + 1} of ${files.length}…`);
            await api.uploadEmployeeFile(e.id, file, category, note.trim() || undefined);
          }
          onDone(`${files.length} file${files.length === 1 ? "" : "s"} added to ${e.name}’s record`);
          onOpenChange(false);
        });
      }}
    >
      <DialogHeader>
        <DialogTitle>Add files · {e.name}</DialogTitle>
        <DialogDescription>PDF, JPG, PNG or Word, up to 10 MB each. Only people with HR access can see them.</DialogDescription>
      </DialogHeader>
      <label className="grid cursor-pointer place-items-center gap-2 rounded-xl border border-dashed border-border p-6 text-center hover:bg-surface/60">
        <FileUp className="size-6 text-ink-muted" aria-hidden />
        <span className="text-sm">{files.length ? files.map((f) => `${f.name} (${fileSize(f.size)})`).join(", ") : "Choose files"}</span>
        <input type="file" multiple accept={ACCEPT} className="sr-only" onChange={(ev) => pick(ev.target.files)} />
      </label>
      <FormField id="up-cat" label="What is it?">
        <SelectField id="up-cat" value={category} onChange={setCategory} options={FILE_CATEGORIES} />
      </FormField>
      <FormField id="up-note" label="Note (optional)">
        <Input id="up-note" value={note} maxLength={300} onChange={(ev) => setNote(ev.target.value)} placeholder="e.g. verified original on 2 Jan" />
      </FormField>
      {pending && progress && <p className="text-sm text-ink-muted">{progress}</p>}
      {error && <Banner tone="error">{error}</Banner>}
      <Footer pending={pending} label="Upload" onCancel={() => onOpenChange(false)} disabled={!files.length} />
    </form>
  );
}
