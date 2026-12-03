// app/api/cron/purge-donnees/route.js
// Purge RGPD quotidienne (schedule « purge-donnees » dans vercel.json). Fonction privée : le
// déclencheur schedule/v1beta la réserve au planificateur Vercel, elle n'a pas d'URL publique.
// Lancer à la main : vercel schedules invoke purge-donnees
export const runtime = "nodejs";

import { handleSchedule } from "@vercel/schedules";
import { purgeExpiredData } from "@/app/lib/gdpr";

export const POST = handleSchedule(async (metadata) => {
  const report = await purgeExpiredData();
  // Bilan chiffré uniquement : aucune donnée personnelle dans les logs
  console.log(`RGPD purge ${metadata.executionId} :`, JSON.stringify(report));
});
