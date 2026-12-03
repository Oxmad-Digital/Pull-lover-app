// app/api/cron/nightly/route.js
// Tâche nocturne (schedule « nightly » dans vercel.json), 3 h 30 UTC, après la fin du jour UTC
// mesuré. C'est le seul réveil volontaire de Neon de la journée. Fonction privée : le
// déclencheur schedule/v1beta la réserve au planificateur Vercel, elle n'a pas d'URL publique.
// Lancer à la main : vercel schedules invoke nightly
export const runtime = "nodejs";
export const maxDuration = 300;

import { handleSchedule } from "@vercel/schedules";
import { flushStatsBuffer } from "@/app/lib/statsBuffer";
import { purgeExpiredData } from "@/app/lib/gdpr";

// Chaque étape est rejouable : une double livraison est sans effet
export const POST = handleSchedule(async (metadata) => {
  // Le tampon d'audience d'abord : la purge rend anonymes les identifiants de la veille,
  // elle doit voir toutes ses pages vues
  const flushed = await flushStatsBuffer();
  const report = await purgeExpiredData();
  // Bilan chiffré uniquement : aucune donnée personnelle dans les logs
  console.log(`nightly ${metadata.executionId} :`, JSON.stringify({ flushed, ...report }));
});
