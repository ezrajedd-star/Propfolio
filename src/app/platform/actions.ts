"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";

import { formatTime } from "@/domain/time/manila";
import { runAction, type ActionResult } from "@/server/actions";
import {
  changePlan,
  extendTrial,
  recordManualPayment,
  setAccountSuspended,
} from "@/server/platform/accounts";
import { completePlatformSetup, platformSignIn, platformSignOut } from "@/server/platform/auth";
import type { PlatformActor } from "@/server/platform/auth";
import {
  clearPlatformCookie,
  getPlatformAdmin,
  setPlatformCookie,
} from "@/server/platform/current";
import { waitText } from "@/server/rate-limit";
import { requestMeta } from "@/server/request-meta";
import { platformReopenAccount } from "@/server/accounts/closing";
import { setDemoRequestHandled } from "@/server/demo/service";
import { setWebsiteLeadHandled } from "@/server/website-leads/service";
import { resolveIncident, sendTestAlert } from "@/server/monitoring/incidents";
import { requestRestart } from "@/server/monitoring/outage";
import { setSessionCookie } from "@/server/auth/current";
import { startSupportSession } from "@/server/support-access/service";
import { replyToTicket, setTicketResolved } from "@/server/tickets/service";
import {
  addLeadActivity,
  createLead,
  deleteLeadForPrivacy,
  importLeads,
  moveLeadStage,
  saveDiscoveryNotes,
  updateLead,
} from "@/server/pipeline/service";
import { readLeadSheet } from "@/server/pipeline/import-file";
import { saveArticle, setArticleStatus } from "@/server/help/service";
import { setAgentEnabled, setAutonomy } from "@/server/agents/state";
import { approve as approveItem, reject as rejectItem } from "@/server/agents/approvals";
import { ValidationError } from "@/server/errors";
import {
  correctBillingDetails,
  findPendingSignUp,
  resendSignUpCodeForCustomer,
  resetTwoStepForCustomer,
  unlockUserForCustomer,
} from "@/server/platform/support-tools";
import {
  addStaff,
  changeStaffRole,
  resetStaffSignIn,
  setStaffActive,
} from "@/server/platform/staff";

/** Platform actions need a platform session; without one, back to the platform sign-in. */
async function asPlatformAdmin<T>(
  fn: (admin: PlatformActor) => Promise<T>,
): Promise<ActionResult<T>> {
  const admin = await getPlatformAdmin();
  if (!admin) redirect("/platform/login?reason=signed-out");
  return runAction(() => fn(admin));
}

export async function platformSignInAction(input: unknown): Promise<ActionResult> {
  const result = await runAction(async () => platformSignIn(input, await requestMeta()));
  if (!result.ok) return result;
  const r = result.data;
  if (!r.ok) {
    return {
      ok: false,
      message:
        r.reason === "locked"
          ? `Sign-in is locked for 15 minutes after too many attempts. Try again after ${formatTime(r.lockedUntil)}.`
          : r.reason === "rate_limited"
            ? `Too many sign-in attempts. Please wait ${waitText(r.retryAfterSeconds)} and try again.`
            : "That didn't work. Check your email, password and the code your app shows right now.",
    };
  }
  await setPlatformCookie(r.token, r.expiresAt);
  redirect("/platform");
}

export async function completePlatformSetupAction(input: unknown): Promise<ActionResult> {
  const result = await runAction(async () => completePlatformSetup(input, await requestMeta()));
  if (!result.ok) return result;
  redirect("/platform/login?reason=setup-done");
}

export async function platformSignOutAction(): Promise<void> {
  const admin = await getPlatformAdmin();
  if (admin) await platformSignOut(admin, await requestMeta());
  await clearPlatformCookie();
  redirect("/platform/login?reason=signed-out");
}

export async function extendTrialAction(accountId: string, input: unknown) {
  const result = await asPlatformAdmin(async (admin) =>
    extendTrial(admin, accountId, input, await requestMeta()),
  );
  revalidatePath(`/platform/accounts/${accountId}`);
  return result;
}

