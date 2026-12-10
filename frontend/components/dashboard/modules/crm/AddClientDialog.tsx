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
import { CLIENT_STATUS } from "@/constants/dashboard/status";
import { useDisclosure } from "@/hooks/useDisclosure";
import { useAppDispatch } from "@/redux/hooks";
import { addClient, type NewClientInput } from "@/redux/slices/crmSlice";
import type { ClientStatus } from "@/types/dashboard";

const OWNERS = ["Olivia Brown", "Mia Turner", "Noah Wilson"];

const EMPTY_FORM: NewClientInput = {
  name: "",
  company: "",
  email: "",
  phone: "",
  industry: "",
  status: "active",
  owner: OWNERS[0],
};

type Errors = Partial<Record<keyof NewClientInput, string>>;

function validate(values: NewClientInput): Errors {
  const errors: Errors = {};
  if (!values.name.trim()) errors.name = "Name is required";
  if (!values.company.trim()) errors.company = "Company is required";
  if (!/^\S+@\S+\.\S+$/.test(values.email)) errors.email = "Enter a valid email";
  return errors;
}

export function AddClientDialog() {
  const dispatch = useAppDispatch();
  const { isOpen, setIsOpen, close } = useDisclosure();
  const [values, setValues] = useState<NewClientInput>(EMPTY_FORM);
  const [errors, setErrors] = useState<Errors>({});

  const update = <K extends keyof NewClientInput>(key: K, value: NewClientInput[K]) =>
    setValues((prev) => ({ ...prev, [key]: value }));

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const nextErrors = validate(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    dispatch(addClient(values));
    setValues(EMPTY_FORM);
    close();
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger render={<Button className="rounded-full" />}>
        <Plus /> Add client
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={handleSubmit} noValidate className="grid gap-5">
          <DialogHeader>
            <DialogTitle>New client</DialogTitle>
            <DialogDescription>Add a client to your CRM. You can edit details later.</DialogDescription>
          </DialogHeader>

          <div className="grid gap-4 sm:grid-cols-2">
            <FormField id="client-name" label="Full name" error={errors.name}>
              <Input id="client-name" value={values.name} onChange={(e) => update("name", e.target.value)} aria-invalid={!!errors.name} />
            </FormField>
            <FormField id="client-company" label="Company" error={errors.company}>
              <Input id="client-company" value={values.company} onChange={(e) => update("company", e.target.value)} aria-invalid={!!errors.company} />
            </FormField>
            <FormField id="client-email" label="Email" error={errors.email}>
              <Input id="client-email" type="email" value={values.email} onChange={(e) => update("email", e.target.value)} aria-invalid={!!errors.email} />
            </FormField>
            <FormField id="client-phone" label="Phone">
              <Input id="client-phone" type="tel" value={values.phone} onChange={(e) => update("phone", e.target.value)} />
            </FormField>
            <FormField id="client-industry" label="Industry">
              <Input id="client-industry" value={values.industry} onChange={(e) => update("industry", e.target.value)} />
            </FormField>
            <FormField id="client-status" label="Status">
              <SelectField<ClientStatus>
                id="client-status"
                value={values.status}
                onChange={(value) => update("status", value)}
                options={(Object.keys(CLIENT_STATUS) as ClientStatus[]).map((status) => ({
                  value: status,
                  label: CLIENT_STATUS[status].label,
                }))}
              />
            </FormField>
            <FormField id="client-owner" label="Account owner" className="sm:col-span-2">
              <SelectField
                id="client-owner"
                value={values.owner}
                onChange={(value) => update("owner", value)}
                options={OWNERS.map((owner) => ({ value: owner, label: owner }))}
              />
            </FormField>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancel
            </Button>
            <Button type="submit">Create client</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
