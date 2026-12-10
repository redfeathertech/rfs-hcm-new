import "server-only";
import { db } from "@/server/db";
import { recordAudit } from "@/server/audit";
import { AppError } from "@/server/errors";
import { assertPermission, type Actor } from "@/server/auth/session";
import { usdRate } from "@/server/services/fx";
import type { SaleCurrency } from "@/core/sales/tracking";

// The rate board on the Sales page: every sale and total there is valued at these rates (LIVE or MANUAL).
// Each sale still keeps the rate it was saved with; the board only decides how the page and its export value them.

export type RateMode = "LIVE" | "MANUAL";
export type RateBoard = {
  mode: RateMode;
  manual: { GBP: number | null; EUR: number | null };
  live: { GBP: number; EUR: number; provider: string; fetchedAt: Date } | null;
  /** Rates in use: 1 unit of the currency in USD. */
  effective: Record<SaleCurrency, number>;
  updatedAt: Date | null;
};

export async function rateBoard(): Promise<RateBoard> {
  const row = await db.salesRateSetting.findUnique({ where: { id: "default" } });
  const mode: RateMode = row?.mode === "MANUAL" ? "MANUAL" : "LIVE";
  const manual = { GBP: row?.gbpRate == null ? null : Number(row.gbpRate), EUR: row?.eurRate == null ? null : Number(row.eurRate) };
  let live: RateBoard["live"] = null;
  try {
    const [g, e] = await Promise.all([usdRate("GBP"), usdRate("EUR")]);
    live = { GBP: g.rate, EUR: e.rate, provider: g.provider, fetchedAt: g.fetchedAt };
  } catch {
    live = null;
  }
  const pick = (c: "GBP" | "EUR") => (mode === "MANUAL" ? manual[c] ?? live?.[c] : live?.[c] ?? manual[c]) ?? 0;
  return { mode, manual, live, effective: { USD: 1, GBP: pick("GBP"), EUR: pick("EUR") }, updatedAt: row?.updatedAt ?? null };
}

export async function saveRateBoard(actor: Actor, input: { mode: RateMode; gbp: number | null; eur: number | null }) {
  assertPermission(actor, "sales.manage", "all");
  for (const v of [input.gbp, input.eur]) if (v != null && !(v > 0 && v < 1000)) throw new AppError("Rates must be more than 0.");
  if (input.mode === "MANUAL" && (input.gbp == null || input.eur == null)) throw new AppError("Enter both the GBP and EUR rates to use manual rates.");
  const data = { mode: input.mode, gbpRate: input.gbp, eurRate: input.eur, updatedById: actor.userId };
  await db.salesRateSetting.upsert({ where: { id: "default" }, create: { id: "default", ...data }, update: data });
  await recordAudit({ actor, action: "sales.rates", entityType: "SalesRateSetting", entityId: "default", after: data });
}

/** Fixed rates per month ("2026-08" → { USD, GBP, EUR }); a sale in a listed month is valued at its month's rates. */
export async function monthRates(): Promise<Map<string, Record<SaleCurrency, number>>> {
  const rows = await db.salesMonthRate.findMany();
  return new Map(rows.map((r) => [r.month, { USD: 1, GBP: Number(r.gbpRate), EUR: Number(r.eurRate) }]));
}

/** Rates for a sale dated `date` (YYYY-MM-DD): its month's fixed rates, otherwise the panel's. */
export async function ratesForDate(date: string): Promise<{ rates: Record<SaleCurrency, number>; fixed: boolean; board: RateBoard }> {
  const [board, months] = await Promise.all([rateBoard(), monthRates()]);
  const m = months.get(date.slice(0, 7));
  return { rates: m ?? board.effective, fixed: !!m, board };
}

/** Set the fixed rates of one month ("2026-08"). */
export async function saveMonthRate(actor: Actor, month: string, gbp: number | null, eur: number | null) {
  assertPermission(actor, "sales.manage", "all");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw new AppError("Choose a month.");
  for (const v of [gbp, eur]) if (!(v != null && v > 0 && v < 1000)) throw new AppError("Enter both the GBP and EUR rates (more than 0).");
  const y = Number(month.slice(0, 4)), m = Number(month.slice(5, 7));
  if (await db.salesMonthLock.findUnique({ where: { year_month: { year: y, month: m } } })) throw new AppError(`${month} is locked: its rates cannot change. Unlock the month first.`);
  const data = { gbpRate: gbp!, eurRate: eur!, source: "Set by " + actor.displayName, updatedById: actor.userId };
  await db.salesMonthRate.upsert({ where: { month }, create: { month, ...data }, update: data });
  await recordAudit({ actor, action: "sales.month_rates", entityType: "SalesMonthRate", entityId: month, after: data });
}
