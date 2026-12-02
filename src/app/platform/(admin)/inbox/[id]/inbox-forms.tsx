"use client";

import {
  CheckCircle2,
  Download,
  Loader2,
  RotateCcw,
  Send,
  ShieldAlert,
  UserPlus,
} from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { toast } from "sonner";

import { FormAlert } from "@/components/form/form-alert";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  inboxAddLeadAction,
  inboxAttachmentAction,
  inboxReplyAction,
  inboxStatusAction,
} from "../../../actions";

export function InboxReplyForm({
  threadId,
  from,
  to,
}: {
  threadId: string;
  from: string;
  to: string;
}) {
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        start(async () => {
          const r = await inboxReplyAction(threadId, { body });
          if (!r.ok) return setError(r.fieldErrors?.body ?? r.message);
          setBody("");
          setError(null);
          toast.success("Reply sent ✓");
        });
      }}
    >
      {error ? <FormAlert>{error}</FormAlert> : null}
      <p className="text-muted-foreground">
        From {from} to {to}. Their last email is quoted below your reply.
      </p>
      <div className="space-y-2">
        <Label htmlFor="inboxBody">Your reply</Label>
        <Textarea id="inboxBody" rows={7} value={body} onChange={(e) => setBody(e.target.value)} />
      </div>
      <Button type="submit" disabled={pending}>
        {pending ? <Loader2 className="animate-spin" aria-hidden /> : <Send aria-hidden />}
        Send reply
      </Button>
    </form>
  );
}

export function StatusButtons({
  threadId,
  status,
}: {
  threadId: string;
  status: "OPEN" | "DONE" | "SPAM";
}) {
  const [pending, start] = useTransition();
  const router = useRouter();
  const set = (s: "OPEN" | "DONE" | "SPAM", done: string) =>
    start(async () => {
      const r = await inboxStatusAction(threadId, s);
      if (!r.ok) return void toast.error(r.message);
      toast.success(done);
      if (s !== "OPEN") router.push("/platform/inbox");
    });
  return (
    <div className="flex flex-col gap-2">
      {status !== "DONE" ? (
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => set("DONE", "Marked done ✓")}
        >
          <CheckCircle2 aria-hidden /> Mark done
        </Button>
      ) : null}
      {status !== "OPEN" ? (
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => set("OPEN", "Back in To do ✓")}
        >
          <RotateCcw aria-hidden /> Back to To do
        </Button>
      ) : null}
      {status !== "SPAM" ? (
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          onClick={() => set("SPAM", "Moved to Spam ✓ (you can move it back)")}
        >
          <ShieldAlert aria-hidden /> It&apos;s spam
        </Button>
      ) : null}
    </div>
  );
}

export function AddLeadButton({ threadId }: { threadId: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await inboxAddLeadAction(threadId);
          if (r.ok) toast.success("Added to the pipeline ✓");
          else toast.error(r.message);
        })
      }
    >
      {pending ? <Loader2 className="animate-spin" aria-hidden /> : <UserPlus aria-hidden />}
      Add to the pipeline
    </Button>
  );
}

export function AttachmentButton({ id, name }: { id: string; name: string }) {
  const [pending, start] = useTransition();
  return (
    <Button
      type="button"
      variant="link"
      className="h-auto min-h-10 px-0"
      disabled={pending}
      onClick={() =>
        start(async () => {
          const r = await inboxAttachmentAction(id);
          if (r.ok) window.location.assign(r.data.url);
          else toast.error(r.message);
        })
      }
    >
      <Download aria-hidden /> {name}
    </Button>
  );
}
