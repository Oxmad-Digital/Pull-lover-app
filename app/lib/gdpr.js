// app/lib/gdpr.js
// Droits RGPD côté serveur : effacement complet des données d'une personne, et purge
// automatique des données dont la durée de conservation est dépassée (voir
// app/api/cron/purge-donnees, lancé chaque nuit). Les durées sont reprises dans la
// politique de confidentialité : les modifier ici impose de mettre la page à jour.

import crypto from "crypto";
import { getClient } from "@/app/lib/db";
import { deleteFromR2 } from "@/app/lib/r2";

export const RETENTION = {
  // Compte ou fiche client sans connexion ni commande depuis ce délai : effacé
  inactiveYears: 3,
  // Compte dont l'adresse e-mail n'a jamais été vérifiée : supprimé
  unverifiedDays: 7,
  // Étiquette d'expédition (PDF avec nom et adresse) : supprimée après l'envoi
  labelMonths: 6,
  // Mesure d'audience : recommandation CNIL, 13 mois
  pageViewDays: 395,
};

// Commandes pas encore expédiées : effacer le client empêcherait de les livrer
const OPEN_ORDER_STATUSES = ["pending", "processing", "paid"];

const ANONYMIZED_DOMAIN = "anonymized.local";
const labelKey = (orderId) => `shipping-labels/order_${orderId}.pdf`;

export class ErasureBlockedError extends Error {
  constructor(message) {
    super(message);
    this.name = "ErasureBlockedError";
  }
}

/**
 * Efface toutes les données personnelles liées à une adresse e-mail : compte, avis, fiche
 * client, identité et adresse dans les commandes, étiquettes et avatar stockés sur R2.
 * Les commandes restent (montants, dates, produits) pour la comptabilité, sans rien qui
 * permette d'identifier le client ; seul le pays de livraison est gardé pour les statistiques.
 *
 * @param {string} email
 * @param {{ customerId?: string }} [options] fiche client visée depuis l'admin (sert à nommer l'anonyme)
 * @returns {Promise<{ account: boolean, reviews: number, orders: number, customer: "deleted" | "anonymized" | null }>}
 */
