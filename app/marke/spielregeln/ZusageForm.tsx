"use client";

import { useActionState, useEffect, useState } from "react";
import { vereinbarungAnnehmen } from "../actions";
import {
  ALEXA_ANLAGE,
  ALEXA_ZUSTIMMUNG_TEXT,
  STUFE_VORAUSWAHL,
  PRODUKT_REGEL,
  STUFEN,
  gebuehrText,
  stufe as stufeVon,
} from "@/lib/vereinbarung-alexa";

const FORM_ID = "zusage-form";

/**
 * Die Zusage auf einer Seite: Stufenwahl, Fair verteilt, Regeln, deine Angaben, Zustimmung.
 * Fair verteilt und Regeln kommen fertig vom Server; Stufe, Angaben und Knopf hängen an
 * derselben Auswahl, deshalb ein Client-Baustein. Ohne Login (Vorschau) gibt es keinen Knopf.
 */
export default function ZusageForm({
  angenommen,
  kannZusagen,
  angabenVor,
  angabenNach,
  fair,
  regeln,
}: {
  /** Bereits zugesagte Stufe dieser Fassung, sonst null. */
  angenommen: string | null;
  kannZusagen: boolean;
  /** Vorbefüllte Zeilen der Anlage vor und nach Stufe und Laufzeit (die hängen an der Auswahl). */
  angabenVor: [string, React.ReactNode][];
  angabenNach: [string, React.ReactNode][];
  fair: React.ReactNode;
  regeln: React.ReactNode;
}) {
  const [status, aktion, laeuft] = useActionState(vereinbarungAnnehmen, null);
  const f = status?.felder ?? {};
  const [wahl, setWahl] = useState<string>(angenommen ?? STUFE_VORAUSWAHL);
  const gewaehlt = stufeVon(wahl);
  const hinweis = STUFEN.find((s) => !s.waehlbar);

  // Nach der Zusage steht die Bestätigung oben (vom Server neu gerendert): dorthin springen.
  useEffect(() => {
    if (status?.ok) document.getElementById("bestaetigung")?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [status]);

  return (
    <>
      {kannZusagen && <form id={FORM_ID} action={aktion} hidden />}

      <section id="stufe" className="mp-karte mp-druck-aus" style={{ scrollMarginTop: 16 }} aria-labelledby="stufe-titel">
        <h2 id="stufe-titel" className="mp-h2">Deine Stufe</h2>
        <fieldset className="mp-stufen" aria-invalid={f.stufe ? true : undefined}>
          <legend className="sr-only">Stufe wählen</legend>
          {/* Reihenfolge 01, 02, 03: die empfohlene Stufe 02 steht in der Mitte */}
          {STUFEN.filter((s) => s.waehlbar).sort((a, b) => a.id.localeCompare(b.id)).map((s) => (
            <label key={s.id} className="mp-stufe">
              <input
                type="radio"
                name="stufe"
                value={s.id}
                form={FORM_ID}
                checked={wahl === s.id}
                onChange={() => setWahl(s.id)}
                disabled={Boolean(angenommen && s.id < angenommen)}
              />
              <span className="mp-stufe__kopf">
                <span className="mp-mono">Stufe {s.id}</span>
                {s.empfohlen && <span className="mp-marke mp-marke--licht">empfohlen</span>}
                {angenommen === s.id && <span className="mp-marke">zugesagt</span>}
              </span>
              <strong className="mp-stufe__name">{s.name}</strong>
              <span className="mp-stufe__preis">
                {gebuehrText(s.gebuehr_eur)}
                <small> + 7 % Provision</small>
              </span>
              <small>
                {s.produkte} {s.produkte === 1 ? "Produkt" : "Produkte"}, {s.laufzeit_text}. {s.leistung}
              </small>
            </label>
          ))}
          {hinweis && (
            <div className="mp-stufe mp-stufe--hinweis">
              <span className="mp-stufe__kopf">
                <span className="mp-mono">Stufe {hinweis.id}</span>
                <span className="mp-marke">nach Absprache</span>
              </span>
              <strong className="mp-stufe__name">{hinweis.name}</strong>
              <span className="mp-stufe__preis">
                {gebuehrText(hinweis.gebuehr_eur)}
                <small> + 7 % Provision</small>
              </span>
              <small>{hinweis.leistung} Sprich uns an, dann klären wir das zusammen.</small>
            </div>
          )}
        </fieldset>
        <p className="mp-leise" style={{ fontSize: 13 }}>{PRODUKT_REGEL}</p>
        {f.stufe && <small className="mp-fehler">{f.stufe}</small>}
      </section>

      {fair}
      {regeln}

      <section className="mp-karte sr-seitenwechsel" aria-labelledby="angaben-titel">
        <h2 id="angaben-titel" className="mp-h2">Anlage: Deine Angaben</h2>
        <p className="mp-druck-aus">Was wir schon von dir wissen, steht hier. Den Rest ergänzt du nach der Zusage.</p>
        <div className="mp-tabelle-rahmen">
          <table className="mp-tabelle">
            <tbody>
              {angabenVor.map(([feld, inhalt]) => (
                <tr key={feld}>
                  <th scope="row">{feld}</th>
                  <td>{inhalt}</td>
                </tr>
              ))}
              <tr>
                <th scope="row">Stufe</th>
                <td>
                  {gewaehlt ? `Stufe ${gewaehlt.id} ${gewaehlt.name}, Teilnahmegebühr ${gebuehrText(gewaehlt.gebuehr_eur)}, Rechnung 14 Tage vor dem Start, vorab per Überweisung, dazu 7 % Provision` : "–"}
                </td>
              </tr>
              <tr>
                <th scope="row">Regalstart, Laufzeit</th>
                <td>
                  {ALEXA_ANLAGE.regalstart}, {gewaehlt ? gewaehlt.laufzeit_text : "nach Stufe"}
                </td>
              </tr>
              {angabenNach.map(([feld, inhalt]) => (
                <tr key={feld}>
                  <th scope="row">{feld}</th>
                  <td>{inhalt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="mp-karte mp-druck-aus" id="zusage" aria-labelledby="zusage-titel">
        <h2 id="zusage-titel" className="mp-h2">{angenommen ? "Stufe wechseln" : "Zusagen"}</h2>
        {kannZusagen ? (
          <div className="mp-form">
            <label className="mp-check">
              <input type="checkbox" name="zustimmung" form={FORM_ID} aria-invalid={f.zustimmung ? true : undefined} />
              <span>{ALEXA_ZUSTIMMUNG_TEXT}</span>
            </label>
            {f.zustimmung && <small className="mp-fehler">{f.zustimmung}</small>}
            {angenommen && wahl === angenommen && (
              <p className="mp-leise" style={{ fontSize: 13 }}>
                Zum Wechseln oben unter <a href="#stufe">Deine Stufe</a> eine höhere Stufe wählen.
              </p>
            )}
            <p className="mp-leise" style={{ fontSize: 13 }}>
              Die Rechnung über die Teilnahmegebühr bekommst du 14 Tage vor dem Start, du überweist vorab. Nach der Zusage trägst du deine Daten,
              Produkte und Bankverbindung ein.
            </p>
            <div className="mp-aktionen">
              <button className="mp-knopf" type="submit" form={FORM_ID} disabled={laeuft || (Boolean(angenommen) && wahl === angenommen)}>
                {laeuft
                  ? "Einen Moment …"
                  : angenommen
                    ? wahl === angenommen
                      ? `Stufe ${angenommen} ist zugesagt`
                      : `In Stufe ${wahl} wechseln`
                    : gewaehlt
                      ? `Stufe ${gewaehlt.id} zusagen, ${gebuehrText(gewaehlt.gebuehr_eur)}`
                      : "Zusagen"}
              </button>
              {status && (
                <span role="status" className={status.ok ? "mp-hinweis" : "mp-hinweis mp-hinweis--warn"}>
                  {status.meldung}
                </span>
              )}
            </div>
          </div>
        ) : (
          <p className="mp-leise">Vorschau. Zusagen geht nur eingeloggt im Marken-Portal.</p>
        )}
      </section>
    </>
  );
}
