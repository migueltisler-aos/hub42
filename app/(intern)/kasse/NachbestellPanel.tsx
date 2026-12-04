import { Panel } from "../_components/ui/surfaces";
import { NumberInput, SubmitButton } from "../_components/ui/form";
import { standortName } from "@/lib/sumup-model";
import type { NachbestellMarke } from "@/lib/nachbestellung";

const datum = (iso: string) => new Date(iso).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "2-digit" });

/**
 * Nachbestellung je Marke im Kassen-Dashboard. Sobald ein Artikel einer Marke
 * unter 4 Tagen Verkauf oder unter 30 % seines letzten Wareneingangs liegt,
 * erscheint die ganze Marke hier, mit Mengenvorschlag je Artikel bis zum
 * Vertragsende.
 */
export default function NachbestellPanel({
  marken,
  meldung,
  ausloesenAction,
}: {
  marken: NachbestellMarke[];
  meldung: { art: "ok" | "gesperrt"; brandName: string; email: string | null } | null;
  ausloesenAction: (formData: FormData) => Promise<void>;
}) {
  const offen = marken.filter((m) => m.empfohlen);
  const laufend = marken.filter((m) => m.gesperrt);

  return (
    <Panel
      title="Nachbestellung je Marke"
      hinweis="Löst aus, sobald ein Artikel unter 4 Tagen Verkauf oder unter 30 % seines letzten Wareneingangs liegt. Bestellt wird immer die ganze Marke. Menge: Tage bis Vertragsende × Verkauf pro Tag − Bestand."
      className="mt-8"
    >
      {meldung?.art === "ok" && (
        <p className="text-emerald-400 text-xs font-mono mb-4">
          Nachbestellung {meldung.brandName} erfasst
          {meldung.email
            ? `. Bitte noch von Hand an ${meldung.email} schreiben, der Mailversand läuft noch nicht automatisch.`
            : ". Es ist kein Nachschub-Kontakt hinterlegt, bitte im Angebot nachtragen."}
        </p>
      )}
      {meldung?.art === "gesperrt" && (
        <p className="text-red-400 text-xs font-mono mb-4">
          {meldung.brandName}: Die Nachbestellung läuft schon. Gesperrt, bis Ware eingeht oder 3 Werktage vergangen sind.
        </p>
      )}

      {offen.length === 0 ? (
        <p className="text-stone text-sm">Gerade muss keine Marke nachbestellt werden.</p>
      ) : (
        <div className="space-y-3">
          {offen.map((m) => (
            <details key={`${m.standort_id}-${m.brand_id}`} className="border hairline rounded-sm">
              <summary className="cursor-pointer list-none px-4 py-3 flex flex-wrap items-baseline justify-between gap-2">
                <span className="text-cream">
                  {m.brand_name}
                  <span className="text-stone text-xs font-mono ml-2">{standortName(m.standort_id)}</span>
                </span>
                <span className="text-xs font-mono text-stone">
                  <span className="text-red-400">{m.artikel_unter_grenze} von {m.artikel} knapp</span>
                  {" · "}
                  {m.vertrag_ende ? `Vertrag bis ${datum(m.vertrag_ende)} (${m.tage_bis_ende} T)` : (
                    <span className="text-amber-300">Vertragsende fehlt</span>
                  )}
                  {m.menge_summe != null && ` · ${m.menge_summe} Stk`}
                </span>
              </summary>
              <form action={ausloesenAction} className="px-4 pb-4">
                <input type="hidden" name="brand_id" value={m.brand_id} />
                <input type="hidden" name="standort_id" value={m.standort_id} />
                <table className="w-full text-sm font-mono mb-3">
                  <thead>
                    <tr className="text-stone text-[10px] uppercase tracking-widest text-left border-b hairline">
                      <th className="py-1.5 pr-3">Artikel</th>
                      <th className="py-1.5 pr-3 text-right">Bestand</th>
                      <th className="py-1.5 pr-3 text-right">Letzter WE</th>
                      <th className="py-1.5 pr-3 text-right">Ø/Tag</th>
                      <th className="py-1.5 text-right">Anfragen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {m.zeilen.map((a) => (
                      <tr key={a.ean} className="border-b hairline last:border-0">
                        <td className={`py-1.5 pr-3 ${a.unter_grenze ? "text-red-400" : "text-cream"}`}>
                          {a.artikel_name}
                        </td>
                        <td className="py-1.5 pr-3 text-right text-cream">{a.bestand ?? "–"}</td>
                        <td className="py-1.5 pr-3 text-right text-stone">{a.we_menge ?? "–"}</td>
                        <td className="py-1.5 pr-3 text-right text-stone">{a.verkauf_pro_tag}</td>
                        <td className="py-1 text-right">
                          <NumberInput
                            name={`menge_${a.ean}`}
                            min={0}
                            defaultValue={a.menge_vorschlag ?? ""}
                            aria-label={`Menge ${a.artikel_name}`}
                            className="w-24 text-right"
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                <SubmitButton klein>Ganze Marke nachbestellen</SubmitButton>
              </form>
            </details>
          ))}
        </div>
      )}

      {laufend.length > 0 && (
        <p className="text-stone/60 text-xs font-mono mt-4">
          Läuft schon: {laufend.map((m) => `${m.brand_name} (${standortName(m.standort_id)})`).join(", ")}
        </p>
      )}
    </Panel>
  );
}
