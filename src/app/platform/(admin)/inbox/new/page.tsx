import type { Metadata } from "next";

import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent } from "@/components/ui/card";
import { INBOX } from "@/config/ops";
import { requirePlatformPage } from "@/server/platform/current";
import { ComposeForm } from "./compose-form";

export const metadata: Metadata = { title: "New email" };

export default async function NewEmailPage({
  searchParams,
}: {
  searchParams: Promise<{ to?: string; leadId?: string }>;
}) {
  await requirePlatformPage("inbox.manage");
  const sp = await searchParams;
  return (
    <>
      <PageHeader
        title="New email"
        description="Goes out from Propfolio's address, through Brevo."
      />
      <Card className="max-w-2xl">
        <CardContent className="pt-6">
          <ComposeForm
            to={sp.to ?? ""}
            leadId={sp.leadId ?? ""}
            senders={INBOX.sendAs.map((s) => ({
              value: s.address,
              label: `${s.name} <${s.address}@${INBOX.domain}>`,
            }))}
          />
        </CardContent>
      </Card>
    </>
  );
}
