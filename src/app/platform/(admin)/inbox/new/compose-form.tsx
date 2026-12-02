"use client";

import { Loader2, Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/form/form-alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { inboxComposeAction } from "../../../actions";

export function ComposeForm({
  to: initialTo,
  leadId,
  senders,
}: {
  to: string;
  leadId: string;
  senders: { value: string; label: string }[];
}) {
  const [v, setV] = useState({
    to: initialTo,
    subject: "",
    body: "",
    from: senders[0]?.value ?? "",
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const router = useRouter();
  const field = (k: keyof typeof v) => ({
    value: v[k],
    onChange: (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value }),
    "aria-invalid": errors[k] ? true : undefined,
    "aria-describedby": errors[k] ? `${k}-error` : undefined,
  });
  const err = (k: string) =>
    errors[k] ? (
      <p id={`${k}-error`} className="text-destructive">
        {errors[k]}
      </p>
    ) : null;
  return (
    <form
      noValidate
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await inboxComposeAction({ ...v, ...(leadId ? { leadId } : {}) });
          if (!r.ok) {
            setError(r.message);
            setErrors(r.fieldErrors ?? {});
            return;
          }
          toast.success("Email sent ✓");
          router.push(`/platform/inbox/${r.data.threadId}`);
        });
      }}
    >
      {error ? <FormAlert>{error}</FormAlert> : null}
      <div className="space-y-2">
        <Label htmlFor="from">From</Label>
        <NativeSelect id="from" {...field("from")}>
          {senders.map((s) => (
            <option key={s.value} value={s.value}>
              {s.label}
            </option>
          ))}
        </NativeSelect>
        {err("from")}
      </div>
      <div className="space-y-2">
        <Label htmlFor="to">To</Label>
        <Input id="to" type="email" autoComplete="off" {...field("to")} />
        {err("to")}
      </div>
      <div className="space-y-2">
        <Label htmlFor="subject">Subject</Label>
        <Input id="subject" {...field("subject")} />
        {err("subject")}
      </div>
      <div className="space-y-2">
        <Label htmlFor="body">Message</Label>
        <Textarea id="body" rows={10} {...field("body")} />
        {err("body")}
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
        Send email
      </Button>
    </form>
  );
}
