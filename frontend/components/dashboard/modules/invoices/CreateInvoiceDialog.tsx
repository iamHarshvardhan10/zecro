"use client";

import { Plus } from "lucide-react";
import { useState, type FormEvent } from "react";

import { FormField } from "@/components/dashboard/common/FormField";
import { SelectField } from "@/components/dashboard/common/SelectField";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useDisclosure } from "@/hooks/useDisclosure";
import { useAppDispatch, useAppSelector } from "@/redux/hooks";
import { selectClients } from "@/redux/slices/crmSlice";
import { createInvoice } from "@/redux/slices/financeSlice";

type FormValues = { client: string; amount: string; dueDate: string };
type Errors = Partial<Record<keyof FormValues, string>>;

export function CreateInvoiceDialog() {
  const dispatch = useAppDispatch();
  const clients = useAppSelector(selectClients);
  const { isOpen, setIsOpen, close } = useDisclosure();

  const emptyForm: FormValues = { client: clients[0]?.company ?? "", amount: "", dueDate: "" };
  const [values, setValues] = useState<FormValues>(emptyForm);
  const [errors, setErrors] = useState<Errors>({});

  const update = (key: keyof FormValues, value: string) =>
    setValues((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const amount = Number(values.amount);
    const nextErrors: Errors = {};
    if (!values.client) nextErrors.client = "Choose a client";
    if (!Number.isFinite(amount) || amount <= 0) nextErrors.amount = "Enter an amount above 0";
    if (!values.dueDate) nextErrors.dueDate = "Pick a due date";
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    dispatch(createInvoice({ client: values.client, amount, dueDate: values.dueDate }));
    setValues(emptyForm);
    close();
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger render={<Button className="rounded-full" />}>
        <Plus /> New invoice
      </DialogTrigger>
      <DialogContent>
        <form onSubmit={handleSubmit} noValidate className="grid gap-5">
          <DialogHeader>
            <DialogTitle>New invoice</DialogTitle>
            <DialogDescription>The invoice is saved as a draft until you send it.</DialogDescription>
          </DialogHeader>

          <div className="grid gap-4">
            <FormField id="invoice-client" label="Client" error={errors.client}>
              <SelectField
                id="invoice-client"
                value={values.client}
                onChange={(value) => update("client", value)}
                options={clients.map((client) => ({ value: client.company, label: client.company }))}
              />
            </FormField>
            <div className="grid gap-4 sm:grid-cols-2">
              <FormField id="invoice-amount" label="Amount (USD)" error={errors.amount}>
                <Input id="invoice-amount" type="number" min={0} step="0.01" inputMode="decimal" value={values.amount} onChange={(e) => update("amount", e.target.value)} aria-invalid={!!errors.amount} />
              </FormField>
              <FormField id="invoice-due" label="Due date" error={errors.dueDate}>
                <Input id="invoice-due" type="date" value={values.dueDate} onChange={(e) => update("dueDate", e.target.value)} aria-invalid={!!errors.dueDate} />
              </FormField>
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">Save draft</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
