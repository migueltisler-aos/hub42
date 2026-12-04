import { Panel } from "../_components/ui/surfaces";
import { NumberInput, SubmitButton } from "../_components/ui/form";
import { standortName } from "@/lib/sumup-model";
import type { MarkeAmLaden, NachbestellArtikel, NachbestellMarke } from "@/lib/nachbestellung";

const datum = (iso: string) =>
  new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", timeZone: "Europe/Berlin" });

const feld =
  "bg-green-dark border border-stone-dark/70 text-cream text-sm px-2 py-1.5 rounded-sm focus-visible:outline-none focus-visible:border-bronze";

export type NachbestellMeldung =
  | { art: "ok"; brandName: string; email: string | null }
  | { art: "gesperrt"; brandName: string }
  | { art: "status"; brandName: string; status: string };

function Oos() {
  return (
    <span className="ml-2 text-[10px] font-mono uppercase tracking-widest text-red-300 border border-red-400/50 rounded-sm px-1">
      OOS
    </span>
  );
}

function StatusBadge({ status }: { status: string }) {
  const farbe =
    status === "Unterwegs"
      ? "text-sky-300 border-sky-400/50"
      : "text-amber-300 border-amber-400/50";
  return (
    <span className={`text-[10px] font-mono uppercase tracking-widest border rounded-sm px-1.5 py-0.5 ${farbe}`}>
      {status}
    </span>
  );
}

