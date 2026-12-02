import type { AccountStatus, Plan, Prisma } from "@prisma/client";

import { moneyString } from "@/domain/money/money";
import { fromDbDate, toDbDate, type IsoDate } from "@/domain/time/calendar-date";
import { manilaToday } from "@/domain/time/manila";
import { planAccess } from "@/domain/plans/plans";
import {
  changePlanSchema,
  extendTrialSchema,
  manualPaymentSchema,
  suspendAccountSchema,
} from "@/schemas/platform";
import { writeAudit } from "@/server/audit";
import { asSystem, db, type Tx } from "@/server/db";
import { NotFoundError, ValidationError } from "@/server/errors";
import { isUuid } from "@/server/db-errors";
import type { RequestMeta } from "@/server/request-meta";
import { parseInput } from "@/server/validation";
import { planFacts } from "@/server/plans/access";
import type { PlatformActor } from "./auth";
import { assertPlatformCan, writeStaffLog } from "./staff-log";
import { pipelineEvent } from "@/server/pipeline/service";

/**
 * The platform admin's view of customer accounts: account-level facts only (plan, trial,
 * payments, status, how many people and units). Never tenants, leases, payments from tenants or
 * documents: those are the customers' own records.
 */

export interface AccountSummary {
  id: string;
  name: string;
  plan: Plan;
  status: AccountStatus;
  /** The trial's last day (Manila), while it lasts or after it ended. */
  trialEndsOn: IsoDate | null;
  trialDaysLeft: number | null;
  paidUntil: IsoDate | null;
  createdAt: Date;
  activeUsers: number;
  units: number;
  /** The plan in force now (after trials and paid periods), and whether it is over its limit. */
  effectivePlan: Plan;
  onTrial: boolean;
  lapsed: boolean;
  readOnly: boolean;
  /** People the plan includes; active people beyond it (the newest) can't sign in. */
  userLimit: number;
}

/** The Manila day a trial end moment falls on, and the moment for "end of that day". */
function trialEndDay(trialEndsAt: Date | null): IsoDate | null {
  return trialEndsAt ? manilaToday(new Date(trialEndsAt.getTime() - 1)) : null;
}
function endOfManilaDay(date: IsoDate): Date {
  return new Date(`${date}T23:59:59.999+08:00`);
}

function daysLeft(trialEndsAt: Date | null, now: Date): number | null {
  if (!trialEndsAt) return null;
  return Math.max(0, Math.ceil((trialEndsAt.getTime() - now.getTime()) / 86_400_000));
}

async function counts(accountIds: string[]) {
  const [members, units] = await Promise.all([
    db.membership.groupBy({
      by: ["accountId"],
      where: { accountId: { in: accountIds }, isActive: true },
      _count: { _all: true },
    }),
    db.unit.groupBy({
      by: ["accountId"],
      where: { accountId: { in: accountIds }, archivedAt: null },
      _count: { _all: true },
    }),
  ]);
  const map = (rows: { accountId: string; _count: { _all: number } }[]) =>
    new Map(rows.map((r) => [r.accountId, r._count._all]));
  return { members: map(members), units: map(units) };
}

type AccountRow = Awaited<ReturnType<typeof db.account.findMany>>[number];

function summary(a: AccountRow, c: Awaited<ReturnType<typeof counts>>, now: Date): AccountSummary {
  const access = planAccess(planFacts(a), c.units.get(a.id) ?? 0, now);
  return {
    effectivePlan: access.plan,
    onTrial: access.trial !== null,
    lapsed: access.lapsed,
    readOnly: access.readOnly,
    userLimit: access.users.limit,
    id: a.id,
    name: a.name,
    plan: a.plan,
    status: a.status,
    trialEndsOn: trialEndDay(a.trialEndsAt),
    trialDaysLeft: daysLeft(a.trialEndsAt, now),
    paidUntil: a.paidUntil ? fromDbDate(a.paidUntil) : null,
    createdAt: a.createdAt,
    activeUsers: c.members.get(a.id) ?? 0,
    units: c.units.get(a.id) ?? 0,
  };
}

