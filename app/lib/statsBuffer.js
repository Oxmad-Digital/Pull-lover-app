// app/lib/statsBuffer.js
// Tampon des pages vues dans Upstash Redis : la mesure d'audience n'écrit jamais dans Neon
// pendant la journée, la base peut rester endormie. Le tampon est versé en base par la tâche
// planifiée nocturne (app/api/cron/nightly) et chaque fois que l'admin ouvre les statistiques
// (la base est alors éveillée de toute façon, et les chiffres sont complets).
//
// Clés (préfixées par l'environnement Vercel : une préprod branchée par erreur sur le même
// Redis ne viderait jamais le tampon de la production dans sa propre base) :
//   stats:views              hash id -> page vue (JSON), rempli pendant la journée
//   stats:durations          hash id -> temps passé (ms), envoyé quand la page est quittée
//   stats:*:pending          copies figées pendant un vidage ; restent en place s'il échoue
//   stats:rl:<ip hachée>     compteur de la limite de débit (60 s)
//   stats:flush-lock         verrou : un seul vidage à la fois

import crypto from "crypto";
import { getClient } from "@/app/lib/db";
import { redis } from "@/app/lib/redis";

const PREFIX = `${process.env.VERCEL_ENV ?? "development"}:stats`;
const VIEWS_KEY = `${PREFIX}:views`;
const DURATIONS_KEY = `${PREFIX}:durations`;
const PENDING_VIEWS_KEY = `${PREFIX}:views:pending`;
const PENDING_DURATIONS_KEY = `${PREFIX}:durations:pending`;
const LOCK_KEY = `${PREFIX}:flush-lock`;
const LOCK_TTL_SECONDS = 300;
const BATCH_SIZE = 1000;

// Limite de débit et mise en tampon en un seul aller-retour : la vue n'est écrite que si
// l'IP n'a pas dépassé ARGV[2] pages vues dans la minute.
const BUFFER_SCRIPT = `
local n = redis.call('INCR', KEYS[1])
if n == 1 then redis.call('EXPIRE', KEYS[1], ARGV[1]) end
if n > tonumber(ARGV[2]) then return 0 end
redis.call('HSET', KEYS[2], ARGV[3], ARGV[4])
return 1`;

/**
 * Met la page vue en tampon.
 * @param view { id, day, path, referrer, deviceType, country, visitorHash }
 * @returns {Promise<boolean|null>} true : en tampon ; false : limite de débit dépassée ;
 *   null : Redis non configuré, la route l'écrit alors directement en base.
 */
export async function bufferPageView(view, ip, limitPerMinute) {
  if (!redis) return null;
  // L'IP n'est jamais stockée en clair, même dans la clé éphémère du compteur
  const ipKey = crypto.createHash("sha256").update(ip).digest("hex").slice(0, 32);
  const { id, ...data } = view;
  const stored = await redis.eval(
    BUFFER_SCRIPT,
    [`${PREFIX}:rl:${ipKey}`, VIEWS_KEY],
    ["60", String(limitPerMinute), id, JSON.stringify({ ...data, createdAt: Date.now() })]
  );
  return stored === 1;
}

/**
 * Met en tampon le temps passé sur une vue (la vue peut être encore en tampon ou déjà en
 * base : le vidage gère les deux). Retourne false si Redis n'est pas configuré.
 */
export async function bufferDuration(id, durationMs) {
  if (!redis) return false;
  await redis.hset(DURATIONS_KEY, { [id]: durationMs });
  return true;
}

// Fige atomiquement le tampon : ce qui arrive pendant le vidage repart dans un tampon neuf.
// Renvoie 0 (sans rien déplacer) si un vidage précédent a échoué et attend encore d'être écrit.
const ROTATE_SCRIPT = `
if redis.call('EXISTS', KEYS[3]) == 1 or redis.call('EXISTS', KEYS[4]) == 1 then return 0 end
if redis.call('EXISTS', KEYS[1]) == 1 then redis.call('RENAME', KEYS[1], KEYS[3]) end
if redis.call('EXISTS', KEYS[2]) == 1 then redis.call('RENAME', KEYS[2], KEYS[4]) end
return 1`;

