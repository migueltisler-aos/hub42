import type { Konditionen, MarkeSession } from "@/lib/marke";
import type { ArtikelAntrag } from "@/lib/marke";
import { euro, inCent } from "@/lib/abrechnung-model";
import { VERKAUFSTEAM_FRAGEN, type Absatz } from "@/lib/spielregeln";
import {
  ALEXA_ANLAGE,
  ALEXA_ENTWURF,
  ALEXA_FAIR,
  ALEXA_FASSUNG,
  ALEXA_OFFEN,
  ALEXA_REGELN,
  ALEXA_TITEL,
  ALEXA_VERSION,
  ALEXA_VERSPRECHEN,
  STUFEN,
  stufe,
  stufeLabel,
} from "@/lib/vereinbarung-alexa";
import { datum } from "../format";
import DruckKnopf from "./DruckKnopf";
import ZusageForm from "./ZusageForm";

const LEER = "________________";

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
 * Partnervereinbarung Testkaufhaus Alexa (Linie StartUp). Mit Marke und Konditionen:
 * Anlage gefüllt, Stufenwahl und Zusage. Ohne (Vorschau ?fassung=alexa): leer zum Lesen.
 */
export default function VereinbarungAlexa({
  m,
  k,
  artikel,
}: {
  m: MarkeSession | null;
  k: Konditionen | null;
  artikel: ArtikelAntrag[];
}) {
  const vt = k?.verkaufsteam ?? {};
  const wert = (v: string | null | undefined) => (v && v.trim() ? v : LEER);
  const anschrift = k ? [k.strasse, [k.plz, k.ort].filter(Boolean).join(" ")].filter(Boolean).join(", ") : "";
  const steuer = k?.ust_idnr ? `USt-ID ${k.ust_idnr}` : k?.steuernummer ? `Steuernummer ${k.steuernummer}` : LEER;
  const aktuell = k?.vereinbarung_version === ALEXA_VERSION && k?.vereinbarung_angenommen_am ? k : null;
  const gewaehlt = stufe(aktuell?.vereinbarung_stufe);

  const anlage: [string, React.ReactNode][] = [
    ["Marke, Firma, Anschrift", m ? <>{m.brandName}<br />{wert(k?.firma)}<br />{wert(anschrift)}</> : LEER],
    ["Ansprechperson, E-Mail, Telefon", k ? <>{wert(k.ansprechpartner)}<br />{wert(k.rechnungs_email)}<br />{wert(k.telefon)}</> : LEER],
    ["USt-ID / Kleinunternehmer", k ? `${steuer}, Kleinunternehmer: ${k.kleinunternehmer ? "ja" : "nein"}` : `${LEER}  Kleinunternehmer ☐ ja ☐ nein`],
    [
      "Stufe",
      gewaehlt ? (
        stufeLabel(gewaehlt)
      ) : (
        <>
          {STUFEN.map((s) => (
            <span key={s.id} style={{ display: "block" }}>
              ☐ {s.id} {s.name}, {s.gebuehr_eur.toLocaleString("de-DE")} €{s.empfohlen ? " (empfohlen)" : ""}
              {!s.waehlbar ? " (nur nach Absprache)" : ""}
            </span>
          ))}
        </>
      ),
    ],
    [
      "Produkte mit EAN und Verkaufspreis",
      artikel.length ? (
        <ul className="sr-liste">
          {artikel.map((a) => (
            <li key={a.id}>
              {a.artikel_name}
              {a.ean ? `, EAN ${a.ean}` : ", EAN fehlt"}
              {a.vk_brutto ? `, ${euro(inCent(Number(a.vk_brutto)))}` : ""}
            </li>
          ))}
        </ul>
      ) : (
        LEER
      ),
    ],
    ["Regalstart, Laufzeit", `${ALEXA_ANLAGE.regalstart}, ${gewaehlt ? gewaehlt.laufzeit_text : "3 oder 6 Monate nach Stufe"}`],
    ["Lieferadresse, spätester Liefertermin", <>{ALEXA_ANLAGE.lieferadresse}<br />{ALEXA_ANLAGE.lieferfrist}</>],
    [
      "Abrechnung",
      k?.gutschrift_zustimmung_am ? `☒ Gutschrift von uns, zugestimmt am ${datum(k.gutschrift_zustimmung_am)} ☐ Rechnung von dir` : "☐ Gutschrift von uns ☐ Rechnung von dir",
    ],
  ];

  return (
    <article className="sr">
      <div className="mp-kopfzeile">
        <div>
          <h1 className="mp-h1">{ALEXA_TITEL}</h1>
          <p className="mp-leise mp-mono">
            Fassung {ALEXA_FASSUNG}
            {m ? ` · für ${m.brandName}` : ""}
          </p>
        </div>
        <DruckKnopf />
      </div>

      {ALEXA_ENTWURF && (
        <p className="mp-hinweis mp-hinweis--warn">
          <strong>Entwurf zur Prüfung durch das BIFI.</strong> Diese Fassung ist noch nicht juristisch geprüft. Stellen mit [OFFEN] sind
          noch nicht entschieden, die Liste steht unten.
        </p>
      )}

      {m && k && (
        <p className={aktuell ? "mp-hinweis" : "mp-hinweis mp-hinweis--warn"}>
          {aktuell ? (
            `Angenommen am ${datum(aktuell.vereinbarung_angenommen_am!)}, ${gewaehlt ? stufeLabel(gewaehlt) : ""}.`
          ) : (
            <>
              Noch nicht angenommen. <a href="#zusage" className="mp-druck-aus">Zur Zusage</a>
            </>
          )}
        </p>
      )}

      <section className="mp-karte">
        <h2 className="mp-h2">Teil 1: Unser Versprechen</h2>
        <Absaetze text={ALEXA_VERSPRECHEN} />
      </section>

      <section className="mp-karte">
        <h2 className="mp-h2">Fair verteilt</h2>
        <p>Jede Pflicht hat ein Gegenstück. Das ist der Kern dieser Vereinbarung.</p>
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

      <section className="mp-karte">
        <h2 className="mp-h2">Teil 2: Die Spielregeln</h2>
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
      </section>

      <section className="mp-karte sr-seitenwechsel">
        <h2 className="mp-h2">Anlage: Dein Paket</h2>
        <div className="mp-tabelle-rahmen">
          <table className="mp-tabelle">
            <tbody>
              {anlage.map(([feld, inhalt]) => (
                <tr key={feld}>
                  <th scope="row">{feld}</th>
                  <td>{inhalt}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <h3 className="mp-h2" style={{ fontSize: 18 }}>Für unser Verkaufsteam</h3>
        <p>Was sollen wir über dein Produkt erzählen?</p>
        <div className="mp-tabelle-rahmen">
          <table className="mp-tabelle">
            <tbody>
              {VERKAUFSTEAM_FRAGEN.map((q) => (
                <tr key={q.key}>
                  <th scope="row">{q.frage}</th>
                  <td>{wert(typeof vt[q.key] === "string" ? (vt[q.key] as string) : null)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {m && <p className="mp-leise mp-druck-aus" style={{ fontSize: 13 }}>Ändern kannst du das in den <a href="/marke/daten#verkaufsteam">Stammdaten</a>.</p>}
      </section>

      <section className="mp-karte" id="zusage">
        <h2 className="mp-h2">Zusage</h2>
        {m && k ? (
          <>
            {aktuell && (
              <p>
                Online angenommen für {m.brandName} am {datum(aktuell.vereinbarung_angenommen_am!)} über das Marken-Portal (
                {aktuell.vereinbarung_angenommen_email ?? m.email}), Fassung {ALEXA_VERSION}. Eine Unterschrift auf Papier ist nicht nötig.
              </p>
            )}
            <div className="mp-druck-aus">
              <ZusageForm angenommen={aktuell?.vereinbarung_stufe ?? null} />
            </div>
          </>
        ) : (
          <p className="mp-leise">Vorschau. Die Zusage geht nur eingeloggt im Marken-Portal.</p>
        )}
      </section>

      {ALEXA_ENTWURF && (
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
