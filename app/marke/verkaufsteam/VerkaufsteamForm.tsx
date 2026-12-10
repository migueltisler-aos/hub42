"use client";

import { useActionState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { verkaufsteamSpeichern } from "../actions";
import { VERKAUFSTEAM_FRAGEN } from "@/lib/spielregeln";

/** Die Fragen fürs Verkaufsteam als eigener Schritt. Nach dem Speichern zurück zur Checkliste. */
export default function VerkaufsteamForm({ werte }: { werte: Record<string, string> }) {
  const [status, aktion, laeuft] = useActionState(verkaufsteamSpeichern, null);
  const router = useRouter();
  useEffect(() => {
    if (status?.ok) router.push("/marke");
  }, [status, router]);

  return (
    <form action={aktion} className="mp-form">
      <fieldset className="mp-feldgruppe">
        <legend>Verkosten</legend>
        <div className="mp-check" role="radiogroup" aria-label="Tasting gewünscht?">
          <span>Tasting gewünscht?</span>
          <label><input type="radio" name="vt_tasting" value="ja" defaultChecked={werte.vt_tasting === "ja"} /> ja</label>
          <label><input type="radio" name="vt_tasting" value="nein" defaultChecked={werte.vt_tasting === "nein"} /> nein</label>
        </div>
      </fieldset>
      <fieldset className="mp-feldgruppe">
        <legend>Dein Produkt</legend>
        {VERKAUFSTEAM_FRAGEN.map((q) => (
          <label className="mp-feld" key={q.key}>
            <span>{q.frage}</span>
            <textarea name={`vt_${q.key}`} rows={2} defaultValue={werte[`vt_${q.key}`] ?? ""} />
            {q.hilfe && <small>{q.hilfe}</small>}
          </label>
        ))}
      </fieldset>
      <div className="mp-aktionen">
        <button className="mp-knopf" type="submit" disabled={laeuft}>
          Speichern und weiter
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
