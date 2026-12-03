// app/api/oxmad/usage/route.js
// Route d'usage lue chaque nuit par l'ERP Oxmad Digital (suivi de la consommation du contrat de
// maintenance). Lecture seule, totaux anonymes : visites du mois et e-mails envoyés par Plunk.
// GET ?month=AAAA-MM, Authorization: Bearer <OXMAD_USAGE_TOKEN>
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

import { USAGE_MONTH_RE, usageAuthorized } from "@/app/lib/usage.mjs";
import { monthEmails, monthVisits } from "@/app/lib/usage";

export async function GET(request) {
  if (!usageAuthorized(request.headers.get("authorization"), process.env.OXMAD_USAGE_TOKEN)) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const month = new URL(request.url).searchParams.get("month") ?? "";
  if (!USAGE_MONTH_RE.test(month)) return Response.json({ error: "month" }, { status: 400 });
  try {
    const [visits, emails] = await Promise.all([monthVisits(month), monthEmails(month)]);
    return Response.json({ month, visits, emails }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("USAGE : relevé impossible :", error.message);
    return Response.json({ error: "unavailable" }, { status: 500 });
  }
}