export const TRIAL_FILTERS = ["on-trial", "ending-7", "ended", "never"] as const;
export type TrialFilter = (typeof TRIAL_FILTERS)[number];

export interface AccountFilters {
  q?: string;
  plan?: Plan;
  status?: AccountStatus;
  trial?: TrialFilter;
}

function trialWhere(trial: TrialFilter | undefined, now: Date): Prisma.AccountWhereInput {
  switch (trial) {
    case "on-trial":
      return { trialEndsAt: { gt: now } };
    case "ending-7":
      return { trialEndsAt: { gt: now, lte: new Date(now.getTime() + 7 * 86_400_000) } };
    case "ended":
      return { trialEndsAt: { lte: now } };
    case "never":
      return { trialEndsAt: null };
    default:
      return {};
  }
}

export async function listAccounts(
  admin: PlatformActor,
  opts: AccountFilters = {},
  now = new Date(),
): Promise<AccountSummary[]> {
  assertPlatformCan(admin, "accounts.view");
  return asSystem(async () => {
    const q = opts.q?.trim();
    const accounts = await db.account.findMany({
      where: {
        ...(q ? { name: { contains: q, mode: "insensitive" } } : {}),
        ...(opts.plan ? { plan: opts.plan } : {}),
        ...(opts.status ? { status: opts.status } : {}),
        ...trialWhere(opts.trial, now),
      },
      orderBy: { createdAt: "desc" },
      take: 500,
    });
    const c = await counts(accounts.map((a) => a.id));
    return accounts.map((a) => summary(a, c, now));
  });
}

export async function getAccountDetail(admin: PlatformActor, id: string, now = new Date()) {
  assertPlatformCan(admin, "accounts.view");
  return asSystem(async () => {
    if (!isUuid(id)) throw new NotFoundError("We couldn't find that account.");
    const account = await db.account.findUnique({ where: { id } });
    if (!account) throw new NotFoundError("We couldn't find that account.");
    const [c, owner, members, leases, lastSeen, payments, history, address] = await Promise.all([
      counts([id]),
      db.membership.findFirst({
        where: { accountId: id, role: "OWNER" },
        select: { user: { select: { name: true, email: true } } },
      }),
      db.membership.findMany({
        where: { accountId: id },
        orderBy: [{ isActive: "desc" }, { createdAt: "asc" }],
        select: {
          role: true,
          isActive: true,
          user: { select: { id: true, name: true, lastLoginAt: true, lockedUntil: true } },
        },
      }),
      db.lease.count({ where: { accountId: id, archivedAt: null } }),
      db.session.aggregate({
        where: { accountId: id, supportGrantId: null },
        _max: { lastSeenAt: true },
      }),
      db.manualPayment.findMany({ where: { accountId: id }, orderBy: { recordedAt: "desc" } }),
      db.auditLog.findMany({
        where: {
          OR: [{ accountId: id }, { accountId: null, entityType: "Account", entityId: id }],
          metadata: { path: ["platform"], equals: true },
          action: { not: "support.page_viewed" },
        },
        orderBy: { seq: "desc" },
        take: 50,
        select: { seq: true, at: true, actorName: true, action: true, metadata: true },
      }),
      db.setting.findUnique({
        where: { accountId_key: { accountId: id, key: "companyAddress" } },
        select: { value: true },
      }),
    ]);
    return {
      ...summary(account, c, now),
      suspendedAt: account.suspendedAt,
      suspendedReason: account.suspendedReason,
      closedAt: account.closedAt,
      deleteAfter: account.deleteAfter ? fromDbDate(account.deleteAfter) : null,
      dataDeletedAt: account.dataDeletedAt,
      /** The Owner's name and email, to contact the customer. */
      owner: owner?.user ?? null,
      /** People: names and roles only. */
      users: members.map((m) => ({
        id: m.user.id,
        name: m.user.name,
        role: m.role,
        isActive: m.isActive,
        lastSignIn: m.user.lastLoginAt,
        locked: m.user.lockedUntil !== null && m.user.lockedUntil > now,
      })),
      leases,
      lastActive: lastSeen._max.lastSeenAt,
      /** Printed on payment records with the account's name. */
      billingAddress: typeof address?.value === "string" ? address.value : "",
      payments: payments.map((p) => ({
        id: p.id,
        amount: moneyString(p.amount),
        paidUntil: fromDbDate(p.paidUntil),
        reference: p.reference,
        note: p.note,
        recordedAt: p.recordedAt,
      })),
      history: history.map((h) => ({ ...h, seq: h.seq.toString() })),
    };
  });
}

