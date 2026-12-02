import { Mail, PenSquare } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { PageHeader } from "@/components/app/page-header";
import { StatusBadge } from "@/components/app/status-badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { INBOX } from "@/config/ops";
import { platformCan } from "@/domain/platform/roles";
import { formatDateTime } from "@/domain/time/manila";
import { listThreads } from "@/server/inbox/service";
import { requirePlatformPage } from "@/server/platform/current";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Inbox" };

const VIEWS = [
  { status: "OPEN", label: "To do" },
  { status: "DONE", label: "Done" },
  { status: "SPAM", label: "Spam" },
] as const;

export default async function InboxPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; q?: string }>;
}) {
  const admin = await requirePlatformPage("inbox.view", { action: "console.inbox_listed" });
  const sp = await searchParams;
  const view = VIEWS.find((v) => v.status === sp.view) ?? VIEWS[0];
  const threads = await listThreads(admin, { status: view.status, q: sp.q });
  const canWrite = platformCan(admin.role, "inbox.manage");
  return (
    <>
      <PageHeader
        title="Inbox"
        description={`Email to any @${INBOX.domain} address. Newest first.`}
        actions={
          canWrite ? (
            <Button asChild>
              <Link href="/platform/inbox/new">
                <PenSquare aria-hidden /> New email
              </Link>
            </Button>
          ) : null
        }
      />
      <nav aria-label="Inbox views" className="mb-4 flex flex-wrap gap-2">
        {VIEWS.map((v) => (
          <Link
            key={v.status}
            href={`/platform/inbox?view=${v.status}`}
            aria-current={v.status === view.status ? "page" : undefined}
            className={cn(
              "inline-flex min-h-10 items-center rounded-full border px-4 font-medium",
              v.status === view.status
                ? "bg-primary text-primary-foreground border-primary"
                : "bg-card",
            )}
          >
            {v.label}
          </Link>
        ))}
      </nav>
      <form className="mb-6 flex flex-wrap gap-3" role="search">
        <input type="hidden" name="view" value={view.status} />
        <label htmlFor="q" className="sr-only">
          Search emails
        </label>
        <Input
          id="q"
          name="q"
          type="search"
          defaultValue={sp.q ?? ""}
          placeholder="Name, email or subject"
          className="max-w-sm"
        />
        <Button type="submit" variant="outline">
          Search
        </Button>
      </form>
      {threads.length === 0 ? (
        <Card className="text-muted-foreground flex items-center gap-3 p-6">
          <Mail aria-hidden /> Nothing here.
        </Card>
      ) : (
        <ul className="bg-card divide-y rounded-xl border">
          {threads.map((t) => (
            <li key={t.id}>
              <Link
                href={`/platform/inbox/${t.id}`}
                className="hover:bg-muted/50 flex flex-col gap-1 p-4 sm:flex-row sm:items-start sm:justify-between"
              >
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    {t.unread ? <StatusBadge tone="default" label="New" /> : null}
                    <span className={cn("truncate", t.unread && "font-semibold")}>
                      {t.contactName ? `${t.contactName} · ` : ""}
                      {t.contactEmail}
                    </span>
                  </span>
                  <span
                    className={cn("block truncate", t.unread ? "font-semibold" : "font-medium")}
                  >
                    {t.subject}
                  </span>
                  <span className="text-muted-foreground block truncate">
                    {t.messages[0]?.direction === "OUT" ? "You: " : ""}
                    {t.messages[0]?.text.replace(/\s+/g, " ").slice(0, 140)}
                  </span>
                </span>
                <span className="text-muted-foreground shrink-0 text-right">
                  {formatDateTime(t.lastMessageAt)}
                  <span className="block">to {t.mailbox}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