function ArtikelListe({ zeilen, mitMenge }: { zeilen: NachbestellArtikel[]; mitMenge: boolean }) {
  return (
    <table className="w-full text-sm font-mono mb-3">
      <thead>
        <tr className="text-stone text-[10px] uppercase tracking-widest text-left border-b hairline">
          <th className="py-1.5 pr-3">Artikel</th>
          <th className="py-1.5 pr-3 text-right">Bestand</th>
          <th className="py-1.5 pr-3 text-right">Letzter WE</th>
          <th className="py-1.5 pr-3 text-right">Ø/Tag</th>
          {mitMenge && <th className="py-1.5 text-right">Anfragen</th>}
        </tr>
      </thead>
      <tbody>
        {zeilen.map((a) => (
          <tr key={a.ean} className="border-b hairline last:border-0">
            <td className={`py-1.5 pr-3 ${a.unter_grenze ? "text-red-400" : "text-cream"}`}>
              {a.artikel_name}
              {a.bestand != null && a.bestand <= 0 && <Oos />}
            </td>
            <td className="py-1.5 pr-3 text-right text-cream">{a.bestand ?? "–"}</td>
            <td className="py-1.5 pr-3 text-right text-stone">{a.we_menge ?? "–"}</td>
            <td className="py-1.5 pr-3 text-right text-stone">{a.verkauf_pro_tag}</td>
            {mitMenge && (
              <td className="py-1 text-right">
                <NumberInput
                  name={`menge_${a.ean}`}
                  min={0}
                  defaultValue={a.menge_vorschlag ?? ""}
                  aria-label={`Menge ${a.artikel_name}`}
                  className="w-24 text-right"
                />
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * Nachbestellung je Marke im Kassen-Dashboard. Oben, was nachbestellt werden
 * muss; darunter, was schon läuft (Kontaktiert oder Unterwegs) bis zum
 * Wareneingang; unten ein Formular, um den Stand einer Marke zu melden.
 */
export default function NachbestellPanel({
  marken,
  alleMarken,
  meldung,
  ausloesenAction,
  statusAction,
}: {
  marken: NachbestellMarke[];
  alleMarken: MarkeAmLaden[];
  meldung: NachbestellMeldung | null;
  ausloesenAction: (formData: FormData) => Promise<void>;
  statusAction: (formData: FormData) => Promise<void>;
}) {
  const offen = marken.filter((m) => m.empfohlen);
  const laufend = marken
    .filter((m) => m.gesperrt)
    .sort((a, b) => (a.status === b.status ? a.brand_name.localeCompare(b.brand_name) : a.status === "Unterwegs" ? -1 : 1));

  return (
    <Panel
      title="Nachbestellung je Marke"
      hinweis="Löst aus, sobald ein Artikel unter 4 Tagen Verkauf oder unter 30 % seines letzten Wareneingangs liegt. Bestellt wird immer die ganze Marke. Menge: Tage bis Vertragsende × Verkauf pro Tag − Bestand."
      className="mt-8"
    >
      {meldung?.art === "ok" && (
        <p className="text-emerald-400 text-xs font-mono mb-4">
          {meldung.brandName} steht auf Kontaktiert
          {meldung.email
            ? `. Bitte noch von Hand an ${meldung.email} schreiben, der Mailversand läuft noch nicht automatisch.`
            : ". Es ist kein Nachschub-Kontakt hinterlegt, bitte im Angebot nachtragen."}
        </p>
      )}
      {meldung?.art === "gesperrt" && (
        <p className="text-red-400 text-xs font-mono mb-4">
          {meldung.brandName}: Für diese Marke läuft schon eine Nachbestellung.
        </p>
      )}
      {meldung?.art === "status" && (
        <p className="text-emerald-400 text-xs font-mono mb-4">
          {meldung.brandName} steht jetzt auf {meldung.status}.
        </p>
      )}

      <h3 className="text-stone text-[11px] font-mono uppercase tracking-widest mb-2">Nachbestellen</h3>
      {offen.length === 0 ? (
        <p className="text-stone text-sm mb-6">Gerade muss keine Marke nachbestellt werden.</p>
      ) : (
        <div className="space-y-3 mb-6">
          {offen.map((m) => (
            <details key={`${m.standort_id}-${m.brand_id}`} className="border hairline rounded-sm">
              <summary className="cursor-pointer list-none px-4 py-3 flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-cream">
                  {m.brand_name}
                  <span className="text-stone text-xs font-mono ml-2">{standortName(m.standort_id)}</span>
                </span>
                <span className="text-xs font-mono text-stone">
                  <span className="text-red-400">
                    {m.artikel_unter_grenze} von {m.artikel} knapp
                  </span>
                  {m.artikel_oos > 0 && <span className="text-red-300"> · {m.artikel_oos} OOS</span>}
                  {" · "}
                  {m.vertrag_ende ? (
                    `Vertrag bis ${datum(m.vertrag_ende)} (${m.tage_bis_ende} T)`
                  ) : (
                    <span className="text-amber-300">Vertragsende fehlt</span>
                  )}
                  {m.menge_summe != null && ` · ${m.menge_summe} Stk`}
                </span>
              </summary>
              <form action={ausloesenAction} className="px-4 pb-4">
                <input type="hidden" name="brand_id" value={m.brand_id} />
                <input type="hidden" name="standort_id" value={m.standort_id} />
                <ArtikelListe zeilen={m.zeilen} mitMenge />
                <div className="flex flex-wrap items-center gap-3">
                  <input name="hinweis" placeholder="Hinweis (optional)" className={`${feld} flex-1 min-w-48`} />
                  <SubmitButton klein>Ganze Marke nachbestellen</SubmitButton>
                </div>
              </form>
            </details>
          ))}
        </div>
      )}

      <h3 className="text-stone text-[11px] font-mono uppercase tracking-widest mb-2">Läuft</h3>
      {laufend.length === 0 ? (
        <p className="text-stone text-sm mb-6">Keine Nachbestellung unterwegs.</p>
      ) : (
        <div className="space-y-3 mb-6">
          {laufend.map((m) => (
            <details key={`${m.standort_id}-${m.brand_id}`} className="border hairline rounded-sm">
              <summary className="cursor-pointer list-none px-4 py-3 flex flex-wrap items-center justify-between gap-2">
                <span className="text-cream flex items-center gap-2">
                  {m.brand_name}
                  <span className="text-stone text-xs font-mono">{standortName(m.standort_id)}</span>
                  {m.status && <StatusBadge status={m.status} />}
                </span>
                <span className="text-xs font-mono text-stone">
                  {m.status_seit && `seit ${datum(m.status_seit)}`}
                  {m.artikel_oos > 0 && <span className="text-red-300"> · {m.artikel_oos} OOS</span>}
                  {m.artikel_unter_grenze > 0 && (
                    <span className="text-red-400"> · {m.artikel_unter_grenze} knapp</span>
                  )}
                </span>
                {m.hinweis && <span className="basis-full text-amber-200/80 text-xs">{m.hinweis}</span>}
              </summary>
              <div className="px-4 pb-4">
                <ArtikelListe zeilen={m.zeilen} mitMenge={false} />
                {m.status !== "Unterwegs" && (
                  <form action={statusAction}>
                    <input type="hidden" name="marke" value={`${m.brand_id}|${m.standort_id}`} />
                    <input type="hidden" name="status" value="Unterwegs" />
                    <SubmitButton klein variante="ghost">
                      Ware ist unterwegs
                    </SubmitButton>
                  </form>
                )}
                <p className="text-stone/60 text-[11px] font-mono mt-2">Endet von selbst, sobald Ware dieser Marke im Wareneingang gebucht wird.</p>
              </div>
            </details>
          ))}
        </div>
      )}

      <form action={statusAction} className="border-t hairline pt-4 flex flex-wrap items-end gap-3">
        <div>
          <label className="block text-stone text-[10px] font-mono uppercase tracking-widest mb-1">Marke</label>
          <select name="marke" required className={feld} defaultValue="">
            <option value="" disabled>
              Marke wählen
            </option>
            {alleMarken.map((m) => (
              <option key={`${m.brand_id}|${m.standort_id}`} value={`${m.brand_id}|${m.standort_id}`}>
                {m.brand_name} · {standortName(m.standort_id)}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="block text-stone text-[10px] font-mono uppercase tracking-widest mb-1">Stand</label>
          <select name="status" className={feld} defaultValue="Unterwegs">
            <option value="Kontaktiert">Kontaktiert</option>
            <option value="Unterwegs">Unterwegs</option>
          </select>
        </div>
        <div className="flex-1 min-w-48">
          <label className="block text-stone text-[10px] font-mono uppercase tracking-widest mb-1">Hinweis</label>
          <input name="hinweis" placeholder="optional" className={`${feld} w-full`} />
        </div>
        <SubmitButton klein variante="ghost">
          Stand melden
        </SubmitButton>
      </form>
    </Panel>
  );
}
