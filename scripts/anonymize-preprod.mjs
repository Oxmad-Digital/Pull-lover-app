// Anonymise les données personnelles d'une branche Neon copiée depuis la prod
// (préprod, dev). À lancer juste après la création ou un « Reset from parent ».
//
//   node scripts/anonymize-preprod.mjs .env.preprod --confirm
//
// La base visée est lue dans le fichier passé en argument (DATABASE_URL), jamais
// dans .env.local : le script refuse de tourner si elle pointe sur le même endpoint
// Neon que .env / .env.local ou que PROD_DATABASE_HOST.
import { readFile } from "node:fs/promises";
import { randomBytes } from "node:crypto";
import { setDefaultAutoSelectFamily } from "node:net";
import bcrypt from "bcryptjs";
import { neon } from "@neondatabase/serverless";

// Même correctif que scripts/migrate.mjs : l'IPv6 annoncé par Neon n'est pas routable ici.
setDefaultAutoSelectFamily(false);

const [envFile, flag] = process.argv.slice(2);
if (!envFile || flag !== "--confirm") {
  console.error("Usage : node scripts/anonymize-preprod.mjs <fichier .env de la branche> --confirm");
  process.exit(1);
}

function readDatabaseUrl(content) {
  const line = content.split("\n").find((l) => /^\s*DATABASE_URL\s*=/.test(l));
  if (!line) return null;
  return line.replace(/^\s*DATABASE_URL\s*=\s*/, "").trim().replace(/^["']|["']$/g, "");
}

const endpoint = (url) => new URL(url).hostname.replace("-pooler", "");

const targetUrl = readDatabaseUrl(await readFile(envFile, "utf8"));
if (!targetUrl) throw new Error(`Aucun DATABASE_URL dans ${envFile}.`);
const targetHost = endpoint(targetUrl);

// Garde-fou : l'endpoint de prod ne doit jamais être anonymisé.
const prodHosts = [];
for (const file of [".env", ".env.local", ".env.production"]) {
  const url = await readFile(file, "utf8").then(readDatabaseUrl, () => null);
  if (url) prodHosts.push(endpoint(url));
}
if (process.env.PROD_DATABASE_HOST) prodHosts.push(process.env.PROD_DATABASE_HOST.replace("-pooler", ""));
if ([".env", ".env.local", ".env.production"].includes(envFile.replace(/^\.\//, "")) || prodHosts.includes(targetHost)) {
  throw new Error(`Refusé : ${targetHost} est (ou peut être) l'endpoint de la base de prod.`);
}

const sql = neon(targetUrl);
// Mot de passe inconnu de tous : les comptes clients anonymisés ne peuvent plus se connecter.
const lockedHash = await bcrypt.hash(randomBytes(32).toString("hex"), 12);

console.log(`Anonymisation de ${targetHost}…`);
await sql.transaction([
  // Comptes clients. Les administrateurs sont gardés pour pouvoir tester l'admin.
  sql`UPDATE users SET data = data || jsonb_build_object(
        'email', 'client-' || id || '@preprod.invalid',
        'name', 'Client ' || left(id::text, 6),
        'password', ${lockedHash}::text,
        'passwordHistory', '[]'::jsonb,
        'phone', NULL,
        'address', '{}'::jsonb,
        'avatar', NULL, 'avatarKey', NULL, 'avatarPublicId', NULL,
        'lastLoginIP', NULL,
        'resetToken', NULL, 'resetTokenExpiry', NULL,
        'verificationToken', NULL, 'verificationTokenExpiry', NULL
      ), updated_at = now()
      WHERE coalesce(data->>'role', 'customer') <> 'admin'`,
  // Fiches clients de l'admin. La ville reste pour garder des statistiques réalistes.
  sql`UPDATE customers SET data = data || jsonb_build_object(
        'email', 'fiche-' || id || '@preprod.invalid',
        'firstname', 'Client',
        'lastname', left(id::text, 6),
        'phone', '',
        'address', '1 rue de la Préprod',
        'notes', ''
      ), updated_at = now()`,
  // Commandes : identité, contact et adresse. Code postal, ville et pays restent
  // pour que les tarifs de livraison se calculent comme en prod.
  sql`UPDATE orders SET data = jsonb_set(
        data || jsonb_build_object(
          -- Identifiant Stripe live : avec lui, un remboursement en préprod
          -- toucherait le vrai paiement du client.
          'stripePaymentId', NULL
        ),
        '{customer}',
        coalesce(data->'customer', '{}'::jsonb) || jsonb_build_object(
          'firstname', 'Client',
          'lastname', 'Test',
          'email', 'commande-' || id || '@preprod.invalid',
          'phone', '',
          'company', '',
          'address', '1 rue de la Préprod'
        )
      ), updated_at = now()`,
  // Suivi et étiquettes SendCloud réels : liens vers de vrais colis.
  sql`UPDATE orders SET data = jsonb_set(data, '{delivery}', data->'delivery' || jsonb_build_object(
        'trackingNumber', CASE WHEN data#>>'{delivery,trackingNumber}' IS NULL THEN NULL ELSE 'TEST-' || left(id::text, 8) END,
        'trackingUrl', NULL,
        'labelUrl', NULL
      )), updated_at = now()
      WHERE jsonb_typeof(data->'delivery') = 'object'`,
  sql`UPDATE reviews SET data = data || jsonb_build_object('name', 'Client ' || left(id::text, 6)), updated_at = now()`,
  sql`DELETE FROM newsletter_subscribers`,
  // Données transitoires sans intérêt pour les tests.
  sql`DELETE FROM rate_limits`,
]);

const [check] = await sql`
  SELECT
    (SELECT count(*)::int FROM users WHERE coalesce(data->>'role', 'customer') <> 'admin' AND data->>'email' NOT LIKE '%@preprod.invalid') AS users,
    (SELECT count(*)::int FROM customers WHERE data->>'email' NOT LIKE '%@preprod.invalid') AS customers,
    (SELECT count(*)::int FROM orders WHERE data#>>'{customer,email}' NOT LIKE '%@preprod.invalid' OR data->>'stripePaymentId' IS NOT NULL) AS orders`;
if (check.users || check.customers || check.orders) {
  throw new Error(`Vérification échouée : ${check.users} compte(s), ${check.customers} fiche(s) client et ${check.orders} commande(s) non anonymisés.`);
}
const [admins] = await sql`SELECT count(*)::int AS n FROM users WHERE data->>'role' = 'admin'`;
console.log(`Terminé. Clients et commandes anonymisés ; ${admins.n} compte(s) admin conservé(s).`);
