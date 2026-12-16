import Link from "next/link";
import { redirect } from "next/navigation";
import { ArrowRight, ChartNoAxesCombined, CreditCard, Info, Network } from "lucide-react";
import { navigationFor, type NavApp } from "@/components/app-shell/nav";
import { Topbar } from "@/components/app-shell/topbar";
import { formatDateTime } from "@/lib/format";
import { cn } from "@/lib/utils";
import { requireActor } from "@/server/auth/session";
import { db } from "@/server/db";
import { logoUrl } from "@/server/services/branding";
import { notificationsFor } from "@/server/services/notifications";
import { getCompany } from "@/server/services/organisation";

export const metadata = { title: "Home" };

type Module = {
  app: NavApp; title: string; subtitle: string; href: string; features: string[];
  icon: React.ComponentType<{ className?: string }>; tile: string; button: string;
};

const MODULES: Module[] = [
  {
    app: "hcm", title: "HCM", subtitle: "Human Capital Management", href: "/dashboard", icon: Network,
    features: ["Employees", "Attendance & leave", "Payroll & payslips", "Loans & reports"],
    tile: "from-blue-500 to-blue-700 shadow-blue-600/30", button: "bg-blue-600 hover:bg-blue-700",
  },
  {
    app: "sales", title: "Sales", subtitle: "Sales & Invoicing", href: "/sales", icon: ChartNoAxesCombined,
    features: ["Sales tracking", "Invoices", "Clients", "Invoice settings"],
    tile: "from-emerald-500 to-emerald-700 shadow-emerald-600/30", button: "bg-emerald-700 hover:bg-emerald-800",
  },
  {
    app: "billing", title: "Billing", subtitle: "Company Subscriptions", href: "/billing", icon: CreditCard,
    features: ["Subscriptions", "Renewal dates", "Renewal reminders", "Costs & payment cards"],
    tile: "from-violet-500 to-violet-700 shadow-violet-600/30", button: "bg-violet-600 hover:bg-violet-700",
  },
];

/** First page for the Super Admin: choose HCM, Sales or Billing. Everyone else starts on their dashboard. */
export default async function HomePage() {
  const actor = await requireActor();
  if (actor.roleKey !== "SUPER_ADMIN") redirect("/dashboard");
  const [company, notifications, lastPunch] = await Promise.all([
    getCompany(),
    notificationsFor(actor),
    db.rawPunch.findFirst({ orderBy: { punchedAt: "desc" }, select: { punchedAt: true } }),
  ]);
  const sections = navigationFor(actor, notifications.navBadges, { hasOwnLoans: notifications.hasOwnLoans });
  const modules = MODULES.filter((m) => sections.some((s) => s.app === m.app));

  return (
    <div className="flex min-h-dvh flex-col">
      <Topbar
        showBrand
        sections={sections}
        notifications={notifications}
        companyShortName={company.shortName}
        logoUrl={logoUrl(company)}
        user={{ displayName: actor.displayName, roleName: actor.roleName, email: actor.email, hasProfile: !!actor.employeeId }}
      />
      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center px-4 py-10">
        <p className="rounded-full bg-accent px-3 py-1 text-[11px] font-semibold uppercase tracking-wider text-accent-foreground">{actor.roleName} portal</p>
        <h1 className="mt-4 text-center text-3xl font-bold tracking-tight">Welcome back, {actor.displayName}</h1>
        <p className="mt-2 text-center text-sm text-muted-foreground">Choose where you want to work.</p>

        <div className="mt-10 grid w-full gap-5 md:grid-cols-3">
          {modules.map(({ app, title, subtitle, href, features, icon: Icon, tile, button }) => (
            <section key={app} aria-labelledby={`module-${app}`} className="flex flex-col rounded-xl border bg-card p-5 shadow-sm">
              <span aria-hidden className={cn("mx-auto flex size-24 items-center justify-center rounded-2xl bg-gradient-to-br text-white shadow-lg", tile)}>
                <Icon className="size-12" />
              </span>
              <h2 id={`module-${app}`} className="mt-5 text-center text-xl font-semibold">{title}</h2>
              <p className="text-center text-sm text-muted-foreground">{subtitle}</p>
              <ul className="mb-6 mt-5 list-disc space-y-2 pl-6 text-sm marker:text-muted-foreground">
                {features.map((f) => <li key={f}>{f}</li>)}
              </ul>
              <Link href={href} aria-label={`Open ${title}`} className={cn("mt-auto flex h-10 items-center justify-center gap-2 rounded-md text-sm font-semibold text-white transition-colors", button)}>
                Open {title} <ArrowRight className="size-4" />
              </Link>
            </section>
          ))}
        </div>

        <p className="mt-8 flex items-center gap-2 rounded-lg border bg-card px-4 py-2.5 text-xs text-muted-foreground">
          <Info className="size-4 shrink-0" />
          <span>
            Logged in as <strong className="font-semibold text-foreground">{actor.roleName}</strong>
            {lastPunch && <> · Attendance synced up to {formatDateTime(lastPunch.punchedAt)}</>}
          </span>
        </p>
      </main>
    </div>
  );
}
