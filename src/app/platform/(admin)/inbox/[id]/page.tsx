import { ArrowLeft, Paperclip } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { StatusBadge } from "@/components/app/status-badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { LEAD_STAGE_LABELS } from "@/domain/pipeline/pipeline";
import { platformCan } from "@/domain/platform/roles";
import { formatDateTime } from "@/domain/time/manila";
import { getThread } from "@/server/inbox/service";
import { requirePlatformPage } from "@/server/platform/current";
import { requestMeta } from "@/server/request-meta";
import { cn } from "@/lib/utils";
import { AddLeadButton, AttachmentButton, InboxReplyForm, StatusButtons } from "./inbox-forms";

export const metadata: Metadata = { title: "Email" };

const STATUS_LABEL = { OPEN: "To do", DONE: "Done", SPAM: "Spam" } as const;
const STATUS_TONE = { OPEN: "warning", DONE: "success", SPAM: "neutral" } as const;

export default async function InboxThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requirePlatformPage("inbox.view");
  const { id } = await params;
  const { thread, lead, account } = await getThread(admin, id, await requestMeta());
  const canWrite = platformCan(admin.role, "inbox.manage");
  return (
    <>
      <Link
        href="/platform/inbox"
        className="text-primary mb-4 inline-flex min-h-10 items-center gap-2 font-medium underline-offset-4 hover:underline"
      >
        <ArrowLeft className="size-4" aria-hidden /> Inbox
      </Link>
      <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold break-words">{thread.subject}</h1>
          <p className="text-muted-foreground mt-1">
            {thread.contactName ? `${thread.contactName} · ` : ""}
            {thread.contactEmail} · to {thread.mailbox}
          </p>
        </div>
        <StatusBadge tone={STATUS_TONE[thread.status]} label={STATUS_LABEL[thread.status]} />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
        <div className="space-y-4">
          <ol className="space-y-4" aria-label="Messages">
            {thread.messages.map((m) => (
              <li
                key={m.id}
                className={cn(
                  "rounded-xl border p-4",
                  m.direction === "OUT" ? "bg-primary-soft border-primary/20 ml-6" : "bg-card mr-6",
                )}
              >
                <p className="text-muted-foreground mb-2">
                  <span className="text-foreground font-medium">
                    {m.direction === "OUT"
                      ? `${m.sentByName ?? "Propfolio"} (from ${m.fromEmail})`
                      : m.fromName
                        ? `${m.fromName} <${m.fromEmail}>`
                        : m.fromEmail}
                  </span>{" "}
                  · {formatDateTime(m.sentAt)}
                  {m.ccEmails.length ? ` · cc ${m.ccEmails.join(", ")}` : ""}
                </p>
                <div className="break-words whitespace-pre-wrap">{m.text || "(no text)"}</div>
                {m.attachments.length ? (
                  <ul className="mt-3 space-y-2">
                    {m.attachments.map((a) => (
                      <li key={a.id} className="flex flex-wrap items-center gap-2">
                        <Paperclip className="text-muted-foreground size-4" aria-hidden />
                        {a.storageKey ? (
                          <AttachmentButton id={a.id} name={a.fileName} />
                        ) : (
                          <span>
                            {a.fileName}{" "}
                            <span className="text-muted-foreground">({a.notKept})</span>
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </li>
            ))}
          </ol>
          {canWrite ? (
            <Card>
              <CardHeader>
                <CardTitle>Reply</CardTitle>
              </CardHeader>
              <CardContent>
                <InboxReplyForm
                  threadId={thread.id}
                  from={thread.mailbox}
                  to={thread.contactEmail}
                />
              </CardContent>
            </Card>
          ) : null}
        </div>
        <aside className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Who this is</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {lead ? (
                <p>
                  Lead:{" "}
                  <Link
                    href={`/platform/pipeline/${lead.id}`}
                    className="text-primary font-medium underline-offset-4 hover:underline"
                  >
                    {lead.name}
                  </Link>{" "}
                  <span className="text-muted-foreground">({LEAD_STAGE_LABELS[lead.stage]})</span>
                </p>
              ) : canWrite && platformCan(admin.role, "pipeline.manage") ? (
                <AddLeadButton threadId={thread.id} />
              ) : (
                <p className="text-muted-foreground">Not in the pipeline.</p>
              )}
              {account ? (
                <p>
                  Customer:{" "}
                  <Link
                    href={`/platform/accounts/${account.id}`}
                    className="text-primary font-medium underline-offset-4 hover:underline"
                  >
                    {account.name}
                  </Link>
                </p>
              ) : (
                <p className="text-muted-foreground">Not a customer yet.</p>
              )}
            </CardContent>
          </Card>
          {canWrite ? <StatusButtons threadId={thread.id} status={thread.status} /> : null}
        </aside>
      </div>
    </>
  );
}