/**
 * Console changes to an account go in the staff log and in the customer's audit log (with
 * `platform: true`), in the same transaction as the change.
 */
export async function auditAccount(
  tx: Tx,
  admin: PlatformActor,
  action: string,
  accountId: string,
  meta: RequestMeta,
  changes: Record<string, unknown>,
  metadata: Record<string, unknown> = {},
) {
  await writeStaffLog(
    {
      actor: admin,
      kind: "CHANGE",
      action,
      entityType: "Account",
      entityId: accountId,
      accountId,
      metadata: { changes, ...metadata },
      meta,
    },
    tx,
  );
  await writeAudit(
    {
      actor: { id: admin.id, name: admin.name, role: null },
      action,
      entityType: "Account",
      entityId: accountId,
      changes,
      metadata: { platform: true, ...metadata },
      meta,
      accountId,
    },
    tx,
  );
}

async function lockAccount(tx: Tx, id: string) {
  if (!isUuid(id)) throw new NotFoundError("We couldn't find that account.");
  const account = await tx.account.findUnique({ where: { id } });
  if (!account) throw new NotFoundError("We couldn't find that account.");
  return account;
}

/** Give an account (more) free Premium days, up to the chosen day. */
export async function extendTrial(
  admin: PlatformActor,
  accountId: string,
  input: unknown,
  meta: RequestMeta,
  now = new Date(),
) {
  assertPlatformCan(admin, "accounts.support");
  const data = parseInput(extendTrialSchema, input);
  if (data.trialEndsOn < manilaToday(now)) {
    throw new ValidationError("Please check the date.", {
      trialEndsOn: "Choose today or a later day.",
    });
  }
  await asSystem(() =>
    db.$transaction(async (tx) => {
      const before = await lockAccount(tx, accountId);
      // A trial is Premium: it would take an Enterprise team's access away.
      if (before.plan === "ENTERPRISE") {
        throw new ValidationError(
          "Enterprise accounts don't have trials. Change the plan instead.",
        );
      }
      const trialEndsAt = endOfManilaDay(data.trialEndsOn);
      await tx.account.update({ where: { id: accountId }, data: { trialEndsAt, plan: "PREMIUM" } });
      await auditAccount(
        tx,
        admin,
        "platform.trial_extended",
        accountId,
        meta,
        {
          trialEndsOn: { before: trialEndDay(before.trialEndsAt), after: data.trialEndsOn },
          ...(before.plan !== "PREMIUM" ? { plan: { before: before.plan, after: "PREMIUM" } } : {}),
        },
        { reason: data.reason },
      );
    }),
  );
  await pipelineEvent("trial_started", accountId, now);
}

/**
 * Record a bank transfer (annual or corporate customers). The account is then paid until the
 * given day, unless it was already paid for longer. Not an official receipt.
 */
export async function recordManualPayment(
  admin: PlatformActor,
  accountId: string,
  input: unknown,
  meta: RequestMeta,
) {
  assertPlatformCan(admin, "billing.manage");
  const data = parseInput(manualPaymentSchema, input);
  const payment = await asSystem(() =>
    db.$transaction(async (tx) => {
      const before = await lockAccount(tx, accountId);
      const previous = before.paidUntil ? fromDbDate(before.paidUntil) : null;
      const paidUntil = previous && previous > data.paidUntil ? previous : data.paidUntil;
      const payment = await tx.manualPayment.create({
        data: {
          accountId,
          amount: data.amount,
          paidUntil: toDbDate(data.paidUntil),
          reference: data.reference,
          note: data.note || null,
          recordedById: admin.id,
        },
      });
      await tx.account.update({
        where: { id: accountId },
        data: { paidUntil: toDbDate(paidUntil) },
      });
      await auditAccount(
        tx,
        admin,
        "platform.manual_payment",
        accountId,
        meta,
        { paidUntil: { before: previous, after: paidUntil } },
        { paymentId: payment.id, amount: data.amount, reference: data.reference },
      );
      return payment;
    }),
  );
  await pipelineEvent("first_payment", accountId);
  return payment;
}