export async function recordManualPaymentAction(accountId: string, input: unknown) {
  const result = await asPlatformAdmin(async (admin) => {
    await recordManualPayment(admin, accountId, input, await requestMeta());
    return null;
  });
  revalidatePath(`/platform/accounts/${accountId}`);
  return result;
}

export async function setAccountSuspendedAction(
  accountId: string,
  suspended: boolean,
  input: unknown,
) {
  const result = await asPlatformAdmin(async (admin) =>
    setAccountSuspended(admin, accountId, suspended, input, await requestMeta()),
  );
  revalidatePath(`/platform/accounts/${accountId}`);
  return result;
}

export async function changePlanAction(accountId: string, input: unknown) {
  const result = await asPlatformAdmin(async (admin) => {
    await changePlan(admin, accountId, input, await requestMeta());
    return null;
  });
  revalidatePath(`/platform/accounts/${accountId}`);
  return result;
}

export async function setDemoRequestHandledAction(id: string, handled: boolean) {
  const r = await asPlatformAdmin(async (admin) =>
    setDemoRequestHandled(admin, id, handled, await requestMeta()),
  );
  if (r.ok) revalidatePath("/platform/demo-requests");
  return r;
}

export async function setWebsiteLeadHandledAction(id: string, handled: boolean) {
  const r = await asPlatformAdmin(async (admin) =>
    setWebsiteLeadHandled(admin, id, handled, await requestMeta()),
  );
  if (r.ok) revalidatePath("/platform/website-leads");
  return r;
}

export async function reopenAccountAction(accountId: string) {
  const r = await asPlatformAdmin(async (admin) =>
    platformReopenAccount(admin, accountId, await requestMeta()),
  );
  revalidatePath(`/platform/accounts/${accountId}`);
  return r;
}

export async function addStaffAction(input: unknown) {
  const r = await asPlatformAdmin(async (admin) => addStaff(admin, input, await requestMeta()));
  revalidatePath("/platform/staff");
  return r;
}

export async function changeStaffRoleAction(id: string, input: unknown) {
  const r = await asPlatformAdmin(async (admin) =>
    changeStaffRole(admin, id, input, await requestMeta()),
  );
  revalidatePath("/platform/staff");
  return r;
}

export async function setStaffActiveAction(id: string, active: boolean) {
  const r = await asPlatformAdmin(async (admin) =>
    setStaffActive(admin, id, active, await requestMeta()),
  );
  revalidatePath("/platform/staff");
  return r;
}

export async function resetStaffSignInAction(id: string) {
  const r = await asPlatformAdmin(async (admin) =>
    resetStaffSignIn(admin, id, await requestMeta()),
  );
  revalidatePath("/platform/staff");
  return r;
}

export async function resolveIncidentAction(id: string, input: { note: string }) {
  const r = await asPlatformAdmin(async (admin) => {
    await resolveIncident(admin, id, String(input?.note ?? ""), await requestMeta());
    return null;
  });
  revalidatePath("/platform/health");
  return r;
}

export async function requestRestartAction(kind: string, input: { reason: string }) {
  const r = await asPlatformAdmin(async (admin) => {
    await requestRestart(
      admin,
      kind as "RESTART_WEB" | "RESTART_WORKER",
      String(input?.reason ?? ""),
      await requestMeta(),
    );
    return null;
  });
  revalidatePath("/platform/health");
  return r;
}

export async function sendTestAlertAction() {
  return asPlatformAdmin(async (admin) => sendTestAlert(admin, await requestMeta()));
}

// ─── Support tools (Platform Support and Owner) ──────────────────────────────────────────

export async function openSupportModeAction(accountId: string) {
  const r = await asPlatformAdmin(async (admin) =>
    startSupportSession(admin, accountId, await requestMeta()),
  );
  if (!r.ok) return r;
  await setSessionCookie(r.data.token, r.data.expiresAt);
  redirect("/");
}

