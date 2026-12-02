import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { BackLink } from "@/components/app/back-link";
import { DetailList } from "@/components/app/detail-list";
import { PageHeader } from "@/components/app/page-header";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatPeso } from "@/domain/money/money";
import { formatDate, formatDateTime, formatIsoDate } from "@/domain/time/manila";
import { ROLE_LABELS } from "@/domain/auth/roles";
import { platformCan } from "@/domain/platform/roles";
import { isUuid } from "@/server/db-errors";
import { NotFoundError } from "@/server/errors";
import { getAccountDetail } from "@/server/platform/accounts";
import { requirePlatformPage } from "@/server/platform/current";
import { supportAccessForConsole } from "@/server/support-access/service";
import {
  BillingDetailsForm,
  OpenSupportModeButton,
  ResetTwoStepButton,
  UnlockUserButton,
} from "./support-forms";
import { AccountStatusBadge, PLAN_LABELS, planLabel } from "../../account-badges";
import {
  ChangePlanForm,
  ExtendTrialForm,
  ManualPaymentForm,
  ReopenButton,
  SuspendButton,
} from "./account-forms";

export const metadata: Metadata = { title: "Account" };

const ACTION_LABELS: Record<string, string> = {
  "platform.trial_extended": "Trial extended",
  "platform.manual_payment": "Payment recorded",
  "platform.account_suspended": "Account suspended",
  "platform.account_reactivated": "Account reactivated",
  "account.reopened": "Account reopened",
  "platform.plan_changed": "Plan changed",
  "support.user_unlocked": "Unlocked a person",
  "support.two_step_reset": "Reset a person's two-step sign-in",
  "support.billing_details_corrected": "Billing details corrected",
  "support.session_started": "Opened the app in support mode",
};

