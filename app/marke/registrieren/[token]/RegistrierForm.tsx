"use client";

import { useActionState } from "react";
import { registrieren } from "../../actions";

export default function RegistrierForm({ token }: { token: string }) {
  const [status, aktion, laeuft] = useActionState(registrieren, null);
  return (
    <form action={aktion} className="mp-form">
      <input type="hidden" name="token" value={token} />
      <label className="mp-feld">
        <span>Marke</span>
        <input type="text" name="marke" required maxLength={120} autoComplete="organization" />
      </label>
      <label className="mp-feld">
        <span>Dein Name</span>
        <input type="text" name="name" required maxLength={120} autoComplete="name" />
      </label>
      <label className="mp-feld">
        <span>Website (optional)</span>
        <input name="website" type="url" maxLength={200} inputMode="url" placeholder="https://" />
      </label>
      <div className="mp-aktionen">
        <button className="mp-knopf" type="submit" disabled={laeuft}>
          {laeuft ? "Wird angelegt …" : "Zugang anlegen"}
        </button>
      </div>
      {status && !status.ok && (
        <p className="mp-hinweis mp-hinweis--warn" role="status">
          {status.meldung}
        </p>
      )}
    </form>
  );
}
