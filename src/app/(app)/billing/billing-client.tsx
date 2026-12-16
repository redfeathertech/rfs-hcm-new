"use client";

import { startTransition, useActionState, useEffect, useState, useTransition } from "react";
import { Archive, ArchiveRestore, Check, Loader2, MoreHorizontal, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldError, FormMessage, NativeSelect } from "@/components/form";
import {
  BILLING_CYCLES, CATEGORY_LABEL, CYCLE_LABEL, REMIND_DAYS, SUBSCRIPTION_CATEGORIES, SUBSCRIPTION_CURRENCIES, type BillingCycle, type SubscriptionCategory, type SubscriptionCurrency,
} from "@/core/subscriptions";
import type { ActionResult } from "@/server/errors";
import { cancelSubscriptionAction, deleteSubscriptionAction, renewSubscriptionAction, saveSubscriptionAction } from "./actions";

export type SubscriptionValues = {
  id: string; name: string; category: SubscriptionCategory; plan: string | null; accountEmail: string | null; website: string | null;
  purchasedOn: string | null; renewsOn: string | null; cycle: BillingCycle; autoRenew: boolean; cost: number | null; currency: SubscriptionCurrency;
  cardName: string | null; cardLast4: string | null; notes: string | null; cancelled: boolean;
};

function SubscriptionForm({ item, onSaved }: { item?: SubscriptionValues; onSaved: () => void }) {
  const [state, action, pending] = useActionState(saveSubscriptionAction.bind(null, item?.id ?? null), null);
  const fe = state && !state.ok ? state.fieldErrors : undefined;
  useEffect(() => {
    if (state?.ok) {
      toast.success(state.message);
      onSaved();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per save result
  }, [state]);
  return (
    // Submitted by hand so a validation error keeps everything that was typed.
    <form
      className="grid gap-4 sm:grid-cols-2"
      onSubmit={(e) => {
        e.preventDefault();
        const fd = new FormData(e.currentTarget);
        startTransition(() => action(fd));
      }}
    >
      {state && !state.ok && <div className="sm:col-span-2"><FormMessage state={state} /></div>}
      <Field label="Service" name="name" required maxLength={120} defaultValue={item?.name} placeholder="e.g. Hostinger" errors={fe?.name} />
      <Field label="Type" name="category">
        <NativeSelect id="f-category" name="category" defaultValue={item?.category ?? "SOFTWARE"}>{SUBSCRIPTION_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>)}</NativeSelect>
      </Field>
      <Field label="Plan / details" name="plan" maxLength={160} defaultValue={item?.plan ?? ""} placeholder="e.g. Business hosting, 3 SIMs" errors={fe?.plan} />
      <Field label="Bought with email" name="accountEmail" type="email" maxLength={160} defaultValue={item?.accountEmail ?? ""} errors={fe?.accountEmail} />
      <Field label="Purchase date" name="purchasedOn" type="date" defaultValue={item?.purchasedOn ?? ""} errors={fe?.purchasedOn} />
      <Field label="Expiry / renewal date" name="renewsOn" type="date" defaultValue={item?.renewsOn ?? ""} errors={fe?.renewsOn} hint={`Reminders start ${REMIND_DAYS} days before`} />
      <Field label="Billed" name="cycle">
        <NativeSelect id="f-cycle" name="cycle" defaultValue={item?.cycle ?? "MONTHLY"}>{BILLING_CYCLES.map((c) => <option key={c} value={c}>{CYCLE_LABEL[c]}</option>)}</NativeSelect>
      </Field>
      <Field label="Renewal" name="autoRenew">
        <NativeSelect id="f-autoRenew" name="autoRenew" defaultValue={item?.autoRenew ? "1" : "0"}>
          <option value="0">We renew it by hand</option>
          <option value="1">Auto-renews from the card</option>
        </NativeSelect>
      </Field>
      <div className="grid gap-1.5">
        <Label htmlFor="f-cost">Cost per renewal</Label>
        <div className="flex gap-2">
          <NativeSelect name="currency" aria-label="Currency" defaultValue={item?.currency ?? "USD"} className="w-24">{SUBSCRIPTION_CURRENCIES.map((c) => <option key={c} value={c}>{c}</option>)}</NativeSelect>
          <input id="f-cost" name="cost" type="number" step="0.01" min="0" defaultValue={item?.cost ?? ""} className="h-9 w-full min-w-0 rounded-md border border-input bg-transparent px-3 text-sm dark:bg-input/30" />
        </div>
        <FieldError errors={fe?.cost} />
      </div>
      <Field label="Website" name="website" maxLength={200} defaultValue={item?.website ?? ""} placeholder="hostinger.com" errors={fe?.website} />
      <Field label="Card used" name="cardName" maxLength={80} defaultValue={item?.cardName ?? ""} placeholder="e.g. Lloyds Visa" errors={fe?.cardName} />
      <Field label="Card: last 4 digits" name="cardLast4" inputMode="numeric" maxLength={4} pattern="\d{4}" title="4 digits" autoComplete="off" defaultValue={item?.cardLast4 ?? ""} errors={fe?.cardLast4} hint="Never the full card number" />
      <div className="grid gap-1.5 sm:col-span-2">
        <Label htmlFor="f-notes">Notes</Label>
        <Textarea id="f-notes" name="notes" rows={2} maxLength={1000} defaultValue={item?.notes ?? ""} placeholder="Please do not write passwords here" />
        <FieldError errors={fe?.notes} />
      </div>
      <div className="sm:col-span-2">
        <Button type="submit" disabled={pending}>{pending && <Loader2 className="size-4 animate-spin" />}{item ? "Save" : "Add service"}</Button>
      </div>
    </form>
  );
}