export async function eraseCustomerData(email, { customerId } = {}) {
  const normalized = String(email || "").trim().toLowerCase();
  if (!normalized || normalized.endsWith(`@${ANONYMIZED_DOMAIN}`)) {
    throw new ErasureBlockedError("Adresse e-mail absente ou déjà anonymisée.");
  }

  const sql = getClient();
  const [users, openOrders, labelled, customers] = await Promise.all([
    sql.query(`SELECT id, data->>'role' AS role, data->>'avatarKey' AS "avatarKey" FROM users WHERE lower(data->>'email') = $1`, [normalized]),
    sql.query(
      `SELECT count(*)::int AS n FROM orders WHERE lower(data#>>'{customer,email}') = $1 AND data->>'status' = ANY($2)`,
      [normalized, OPEN_ORDER_STATUSES]
    ),
    sql.query(
      `SELECT id FROM orders WHERE lower(data#>>'{customer,email}') = $1 AND data#>>'{delivery,labelUrl}' IS NOT NULL`,
      [normalized]
    ),
    sql.query(`SELECT id FROM customers WHERE lower(data->>'email') = $1`, [normalized]),
  ]);

  if (users.some((user) => user.role === "admin")) {
    throw new ErasureBlockedError("Un compte administrateur ne peut pas être effacé ainsi.");
  }
  if (openOrders[0].n > 0) {
    throw new ErasureBlockedError(
      `${openOrders[0].n} commande(s) pas encore expédiée(s) : expédiez-les ou annulez-les avant l'effacement.`
    );
  }

  const [{ n: orderCount }] = await sql.query(
    `SELECT count(*)::int AS n FROM orders WHERE lower(data#>>'{customer,email}') = $1`,
    [normalized]
  );

  // Identifiant de l'anonyme : celui de la fiche client si elle existe, pour que l'admin
  // retrouve les commandes rattachées à la fiche anonymisée
  const anonId = customerId || customers[0]?.id || crypto.randomUUID();
  const anonEmail = `deleted_${anonId}@${ANONYMIZED_DOMAIN}`;
  const anonLastname = `Anonyme #${String(anonId).slice(-6).toUpperCase()}`;
  const stamp = `[Anonymisé le ${new Date().toLocaleDateString("fr-FR")}]`;
  const userIds = users.map((user) => user.id);

  const queries = [
    // Avis publiés depuis le compte
    sql.query(`DELETE FROM reviews WHERE data->>'userId' = ANY($1) RETURNING 1`, [userIds]),
    sql.query(`DELETE FROM users WHERE id = ANY($1::uuid[])`, [userIds]),
    // Commandes : identité, contact, adresse et suivi transporteur retirés
    sql.query(
      `UPDATE orders SET data = jsonb_set(
         jsonb_set(data, '{customer}', jsonb_build_object(
           'firstname', 'Client', 'lastname', $2::text, 'email', $3::text,
           'phone', '', 'company', '', 'address', '', 'postalCode', '', 'city', '',
           'country', coalesce(data#>>'{customer,country}', ''),
           'isAnonymized', true
         )),
         '{delivery}',
         (CASE WHEN jsonb_typeof(data->'delivery') = 'object' THEN data->'delivery' ELSE '{}'::jsonb END)
           || jsonb_build_object('trackingNumber', NULL, 'trackingUrl', NULL, 'labelUrl', NULL)
       ), updated_at = now()
       WHERE lower(data#>>'{customer,email}') = $1`,
      [normalized, anonLastname, anonEmail]
    ),
    sql.query(`DELETE FROM newsletter_subscribers WHERE lower(data->>'email') = $1`, [normalized]),
    // Compteurs anti-abus indexés par e-mail (login:account:, forgot:email:, verify:)
    sql.query(`DELETE FROM rate_limits WHERE right(key, length($1) + 1) = ':' || $1`, [normalized]),
  ];

  let customer = null;
  if (customers.length) {
    if (orderCount > 0) {
      // Fiche gardée (statistiques de l'admin) mais vidée de toute donnée personnelle
      queries.push(sql.query(
        `UPDATE customers SET data = data || jsonb_build_object(
           'firstname', 'Client', 'lastname', $2::text, 'email', $3::text,
           'phone', NULL, 'city', NULL, 'address', NULL, 'notes', $4::text,
           'status', 'deleted', 'deletedAt', now()
         ), updated_at = now()
         WHERE id = ANY($1::uuid[])`,
        [customers.map((c) => c.id), anonLastname, anonEmail, stamp]
      ));
      customer = "anonymized";
    } else {
      queries.push(sql.query(`DELETE FROM customers WHERE id = ANY($1::uuid[])`, [customers.map((c) => c.id)]));
      customer = "deleted";
    }
  }

  const results = await sql.transaction(queries);

  // Fichiers sur R2 : après la base, pour ne jamais garder une commande pointant vers un
  // fichier supprimé. Un échec est journalisé (sans e-mail) et rattrapé à la main.
  const files = [
    ...users.map((user) => user.avatarKey).filter((key) => key?.startsWith("avatars/")),
    ...labelled.map((order) => labelKey(order.id)),
  ];
  const failures = (await Promise.allSettled(files.map((key) => deleteFromR2(key)))).filter((r) => r.status === "rejected");
  if (failures.length) console.error(`RGPD : ${failures.length} fichier(s) R2 non supprimé(s) pour l'anonyme ${anonId}`);

  return { account: userIds.length > 0, reviews: results[0].length, orders: orderCount, customer };
}

/**
 * Supprime ce qui a dépassé sa durée de conservation. Idempotent : peut tourner plusieurs
 * fois de suite sans effet de bord. Retourne un bilan chiffré (aucune donnée personnelle).
 */
