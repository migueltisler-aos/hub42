"use client";

// Ladenzähler an der Tür: Besucher von heute je Stunde, getrennt von der
// Handzählung, und ob der Atom noch lebt (Lebenszeichen alle 5 Minuten).
import { useSyncExternalStore } from "react";
import type { TuerStand } from "@/lib/zaehlung";

// Uhr als externe Quelle: tickt alle 30 s, Wert auf 30 s gerundet (stabiler Snapshot)
const TICK_MS = 30_000;
const uhrJetzt = () => Math.floor(Date.now() / TICK_MS) * TICK_MS;
const uhrAbonnieren = (melde: () => void) => {
  const t = setInterval(melde, TICK_MS);
  return () => clearInterval(t);
};

const LEBT_MIN = 12; // zwei verpasste Lebenszeichen sind noch kein Alarm
const STILL_MIN = 30;

function berlinStunde(ms: number) {
  return Number(new Date(ms).toLocaleString("en-GB", { timeZone: "Europe/Berlin", hour: "2-digit", hour12: false })) % 24;
}

function uhrzeit(iso: string) {
  return new Date(iso).toLocaleTimeString("de-DE", { timeZone: "Europe/Berlin", hour: "2-digit", minute: "2-digit" });
}

export default function TuerKachel({ tuer, besucherGesamt }: { tuer: TuerStand; besucherGesamt: number }) {
  // Uhrzeit erst im Browser, sonst weicht "vor X Min" zwischen Server und Client ab.
  const jetzt = useSyncExternalStore(uhrAbonnieren, uhrJetzt, () => null);

  const hand = Math.max(0, besucherGesamt - tuer.heute);
  const alterMin = tuer.zuletzt && jetzt ? Math.floor((jetzt - new Date(tuer.zuletzt).getTime()) / 60_000) : null;

  let punkt = "bg-stone";
  let zustand = "Zustand wird geladen …";
  if (!tuer.zuletzt) {
    punkt = "bg-red-500";
    zustand = "Zähler hat sich noch nie gemeldet";
  } else if (alterMin !== null) {
    const seit = alterMin < 1 ? "gerade eben" : `vor ${alterMin} Min`;
    if (alterMin < LEBT_MIN) {
      punkt = "bg-emerald-400";
      zustand = `läuft · zuletzt ${seit}`;
    } else if (alterMin < STILL_MIN) {
      punkt = "bg-amber-400";
      zustand = `still seit ${uhrzeit(tuer.zuletzt)} · WLAN oder Strom prüfen`;
    } else {
      punkt = "bg-red-500";
      zustand = `aus seit ${uhrzeit(tuer.zuletzt)} · Powerbank und WLAN prüfen`;
    }
  }

  // Öffnungszeiten-Fenster, erweitert um jede Stunde mit Zählung und die aktuelle
  const aktuell = jetzt ? berlinStunde(jetzt) : -1;
  const mitDaten = tuer.jeStunde.flatMap((n, h) => (n > 0 ? [h] : []));
  const von = Math.min(9, ...mitDaten, aktuell >= 0 ? aktuell : 9);
  const bis = Math.max(19, ...mitDaten, aktuell);
  const stunden = Array.from({ length: bis - von + 1 }, (_, i) => von + i);
  const max = Math.max(1, ...tuer.jeStunde);

  return (
    <section aria-labelledby="tuer-titel" className="mt-4 border border-stone-dark bg-green-mid/30 p-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="tuer-titel" className="text-bronze text-xs font-mono tracking-[0.3em] uppercase">
          Tür · automatisch
        </h2>
        <span className="flex items-center gap-2 text-stone text-xs text-right" role="status">
          <span aria-hidden className={`inline-block size-2 shrink-0 rounded-full ${punkt}`} />
          {zustand}
        </span>
      </div>

      <p className="mt-2 text-cream">
        <span className="text-3xl font-bold font-mono">{tuer.heute}</span>
        <span className="ml-2 text-sm">von der Tür</span>
        {hand > 0 && <span className="ml-3 text-sm text-stone">+ {hand} von Hand</span>}
      </p>

      <div className="mt-3 flex items-end gap-1 h-20" aria-label="Besucher von der Tür je Stunde">
        {stunden.map((h) => {
          const n = tuer.jeStunde[h];
          return (
            <div key={h} className="flex-1 flex flex-col items-center justify-end h-full min-w-0">
              <span className="text-[10px] font-mono text-cream leading-none mb-0.5">{n || ""}</span>
              <div
                className={`w-full rounded-t-[2px] ${h === aktuell ? "bg-bronze" : "bg-cream/60"}`}
                style={{ height: `${n ? Math.max(4, (n / max) * 100) : 0}%` }}
              />
              <span className={`mt-1 text-[10px] font-mono leading-none ${h === aktuell ? "text-bronze" : "text-stone"}`}>{h}</span>
            </div>
          );
        })}
      </div>
      <p className="text-stone text-xs mt-2">
        Zählt jede Person, die reinkommt. „Besucher +1“ nur tippen, wenn der Punkt rot ist, sonst zählt sie doppelt.
      </p>
    </section>
  );
}
