import Link from "next/link";
import type { Konditionen, MarkeSession } from "@/lib/marke";
import type { Absatz } from "@/lib/spielregeln";
import {
  ALEXA_ANLAGE,
  ALEXA_ANLAGE_MARKE,
  ALEXA_ENTWURF,
  ALEXA_FAIR,
  ALEXA_FASSUNG,
  ALEXA_OFFEN,
  ALEXA_REGELN,
  ALEXA_SEITENTITEL,
  ALEXA_STAND,
  ALEXA_TITEL,
  ALEXA_VERSION,
  ALEXA_VERSPRECHEN,
  gebuehrText,
  stufe,
} from "@/lib/vereinbarung-alexa";
import { datum } from "../format";
import DruckKnopf from "./DruckKnopf";
import ZusageForm from "./ZusageForm";

/** Statt leerer Linien: was fehlt, kommt nach der Zusage. */
const FEHLT = <span className="mp-leise">ergänzt du im nächsten Schritt</span>;

function Absaetze({ text }: { text: Absatz[] }) {
  return (
    <>
      {text.map((a, i) =>
        typeof a === "string" ? (
          <p key={i}>{a}</p>
        ) : (
          <ul key={i} className="sr-liste">
            {a.liste.map((l) => (
              <li key={l}>{l}</li>
            ))}
          </ul>
        )
      )}
    </>
  );
}

/**
 * Der Vertrag Testkaufhaus Alexa (Linie StartUp) als Zusage auf einer Seite:
 * Versprechen, Stufe, Fair verteilt, Regeln (eingeklappt), deine Angaben, Zustimmung.
 *
 * Marken sehen keine internen Vermerke (Entwurf, [OFFEN], Quellen). Die zeigt nur die
 * Prüfansicht (?fassung=alexa&pruefung=1, ohne Login) fürs BIFI.
 */
