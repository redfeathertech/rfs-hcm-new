import "server-only";
import { db } from "@/server/db";
import { recordAudit } from "@/server/audit";
import { AppError, NotFoundError } from "@/server/errors";
import { assertPermission, can, type Actor } from "@/server/auth/session";
import { addDays, parseDateOnly, todayInPKT, toDateOnlyString } from "@/lib/dates";
import { addRows, addSheet, companyName, newWorkbook, toFile, type Column, type ReportFile } from "@/server/services/reports";
import { formatDate } from "@/lib/format";
import {
  BILLING_CYCLES, CATEGORY_LABEL, CYCLE_LABEL, looksLikeCardNumber, nextRenewal, renewalText, REMIND_DAYS, SUBSCRIPTION_CATEGORIES, SUBSCRIPTION_CURRENCIES,
  type BillingCycle, type SubscriptionCategory, type SubscriptionCurrency,
} from "@/core/subscriptions";

export type SubscriptionInput = {
  name: string; category: SubscriptionCategory; plan?: string; accountEmail?: string; website?: string; purchasedOn?: string; renewsOn?: string;
  cycle: BillingCycle; autoRenew: boolean; cost?: number; currency: SubscriptionCurrency; cardName?: string; cardLast4?: string;
};
export type SubscriptionRow = {
  id: string; name: string; category: SubscriptionCategory; plan: string | null; accountEmail: string | null; website: string | null;
  purchasedOn: string | null; renewsOn: string | null; cycle: BillingCycle; autoRenew: boolean; cost: number | null; currency: SubscriptionCurrency;
  cardName: string | null; cardLast4: string | null; cancelled: boolean;
};

const oneOf = <T extends string>(list: readonly T[], v: string, fallback: T) => list.find((x) => x === v) ?? fallback;
const iso = (d: Date | null) => (d ? toDateOnlyString(d) : null);

/** Soonest renewal first; entries without a date come last. */
export async function listSubscriptions(actor: Actor, cancelled = false): Promise<SubscriptionRow[]> {
  assertPermission(actor, "subscription.read", "all");
  const rows = await db.subscription.findMany({ where: { cancelledAt: cancelled ? { not: null } : null }, orderBy: { name: "asc" } });
  return rows
    .map((r) => ({
      id: r.id, name: r.name, category: oneOf(SUBSCRIPTION_CATEGORIES, r.category, "OTHER"), plan: r.plan, accountEmail: r.accountEmail, website: r.website,
      purchasedOn: iso(r.purchasedOn), renewsOn: iso(r.renewsOn), cycle: oneOf(BILLING_CYCLES, r.cycle, "OTHER"), autoRenew: r.autoRenew,
      cost: r.cost == null ? null : Number(r.cost), currency: oneOf(SUBSCRIPTION_CURRENCIES, r.currency, "USD"),
      cardName: r.cardName, cardLast4: r.cardLast4, cancelled: !!r.cancelledAt,
    }))
    .sort((a, b) => (a.renewsOn ?? "9999").localeCompare(b.renewsOn ?? "9999"));
}

/** Expired or due within REMIND_DAYS: the number shown in the bell and on the menu. */
export async function dueSubscriptionCount(actor: Actor): Promise<number> {
  if (!can(actor, "subscription.read", "all")) return 0;
  return db.subscription.count({ where: { cancelledAt: null, renewsOn: { lte: addDays(todayInPKT(), REMIND_DAYS) } } });
}

async function find(id: string) {
  const row = await db.subscription.findUnique({ where: { id } });
  if (!row) throw new NotFoundError("This entry no longer exists.");
  return row;
}

export async function saveSubscription(actor: Actor, id: string | null, input: SubscriptionInput) {
  assertPermission(actor, "subscription.manage", "all");
  if ([input.name, input.plan, input.cardName].some(looksLikeCardNumber)) throw new AppError("Do not save a full card number here: the card's name and last 4 digits are enough.");
  if (input.purchasedOn && input.renewsOn && input.renewsOn < input.purchasedOn) throw new AppError("The renewal date cannot be before the purchase date.");
  const data = {
    name: input.name, category: input.category, plan: input.plan ?? null, accountEmail: input.accountEmail ?? null, website: input.website ?? null,
    purchasedOn: input.purchasedOn ? parseDateOnly(input.purchasedOn) : null, renewsOn: input.renewsOn ? parseDateOnly(input.renewsOn) : null,
    cycle: input.cycle, autoRenew: input.autoRenew, cost: input.cost ?? null, currency: input.currency,
    cardName: input.cardName ?? null, cardLast4: input.cardLast4 ?? null,
  };
  const before = id ? await find(id) : undefined;
  const after = id ? await db.subscription.update({ where: { id }, data }) : await db.subscription.create({ data: { ...data, createdById: actor.userId } });
  await recordAudit({ actor, action: id ? "subscription.update" : "subscription.create", entityType: "Subscription", entityId: after.id, before, after });
}

