"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";

/** Filters the list while typing; the search stays in the address, so a refresh keeps it. */
export function BillingSearch({ q, unused }: { q: string; unused: boolean }) {
  const router = useRouter();
  const pathname = usePathname();
  const [value, setValue] = useState(q);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const go = (text: string) => {
    clearTimeout(timer.current);
    const params = new URLSearchParams({ ...(unused ? { view: "unused" } : {}), ...(text.trim() ? { q: text.trim() } : {}) });
    router.replace(params.size ? `${pathname}?${params}` : pathname, { scroll: false });
  };

  return (
    <form role="search" className="relative w-full sm:w-80" onSubmit={(e) => { e.preventDefault(); go(value); }}>
      <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        type="search" value={value} maxLength={80} placeholder="Search service, email or card" aria-label="Search services" className="pl-9"
        onChange={(e) => {
          const text = e.target.value;
          setValue(text);
          clearTimeout(timer.current);
          timer.current = setTimeout(() => go(text), 250);
        }}
      />
    </form>
  );
}
