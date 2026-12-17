"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { NativeSelect } from "@/components/form";
import { CYCLE_FILTERS, type CycleFilter } from "@/core/subscriptions";

/** Filters the list while typing, and by billing cycle; both stay in the address, so a refresh keeps them. */
export function BillingSearch({
  q,
  unused,
  cycle,
}: {
  q: string;
  unused: boolean;
  cycle: CycleFilter | null;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const [value, setValue] = useState(q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const go = (text: string, by: string | null = cycle) => {
    clearTimeout(timer.current);
    const params = new URLSearchParams({
      ...(unused ? { view: "unused" } : {}),
      ...(text.trim() ? { q: text.trim() } : {}),
      ...(by ? { cycle: by } : {}),
    });
    router.replace(params.size ? `${pathname}?${params}` : pathname, {
      scroll: false,
    });
  };

  return (
    <div className="flex w-full flex-wrap gap-2 sm:w-auto">
      <form
        role="search"
        className="relative w-full sm:w-80"
        onSubmit={(e) => {
          e.preventDefault();
          go(value);
        }}
      >
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          type="search"
          value={value}
          maxLength={80}
          placeholder="Search service, email or card"
          aria-label="Search services"
          className="pl-9"
          onChange={(e) => {
            const text = e.target.value;
            setValue(text);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => go(text), 250);
          }}
        />
      </form>
      <NativeSelect
        aria-label="Billing cycle"
        value={cycle ?? ""}
        className="w-36"
        onChange={(e) => go(value, e.target.value || null)}
      >
        <option value="">All cycles</option>
        {Object.entries(CYCLE_FILTERS).map(([k, label]) => (
          <option key={k} value={k}>
            {label}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}
