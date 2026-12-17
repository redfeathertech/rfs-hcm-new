import { z } from "zod";
import { subscriptionsWorkbook } from "@/server/services/subscriptions";
import { xlsxReport } from "../xlsx-response";

export const dynamic = "force-dynamic";

/** Billing workbook: every subscription with its dates, cost and card. Admin and Manager only (subscription.read). */
export function GET(req: Request) {
  return xlsxReport(req, z.object({}), (actor) => subscriptionsWorkbook(actor));
}