export default function VereinbarungAlexa({
  m,
  k,
  ansprechpartner,
  pruefung,
}: {
  m: MarkeSession | null;
  k: Konditionen | null;
  /** Vorbefüllung aus pipeline_brands, falls die Stammdaten noch leer sind. */
  ansprechpartner: string | null;
  pruefung: boolean;
}) {
  const aktuell = k?.vereinbarung_version === ALEXA_VERSION && k?.vereinbarung_angenommen_am ? k : null;
  const gewaehlt = stufe(aktuell?.vereinbarung_stufe);
  const anschrift = k ? [k.strasse, [k.plz, k.ort].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "";
  const steuer = k?.ust_idnr ? `USt-ID ${k.ust_idnr}` : k?.steuernummer ? `Steuernummer ${k.steuernummer}` : k?.kleinunternehmer ? "Kleinunternehmer" : null;
  const ap = k?.ansprechpartner?.trim() || ansprechpartner;
  const mail = k?.rechnungs_email || m?.email || null;
  const anlage = pruefung ? ALEXA_ANLAGE : ALEXA_ANLAGE_MARKE;

  const angabenVor: [string, React.ReactNode][] = [
    ["Marke", m ? m.brandName : FEHLT],
    ["Firma, Anschrift", k?.firma ? <>{k.firma}{anschrift ? <><br />{anschrift}</> : null}</> : FEHLT],
    ["Ansprechperson, E-Mail", ap || mail ? <>{ap ?? FEHLT}{mail ? <><br />{mail}</> : null}</> : FEHLT],
  ];
  const angabenNach: [string, React.ReactNode][] = [
    ["USt-ID oder Steuernummer", steuer ?? FEHLT],
    ["Lieferadresse, spätester Liefertermin", anlage.lieferadresse === anlage.lieferfrist ? anlage.lieferadresse : <>{anlage.lieferadresse}<br />{anlage.lieferfrist}</>],
    [
      "Abrechnung",
      k?.gutschrift_zustimmung_am ? `Gutschrift von uns, zugestimmt am ${datum(k.gutschrift_zustimmung_am)}` : <>Gutschrift von uns oder Rechnung von dir: <span className="mp-leise">wählst du bei der Bankverbindung</span></>,
    ],
    ...(aktuell && m
      ? ([["Zusage", `Online zugesagt am ${datum(aktuell.vereinbarung_angenommen_am!)} über das Marken-Portal (${aktuell.vereinbarung_angenommen_email ?? m.email}), Stand ${ALEXA_STAND}. Eine Unterschrift auf Papier ist nicht nötig.`]] as [string, React.ReactNode][])
      : []),
  ];

  const fair = (
    <section className="mp-karte" aria-labelledby="fair-titel">
      <h2 id="fair-titel" className="mp-h2">Fair verteilt</h2>
      <p>Jede Pflicht hat ein Gegenstück. Das ist der Kern dieses Vertrags.</p>
      <div className="mp-tabelle-rahmen">
        <table className="mp-tabelle">
          <thead>
            <tr>
              <th>Thema</th>
              <th>Wir sagen zu</th>
              <th>Du sagst zu</th>
            </tr>
          </thead>
          <tbody>
            {ALEXA_FAIR.map((z) => (
              <tr key={z.thema}>
                <td><strong>{z.thema}</strong></td>
                <td>{z.wir}</td>
                <td>{z.du}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );

  const regeln = (
    <section className="mp-karte" aria-labelledby="regeln-titel">
      <div className="mp-kopfzeile">
        <h2 id="regeln-titel" className="mp-h2">Die {ALEXA_REGELN.length} Regeln</h2>
        <DruckKnopf klein />
      </div>
      <details className="sr-details" data-druck-auf open={pruefung || undefined}>
        <summary>Alle {ALEXA_REGELN.length} Regeln anzeigen</summary>
        <ol className="sr-regeln">
          {ALEXA_REGELN.map((r, i) => (
            <li key={r.titel}>
              <strong>
                {i + 1}. {r.titel}.
              </strong>{" "}
              <Absaetze text={r.text} />
            </li>
          ))}
        </ol>
      </details>
    </section>
  );

  return (
    <article className="sr">
      <div className="mp-kopfzeile">
        <div>
          <h1 className="mp-h1">{ALEXA_SEITENTITEL}</h1>
          <p className="mp-leise mp-mono">
            {pruefung ? `${ALEXA_TITEL} · Fassung ${ALEXA_FASSUNG} · ${ALEXA_VERSION}` : `Stand ${ALEXA_STAND}`}
            {m ? ` · für ${m.brandName}` : ""}
          </p>
        </div>
      </div>

      {pruefung && ALEXA_ENTWURF && (
        <p className="mp-hinweis mp-hinweis--warn">
          <strong>Prüfansicht fürs BIFI, Entwurf.</strong> Diese Fassung ist noch nicht juristisch geprüft. Stellen mit [OFFEN] sind noch nicht
          entschieden, die Liste steht unten. Marken sehen diesen Kasten und die Liste nicht, offene Stellen lesen sie als „
          {ALEXA_ANLAGE_MARKE.lieferadresse}“.
        </p>
      )}

      {aktuell && gewaehlt && m && (
        <section id="bestaetigung" className="mp-karte mp-druck-aus" style={{ borderLeft: "4px solid var(--licht)", scrollMarginTop: 16 }} aria-labelledby="bestaetigung-titel">
          <h2 id="bestaetigung-titel" className="mp-h2">Zugesagt. Danke!</h2>
          <div className="mp-tabelle-rahmen">
            <table className="mp-tabelle">
              <tbody>
                <tr><th scope="row">Deine Stufe</th><td>Stufe {gewaehlt.id} {gewaehlt.name}, {gewaehlt.laufzeit_text}</td></tr>
                <tr><th scope="row">Teilnahmegebühr</th><td>{gebuehrText(gewaehlt.gebuehr_eur)}, dazu 7 % Provision auf den Bruttoverkaufspreis</td></tr>
                <tr><th scope="row">Zugesagt am</th><td>{datum(aktuell.vereinbarung_angenommen_am!)}</td></tr>
              </tbody>
            </table>
          </div>
          <p>Die Rechnung bekommst du 14 Tage vor dem Start, du überweist vorab.</p>
          <p>
            <Link href="/marke/daten" className="mp-knopf">Weiter zu Schritt 2: Deine Daten</Link>
          </p>
        </section>
      )}

      <section className="mp-karte" aria-labelledby="versprechen-titel">
        <h2 id="versprechen-titel" className="mp-h2">Unser Versprechen</h2>
        <Absaetze text={ALEXA_VERSPRECHEN} />
      </section>

      <ZusageForm
        angenommen={aktuell?.vereinbarung_stufe ?? null}
        kannZusagen={Boolean(m && k)}
        angabenVor={angabenVor}
        angabenNach={angabenNach}
        fair={fair}
        regeln={regeln}
      />

      {pruefung && ALEXA_ENTWURF && (
        <section className="mp-karte mp-druck-aus">
          <h2 className="mp-h2">Offen, bitte vom BIFI entscheiden</h2>
          <ol className="sr-liste">
            {ALEXA_OFFEN.map((o) => (
              <li key={o}>{o}</li>
            ))}
          </ol>
        </section>
      )}
    </article>
  );
}
