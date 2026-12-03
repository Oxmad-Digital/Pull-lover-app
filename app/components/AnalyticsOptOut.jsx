"use client";

import { useSyncExternalStore } from "react";
import { OPT_OUT_KEY } from "./Tracker";

// Droit d'opposition à la mesure d'audience (exigé par la CNIL pour l'exemption de consentement).
// Le choix est gardé dans le navigateur ; Tracker.jsx le lit avant tout envoi.

const TEXT = {
  fr: {
    browser: "Votre navigateur signale déjà votre refus d’être suivi (Global Privacy Control ou Do Not Track) : vos visites ne sont pas mesurées.",
    off: "Vos visites ne sont pas mesurées sur ce navigateur.",
    on: "Vos visites sont mesurées de façon anonyme.",
    optOut: "Ne plus mesurer mes visites",
    optIn: "Accepter à nouveau la mesure",
  },
  en: {
    browser: "Your browser already signals that you do not want to be tracked (Global Privacy Control or Do Not Track): your visits are not measured.",
    off: "Your visits are not measured on this browser.",
    on: "Your visits are measured anonymously.",
    optOut: "Stop measuring my visits",
    optIn: "Allow measurement again",
  },
};

const listeners = new Set();
function subscribe(listener) {
  listeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function getSnapshot() {
  if (navigator.globalPrivacyControl === true || navigator.doNotTrack === "1") return "browser";
  try {
    return localStorage.getItem(OPT_OUT_KEY) === "1" ? "off" : "on";
  } catch {
    return "on";
  }
}

export default function AnalyticsOptOut({ lang = "fr" }) {
  const t = TEXT[lang] ?? TEXT.fr;
  const state = useSyncExternalStore(subscribe, getSnapshot, () => null);
  if (!state) return null;

  const toggle = () => {
    try {
      if (state === "off") localStorage.removeItem(OPT_OUT_KEY);
      else localStorage.setItem(OPT_OUT_KEY, "1");
    } catch {}
    listeners.forEach((listener) => listener());
  };

  return (
    <p role="status">
      {t[state]}{" "}
      {state !== "browser" && (
        <button type="button" onClick={toggle} style={{ textDecoration: "underline", cursor: "pointer", background: "none", border: 0, padding: 0, font: "inherit", color: "inherit" }}>
          {state === "off" ? t.optIn : t.optOut}
        </button>
      )}
    </p>
  );
}