const chunks = (rows) => {
  const out = [];
  for (let i = 0; i < rows.length; i += BATCH_SIZE) out.push(rows.slice(i, i + BATCH_SIZE));
  return out;
};

// Écrit le tampon figé en base en une seule requête HTTP Neon (transaction groupée), puis le
// supprime. Rejouable sans doublon : chaque vue garde son id de tampon (ON CONFLICT DO NOTHING).
async function writePending() {
  const [views, durations] = await Promise.all([
    redis.hgetall(PENDING_VIEWS_KEY),
    redis.hgetall(PENDING_DURATIONS_KEY),
  ]);
  const durationOf = new Map(Object.entries(durations ?? {}).map(([id, ms]) => [id, Number(ms)]));

  const rows = Object.entries(views ?? {}).map(([id, raw]) => {
    // @upstash/redis désérialise le JSON tout seul ; une chaîne reste possible
    const v = typeof raw === "string" ? JSON.parse(raw) : raw;
    const duration = durationOf.get(id) ?? null;
    durationOf.delete(id);
    return { id, ...v, duration };
  });
  // Durées dont la vue est déjà en base (versée par un vidage précédent)
  const updates = [...durationOf].filter(([, ms]) => Number.isFinite(ms) && ms > 0);

  const sql = getClient();
  const queries = [
    ...chunks(rows).map((batch) =>
      sql.query(
        `INSERT INTO page_views (id, day, path, referrer, device_type, country, visitor_hash, duration_ms, created_at)
         SELECT * FROM unnest($1::uuid[], $2::date[], $3::text[], $4::text[], $5::text[], $6::text[], $7::text[], $8::int[], $9::timestamptz[])
         ON CONFLICT (id) DO NOTHING`,
        [
          batch.map((r) => r.id),
          batch.map((r) => r.day),
          batch.map((r) => r.path),
          batch.map((r) => r.referrer),
          batch.map((r) => r.deviceType),
          batch.map((r) => r.country),
          batch.map((r) => r.visitorHash),
          batch.map((r) => r.duration),
          batch.map((r) => new Date(r.createdAt).toISOString()),
        ]
      )
    ),
    ...chunks(updates).map((batch) =>
      sql.query(
        `UPDATE page_views p SET duration_ms = d.ms
         FROM unnest($1::uuid[], $2::int[]) AS d(id, ms)
         WHERE p.id = d.id`,
        [batch.map(([id]) => id), batch.map(([, ms]) => ms)]
      )
    ),
  ];
  if (queries.length > 0) await sql.transaction(queries);

  await redis.del(PENDING_VIEWS_KEY, PENDING_DURATIONS_KEY);
  return { views: rows.length, durations: updates.length };
}

/** Verse tout le tampon dans page_views et retourne le nombre de vues et de durées écrites. */
export async function flushStatsBuffer() {
  const written = { views: 0, durations: 0 };
  if (!redis) return written;
  // Planificateur et page admin peuvent tomber en même temps
  const lockId = crypto.randomUUID();
  if (!(await redis.set(LOCK_KEY, lockId, { nx: true, ex: LOCK_TTL_SECONDS }))) return written;

  try {
    // 2e passage seulement si le reliquat d'un vidage raté a d'abord dû être écrit
    for (let pass = 0; pass < 2; pass++) {
      const rotated = await redis.eval(
        ROTATE_SCRIPT,
        [VIEWS_KEY, DURATIONS_KEY, PENDING_VIEWS_KEY, PENDING_DURATIONS_KEY],
        []
      );
      const { views, durations } = await writePending();
      written.views += views;
      written.durations += durations;
      if (rotated === 1) break;
    }
  } finally {
    if ((await redis.get(LOCK_KEY)) === lockId) await redis.del(LOCK_KEY);
  }
  return written;
}

/** Pour les pages qui lisent les stats : une panne Redis ne doit pas les casser. */
export async function tryFlushStatsBuffer() {
  try {
    await flushStatsBuffer();
  } catch (error) {
    console.error("STATS BUFFER : vidage impossible :", error.message);
  }
}
