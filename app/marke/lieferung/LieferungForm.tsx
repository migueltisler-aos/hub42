"use client";

import { useActionState } from "react";
import { lieferungAnmelden } from "../actions";

export default function LieferungForm({ heute, spaetestens }: { heute: string; spaetestens: string | null }) {
  const [status, aktion, laeuft] = useActionState(lieferungAnmelden, null);
  const f = status?.felder ?? {};
  const w = status?.ok ? {} : status?.werte ?? {};

  return (
    <form action={aktion} className="mp-form">
      <fieldset className="mp-feldgruppe">
        <legend>Lieferung anmelden</legend>
        <div className="mp-felder">
          <label className="mp-feld">
            <span>Liefertag</span>
            <input type="date" name="liefertag" min={heute} max={spaetestens ?? undefined} defaultValue={String(w.liefertag ?? "")} aria-invalid={f.liefertag ? true : undefined} required />
            {f.liefertag && <small className="mp-fehler">{f.liefertag}</small>}
          </label>
          <label className="mp-feld">
            <span>Anzahl Kartons</span>
            <input type="number" name="kartons" min={1} max={500} step={1} inputMode="numeric" defaultValue={String(w.kartons ?? "")} aria-invalid={f.kartons ? true : undefined} required />
            {f.kartons && <small className="mp-fehler">{f.kartons}</small>}
          </label>
        </div>
        <label className="mp-check">
          <input type="checkbox" name="kuehlware" defaultChecked={w.kuehlware === true} />
          <span>Kühlware dabei (bitte einen Tag vorher anmelden)</span>
        </label>
        <label className="mp-feld">
          <span>Notiz für uns (optional)</span>
          <textarea name="notiz" rows={2} defaultValue={String(w.notiz ?? "")} />
        </label>
      </fieldset>
      <div className="mp-aktionen">
        <button className="mp-knopf" type="submit" disabled={laeuft}>Lieferung anmelden</button>
        {status && (
          <span role="status" className={status.ok ? "mp-hinweis" : "mp-hinweis mp-hinweis--warn"}>
            {status.meldung}
          </span>
        )}
      </div>
    </form>
  );
}
