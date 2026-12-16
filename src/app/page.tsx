import { redirect } from "next/navigation";
import { requireActor } from "@/server/auth/session";

/** The Super Admin starts on the module chooser, everyone else on their dashboard. */
export default async function Home() {
  const actor = await requireActor();
  redirect(actor.roleKey === "SUPER_ADMIN" ? "/home" : "/dashboard");
}
