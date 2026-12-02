import type { NextRequest } from "next/server";

import { handleInboundWebhook } from "@/server/inbox/webhook";
import { reportError } from "@/server/monitoring/report-error";

export const dynamic = "force-dynamic";
// Fetching attachments from Brevo can take a little while.
export const maxDuration = 60;

/**
 * Email sent to any @propfolioph.com address, from Brevo's inbound parsing. The secret token in
 * the link (`?token=`, INBOUND_WEBHOOK_TOKEN) proves it is Brevo.
 */
export async function POST(req: NextRequest) {
  const raw = await req.text();
  if (raw.length > 5 * 1024 * 1024) return new Response(null, { status: 413 });
  try {
    const r = await handleInboundWebhook(req.nextUrl.searchParams.get("token"), raw);
    if (r.status !== 200) return new Response(null, { status: r.status });
    return Response.json({ received: true });
  } catch (err) {
    reportError(err, "inbound-email");
    return new Response(null, { status: 500 });
  }
}