export async function unlockUserAction(accountId: string, userId: string, input: unknown) {
  const r = await asPlatformAdmin(async (admin) => {
    await unlockUserForCustomer(admin, accountId, userId, input, await requestMeta());
    return null;
  });
  revalidatePath(`/platform/accounts/${accountId}`);
  return r;
}

export async function resetTwoStepAction(accountId: string, userId: string, input: unknown) {
  const r = await asPlatformAdmin(async (admin) => {
    await resetTwoStepForCustomer(admin, accountId, userId, input, await requestMeta());
    return null;
  });
  revalidatePath(`/platform/accounts/${accountId}`);
  return r;
}

export async function correctBillingDetailsAction(accountId: string, input: unknown) {
  const r = await asPlatformAdmin(async (admin) => {
    await correctBillingDetails(admin, accountId, input, await requestMeta());
    return null;
  });
  revalidatePath(`/platform/accounts/${accountId}`);
  return r;
}

export async function findPendingSignUpAction(input: unknown) {
  return asPlatformAdmin(async (admin) => findPendingSignUp(admin, input));
}

export async function resendSignUpCodeAction(pendingId: string, input: unknown) {
  return asPlatformAdmin(async (admin) => {
    await resendSignUpCodeForCustomer(admin, pendingId, input, await requestMeta());
    return null;
  });
}

// ─── Tickets ─────────────────────────────────────────────────────────────────────────────

export async function staffReplyAction(id: string, input: unknown) {
  const r = await asPlatformAdmin(async (admin) =>
    replyToTicket(admin, id, input, await requestMeta()),
  );
  revalidatePath(`/platform/tickets/${id}`);
  return r;
}

export async function setTicketResolvedAction(id: string, resolved: boolean) {
  const r = await asPlatformAdmin(async (admin) => {
    await setTicketResolved(admin, id, resolved, await requestMeta());
    return null;
  });
  revalidatePath(`/platform/tickets/${id}`);
  return r;
}

// ─── Pipeline ────────────────────────────────────────────────────────────────────────────

export async function createLeadAction(input: unknown) {
  const r = await asPlatformAdmin(async (admin) => {
    const lead = await createLead(admin, input, await requestMeta());
    return lead.id;
  });
  if (r.ok) redirect(`/platform/pipeline/${r.data}`);
  return r;
}

export async function updateLeadAction(id: string, input: unknown) {
  const r = await asPlatformAdmin(async (admin) => {
    await updateLead(admin, id, input, await requestMeta());
    return null;
  });
  revalidatePath(`/platform/pipeline/${id}`);
  return r;
}

export async function moveLeadStageAction(id: string, input: unknown) {
  const r = await asPlatformAdmin(async (admin) => {
    await moveLeadStage(admin, id, input, await requestMeta());
    return null;
  });
  revalidatePath(`/platform/pipeline/${id}`);
  return r;
}

export async function addLeadActivityAction(id: string, input: unknown) {
  const r = await asPlatformAdmin(async (admin) => {
    await addLeadActivity(admin, id, input, await requestMeta());
    return null;
  });
  revalidatePath(`/platform/pipeline/${id}`);
  return r;
}

export async function saveDiscoveryAction(id: string, input: unknown) {
  const r = await asPlatformAdmin(async (admin) => {
    await saveDiscoveryNotes(admin, id, input, await requestMeta());
    return null;
  });
  revalidatePath(`/platform/pipeline/${id}`);
  return r;
}

export async function deleteLeadAction(id: string, input: unknown) {
  const r = await asPlatformAdmin(async (admin) => {
    await deleteLeadForPrivacy(admin, id, input, await requestMeta());
    return null;
  });
  if (r.ok) redirect("/platform/pipeline?deleted=1");
  return r;
}

