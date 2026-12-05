"use client";

// Zählen im Laden, am Handy. Ein Tipp = eine Person. Zahlen springen sofort
// (optimistisch); scheitert das Speichern, wird zurückgedreht und gemeldet.
import { useState, useTransition } from "react";
import type { HeuteStand, MarkeImRegal, ZaehlArt } from "@/lib/zaehlung";
import { regalplatzAktion, rueckgaengigAktion, zaehlAktion } from "./actions";

const reihenfolge = (a: MarkeImRegal, b: MarkeImRegal) => {
  if (a.regal == null || b.regal == null) {
    if (a.regal != null) return -1;
    if (b.regal != null) return 1;
    return a.name.localeCompare(b.name, "de");
  }
  return a.regal - b.regal || (a.boden ?? 0) - (b.boden ?? 0) || a.name.localeCompare(b.name, "de");
};

const zahl = (v: FormDataEntryValue | null) => {
  const t = String(v ?? "").trim();
  return t === "" ? null : Number(t);
};

export default function Zaehler({ marken: startMarken, start }: { marken: MarkeImRegal[]; start: HeuteStand }) {
  const [marken, setMarken] = useState(startMarken);
  const [bearbeiten, setBearbeiten] = useState(false);
  const [stand, setStand] = useState(start);
  const [meldung, setMeldung] = useState<string | null>(null);
  const [suche, setSuche] = useState("");
  const [, startTransition] = useTransition();

  const aendere = (art: ZaehlArt, brandId: string | null, d: number) =>
    setStand((s) => {
      if (art === "besucher") return { ...s, besucher: Math.max(0, s.besucher + d) };
      const m = s.jeMarke[brandId!] ?? { regal: 0, gekostet: 0 };
      const neu = { ...m, [art]: Math.max(0, m[art as "regal" | "gekostet"] + d) };
      return { ...s, jeMarke: { ...s.jeMarke, [brandId!]: neu } };
    });

  const speichereRegalplatz = (m: MarkeImRegal, fd: FormData) => {
    const regal = zahl(fd.get("regal"));
    const boden = zahl(fd.get("boden"));
    startTransition(async () => {
      const r = await regalplatzAktion(m.id, regal, boden);
      if (!r.ok) return setMeldung(`Nicht gespeichert: ${r.meldung}`);
      setMarken((alt) => alt.map((x) => (x.id === m.id ? { ...x, regal, boden } : x)).sort(reihenfolge));
      setMeldung(regal == null ? `${m.name}: Regalplatz gelöscht` : `${m.name}: Regal ${regal}, Boden ${boden}`);
    });
  };

  const tippe = (art: ZaehlArt, brandId: string | null, name: string, nonFood = false) => {
    aendere(art, brandId, +1);
    setMeldung(`+1 ${art === "besucher" ? "Besucher" : `${name}: ${art === "regal" ? "am Regal" : nonFood ? "getestet" : "gekostet"}`}`);
    if (navigator.vibrate) navigator.vibrate(15);
    startTransition(async () => {
      const r = await zaehlAktion(art, brandId);
      if (!r.ok) {
        aendere(art, brandId, -1);
        setMeldung(`Nicht gespeichert: ${r.meldung}`);
      }
    });
  };

  const zurueck = () =>
    startTransition(async () => {
      const r = await rueckgaengigAktion();
      if (!r) return setMeldung("Nichts zum Zurücknehmen (nur eigene Tipps der letzten 10 Minuten).");
      aendere(r.art, r.brand_id, -1);
      setMeldung("Letzter Tipp zurückgenommen.");
    });

  const liste = marken.filter((m) => m.name.toLowerCase().includes(suche.trim().toLowerCase()));
  const knopf = "min-h-14 px-3 rounded-sm text-sm font-semibold active:scale-[0.97] transition-transform";

  return (
    <div className="min-h-screen bg-green-dark pb-24">
      <div className="max-w-xl mx-auto px-4 py-6">
        <p className="text-bronze text-xs font-mono tracking-[0.3em] uppercase mb-1">Laden zählen · heute</p>

        <button
          type="button"
          onClick={() => tippe("besucher", null, "")}
          className="w-full min-h-24 mt-2 rounded-sm bg-bronze text-green-dark text-2xl font-bold active:scale-[0.98] transition-transform"
        >
          Besucher +1
          <span className="block text-sm font-mono font-normal mt-1">heute {stand.besucher}</span>
        </button>
        <p className="text-stone text-xs mt-2">Jede Person, die den Laden betritt. Gruppen: je Person einmal tippen.</p>

        <div className="mt-6 mb-3 flex gap-2">
          <label htmlFor="marke-suche" className="sr-only">Marke suchen</label>
          <input
            id="marke-suche"
            value={suche}
            onChange={(e) => setSuche(e.target.value)}
            placeholder="Marke suchen …"
            className="flex-1 min-h-11 bg-green-dark/70 border border-stone-dark text-cream text-sm px-3 py-2 focus:outline-none focus:border-bronze"
          />
          <button
            type="button"
            onClick={() => setBearbeiten((b) => !b)}
            aria-pressed={bearbeiten}
            className={`min-h-11 px-3 border text-xs ${bearbeiten ? "border-bronze text-bronze" : "border-stone-dark text-stone"}`}
          >
            {bearbeiten ? "Fertig" : "Regalplätze"}
          </button>
        </div>
        {bearbeiten && (
          <p className="text-stone text-xs mb-3">
            Regal von links nach rechts zählen, Boden von oben nach unten. Leer lassen und speichern löscht den Platz.
          </p>
        )}

        <ul className="grid gap-2">
          {liste.map((m, i) => {
            const s = stand.jeMarke[m.id] ?? { regal: 0, gekostet: 0 };
            const neuesRegal = !suche && m.regal != null && m.regal !== liste[i - 1]?.regal;
            const ohnePlatzStart = !suche && m.regal == null && (i === 0 || liste[i - 1]?.regal != null);
            return (
              <li key={m.id} className="border border-stone-dark bg-green-mid/30 p-3">
                {(neuesRegal || ohnePlatzStart) && (
                  <p className="text-bronze text-[10px] font-mono uppercase tracking-[0.25em] mb-2">
                    {m.regal != null ? `Regal ${m.regal}` : "Ohne Regalplatz"}
                  </p>
                )}
                <div className="flex items-baseline justify-between gap-2 mb-2">
                  <span className="text-cream font-semibold">{m.name}</span>
                  {m.regal != null && (
                    <span className="text-stone text-xs font-mono">
                      R{m.regal} · B{m.boden}
                    </span>
                  )}
                </div>
                {bearbeiten ? (
                  <form action={(fd) => speichereRegalplatz(m, fd)} className="grid grid-cols-[1fr_1fr_auto] gap-2 items-end">
                    <label className="text-stone text-xs">
                      Regal
                      <input
                        name="regal"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={50}
                        defaultValue={m.regal ?? ""}
                        className="mt-1 w-full min-h-11 bg-green-dark border border-stone-dark text-cream px-2 font-mono"
                      />
                    </label>
                    <label className="text-stone text-xs">
                      Boden
                      <input
                        name="boden"
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={20}
                        defaultValue={m.boden ?? ""}
                        className="mt-1 w-full min-h-11 bg-green-dark border border-stone-dark text-cream px-2 font-mono"
                      />
                    </label>
                    <button type="submit" className="min-h-11 px-3 bg-bronze text-green-dark text-sm font-semibold">
                      Speichern
                    </button>
                  </form>
                ) : (
                <div className="grid grid-cols-2 gap-2">
                  <button type="button" onClick={() => tippe("regal", m.id, m.name)} className={`${knopf} border border-stone text-cream`}>
                    Am Regal +1 <span className="block font-mono font-normal text-xs text-stone">{s.regal}</span>
                  </button>
                  <button type="button" onClick={() => tippe("gekostet", m.id, m.name, m.nonFood)} className={`${knopf} bg-cream/90 text-green-dark`}>
                    {m.nonFood ? "Getestet +1" : "Gekostet +1"} <span className="block font-mono font-normal text-xs">{s.gekostet}</span>
                  </button>
                </div>
                )}
              </li>
            );
          })}
        </ul>
        <p className="text-stone text-xs mt-4">
          „Am Regal“: jemand bleibt stehen und schaut sich die Marke an. „Gekostet“: jemand probiert. Bei Marken, die man nicht isst oder trinkt, heißt der Knopf „Getestet“: Riechprobe oder auf der Haut. Gekauft zählt die Kasse.
        </p>
      </div>

      <div className="fixed inset-x-0 bottom-0 bg-green-dark/95 border-t border-stone-dark">
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center gap-3">
          <button type="button" onClick={zurueck} className="min-h-11 px-4 border border-stone-dark text-cream text-sm">
            Rückgängig
          </button>
          <span role="status" className="text-stone text-sm truncate">{meldung ?? "Tippen zählt sofort."}</span>
        </div>
      </div>
    </div>
  );
}