/**
 * Suspend an account (nobody in it can sign in; open sessions end) or reactivate it. Nothing is
 * deleted, and reminder emails stop while it is suspended.
 */
export async function setAccountSuspended(
  admin: PlatformActor,
  accountId: string,
  suspended: boolean,
  input: unknown,
  meta: RequestMeta,
  now = new Date(),
) {
  assertPlatformCan(admin, "billing.manage");
  const reason = suspended ? parseInput(suspendAccountSchema, input).reason : null;
  return asSystem(() =>
    db.$transaction(async (tx) => {
      const before = await lockAccount(tx, accountId);
      const status = suspended ? "SUSPENDED" : "ACTIVE";
      if (before.status === status) return;
      await tx.account.update({
        where: { id: accountId },
        data: { status, suspendedAt: suspended ? now : null, suspendedReason: reason },
      });
      if (suspended) {
        await tx.session.updateMany({
          where: { accountId, revokedAt: null },
          data: { revokedAt: now },
        });
      }
      await auditAccount(
        tx,
        admin,
        suspended ? "platform.account_suspended" : "platform.account_reactivated",
        accountId,
        meta,
        { status: { before: before.status, after: status } },
        reason ? { reason } : {},
      );
    }),
  );
}

/**
 * Put an account on a plan by hand (corporate deals, comps, testing). The chosen plan replaces
 * any trial (running or ended), so it applies straight away. If a paid period (`paidUntil`) was
 * recorded, it still governs: once it has ended the account is on Free until a payment is recorded.
 */
export async function changePlan(
  admin: PlatformActor,
  accountId: string,
  input: unknown,
  meta: RequestMeta,
) {
  assertPlatformCan(admin, "billing.manage");
  const data = parseInput(changePlanSchema, input);
  return asSystem(() =>
    db.$transaction(async (tx) => {
      const before = await lockAccount(tx, accountId);
      const clearTrial = before.trialEndsAt !== null;
      if (before.plan === data.plan && !clearTrial) return;
      await tx.account.update({
        where: { id: accountId },
        data: { plan: data.plan, ...(clearTrial ? { trialEndsAt: null } : {}) },
      });
      await auditAccount(
        tx,
        admin,
        "platform.plan_changed",
        accountId,
        meta,
        {
          plan: { before: before.plan, after: data.plan },
          ...(clearTrial
            ? { trialEndsOn: { before: trialEndDay(before.trialEndsAt), after: null } }
            : {}),
        },
        { reason: data.reason },
      );
    }),
  );
}

export interface FunnelCounts {
  days: number;
  started: number;
  verified: number;
  firstUnit: number;
  firstLease: number;
}

/**
 * The sign-up journey over the last `days` days: how many started, verified their email, added a
 * unit and added a lease. Counts only: no names or emails.
 */
export async function getSignUpFunnel(
  admin: PlatformActor,
  days = 30,
  now = new Date(),
): Promise<FunnelCounts> {
  assertPlatformCan(admin, "console.view");
  const since = new Date(now.getTime() - days * 86_400_000);
  const rows = await asSystem(() =>
    db.funnelEvent.groupBy({
      by: ["step"],
      where: { createdAt: { gte: since } },
      _count: { _all: true },
    }),
  );
  const n = (step: string) => rows.find((r) => r.step === step)?._count._all ?? 0;
  return {
    days,
    started: n("SIGNUP_STARTED"),
    verified: n("EMAIL_VERIFIED"),
    firstUnit: n("FIRST_UNIT"),
    firstLease: n("FIRST_LEASE"),
  };
}