export async function purgeExpiredData({ batchSize = 100 } = {}) {
  const sql = getClient();
  const report = { unverifiedAccounts: 0, prospectRecords: 0, inactivePeople: 0, blocked: 0, labels: 0, pageViewsScrubbed: 0, pageViewsDeleted: 0 };

  // 1. Comptes jamais vérifiés (et la fiche client créée à l'inscription, si aucune commande)
  const [unverified] = await sql.query(
    `WITH gone AS (
       DELETE FROM users
       WHERE coalesce(data->>'role', 'customer') <> 'admin'
         -- Valeur explicitement fausse : un ancien compte sans ce champ n'est pas visé
         AND data->>'emailVerified' = 'false'
         AND created_at < now() - make_interval(days => $1)
       RETURNING lower(data->>'email') AS email
     ), fiches AS (
       DELETE FROM customers c USING gone
       WHERE lower(c.data->>'email') = gone.email
         AND NOT EXISTS (SELECT 1 FROM orders o WHERE lower(o.data#>>'{customer,email}') = gone.email)
       RETURNING c.id
     )
     SELECT (SELECT count(*) FROM gone)::int AS users, (SELECT count(*) FROM fiches)::int AS customers`,
    [RETENTION.unverifiedDays]
  );
  report.unverifiedAccounts = unverified.users;
  report.prospectRecords = unverified.customers;

  // 2. Personnes sans connexion ni commande depuis RETENTION.inactiveYears
  const isoDate = (field) => `CASE WHEN data->>'${field}' ~ '^\\d{4}-\\d{2}-\\d{2}' THEN (data->>'${field}')::timestamptz END`;
  const inactive = await sql.query(
    `WITH activity AS (
       SELECT lower(data->>'email') AS email, greatest(created_at, ${isoDate("lastLoginAt")}) AS at,
              coalesce(data->>'role', 'customer') AS role
       FROM users
       UNION ALL
       SELECT lower(data->>'email'), greatest(created_at, ${isoDate("lastOrderAt")}), 'customer'
       FROM customers WHERE coalesce(data->>'status', '') <> 'deleted'
       UNION ALL
       SELECT lower(data#>>'{customer,email}'), created_at, 'customer'
       FROM orders WHERE coalesce(data#>>'{customer,isAnonymized}', 'false') <> 'true'
     )
     SELECT email FROM activity
     WHERE email IS NOT NULL AND email <> '' AND email NOT LIKE '%@${ANONYMIZED_DOMAIN}'
     GROUP BY email
     HAVING bool_and(role <> 'admin') AND max(at) < now() - make_interval(years => $1)
     LIMIT $2`,
    [RETENTION.inactiveYears, batchSize]
  );
  for (const { email } of inactive) {
    try {
      await eraseCustomerData(email);
      report.inactivePeople++;
    } catch (error) {
      report.blocked++;
      // Pas d'e-mail dans les logs : seulement la raison
      console.error("RGPD purge : effacement impossible :", error.message);
    }
  }

  // 3. Étiquettes d'expédition des colis envoyés depuis plus de RETENTION.labelMonths
  const oldLabels = await sql.query(
    `SELECT id FROM orders
     WHERE data#>>'{delivery,labelUrl}' IS NOT NULL
       AND data#>>'{delivery,shippedAt}' ~ '^\\d{4}-\\d{2}-\\d{2}'
       AND (data#>>'{delivery,shippedAt}')::timestamptz < now() - make_interval(months => $1)
     LIMIT $2`,
    [RETENTION.labelMonths, batchSize]
  );
  for (const { id } of oldLabels) {
    try {
      await deleteFromR2(labelKey(id));
      await sql.query(
        `UPDATE orders SET data = jsonb_set(data, '{delivery,labelUrl}', 'null'::jsonb), updated_at = now() WHERE id = $1`,
        [id]
      );
      report.labels++;
    } catch (error) {
      console.error("RGPD purge : étiquette non supprimée :", error.message);
    }
  }

  // 4. Mesure d'audience : vues de plus de 13 mois supprimées
  const deletedViews = await sql.query(
    `DELETE FROM page_views WHERE day < current_date - $1::int RETURNING 1`,
    [RETENTION.pageViewDays]
  );
  report.pageViewsDeleted = deletedViews.length;

  // Puis les identifiants des jours passés sont remplacés par une valeur
  // tirée d'un sel aléatoire jamais conservé. Les visiteurs uniques par jour restent comptables,
  // mais plus personne (même avec NEXTAUTH_SECRET) ne peut relier une ligne à une IP.
  const scrubbed = await sql.query(
    `WITH salt AS (SELECT gen_random_uuid()::text AS s)
     UPDATE page_views SET visitor_hash = 'a:' || left(md5(salt.s || visitor_hash), 30)
     FROM salt
     WHERE day < current_date AND visitor_hash NOT LIKE 'a:%'
     RETURNING 1`
  );
  report.pageViewsScrubbed = scrubbed.length;

  await sql.query(`DELETE FROM rate_limits WHERE reset_at < now()`);

  return report;
}
