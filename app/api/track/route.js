export const runtime = "nodejs";

import { NextResponse, userAgent } from "next/server";
import { getToken } from "next-auth/jwt";
import { getClient } from "@/app/lib/db";
import { clientIp, rateLimit } from "@/app/lib/rateLimit";
import { referrerHost, trackedPath } from "@/app/lib/analytics.mjs";
import { signViewId, visitorHash } from "@/app/lib/trackingToken";
import { bufferPageView } from "@/app/lib/statsBuffer";

const MAX_VIEWS_PER_MINUTE = 120;

const ignored = () => NextResponse.json({ ok: true });

/** Enregistre une page vue, envoyée par app/components/Tracker.jsx. */
export async function POST(req) {
  const { isBot, device } = userAgent(req);
  if (isBot) return ignored();
  // Opposition à la mesure exprimée par le navigateur (Global Privacy Control, Do Not Track)
  if (req.headers.get("sec-gpc") === "1" || req.headers.get("dnt") === "1") return ignored();

  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Requête invalide" }, { status: 400 });
  }

  // Chemins inconnus (admin, 404, valeurs forgées) : ignorés sans erreur
  const path = trackedPath(body?.path);
  if (!path) return ignored();

  const host = req.headers.get("host");
  const origin = req.headers.get("origin");
  if (origin && host) {
    let originHost = "";
    try { originHost = new URL(origin).host; } catch {}
    if (originHost !== host) return NextResponse.json({ error: "Origine refusée" }, { status: 403 });
  }

  // Les administrateurs qui consultent le site ne faussent pas les chiffres
  const token = await getToken({
    req,
    secret: process.env.NEXTAUTH_SECRET,
    secureCookie: (req.headers.get("x-forwarded-proto") || req.nextUrl.protocol.replace(":", "")) === "https",
  }).catch(() => null);
  if (token?.role === "admin") return ignored();

  const ip = clientIp(req);
  const day = new Date().toISOString().slice(0, 10);
  const view = {
    id: crypto.randomUUID(),
    day,
    path,
    referrer: referrerHost(body.referrer, host),
    deviceType: device.type ?? "desktop",
    country: (req.headers.get("x-vercel-ip-country") ?? "").slice(0, 2).toUpperCase(),
    // Pseudonyme le temps de la journée, puis rendu anonyme par la purge nocturne (app/lib/gdpr.js)
    visitorHash: visitorHash(ip, req.headers.get("user-agent") ?? "", day),
  };
  const { id } = view;

  try {
    // Tampon Redis : la visite ne réveille pas Neon (versement nocturne, voir statsBuffer.js)
    const buffered = await bufferPageView(view, ip, MAX_VIEWS_PER_MINUTE);
    if (buffered === false) return ignored();

    if (buffered === null) {
      // Redis non configuré (local, préprod) : écriture directe en base, comme avant le tampon
      const { allowed } = await rateLimit(`track:${ip}`, { limit: MAX_VIEWS_PER_MINUTE, windowMs: 60_000 });
      if (!allowed) return ignored();
      await getClient().query(
        `INSERT INTO page_views (id, day, path, referrer, device_type, country, visitor_hash)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [id, view.day, view.path, view.referrer, view.deviceType, view.country, view.visitorHash]
      );
    }
  } catch (error) {
    // La mesure d'audience ne doit jamais gêner la navigation
    console.error("TRACK ERROR:", error.message);
    return ignored();
  }

  return NextResponse.json({ ok: true, id, token: signViewId(id) });
}