export default async function PlatformAccountPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const admin = await requirePlatformPage("accounts.view", {
    action: "console.account_viewed",
    entityType: "Account",
    entityId: id,
    accountId: id,
  });
  const canBilling = platformCan(admin.role, "billing.manage");
  const canSupport = platformCan(admin.role, "accounts.support");
  const [account, supportAccess] = await Promise.all([
    getAccountDetail(admin, id).catch((err: unknown) => {
      if (err instanceof NotFoundError) notFound();
      throw err;
    }),
    supportAccessForConsole(admin, id),
  ]);
  const suspended = account.status === "SUSPENDED";

  return (
    <>
      <BackLink href="/platform/accounts">All accounts</BackLink>
      <PageHeader
        title={account.name}
        description={`Joined ${formatDate(account.createdAt)}.`}
        actions={
          !canBilling ? null : account.status === "CLOSED" ? (
            account.dataDeletedAt ? null : (
              <ReopenButton accountId={account.id} name={account.name} />
            )
          ) : (
            <SuspendButton accountId={account.id} suspended={suspended} name={account.name} />
          )
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Account</CardTitle>
          </CardHeader>
          <CardContent>
            <DetailList
              items={[
                { label: "Status", value: <AccountStatusBadge status={account.status} /> },
                ...(suspended
                  ? [
                      {
                        label: "Suspended",
                        value: `${formatDateTime(account.suspendedAt)}: ${account.suspendedReason ?? ""}`,
                      },
                    ]
                  : []),
                ...(account.status === "CLOSED"
                  ? [
                      {
                        label: "Closed",
                        value: account.dataDeletedAt
                          ? `Data deleted on ${formatDateTime(account.dataDeletedAt)}`
                          : `${formatDateTime(account.closedAt)}; data deleted after ${account.deleteAfter ? formatIsoDate(account.deleteAfter) : "?"}`,
                      },
                    ]
                  : []),
                { label: "Plan now", value: planLabel(account) },
                { label: "Plan chosen", value: PLAN_LABELS[account.plan] },
                {
                  label: "Trial ends",
                  value: account.trialEndsOn ? formatIsoDate(account.trialEndsOn) : "No trial",
                },
                {
                  label: "Paid until",
                  value: account.paidUntil
                    ? formatIsoDate(account.paidUntil)
                    : "Not paid by transfer",
                },
                {
                  label: "Owner",
                  value: account.owner ? `${account.owner.name} (${account.owner.email})` : "—",
                },
                {
                  label: "People",
                  value:
                    account.activeUsers > account.userLimit
                      ? `${account.activeUsers} active: over the plan's ${account.userLimit}, so the ${account.activeUsers - account.userLimit} newest can't sign in`
                      : `${account.activeUsers} active of ${account.userLimit}`,
                },
                { label: "Units", value: String(account.units) },
                { label: "Leases", value: String(account.leases) },
                {
                  label: "Last active",
                  value: account.lastActive ? formatDateTime(account.lastActive) : "Never",
                },
              ]}
            />
          </CardContent>
        </Card>
        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Support access</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {supportAccess ? (
                <>
                  <p>
                    On until {formatDateTime(supportAccess.expiresAt)} (turned on by{" "}
                    {supportAccess.grantedByName}).
                  </p>
                  {canSupport && account.status === "ACTIVE" ? (
                    <OpenSupportModeButton accountId={account.id} />
                  ) : null}
                </>
              ) : (
                <p className="text-muted-foreground">
                  Off. The Owner or a User Admin can turn it on in Settings → Propfolio support
                  access.
                </p>
              )}
            </CardContent>
          </Card>
          {canSupport ? (
            <Card>
              <CardHeader>
                <CardTitle>Billing name and address</CardTitle>
              </CardHeader>
              <CardContent>
                <BillingDetailsForm
                  accountId={account.id}
                  name={account.name}
                  address={account.billingAddress}
                />
              </CardContent>
            </Card>
          ) : null}
          {canBilling ? (
            <Card>
              <CardHeader>
                <CardTitle>Change plan</CardTitle>
              </CardHeader>
              <CardContent>
                <ChangePlanForm accountId={account.id} current={account.plan} />
              </CardContent>
            </Card>
          ) : null}
          {canSupport ? (
            <Card>
              <CardHeader>
                <CardTitle>Extend the free trial</CardTitle>
              </CardHeader>
              <CardContent>
                {account.plan === "ENTERPRISE" ? (
                  <p className="text-muted-foreground">
                    Enterprise accounts don&apos;t have a trial. Record their payments below, or
                    change the plan.
                  </p>
                ) : (
                  <ExtendTrialForm accountId={account.id} current={account.trialEndsOn} />
                )}
              </CardContent>
            </Card>
          ) : null}
          {canBilling ? (
            <Card>
              <CardHeader>
                <CardTitle>Record a bank transfer</CardTitle>
              </CardHeader>
              <CardContent>
                <ManualPaymentForm accountId={account.id} />
              </CardContent>
            </Card>
          ) : null}
          {!canBilling && !canSupport ? (
            <p className="text-muted-foreground">Your console role can look but not change.</p>
          ) : null}
        </div>
      </div>

      <h2 className="mt-10 mb-4 text-xl font-semibold">People</h2>
      <Card className="overflow-x-auto p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Name</TableHead>
              <TableHead>Role</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Last sign-in</TableHead>
              {canSupport ? <TableHead>Support tools</TableHead> : null}
            </TableRow>
          </TableHeader>
          <TableBody>
            {account.users.map((u) => (
              <TableRow key={u.id}>
                <TableCell className="font-medium">{u.name}</TableCell>
                <TableCell>{ROLE_LABELS[u.role]}</TableCell>
                <TableCell>
                  {!u.isActive
                    ? "Turned off"
                    : u.locked
                      ? "Locked (too many wrong tries)"
                      : "Active"}
                </TableCell>
                <TableCell>{u.lastSignIn ? formatDateTime(u.lastSignIn) : "Never"}</TableCell>
                {canSupport ? (
                  <TableCell>
                    <div className="flex flex-wrap gap-2">
                      {u.locked ? (
                        <UnlockUserButton accountId={account.id} userId={u.id} name={u.name} />
                      ) : null}
                      <ResetTwoStepButton accountId={account.id} userId={u.id} name={u.name} />
                    </div>
                  </TableCell>
                ) : null}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <h2 className="mt-10 mb-4 text-xl font-semibold">Payments recorded by hand</h2>
      <Card className="overflow-x-auto p-0">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Recorded</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead>Paid until</TableHead>
              <TableHead>Reference</TableHead>
              <TableHead>Note</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {account.payments.length === 0 ? (
              <TableRow>
                <TableCell colSpan={5} className="text-muted-foreground py-6 text-center">
                  None yet.
                </TableCell>
              </TableRow>
            ) : (
              account.payments.map((p) => (
                <TableRow key={p.id}>
                  <TableCell>{formatDateTime(p.recordedAt)}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatPeso(p.amount)}</TableCell>
                  <TableCell>{formatIsoDate(p.paidUntil)}</TableCell>
                  <TableCell>{p.reference}</TableCell>
                  <TableCell>{p.note ?? "—"}</TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </Card>

      <h2 className="mt-10 mb-4 text-xl font-semibold">What Propfolio staff did</h2>
      {account.history.length === 0 ? (
        <p className="text-muted-foreground">Nothing yet.</p>
      ) : (
        <ul className="bg-card divide-y rounded-xl border">
          {account.history.map((h) => {
            const reason = (h.metadata as { reason?: string } | null)?.reason;
            return (
              <li key={h.seq} className="flex flex-wrap justify-between gap-2 px-4 py-3">
                <span>
                  <span className="font-medium">{ACTION_LABELS[h.action] ?? h.action}</span>
                  {reason ? <span className="text-muted-foreground"> — {reason}</span> : null}
                </span>
                <span className="text-muted-foreground">
                  {h.actorName ?? "—"}, {formatDateTime(h.at)}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
