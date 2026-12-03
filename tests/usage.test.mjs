import assert from "node:assert/strict";
import test from "node:test";
import { localMonth, USAGE_MONTH_RE, usageAuthorized } from "../app/lib/usage.mjs";

const TOKEN = "x".repeat(32);

test("jeton : seul le bon Bearer passe", () => {
  assert.equal(usageAuthorized(`Bearer ${TOKEN}`, TOKEN), true);
  assert.equal(usageAuthorized(`Bearer ${TOKEN}y`, TOKEN), false);
  assert.equal(usageAuthorized(null, TOKEN), false);
  assert.equal(usageAuthorized(TOKEN, TOKEN), false);
});

test("jeton absent ou trop court : tout est refusé", () => {
  assert.equal(usageAuthorized("Bearer ", ""), false);
  assert.equal(usageAuthorized("Bearer court", "court"), false);
  assert.equal(usageAuthorized("Bearer undefined", undefined), false);
});

test("mois attendu AAAA-MM", () => {
  for (const ok of ["2026-01", "2026-12"]) assert.match(ok, USAGE_MONTH_RE);
  for (const ko of ["2026-13", "2026-1", "2026-00", "2026-11-01", ""]) assert.doesNotMatch(ko, USAGE_MONTH_RE);
});

test("mois des e-mails en heure de Madagascar (UTC+3)", () => {
  assert.equal(localMonth(new Date("2026-11-30T20:59:00Z")), "2026-11");
  assert.equal(localMonth(new Date("2026-11-30T21:00:00Z")), "2026-12");
});
