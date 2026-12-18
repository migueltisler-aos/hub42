import type { Metadata } from "next";
import { ladeLieferanmeldungen, requireMarke } from "@/lib/marke";
import { ALEXA_LIEFERUNG } from "@/lib/vereinbarung-alexa";
import { datum, datumZeit } from "../format";
import LieferungForm from "./LieferungForm";

export const metadata: Metadata = { title: "Lieferung" };
export const dynamic = "force-dynamic";

/** Onboarding Alexa, Schritt 6: Datum und Anzahl Kartons, Kühlware einen Tag vorher. */
export default async function MarkeLieferung() {
  const m = await requireMarke();
  const liste = await ladeLieferanmeldungen(m.brandId);
  const heute = new Date().toLocaleString("sv-SE", { timeZone: "Europe/Berlin" }).slice(0, 10);

  return (
    <>
      <div className="mp-kopfzeile">
        <div>
          <h1 className="mp-h1">Lieferung</h1>
          <p className="mp-leise">Datum und Anzahl Kartons, Kühlware einen Tag vorher.</p>
        </div>
      </div>

      <section className="mp-karte" aria-labelledby="adresse-titel">
        <h2 id="adresse-titel" className="mp-h2">Wohin</h2>
        {/* Erst Frist und Adresse, dann die Datumswahl: sonst wählt die Marke einen Tag, der schon zu spät ist */}
        <ul style={{ display: "grid", gap: 6 }}>
          <li>
            <strong>Spätester Liefertermin:</strong>{" "}
            {ALEXA_LIEFERUNG.spaetestens ? datum(ALEXA_LIEFERUNG.spaetestens) : "steht noch nicht fest, wir tragen ihn hier ein"}
          </li>
          <li>
            <strong>Lieferadresse:</strong>{" "}
            {ALEXA_LIEFERUNG.adresse ?? "steht noch nicht fest, wir tragen sie hier vor dem Regalstart ein"}
          </li>
        </ul>
      </section>

      <LieferungForm heute={heute} spaetestens={ALEXA_LIEFERUNG.spaetestens} />

      {liste.length > 0 && (
        <section aria-labelledby="angemeldet-titel" style={{ display: "grid", gap: 12 }}>
          <h2 id="angemeldet-titel" className="mp-h2">Angemeldet</h2>
          <div className="mp-tabelle-rahmen">
            <table className="mp-tabelle">
              <thead>
                <tr>
                  <th>Liefertag</th>
                  <th className="z">Kartons</th>
                  <th>Kühlware</th>
                  <th>Notiz</th>
                  <th>Angemeldet</th>
                </tr>
              </thead>
              <tbody>
                {liste.map((l) => (
                  <tr key={l.id}>
                    <td>{datum(l.liefertag)}</td>
                    <td className="z">{l.kartons}</td>
                    <td>{l.kuehlware ? "ja" : "nein"}</td>
                    <td>{l.notiz ?? ""}</td>
                    <td className="mp-mono">{datumZeit(l.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </>
  );
}
