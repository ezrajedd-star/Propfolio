import { timingSafeEqual } from "node:crypto";

import { env } from "@/server/env";
import { receiveInbound } from "./service";

export function inboundTokenOk(given: string | null): boolean {
  const expected = env().INBOUND_WEBHOOK_TOKEN;
  if (!expected || !given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Brevo's inbound-email webhook. 401 without the secret token; 200 otherwise (no retries). */
export async function handleInboundWebhook(
  token: string | null,
  raw: string,
  now = new Date(),
): Promise<{ status: 200 | 400 | 401; added?: number }> {
  if (!inboundTokenOk(token)) return { status: 401 };
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return { status: 400 };
  }
  return { status: 200, added: await receiveInbound(body, now) };
}
