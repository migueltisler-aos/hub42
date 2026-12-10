"use client";

import { useActionState } from "react";
import { vereinbarungAnnehmen } from "../actions";
import { ALEXA_ZUSTIMMUNG_TEXT, STUFE_VORAUSWAHL, STUFEN, stufeLabel } from "@/lib/vereinbarung-alexa";

/** Stufe wählen und der Partnervereinbarung Alexa zustimmen, ein Klick. */
export default function ZusageForm({ angenommen }: { angenommen: string | null }) {
  const [status, aktion, laeuft] = useActionState(vereinbarungAnnehmen, null);
  const f = status?.felder ?? {};
  const vorwahl = (status?.werte?.stufe as string | undefined) || angenommen || STUFE_VORAUSWAHL;
  const hinweis = STUFEN.find((s) => !s.waehlbar);

  return (
    <form action={aktion} className="mp-form">
      <fieldset className="mp-feldgruppe" aria-invalid={f.stufe ? true : undefined}>
        <legend>Deine Stufe</legend>
        {STUFEN.filter((s) => s.waehlbar).map((s) => (
          <label key={s.id} className="mp-check">
            <input type="radio" name="stufe" value={s.id} defaultChecked={vorwahl === s.id} disabled={Boolean(angenommen && s.id < angenommen)} />
            <span>
              <strong>{stufeLabel(s)}</strong>
              {s.empfohlen && <> <span className="mp-marke mp-marke--licht">empfohlen</span></>}
              {angenommen === s.id && <> <span className="mp-marke">angenommen</span></>}
              <br />
              <small>
                {s.produkte} {s.produkte === 1 ? "Produkt" : "Produkte"}, {s.laufzeit_text}. {s.leistung}
              </small>
            </span>
          </label>
        ))}
        {f.stufe && <small className="mp-fehler">{f.stufe}</small>}
        {hinweis && (
          <p className="mp-leise" style={{ fontSize: 13 }}>
            Wer mehr Begleitung will: Stufe {hinweis.id} {hinweis.name}, {hinweis.gebuehr_eur.toLocaleString("de-DE")} € + 7 % Provision, mit
            Promotion, Coaching und Begleitung im Listungsgespräch.
          </p>
        )}
      </fieldset>

      <label className="mp-check">
        <input type="checkbox" name="zustimmung" aria-invalid={f.zustimmung ? true : undefined} />
        <span>{ALEXA_ZUSTIMMUNG_TEXT}</span>
      </label>
      {f.zustimmung && <small className="mp-fehler">{f.zustimmung}</small>}

      <div className="mp-aktionen">
        <button className="mp-knopf" type="submit" disabled={laeuft}>
          {angenommen ? "Stufe wechseln" : "Vertrag annehmen"}
        </button>
        {status && (
          <span role="status" className={status.ok ? "mp-hinweis" : "mp-hinweis mp-hinweis--warn"}>
            {status.meldung}
          </span>
        )}
      </div>
    </form>
  );
}
