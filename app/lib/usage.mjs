// app/lib/usage.mjs
// Règles pures de la route d'usage lue par l'ERP Oxmad Digital (testées dans tests/usage.test.mjs).

import { timingSafeEqual } from "node:crypto";

export const USAGE_MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;
const TIME_ZONE = "Indian/Antananarivo";

/** Mois "AAAA-MM" en heure de Madagascar (compteur d'e-mails). */
export function localMonth(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit" }).formatToParts(date);
  const get = (type) => parts.find((p) => p.type === type).value;
  return `${get("year")}-${get("month")}`;
}

/** En-tête Authorization comparé au jeton OXMAD_USAGE_TOKEN (20 caractères au moins), en temps constant. */
export function usageAuthorized(header, token) {
  if (!token || token.length < 20) return false;
  const given = Buffer.from(header ?? "");
  const expected = Buffer.from(`Bearer ${token}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}
