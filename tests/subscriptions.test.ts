import { describe, expect, it } from "vitest";
import { looksLikeCardNumber, matchesSearch, nextRenewal, renewalState, renewalText, typeLabel, asCycleFilter, matchesCycle } from "@/core/subscriptions";
import { hasScope, SYSTEM_ROLES } from "@/server/auth/permissions";

const today = "2026-12-16";

describe("renewal state", () => {
  it("reminds from 5 days before, through the day itself, then expires", () => {
    expect(renewalState("2026-12-22", today)).toBe("OK");
    expect(renewalState("2026-12-21", today)).toBe("DUE_SOON");
    expect(renewalState(today, today)).toBe("DUE_SOON");
    expect(renewalState("2026-12-15", today)).toBe("EXPIRED");
    expect(renewalState(null, today)).toBe("NO_DATE");
  });
  it("says it in words", () => {
    expect(renewalText(today, today)).toBe("Today");
    expect(renewalText("2026-12-17", today)).toBe("Tomorrow");
    expect(renewalText("2026-12-10", today)).toBe("Expired 6 days ago");
  });
});

describe("next renewal", () => {
  it("moves one cycle, also when paid early", () => {
    expect(nextRenewal("2026-12-20", "MONTHLY", today)).toBe("2027-01-20");
    expect(nextRenewal("2026-12-20", "YEARLY", today)).toBe("2027-12-20");
  });
  it("skips missed cycles and keeps month ends", () => {
    expect(nextRenewal("2026-08-31", "MONTHLY", today)).toBe("2026-12-31");
    expect(nextRenewal("2027-01-31", "MONTHLY", today)).toBe("2027-02-28");
  });
  it("has no answer for one-off purchases", () => {
    expect(nextRenewal("2026-12-20", "OTHER", today)).toBeNull();
  });
});

describe("card numbers", () => {
  it("spots a full card number but not a phone number or last 4 digits", () => {
    expect(looksLikeCardNumber("card 4242 4242 4242 4242")).toBe(true);
    expect(looksLikeCardNumber("+44 7838 750953")).toBe(false);
    expect(looksLikeCardNumber("Lloyds 4242")).toBe(false);
  });
});

describe("who sees Billing", () => {
  it("only Super Admin and Manager", () => {
    const allowed = Object.entries(SYSTEM_ROLES).filter(([, r]) => hasScope(r.permissions, "subscription.read", "all")).map(([k]) => k);
    expect(allowed.sort()).toEqual(["MANAGER", "SUPER_ADMIN"]);
  });
});

describe("billing search", () => {
  const s = { name: "Hostinger", plan: "Cloud Startup", category: "HOSTING", accountEmail: "owner@example.com", website: "hostinger.com", cardName: "Visa", cardLast4: "4242" };
  it("finds by name, plan, email or card, in any case and word order", () => {
    for (const q of ["", "hostinger", "startup HOSTINGER", "owner@", "4242", "visa"]) expect(matchesSearch(s, q)).toBe(true);
  });
  it("needs every word to match", () => {
    expect(matchesSearch(s, "hostinger enterprise")).toBe(false);
    expect(matchesSearch({ ...s, plan: null, accountEmail: null, website: null, cardName: null, cardLast4: null }, "4242")).toBe(false);
  });
  it("finds by type, old code or typed text", () => {
    expect(matchesSearch(s, "hosting")).toBe(true);
    expect(matchesSearch({ ...s, name: "Plusvibe", plan: null, website: null, category: "Cold email" }, "cold")).toBe(true);
  });
});

describe("type", () => {
  it("shows old codes as words and typed text as it is", () => {
    expect(typeLabel("SOFTWARE")).toBe("Software / tool");
    expect(typeLabel("PHONE")).toBe("Phone / SIM");
    expect(typeLabel("Cold email")).toBe("Cold email");
  });
});

describe("cycle filter", () => {
  it("monthly only takes monthly; yearly takes 1, 2 and 4 years", () => {
    expect(matchesCycle("MONTHLY", "monthly")).toBe(true);
    expect(matchesCycle("YEARLY", "monthly")).toBe(false);
    expect(["YEARLY", "TWO_YEARLY", "FOUR_YEARLY"].every((c) => matchesCycle(c as "YEARLY", "yearly"))).toBe(true);
    expect(matchesCycle("MONTHLY", "yearly")).toBe(false);
    expect(matchesCycle("OTHER", null)).toBe(true);
  });
  it("ignores anything else in the address", () => {
    expect(asCycleFilter("yearly")).toBe("yearly");
    expect(asCycleFilter("weekly")).toBe(null);
    expect(asCycleFilter(["monthly"])).toBe(null);
  });
});
