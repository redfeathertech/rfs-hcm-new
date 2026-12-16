import Link from "next/link";
import { BellRing, CreditCard } from "lucide-react";
import { can, requirePagePermission } from "@/server/auth/session";
import { listSubscriptions } from "@/server/services/subscriptions";
import { CATEGORY_LABEL, CYCLE_LABEL, nextRenewal, renewalState, renewalText, type RenewalState } from "@/core/subscriptions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, PageHeader } from "@/components/common";
import { parseDateOnly, todayInPKT, toDateOnlyString } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AddSubscriptionButton, SubscriptionActions } from "./billing-client";

export const metadata = { title: "Billing" };

const STATE_STYLE: Record<RenewalState, string> = {
  EXPIRED: "bg-destructive/10 text-destructive",
  DUE_SOON: "bg-warning/20 text-warning-foreground dark:text-warning",
  OK: "bg-success/15 text-success",
  NO_DATE: "bg-muted text-muted-foreground",
};
const day = (iso: string | null) => (iso ? formatDate(parseDateOnly(iso)) : "—");

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ view?: string }> }) {
  const actor = await requirePagePermission("subscription.read", "all");
  const canManage = can(actor, "subscription.manage", "all");
  const unused = (await searchParams).view === "unused";
  const today = toDateOnlyString(todayInPKT());
  const rows = (await listSubscriptions(actor, unused)).map((r) => ({ ...r, state: renewalState(r.renewsOn, today) }));
  const due = unused ? [] : rows.filter((r) => r.state === "EXPIRED" || r.state === "DUE_SOON");
  const card = (r: { cardName: string | null; cardLast4: string | null }) => [r.cardName, r.cardLast4 && `•••• ${r.cardLast4}`].filter(Boolean).join(" ");

  return (
    <>
      <PageHeader
        title="Billing"
        description="Everything the company has bought: which email and card it is on, and when it has to be renewed."
        actions={canManage && <AddSubscriptionButton />}
      />
      {due.length > 0 && (
        <Alert className="mb-4 border-warning/50 bg-warning/10">
          <BellRing className="size-4" />
          <AlertTitle>{due.length === 1 ? "1 service needs renewing" : `${due.length} services need renewing`}</AlertTitle>
          <AlertDescription>
            <ul className="grid gap-1">
              {due.map((r) => (
                <li key={r.id}>
                  <span className="font-medium text-foreground">{r.name}</span>: {renewalText(r.renewsOn, today)} ({day(r.renewsOn)}){card(r) && ` · card ${card(r)}`}{r.autoRenew && " · auto-renews"}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      <div className="mb-3 text-right">
        <Link href={unused ? "/billing" : "/billing?view=unused"} className="text-sm text-muted-foreground underline">{unused ? "Show services in use" : "Show no longer used"}</Link>
      </div>
      {rows.length === 0 ? (
        <EmptyState title={unused ? "Nothing here" : "No services yet"} description={unused ? undefined : "Add hosting, domains, chat tools, phone lines and anything else that has to be renewed."} />
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Service</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Plan</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Bought on</TableHead>
                <TableHead>Renews on</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Billed</TableHead>
                <TableHead className="text-right">Cost</TableHead>
                <TableHead>Card</TableHead>
                <TableHead>Renewal</TableHead>
                {canManage && <TableHead />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ state, ...r }) => (
                <TableRow key={r.id}>
                  <TableCell className="min-w-28 whitespace-normal font-medium">
                    {r.name}
                    {r.website && <span className="block text-xs font-normal text-muted-foreground">{r.website}</span>}
                  </TableCell>
                  <TableCell>{CATEGORY_LABEL[r.category]}</TableCell>
                  <TableCell className="min-w-28 whitespace-normal">{r.plan ?? "—"}</TableCell>
                  <TableCell>{r.accountEmail ?? "—"}</TableCell>
                  <TableCell className="tabular-nums">{day(r.purchasedOn)}</TableCell>
                  <TableCell className="tabular-nums">{day(r.renewsOn)}</TableCell>
                  <TableCell>
                    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium", r.cancelled ? STATE_STYLE.NO_DATE : STATE_STYLE[state])}>{r.cancelled ? "No longer used" : renewalText(r.renewsOn, today)}</span>
                  </TableCell>
                  <TableCell>{CYCLE_LABEL[r.cycle]}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {r.cost == null ? "—" : `${r.currency} ${r.cost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                  </TableCell>
                  <TableCell className="max-w-40 whitespace-normal">
                    {!card(r) && "—"}
                    {r.cardLast4 && <span className="flex items-center gap-1.5 tabular-nums"><CreditCard className="size-3.5 text-muted-foreground" />•••• {r.cardLast4}</span>}
                    {r.cardName && <span className="block text-xs text-muted-foreground">{r.cardName}</span>}
                  </TableCell>
                  <TableCell>{r.autoRenew ? "Automatic" : "By hand"}</TableCell>
                  {canManage && (
                    <TableCell>
                      <SubscriptionActions item={r} due={state === "EXPIRED" || state === "DUE_SOON"} nextDate={r.renewsOn && nextRenewal(r.renewsOn, r.cycle, today)} />
                    </TableCell>
                  )}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      )}
    </>
  );
}
