import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import Link from "next/link";
import {
  abgangBuchen,
  entnahmeStornieren,
  ladeBestandReichweite,
  ladeEntnahmen,
  ladeNegativeBestaende,
  type AbgangQuelle,
} from "@/lib/bestand";
import { KASSE_STANDORT, STANDORTE, standortName } from "@/lib/sumup-model";
import { ConfirmSubmit, SubmitButton } from "@/app/(intern)/_components/ui/form";

export const dynamic = "force-dynamic";

const STANDORT_STANDARD = KASSE_STANDORT;
const TZ = "Europe/Berlin";
const LISTE_TAGE = 30;

/** Erster Tag des laufenden Monats in Berlin, 00:00 Ortszeit (Winterzeit-Offset genuegt). */
function monatsanfangBerlin(jetzt: Date): Date {
  const [jahr, monat] = jetzt
    .toLocaleDateString("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit" })
    .split("-");
  return new Date(`${jahr}-${monat}-01T00:00:00+01:00`);
}

function datumZeit(iso: string): string {
  return new Date(iso).toLocaleString("de-DE", {
    timeZone: TZ,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function zurueck(formData: FormData): never {
  const standort = (formData.get("standort_id") as string) || STANDORT_STANDARD;
  redirect(`/bestand?standort=${encodeURIComponent(standort)}`);
}

async function buchen(formData: FormData) {
  "use server";
  const cookieStore = await cookies();
  const gebuchtVon = cookieStore.get("pipeline_user")?.value ?? "Unbekannt";

  const ean = formData.get("ean") as string;
  const menge = Number(formData.get("menge"));
  const quelle = formData.get("quelle") as AbgangQuelle;
  const notiz = ((formData.get("notiz") as string) ?? "").trim();
  // Die Marke sieht Tasting und Abschrift im Portal (Warenkonto): ohne Anlass nicht buchen.
  if (!ean || !menge || menge <= 0 || !notiz) return;

  await abgangBuchen({
    ean,
    standort_id: (formData.get("standort_id") as string) || STANDORT_STANDARD,
    menge,
    quelle,
    notiz,
    gebucht_von: gebuchtVon,
  });

  zurueck(formData);
}

async function stornieren(formData: FormData) {
  "use server";
  const cookieStore = await cookies();
  const gebuchtVon = cookieStore.get("pipeline_user")?.value ?? "Unbekannt";
  const id = formData.get("id") as string;
  if (id) await entnahmeStornieren(id, gebuchtVon);
  zurueck(formData);
}

export default async function BestandPage({
  searchParams,
}: {
  searchParams: Promise<{ standort?: string }>;
}) {
  const { standort } = await searchParams;
  const standortId = standort || STANDORT_STANDARD;
  const cookieStore = await cookies();
  const currentUser = cookieStore.get("pipeline_user")?.value ?? "Unbekannt";

  const jetzt = new Date();
  const monatsanfang = monatsanfangBerlin(jetzt);
  const listeAb = new Date(jetzt.getTime() - LISTE_TAGE * 24 * 60 * 60 * 1000);
  const seit = monatsanfang < listeAb ? monatsanfang : listeAb;

  const [bestand, minus, entnahmenAlle] = await Promise.all([
    ladeBestandReichweite(standortId),
    ladeNegativeBestaende(),
    ladeEntnahmen(standortId, seit),
  ]);

  const entnahmen = entnahmenAlle.filter((e) => new Date(e.erstellt_am) >= listeAb);

  // Monatssumme je Marke, ohne stornierte Buchungen: das ist die Zahl, nach der eine Marke fragt.
  const summen = new Map<string, { tasting: number; abschrift: number }>();
  for (const e of entnahmenAlle) {
    if (e.storniert || new Date(e.erstellt_am) < monatsanfang) continue;
    const marke = e.brand_name ?? "ohne Marke";
    const sum = summen.get(marke) ?? { tasting: 0, abschrift: 0 };
    if (e.quelle === "muster_entnahme") sum.tasting += e.menge;
    else sum.abschrift += e.menge;
    summen.set(marke, sum);
  }
  const monatName = jetzt.toLocaleDateString("de-DE", { timeZone: TZ, month: "long" });

  // Ueber alle Laeden, nicht nur ueber den gezeigten: das Minus steht im
  // Alexa, die Seite zeigt seit Beeskow standardmaessig den anderen Laden.
  // Gefiltert waere die Warnung genau dann unsichtbar, wenn sie gilt.
  const minusAnderswo = minus.filter((m) => m.standort_id !== standortId);

  const baseClass =
    "w-full bg-green-dark border border-stone-dark text-cream px-3 py-2 text-sm font-mono focus:outline-none focus:border-bronze";

  return (
    <div className="min-h-screen bg-green-dark">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 py-10">
        <div className="mb-8">
          <p className="text-bronze text-xs font-mono tracking-[0.3em] uppercase mb-1">Hub42 Intern</p>
          <h1 className="text-cream text-5xl tracking-widest" style={{ fontFamily: "var(--font-bebas)" }}>
            Bestand
          </h1>
          <p className="text-stone text-xs font-mono mt-1">
            {standortName(standortId)} · Eingeloggt als: {currentUser}
          </p>
          <div className="flex gap-2 mt-3">
            {STANDORTE.map((s) => (
              <Link
                key={s}
                href={`/bestand?standort=${s}`}
                className={`px-3 py-1 text-xs font-mono border transition-colors ${
                  s === standortId
                    ? "border-bronze text-bronze"
                    : "border-stone-dark text-stone hover:border-bronze/40"
                }`}
              >
                {standortName(s)}
              </Link>
            ))}
          </div>
        </div>

        {minus.length > 0 && (
          <div className="mb-8 border border-red-400/40 bg-red-400/5 px-4 py-3">
            <p className="text-red-400 text-sm font-mono">
              {minus.length} Artikel im Minus
              {minusAnderswo.length > 0 && minusAnderswo.length === minus.length
                ? ` — alle in ${[...new Set(minusAnderswo.map((m) => standortName(m.standort_id)))].join(", ")}`
                : ""}
              .
            </p>
            <p className="text-stone text-xs font-mono mt-1 leading-relaxed">
              Ein negativer Bestand ist nicht wenig Ware, sondern ein fehlender Zugang:
              verkauft wurde, was nie erfasst wurde. Reichweite und Mindestbestand dieser
              Artikel sind damit falsch.{" "}
              <Link href="/wareneingang/new" className="text-bronze hover:underline">
                Paket nachtragen
              </Link>
              .
            </p>
            <ul className="mt-2 space-y-0.5">
              {minus.slice(0, 5).map((m) => (
                <li key={`${m.standort_id}-${m.ean}`} className="text-stone text-xs font-mono">
                  {m.bestand} · {m.artikel_name ?? m.ean} · {m.brand_name ?? "ohne Marke"} ·{" "}
                  {standortName(m.standort_id)}
                </li>
              ))}
              {minus.length > 5 && (
                <li className="text-stone/50 text-xs font-mono">
                  … und {minus.length - 5} weitere
                </li>
              )}
            </ul>
          </div>
        )}

        <div className="overflow-x-auto mb-10">
          <table className="w-full text-sm font-mono">
            <thead>
              <tr className="text-stone text-xs uppercase tracking-widest text-left border-b border-stone-dark">
                <th className="py-2 pr-4">Artikel</th>
                <th className="py-2 pr-4">Marke</th>
                <th className="py-2 pr-4 text-right">Bestand</th>
                <th className="py-2 pr-4 text-right">Ø/Tag (14T)</th>
                <th className="py-2 pr-4 text-right">Mindestbestand</th>
                <th className="py-2 pr-4">Status</th>
              </tr>
            </thead>
            <tbody>
              {bestand.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-4 text-stone">
                    Für {standortName(standortId)} ist noch kein Wareneingang gebucht —
                    ohne Zugang kennt die Kasse hier keinen Bestand.
                  </td>
                </tr>
              )}
              {bestand.map((b) => (
                <tr key={b.ean} className="border-b border-stone-dark/40">
                  <td className="py-2 pr-4 text-cream">{b.artikel_name ?? b.ean}</td>
                  <td className="py-2 pr-4 text-stone">{b.brand_name ?? "—"}</td>
                  <td
                    className={`py-2 pr-4 text-right ${b.bestand < 0 ? "text-red-400" : "text-cream"}`}
                  >
                    {b.bestand}
                  </td>
                  <td className="py-2 pr-4 text-stone text-right">{b.verkauf_pro_tag}</td>
                  <td className="py-2 pr-4 text-stone text-right">{b.mindestbestand}</td>
                  <td className="py-2 pr-4">
                    {b.bestand < 0 ? (
                      <span className="text-red-400">Minus: Zugang fehlt</span>
                    ) : b.nachbestellung_empfohlen ? (
                      <span className="text-red-400">Nachbestellung empfohlen</span>
                    ) : b.nachbestellung_gesperrt ? (
                      <span className="text-stone/50">Nachbestellung läuft bereits</span>
                    ) : (
                      <span className="text-emerald-400/70">ok</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="border-t border-stone-dark pt-6">
          <p className="text-bronze text-xs font-mono tracking-[0.3em] uppercase mb-4">
            Muster-Entnahme (Tasting) / Abschrift buchen
          </p>
          <form action={buchen} className="grid sm:grid-cols-2 gap-4">
            <input type="hidden" name="standort_id" value={standortId} />
            <div>
              <label className="block text-stone text-xs font-mono uppercase tracking-widest mb-1">EAN *</label>
              <select name="ean" required className={baseClass}>
                <option value="">—</option>
                {bestand.map((b) => (
                  <option key={b.ean} value={b.ean}>
                    {b.artikel_name ?? b.ean} ({b.ean})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-stone text-xs font-mono uppercase tracking-widest mb-1">Menge *</label>
              <input name="menge" type="number" min={1} required className={baseClass} />
            </div>
            <div>
              <label className="block text-stone text-xs font-mono uppercase tracking-widest mb-1">Grund *</label>
              <select name="quelle" required className={baseClass}>
                <option value="muster_entnahme">Muster-Entnahme (Tasting)</option>
                <option value="abschrift">Abschrift (Bruch/MHD abgelaufen/Verlust)</option>
              </select>
            </div>
            <div>
              <label className="block text-stone text-xs font-mono uppercase tracking-widest mb-1">Anlass *</label>
              <input name="notiz" required placeholder="z.B. Tasting Samstag 29.07. / MHD abgelaufen" className={baseClass} />
              <p className="text-stone text-xs mt-1">Die Marke sieht den Anlass in ihrem Portal. Tasting wird nicht vergütet.</p>
            </div>
            <div className="sm:col-span-2">
              {/* Gesperrt waehrend die Buchung laeuft: ohne Rueckmeldung wurde ein Tasting dreifach gebucht. */}
              <SubmitButton>Buchen →</SubmitButton>
            </div>
          </form>
        </div>

        <div className="border-t border-stone-dark pt-6 mt-10">
          <p className="text-bronze text-xs font-mono tracking-[0.3em] uppercase mb-4">
            Entnahmen · {standortName(standortId)}
          </p>

          <p className="text-stone text-xs font-mono uppercase tracking-widest mb-2">
            Summe {monatName} je Marke
          </p>
          {summen.size === 0 ? (
            <p className="text-stone text-sm font-mono mb-8">Im {monatName} noch nichts entnommen.</p>
          ) : (
            <ul className="mb-8 space-y-1">
              {[...summen.entries()]
                .sort((a, b) => b[1].tasting + b[1].abschrift - (a[1].tasting + a[1].abschrift))
                .map(([marke, sum]) => (
                  <li key={marke} className="text-sm font-mono text-cream">
                    {marke}
                    <span className="text-stone">
                      {" "}
                      · {sum.tasting} Tasting
                      {sum.abschrift > 0 ? ` · ${sum.abschrift} Abschrift` : ""}
                    </span>
                  </li>
                ))}
            </ul>
          )}

          <p className="text-stone text-xs font-mono uppercase tracking-widest mb-2">
            Letzte {LISTE_TAGE} Tage
          </p>
          <div className="overflow-x-auto">
            <table className="w-full text-sm font-mono">
              <thead>
                <tr className="text-stone text-xs uppercase tracking-widest text-left border-b border-stone-dark">
                  <th className="py-2 pr-4">Datum</th>
                  <th className="py-2 pr-4">Artikel</th>
                  <th className="py-2 pr-4">Marke</th>
                  <th className="py-2 pr-4 text-right">Menge</th>
                  <th className="py-2 pr-4">Grund</th>
                  <th className="py-2 pr-4">Anlass</th>
                  <th className="py-2 pr-4">Von</th>
                  <th className="py-2"></th>
                </tr>
              </thead>
              <tbody>
                {entnahmen.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-4 text-stone">
                      Keine Tasting-Entnahme und keine Abschrift in den letzten {LISTE_TAGE} Tagen.
                    </td>
                  </tr>
                )}
                {entnahmen.map((e) => (
                  <tr key={e.id} className={`border-b border-stone-dark/40 ${e.storniert ? "opacity-40" : ""}`}>
                    <td className="py-2 pr-4 text-stone whitespace-nowrap">{datumZeit(e.erstellt_am)}</td>
                    <td className={`py-2 pr-4 text-cream ${e.storniert ? "line-through" : ""}`}>
                      {e.artikel_name ?? e.ean}
                    </td>
                    <td className="py-2 pr-4 text-stone">{e.brand_name ?? "—"}</td>
                    <td className={`py-2 pr-4 text-cream text-right ${e.storniert ? "line-through" : ""}`}>
                      {e.menge}
                    </td>
                    <td className="py-2 pr-4 text-stone">
                      {e.quelle === "muster_entnahme" ? "Tasting" : "Abschrift"}
                    </td>
                    <td className="py-2 pr-4 text-stone">{e.notiz ?? "—"}</td>
                    <td className="py-2 pr-4 text-stone">{e.gebucht_von ?? "—"}</td>
                    <td className="py-2 text-right whitespace-nowrap">
                      {e.storniert ? (
                        <span className="text-stone text-xs">storniert</span>
                      ) : (
                        <form action={stornieren}>
                          <input type="hidden" name="id" value={e.id} />
                          <input type="hidden" name="standort_id" value={standortId} />
                          <ConfirmSubmit frage={`${e.menge} zurückbuchen?`}>Storno</ConfirmSubmit>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="text-stone text-xs mt-2">
            Storno löscht nichts: es bucht die Menge als Korrektur zurück. Im Portal der Marke fallen beide Zeilen weg.
          </p>
        </div>
      </div>
    </div>
  );
}
