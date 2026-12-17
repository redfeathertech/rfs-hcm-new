import Link from "next/link";
import { BellRing, Download } from "lucide-react";
import { can, requirePagePermission } from "@/server/auth/session";
import { listSubscriptions } from "@/server/services/subscriptions";
import { asCycleFilter, CYCLE_FILTERS, CYCLE_LABEL, matchesCycle, matchesSearch, nextRenewal, renewalState, renewalText, type RenewalState } from "@/core/subscriptions";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, PageHeader } from "@/components/common";
import { parseDateOnly, todayInPKT, toDateOnlyString } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AddSubscriptionButton, SubscriptionActions } from "./billing-client";
import { BillingSearch } from "./search-box";

export const metadata = { title: "Billing" };

const STATE_STYLE: Record<RenewalState, string> = {
  EXPIRED: "bg-destructive/10 text-destructive",
  DUE_SOON: "bg-warning/20 text-warning-foreground dark:text-warning",
  OK: "bg-success/15 text-success",
  NO_DATE: "bg-muted text-muted-foreground",
};
const none = <span className="text-muted-foreground/60">—</span>;
const day = (iso: string | null) => (iso ? formatDate(parseDateOnly(iso)) : "—");

export default async function BillingPage({ searchParams }: { searchParams: Promise<{ view?: string; q?: string; cycle?: string }> }) {
  const actor = await requirePagePermission("subscription.read", "all");
  const canManage = can(actor, "subscription.manage", "all");
  const sp = await searchParams;
  const unused = sp.view === "unused";
  const q = typeof sp.q === "string" ? sp.q.trim().slice(0, 80) : "";
  const today = toDateOnlyString(todayInPKT());
  const all = (await listSubscriptions(actor, unused)).map((r) => ({ ...r, state: renewalState(r.renewsOn, today) }));
  const cycle = asCycleFilter(sp.cycle);
  const rows = all.filter((r) => matchesSearch(r, q) && matchesCycle(r.cycle, cycle));
  // The reminder covers every service, whatever is searched for.
  const due = unused ? [] : all.filter((r) => r.state === "EXPIRED" || r.state === "DUE_SOON");
  const card = (r: { cardName: string | null; cardLast4: string | null }) => [r.cardName, r.cardLast4 && `•••• ${r.cardLast4}`].filter(Boolean).join(" ");

  return (
    <>
      <PageHeader
        title="Billing"
        description="Everything the company has bought: which email and card it is on, and when it has to be renewed."
        actions={
          <>
            <Button asChild variant="outline"><a href="/api/v1/reports/subscriptions"><Download className="size-4" /> Export (.xlsx)</a></Button>
            {canManage && <AddSubscriptionButton />}
          </>
        }
      />
      {due.length > 0 && (
        <Alert className="mb-4 border-warning/50 bg-warning/10">
          <BellRing className="size-4" />
          <AlertTitle>{due.length === 1 ? "1 service needs renewing" : `${due.length} services need renewing`}</AlertTitle>
          <AlertDescription>
            <ul className="grid gap-1">
              {due.map((r) => (
                <li key={r.id}>
                  <span className="font-medium text-foreground">{r.name}</span>: {renewalText(r.renewsOn, today)} ({day(r.renewsOn)}){card(r) && ` · card ${card(r)}`}
                </li>
              ))}
            </ul>
          </AlertDescription>
        </Alert>
      )}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <BillingSearch key={unused ? "unused" : "used"} q={q} unused={unused} cycle={cycle} />
        <Link href={unused ? "/billing" : "/billing?view=unused"} className="text-sm text-muted-foreground underline">{unused ? "Show services in use" : "Show no longer used"}</Link>
      </div>
      {rows.length === 0 ? (
        <EmptyState title={q ? `No service matches “${q}”` : cycle ? `No ${CYCLE_FILTERS[cycle].toLowerCase()} services` : unused ? "Nothing here" : "No services yet"} description={q || unused ? undefined : "Add hosting, domains, chat tools, phone lines and anything else that has to be renewed."} />
      ) : (
        <Card className="py-0">
          <Table className="[&_td]:px-3 [&_td]:py-3.5 [&_th]:px-3 [&_th]:text-xs [&_th]:font-medium [&_th]:text-muted-foreground [&_tr>*:first-child]:pl-5 [&_tr>*:last-child]:pr-4">
            <TableHeader>
              <TableRow>
                <TableHead>Service</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Bought on</TableHead>
                <TableHead>Renews on</TableHead>
                <TableHead>Remaining</TableHead>
                <TableHead>Card</TableHead>
                <TableHead className="text-right">Cost</TableHead>
                {canManage && <TableHead className="w-12" />}
              </TableRow>
            </TableHeader>
            <TableBody>
              {rows.map(({ state, ...r }) => (
                <TableRow key={r.id}>
                  <TableCell>
                    <span className="block font-medium">{r.name}</span>
                    <span className="block text-xs text-muted-foreground">{[r.plan, r.category].filter(Boolean).join(" · ")}</span>
                  </TableCell>
                  <TableCell>{r.accountEmail ?? none}</TableCell>
                  <TableCell className="tabular-nums">{r.purchasedOn ? day(r.purchasedOn) : none}</TableCell>
                  <TableCell className="tabular-nums">{r.renewsOn ? day(r.renewsOn) : none}</TableCell>
                  <TableCell>
                    {r.cancelled || r.renewsOn ? (
                      <span className={cn("inline-flex rounded-full px-2 py-0.5 text-xs font-medium", r.cancelled ? STATE_STYLE.NO_DATE : STATE_STYLE[state])}>{r.cancelled ? "No longer used" : renewalText(r.renewsOn, today)}</span>
                    ) : none}
                  </TableCell>
                  <TableCell className="tabular-nums" title={r.cardName ?? undefined}>{r.cardLast4 ? `•••• ${r.cardLast4}` : (r.cardName ?? none)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    {r.cost == null ? none : (
                      <>
                        <span className="block">{r.currency} {r.cost.toLocaleString("en-US", { minimumFractionDigits: Number.isInteger(r.cost) ? 0 : 2, maximumFractionDigits: 2 })}</span>
                        <span className="block text-xs text-muted-foreground">{CYCLE_LABEL[r.cycle]}</span>
                      </>
                    )}
                  </TableCell>
                  {canManage && (
                    <TableCell>
                      <SubscriptionActions item={r} nextDate={r.renewsOn && nextRenewal(r.renewsOn, r.cycle, today)} />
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
