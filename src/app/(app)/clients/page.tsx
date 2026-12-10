import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { can, requirePagePermission } from "@/server/auth/session";
import { invoiceSalespeople, listClients } from "@/server/services/invoices";
import { formatMoney } from "@/core/sales/tracking";
import { salesByClient } from "@/server/services/sales-tracking";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { EmptyState, PageHeader } from "@/components/common";
import { ClientFormDialog } from "../invoices/invoice-client";

export const metadata = { title: "Clients" };

/** Client payment totals count sales records from this date on. */
const SALES_FROM = "2026-08-01";
const PAGE_SIZE = 11;

export default async function ClientsPage({ searchParams }: { searchParams: Promise<{ q?: string; archived?: string; page?: string }> }) {
  const actor = await requirePagePermission("client.read", "self");
  const canManage = can(actor, "client.manage", "self");
  const sp = await searchParams;
  const q = sp.q?.trim().slice(0, 80) || undefined;
  const archived = sp.archived === "1";
  const [clients, people, sales] = await Promise.all([listClients(actor, { q, archived }), canManage ? invoiceSalespeople() : [], salesByClient(actor, SALES_FROM)]);
  const pages = Math.max(1, Math.ceil(clients.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number.parseInt(sp.page ?? "1", 10) || 1));
  const pageClients = clients.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const pageHref = (n: number) => `/clients?${new URLSearchParams({ ...(q ? { q } : {}), ...(archived ? { archived: "1" } : {}), page: String(n) })}`;
  const usd = (n: number) => (n ? formatMoney(n, "USD") : "—");

  return (
    <>
      <PageHeader
        title="Clients"
        description="Who you bill. Paid, fees and received come from the sales records since 1 Aug 2026 (in USD); still to pay = sales To be confirmed or Ongoing, plus unpaid invoices."
        actions={canManage && <ClientFormDialog people={people} />}
      />
      <form className="mb-4 flex flex-wrap items-center gap-2" role="search">
        <input name="q" defaultValue={q} placeholder="Name, contact or email" className="h-9 w-64 rounded-md border bg-transparent px-3 text-sm" aria-label="Search clients" />
        {archived && <input type="hidden" name="archived" value="1" />}
        <Button type="submit" variant="secondary" size="sm" className="h-9">Search</Button>
        <Link href={archived ? "/clients" : "/clients?archived=1"} className="ml-auto text-sm text-muted-foreground underline">{archived ? "Show active clients" : "Show archived"}</Link>
      </form>

      {clients.length === 0 ? (
        <EmptyState title={archived ? "No archived clients" : "No clients yet"} description={canManage && !archived ? "Add a client, then create an invoice for them." : undefined} />
      ) : (
        <Card className="py-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Client</TableHead>
                <TableHead className="hidden md:table-cell">Email / phone</TableHead>
                <TableHead className="hidden sm:table-cell">Currency</TableHead>
                <TableHead className="hidden lg:table-cell">Salesperson</TableHead>
                <TableHead className="text-right">Paid</TableHead>
                <TableHead className="hidden text-right sm:table-cell">Fees cut</TableHead>
                <TableHead className="text-right">We received</TableHead>
                <TableHead className="text-right">Still to pay</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageClients.map((c) => (
                <TableRow key={c.id}>
                  <TableCell>
                    <Link href={`/clients/${c.id}`} className="font-medium hover:underline">{c.name}</Link>
                    {c.contactName && <span className="block text-xs text-muted-foreground">{c.contactName}{c.country ? ` · ${c.country}` : ""}</span>}
                  </TableCell>
                  <TableCell className="hidden text-sm md:table-cell">{c.email ?? "—"}{c.phone && <span className="block text-xs text-muted-foreground">{c.phone}</span>}</TableCell>
                  <TableCell className="hidden sm:table-cell">{c.currency}</TableCell>
                  <TableCell className="hidden lg:table-cell">{c.owner ?? "—"}</TableCell>
                  {(() => {
                    const t = sales.get(c.name.trim().toLowerCase());
                    const invoiceDue = c.totals.filter((x) => x.outstanding > 0);
                    return (
                      <>
                        <TableCell className="text-right tabular-nums">{usd(t?.paidUsd ?? 0)}{t && t.count > 0 && <span className="block text-xs text-muted-foreground">{t.count} payment{t.count === 1 ? "" : "s"}</span>}</TableCell>
                        <TableCell className="hidden text-right tabular-nums text-muted-foreground sm:table-cell">{t?.feesUsd ? "−" + formatMoney(t.feesUsd, "USD") : "—"}</TableCell>
                        <TableCell className="text-right font-medium tabular-nums">{usd(t?.receivedUsd ?? 0)}</TableCell>
                        <TableCell className="text-right tabular-nums">
                          {!t?.dueUsd && invoiceDue.length === 0 && "—"}
                          {!!t?.dueUsd && <div className="font-medium text-amber-600 dark:text-amber-400">{formatMoney(t.dueUsd, "USD")}</div>}
                          {invoiceDue.map((x) => <div key={x.currency} className="text-xs">{formatMoney(x.outstanding, x.currency)} invoiced</div>)}
                        </TableCell>
                      </>
                    );
                  })()}
                </TableRow>
              ))}
            </TableBody>
          </Table>
          {pages > 1 && (
            <div className="flex items-center justify-between gap-2 border-t px-4 py-3 text-sm">
              <span className="text-muted-foreground">
                Showing {(page - 1) * PAGE_SIZE + 1}–{Math.min(page * PAGE_SIZE, clients.length)} of {clients.length} · Page {page} of {pages}
              </span>
              <div className="flex gap-2">
                {page > 1 ? (
                  <Button asChild variant="outline" size="sm"><Link href={pageHref(page - 1)} scroll={false}><ChevronLeft className="size-4" /> Previous</Link></Button>
                ) : (
                  <Button variant="outline" size="sm" disabled><ChevronLeft className="size-4" /> Previous</Button>
                )}
                {page < pages ? (
                  <Button asChild variant="outline" size="sm"><Link href={pageHref(page + 1)} scroll={false}>Next <ChevronRight className="size-4" /></Link></Button>
                ) : (
                  <Button variant="outline" size="sm" disabled>Next <ChevronRight className="size-4" /></Button>
                )}
              </div>
            </div>
          )}
        </Card>
      )}
    </>
  );
}
