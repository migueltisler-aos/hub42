import type { Metadata } from "next";
import { ladeAbrechnungen, requireMarke } from "@/lib/marke";
import { euro } from "@/lib/abrechnung-model";
import { STAND_TEXT, jahrAus } from "@/lib/leistungsmonate";
import { ladeJahrMarke } from "@/lib/leistungsmonate-daten";
import { datum, monatName } from "../format";

export const metadata: Metadata = { title: "Abrechnungen" };
export const dynamic = "force-dynamic";

export default async function MarkeAbrechnungen({ searchParams }: { searchParams: Promise<{ jahr?: string }> }) {
  const m = await requireMarke();
  const jahr = jahrAus((await searchParams).jahr);
  const [liste, monate] = await Promise.all([ladeAbrechnungen(m.brandId), ladeJahrMarke(m.brandId, jahr)]);

  return (
    <>
      <div className="mp-kopfzeile">
        <h1 className="mp-h1">Abrechnungen</h1>
        <p className="mp-leise mp-mono">Gutschrift und Rechnung je Monat</p>
      </div>
      <p className="mp-leise" style={{ fontSize: 13 }}>
        Für die verkaufte Ware stellen wir dir eine Gutschrift aus, die als deine Rechnung gilt. Die Regalmiete stellen wir dir in
        Rechnung und ziehen sie von der Gutschrift ab. Beide Belege sind für deine Buchhaltung.
      </p>
      <div className="mp-kopfzeile">
        <h2 className="mp-h2">Leistungsmonate {jahr}</h2>
        <p className="mp-mono">
          <a href={`/marke/abrechnungen?jahr=${jahr - 1}`}>← {jahr - 1}</a> · <a href={`/marke/abrechnungen?jahr=${jahr + 1}`}>{jahr + 1} →</a>
        </p>
      </div>
      <ol className="mp-monate">
        {monate.map((x) => (
          <li key={x.nr} className={x.stand === "leer" ? "mp-leise" : undefined}>
            <strong>{x.nr} · {monatName(x.zeitraum).split(" ")[0]}</strong>
            {x.stand === "leer" ? (
              <span>–</span>
            ) : (
              <span className={x.bezahlt ? "mp-marke mp-marke--licht" : "mp-marke"}>{x.stand === "offen" ? "Abrechnung folgt" : STAND_TEXT[x.stand]}</span>
            )}
            {x.stand === "bezahlt" && x.bezahlt_am && <span className="mp-leise">am {datum(x.bezahlt_am)}</span>}
            {x.stand === "verrechnet" && <span className="mp-leise">keine Auszahlung</span>}
          </li>
        ))}
      </ol>
      {liste.length === 0 ? (
        <p className="mp-hinweis">Die erste Abrechnung erscheint hier nach dem ersten vollen Monat.</p>
      ) : (
        <div className="mp-tabelle-rahmen">
          <table className="mp-tabelle">
            <thead>
              <tr>
                <th>Monat</th>
                <th className="z">Umsatz</th>
                <th className="z">Gutschrift</th>
                <th className="z">Miete</th>
                <th className="z">Auszahlung</th>
                <th>Status</th>
                <th>Belege</th>
              </tr>
            </thead>
            <tbody>
              {liste.map((a) => (
                <tr key={a.id}>
                  <td>{monatName(a.zeitraum)}</td>
                  <td className="z">{euro(a.umsatz_brutto_ct)}</td>
                  <td className="z">{euro(a.gs_brutto_ct)}</td>
                  <td className="z">{a.rg_brutto_ct ? `− ${euro(a.rg_brutto_ct)}` : "–"}</td>
                  <td className="z">
                    <strong>{euro(a.auszahlung_ct)}</strong>
                    {a.vortrag_neu_ct > 0 && <div className="mp-leise" style={{ fontSize: 12 }}>offen: {euro(a.vortrag_neu_ct)}</div>}
                  </td>
                  <td>
                    {a.status === "bezahlt" ? (
                      <span className="mp-marke mp-marke--licht">überwiesen {a.bezahlt_am ? datum(a.bezahlt_am) : ""}</span>
                    ) : (
                      <span className="mp-marke">abgerechnet</span>
                    )}
                  </td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    {a.gs_pdf_pfad ? <a href={`/marke/abrechnungen/${a.id}/gutschrift`}>Gutschrift {a.gs_nr}</a> : a.gs_nr && <>Gutschrift {a.gs_nr}</>}
                    {a.rg_pdf_pfad && (
                      <>
                        <br />
                        <a href={`/marke/abrechnungen/${a.id}/rechnung`}>Rechnung {a.rg_nr}</a>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