export async function importLeadsAction(form: FormData) {
  return asPlatformAdmin(async (admin) => {
    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) {
      throw new ValidationError("Choose a spreadsheet to import.");
    }
    const rows = await readLeadSheet(new Uint8Array(await file.arrayBuffer()), file.name);
    return importLeads(admin, rows, await requestMeta());
  });
}

// ─── Agents and approvals ────────────────────────────────────────────────────────────────

export async function setAgentEnabledAction(key: string, enabled: boolean) {
  const r = await asPlatformAdmin(async (admin) => {
    await setAgentEnabled(admin, key, enabled, await requestMeta());
    return null;
  });
  revalidatePath("/platform/agents");
  return r;
}

export async function setAutonomyAction(key: string, type: string, level: string) {
  const r = await asPlatformAdmin(async (admin) => {
    await setAutonomy(admin, key, type, level, await requestMeta());
    return null;
  });
  revalidatePath("/platform/agents");
  return r;
}

export async function approveAction(id: string, input: { editedText?: string; note?: string }) {
  const r = await asPlatformAdmin(async (admin) =>
    approveItem(admin, id, input, await requestMeta()),
  );
  revalidatePath("/platform/approvals");
  return r;
}

export async function rejectAction(id: string, input: { reason: string }) {
  const r = await asPlatformAdmin(async (admin) => {
    await rejectItem(admin, id, String(input?.reason ?? ""), await requestMeta());
    return null;
  });
  revalidatePath("/platform/approvals");
  return r;
}

// ─── Help centre ─────────────────────────────────────────────────────────────────────────

export async function saveArticleAction(id: string | null, input: unknown) {
  const r = await asPlatformAdmin(async (admin) => {
    const a = await saveArticle(admin, id, input, await requestMeta());
    return a.id;
  });
  if (r.ok && !id) redirect(`/platform/help/${r.data}`);
  revalidatePath("/platform/help");
  return r;
}

export async function setArticleStatusAction(
  id: string,
  status: "DRAFT" | "PUBLISHED" | "ARCHIVED",
) {
  const r = await asPlatformAdmin(async (admin) => {
    await setArticleStatus(admin, id, status, await requestMeta());
    return null;
  });
  revalidatePath(`/platform/help/${id}`);
  return r;
}

// ─── Inbox ───────────────────────────────────────────────────────────────────────────────

export async function inboxReplyAction(threadId: string, input: { body: string }) {
  const r = await asPlatformAdmin(async (admin) => {
    const { replyToThread } = await import("@/server/inbox/service");
    await replyToThread(admin, threadId, input, await requestMeta());
    return null;
  });
  revalidatePath(`/platform/inbox/${threadId}`);
  return r;
}

export async function inboxComposeAction(input: unknown) {
  return asPlatformAdmin(async (admin) => {
    const { composeEmail } = await import("@/server/inbox/service");
    const t = await composeEmail(admin, input, await requestMeta());
    return { threadId: t.id };
  });
}

export async function inboxStatusAction(threadId: string, status: "OPEN" | "DONE" | "SPAM") {
  const r = await asPlatformAdmin(async (admin) => {
    const { setThreadStatus } = await import("@/server/inbox/service");
    await setThreadStatus(admin, threadId, status, await requestMeta());
    return null;
  });
  revalidatePath("/platform/inbox");
  revalidatePath(`/platform/inbox/${threadId}`);
  return r;
}

export async function inboxAddLeadAction(threadId: string) {
  const r = await asPlatformAdmin(async (admin) => {
    const { addSenderAsLead } = await import("@/server/inbox/service");
    const lead = await addSenderAsLead(admin, threadId, await requestMeta());
    return { leadId: lead.id };
  });
  revalidatePath(`/platform/inbox/${threadId}`);
  return r;
}

export async function inboxAttachmentAction(attachmentId: string) {
  return asPlatformAdmin(async (admin) => {
    const { attachmentLink } = await import("@/server/inbox/service");
    return { url: await attachmentLink(admin, attachmentId, await requestMeta()) };
  });
}