function SubscriptionDialog({ item, open, setOpen }: { item?: SubscriptionValues; open: boolean; setOpen: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{item ? `Edit ${item.name}` : "Add a service"}</DialogTitle>
          <DialogDescription>What was bought, with which email and card, and when it has to be renewed.</DialogDescription>
        </DialogHeader>
        <SubscriptionForm item={item} onSaved={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

export function AddSubscriptionButton() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button onClick={() => setOpen(true)}><Plus className="size-4" /> Add service</Button>
      <SubscriptionDialog open={open} setOpen={setOpen} />
    </>
  );
}

/** `nextDate`: the date "Renewed" would move to, or null when the date has to be typed in. */
export function SubscriptionActions({ item, nextDate }: { item: SubscriptionValues; nextDate: string | null }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const run = (fn: () => Promise<ActionResult>) =>
    start(async () => {
      const r = await fn();
      if (r.ok) toast.success(r.message);
      else toast.error(r.error);
    });
  return (
    <div className="flex items-center justify-end gap-1">
      <DropdownMenu>
        <DropdownMenuTrigger asChild><Button size="icon" variant="ghost" disabled={pending} aria-label={`Actions for ${item.name}`}>{pending ? <Loader2 className="size-4 animate-spin" /> : <MoreHorizontal className="size-4" />}</Button></DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {item.renewsOn && !item.cancelled && (
            <DropdownMenuItem
              onSelect={() => {
                if (!nextDate) return setOpen(true);
                if (confirm(`Has ${item.name} been paid? The next renewal date becomes ${nextDate}.`)) run(() => renewSubscriptionAction(item.id));
              }}
            >
              <Check className="size-4" /> Mark as renewed
            </DropdownMenuItem>
          )}
          <DropdownMenuItem onSelect={() => setOpen(true)}><Pencil className="size-4" /> Edit</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => run(() => cancelSubscriptionAction(item.id, !item.cancelled))}>
            {item.cancelled ? <ArchiveRestore className="size-4" /> : <Archive className="size-4" />} {item.cancelled ? "Use again" : "No longer used"}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onSelect={() => { if (confirm(`Delete ${item.name}? This cannot be undone.`)) run(() => deleteSubscriptionAction(item.id)); }}>
            <Trash2 className="size-4" /> Delete
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <SubscriptionDialog item={item} open={open} setOpen={setOpen} />
    </div>
  );
}
