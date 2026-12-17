"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireActor } from "@/server/auth/session";
import { formObject, runAction } from "@/server/action";
import { deleteSubscription, renewSubscription, saveSubscription, setSubscriptionCancelled } from "@/server/services/subscriptions";
import { BILLING_CYCLES, SUBSCRIPTION_CURRENCIES, TYPE_MAX } from "@/core/subscriptions";
import { parseDateOnly } from "@/lib/dates";
import { formatDate } from "@/lib/format";
import type { ActionResult } from "@/server/errors";

const blank = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const text = (max: number) => z.preprocess(blank, z.string().trim().max(max).optional());
const date = z.preprocess(blank, z.iso.date("Choose a valid date.").optional());

const schema = z.object({
  name: z.string().trim().min(1, "Enter what was bought.").max(120),
  category: z.string().trim().min(1, "Write what it is used for, e.g. Cold email.").max(TYPE_MAX, `At most ${TYPE_MAX} letters.`),
  plan: text(160),
  accountEmail: z.preprocess(blank, z.email("Enter a valid email.").max(160).optional()),
  website: text(200),
  purchasedOn: date,
  renewsOn: date,
  cycle: z.enum(BILLING_CYCLES),
  autoRenew: z.preprocess((v) => v === "1", z.boolean()),
  cost: z.preprocess(blank, z.coerce.number("Enter a number.").min(0).max(100_000_000).optional()),
  currency: z.enum(SUBSCRIPTION_CURRENCIES),
  cardName: text(80),
  cardLast4: z.preprocess(blank, z.string().trim().regex(/^\d{4}$/, "Only the last 4 digits.").optional()),
});

// The bell and menu badge live in the layout, so the whole layout is refreshed.
const refresh = () => revalidatePath("/", "layout");

export async function saveSubscriptionAction(id: string | null, _prev: ActionResult | null, fd: FormData): Promise<ActionResult> {
  return runAction(async () => {
    await saveSubscription(await requireActor(), id, schema.parse(formObject(fd)));
    refresh();
    return { ok: true, message: id ? "Saved." : "Added." };
  });
}

export async function renewSubscriptionAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    const next = await renewSubscription(await requireActor(), id);
    refresh();
    return { ok: true, message: `Renewed. Next renewal: ${formatDate(parseDateOnly(next))}.` };
  });
}

export async function cancelSubscriptionAction(id: string, cancelled: boolean): Promise<ActionResult> {
  return runAction(async () => {
    await setSubscriptionCancelled(await requireActor(), id, cancelled);
    refresh();
    return { ok: true, message: cancelled ? "Marked as no longer used. Reminders are off." : "Back in use." };
  });
}

export async function deleteSubscriptionAction(id: string): Promise<ActionResult> {
  return runAction(async () => {
    await deleteSubscription(await requireActor(), id);
    refresh();
    return { ok: true, message: "Deleted." };
  });
}
