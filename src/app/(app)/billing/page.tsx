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
                <TableHead className="hidden md:table-cell">Bought with</TableHead>
                <TableHead className="hidden lg:table-cell">Purchased</TableHead>
                <TableHead>Expiry / renewal</TableHead>
                <TableHead className="hidden sm:table-cell">Card</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Cost</TableHead>
                {canManage && <TableHead />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ state, ...r }) => (
                <TableRow key={r.id}>
                  <TableCell className="max-w-64 whitespace-normal">
                    <span className="font-medium">{r.name}</span>
                    <span className="block text-xs text-muted-foreground">{[CATEGORY_LABEL[r.category], r.plan].filter(Boolean).join(" · ")}</span>
                    {r.accountEmail && <span className="block break-all text-xs text-muted-foreground md:hidden">{r.accountEmail}</span>}
                    {r.notes && <span className="block text-xs text-muted-foreground">{r.notes}</span>}
                  </TableCell>
                  <TableCell className="hidden text-sm md:table-cell">{r.accountEmail ?? "—"}{r.website && <span className="block text-xs text-muted-foreground">{r.website}</span>}</TableCell>
                  <TableCell className="hidden tabular-nums lg:table-cell">{day(r.purchasedOn)}</TableCell>
                  <TableCell>
                    {r.renewsOn && <span className="block tabular-nums">{day(r.renewsOn)}</span>}
                    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium", r.cancelled ? STATE_STYLE.NO_DATE : STATE_STYLE[state])}>{r.cancelled ? "No longer used" : renewalText(r.renewsOn, today)}</span>
                  </TableCell>
                  <TableCell className="hidden sm:table-cell">
                    {card(r) ? <span className="inline-flex items-center gap-1.5"><CreditCard className="size-3.5 text-muted-foreground" />{card(r)}</span> : "—"}
                    {r.autoRenew && <span className="block text-xs text-muted-foreground">Auto-renews</span>}
                  </TableCell>
                  <TableCell className="hidden text-right tabular-nums sm:table-cell">
                    {r.cost == null ? "—" : `${r.currency} ${r.cost.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
                    <span className="block text-xs text-muted-foreground">{CYCLE_LABEL[r.cycle]}</span>
                  </TableCell>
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
