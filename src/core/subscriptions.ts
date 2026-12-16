// Things the company buys and has to renew (hosting, chat tools, phone lines, SIMs): billing cycles and renewal dates.
// Dates are calendar dates ("YYYY-MM-DD"). Only a card's name and last 4 digits are ever kept.

export const SUBSCRIPTION_CATEGORIES = ["HOSTING", "DOMAIN", "SOFTWARE", "PHONE", "ADVERTISING", "OTHER"] as const;
export type SubscriptionCategory = (typeof SUBSCRIPTION_CATEGORIES)[number];
export const CATEGORY_LABEL: Record<SubscriptionCategory, string> = {
  HOSTING: "Hosting", DOMAIN: "Domain", SOFTWARE: "Software / tool", PHONE: "Phone / SIM", ADVERTISING: "Advertising", OTHER: "Other",
};

export const BILLING_CYCLES = ["MONTHLY", "QUARTERLY", "HALF_YEARLY", "YEARLY", "TWO_YEARLY", "FOUR_YEARLY", "OTHER"] as const;
export type BillingCycle = (typeof BILLING_CYCLES)[number];
export const CYCLE_LABEL: Record<BillingCycle, string> = {
  MONTHLY: "Monthly", QUARTERLY: "3 months", HALF_YEARLY: "6 months", YEARLY: "1 year", TWO_YEARLY: "2 years", FOUR_YEARLY: "4 years", OTHER: "Other / one-off",
};
const CYCLE_MONTHS: Record<BillingCycle, number | null> = { MONTHLY: 1, QUARTERLY: 3, HALF_YEARLY: 6, YEARLY: 12, TWO_YEARLY: 24, FOUR_YEARLY: 48, OTHER: null };

export const SUBSCRIPTION_CURRENCIES = ["USD", "GBP", "EUR", "PKR"] as const;
export type SubscriptionCurrency = (typeof SUBSCRIPTION_CURRENCIES)[number];

/** Reminders (bell and Billing page) start this many days before the renewal date. */
export const REMIND_DAYS = 5;

const ms = (iso: string) => Date.parse(`${iso}T00:00:00Z`);

export function daysUntil(date: string, today: string): number {
  return Math.round((ms(date) - ms(today)) / 86_400_000);
}

export type RenewalState = "NO_DATE" | "EXPIRED" | "DUE_SOON" | "OK";

/** On the renewal date itself it is still due, not expired. */
export function renewalState(renewsOn: string | null, today: string): RenewalState {
  if (!renewsOn) return "NO_DATE";
  const d = daysUntil(renewsOn, today);
  return d < 0 ? "EXPIRED" : d <= REMIND_DAYS ? "DUE_SOON" : "OK";
}

export function renewalText(renewsOn: string | null, today: string): string {
  if (!renewsOn) return "Date not added";
  const d = daysUntil(renewsOn, today);
  if (d === 0) return "Today";
  if (d === 1) return "Tomorrow";
  if (d === -1) return "Expired yesterday";
  return d < 0 ? `Expired ${-d} days ago` : `In ${d} days`;
}

function addMonths(iso: string, months: number): string {
  const [y, m, d] = iso.split("-").map(Number) as [number, number, number];
  const lastDay = new Date(Date.UTC(y, m - 1 + months + 1, 0)).getUTCDate();
  return new Date(Date.UTC(y, m - 1 + months, Math.min(d, lastDay))).toISOString().slice(0, 10);
}

/** Renewal date after paying: one cycle on, or as many as it takes to be past today. Null when the cycle has no fixed length. */
export function nextRenewal(renewsOn: string, cycle: BillingCycle, today: string): string | null {
  const step = CYCLE_MONTHS[cycle];
  if (!step) return null;
  // Counted from the original date, so 31 Jan → 28 Feb → 31 Mar does not drift.
  for (let n = 1; n <= 600; n++) {
    const next = addMonths(renewsOn, step * n);
    if (next > today) return next;
  }
  return null;
}

/** A run of 12–19 digits (spaces or dashes allowed) looks like a full card number, which must not be stored. */
export function looksLikeCardNumber(text: string | null | undefined): boolean {
  return (text?.match(/\d(?:[ -]?\d){11,18}/g) ?? []).some((m) => {
    const digits = m.replace(/\D/g, "");
    let sum = 0;
    for (let i = 0; i < digits.length; i++) {
      let n = Number(digits[digits.length - 1 - i]);
      if (i % 2 === 1) n = n * 2 > 9 ? n * 2 - 9 : n * 2;
      sum += n;
    }
    return sum % 10 === 0;
  });
}

/** Billing search: every word typed has to appear somewhere in the service's name, plan, type, email, website or card. */
export function matchesSearch(
  s: { name: string; plan: string | null; category: SubscriptionCategory; accountEmail: string | null; website: string | null; cardName: string | null; cardLast4: string | null },
  q: string,
): boolean {
  const text = [s.name, s.plan, CATEGORY_LABEL[s.category], s.accountEmail, s.website, s.cardName, s.cardLast4].filter(Boolean).join(" ").toLowerCase();
  return q.toLowerCase().split(/\s+/).every((word) => text.includes(word));
}