/** Paid again: move the renewal date on by its billing cycle. Returns the new date. */
export async function renewSubscription(actor: Actor, id: string): Promise<string> {
  assertPermission(actor, "subscription.manage", "all");
  const before = await find(id);
  const current = iso(before.renewsOn);
  const next = current && nextRenewal(current, oneOf(BILLING_CYCLES, before.cycle, "OTHER"), toDateOnlyString(todayInPKT()));
  if (!next) throw new AppError("Edit the entry and enter the new renewal date.");
  // Only if the date is still the one we read, so a double click cannot renew twice.
  const { count } = await db.subscription.updateMany({ where: { id, renewsOn: before.renewsOn }, data: { renewsOn: parseDateOnly(next) } });
  if (!count) throw new AppError("This entry was just changed. Reload the page.");
  await recordAudit({ actor, action: "subscription.renew", entityType: "Subscription", entityId: id, before: { renewsOn: current }, after: { renewsOn: next } });
  return next;
}

export async function setSubscriptionCancelled(actor: Actor, id: string, cancelled: boolean) {
  assertPermission(actor, "subscription.manage", "all");
  await find(id);
  await db.subscription.update({ where: { id }, data: { cancelledAt: cancelled ? new Date() : null } });
  await recordAudit({ actor, action: cancelled ? "subscription.cancel" : "subscription.restore", entityType: "Subscription", entityId: id, after: { cancelled } });
}

export async function deleteSubscription(actor: Actor, id: string) {
  assertPermission(actor, "subscription.manage", "all");
  const before = await find(id);
  await db.subscription.delete({ where: { id } });
  await recordAudit({ actor, action: "subscription.delete", entityType: "Subscription", entityId: id, before });
}

const DATE_FMT = "dd mmm yyyy";
const BILLING_COLUMNS: Column[] = [
  { header: "Service", key: "name", width: 18 },
  { header: "Plan", key: "plan", width: 34 },
  { header: "Type", key: "type", width: 16 },
  { header: "Email", key: "email", width: 34 },
  { header: "Website", key: "website", width: 24 },
  { header: "Bought on", key: "purchasedOn", width: 13, numFmt: DATE_FMT },
  { header: "Renews on", key: "renewsOn", width: 13, numFmt: DATE_FMT },
  { header: "Remaining", key: "remaining", width: 18 },
  { header: "Cycle", key: "cycle", width: 15 },
  { header: "Cost", key: "cost", width: 12, numFmt: "#,##0.00" },
  { header: "Currency", key: "currency", width: 10 },
  { header: "Card", key: "card", width: 24 },
];

/** Billing as an Excel sheet: services in use (soonest renewal first), then the ones no longer used. */
export async function subscriptionsWorkbook(actor: Actor): Promise<ReportFile> {
  const [inUse, unused] = await Promise.all([listSubscriptions(actor), listSubscriptions(actor, true)]);
  const today = toDateOnlyString(todayInPKT());
  const date = (d: string | null) => (d ? parseDateOnly(d) : null);
  const rows = [...inUse, ...unused].map((r) => ({
    name: r.name, plan: r.plan ?? "", type: CATEGORY_LABEL[r.category], email: r.accountEmail ?? "", website: r.website ?? "",
    purchasedOn: date(r.purchasedOn), renewsOn: date(r.renewsOn),
    remaining: r.cancelled ? "No longer used" : r.renewsOn ? renewalText(r.renewsOn, today) : "",
    cycle: CYCLE_LABEL[r.cycle], cost: r.cost, currency: r.currency,
    card: [r.cardName, r.cardLast4 && `•••• ${r.cardLast4}`].filter(Boolean).join(" "),
  }));
  const wb = newWorkbook();
  const ws = addSheet(wb, "Billing", { company: await companyName(), title: "Billing: subscriptions & renewals", period: `As of ${formatDate(parseDateOnly(today))}` }, BILLING_COLUMNS);
  addRows(ws, BILLING_COLUMNS, rows);
  return toFile(wb, `rfs-billing-${today}.xlsx`);
}
