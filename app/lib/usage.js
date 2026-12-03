// app/lib/usage.js
// Totaux mensuels anonymes lus par l'ERP Oxmad Digital (route /api/oxmad/usage) pour le suivi
// du contrat de maintenance : visiteurs uniques et e-mails envoyés. Aucune donnée personnelle.

import { getClient } from "@/app/lib/db";
import { localMonth } from "@/app/lib/usage.mjs";
import { tryFlushStatsBuffer } from "@/app/lib/statsBuffer";

/**
 * Visiteurs uniques par jour, additionnés sur le mois : même définition que la page
 * Statistiques de l'admin (jours UTC de page_views, identifiants propres à chaque jour).
 */
export async function monthVisits(month) {
  // Mois en cours : la base est réveillée par la lecture de toute façon, on verse d'abord le
  // tampon Redis pour un total à date
  if (month === new Date().toISOString().slice(0, 7)) await tryFlushStatsBuffer();
  const [row] = await getClient().query(
    `SELECT coalesce(sum(n), 0)::int AS visits FROM (
       SELECT count(DISTINCT visitor_hash) AS n FROM page_views
       WHERE day >= ($1 || '-01')::date AND day < ($1 || '-01')::date + interval '1 month'
       GROUP BY day
     ) d`,
    [month]
  );
  return Number(row?.visits ?? 0);
}

/** E-mails acceptés par Plunk dans le mois (heure de Madagascar). */
export async function monthEmails(month) {
  const [row] = await getClient().query(`SELECT sent FROM email_monthly_usage WHERE month = $1`, [month]);
  return Number(row?.sent ?? 0);
}

/** Compte un e-mail accepté par Plunk (aucun destinataire stocké). Ne fait jamais échouer l'envoi. */
export async function countSentEmail(now = new Date()) {
  try {
    await getClient().query(
      `INSERT INTO email_monthly_usage (month, sent) VALUES ($1, 1)
       ON CONFLICT (month) DO UPDATE SET sent = email_monthly_usage.sent + 1`,
      [localMonth(now)]
    );
  } catch (error) {
    console.error("USAGE : e-mail envoyé non compté :", error.message);
  }
}
