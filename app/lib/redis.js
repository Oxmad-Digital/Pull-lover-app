// app/lib/redis.js
// Upstash Redis (Vercel Marketplace, ressource pull-lover-stats) : tampon de la mesure
// d'audience, pour qu'une visite ne réveille jamais Neon. Accepte les noms posés par
// l'intégration Vercel (KV_*) ou par Upstash directement.

import { Redis } from "@upstash/redis";

const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;

/** null : Redis non configuré (local, préprod) — les pages vues vont alors directement en base. */
export const redis = url && token ? new Redis({ url, token }) : null;
