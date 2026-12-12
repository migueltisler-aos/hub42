import type { Metadata } from "next";
import Link from "next/link";
import { registrierungPruefen } from "@/lib/registrierung";
import RegistrierForm from "./RegistrierForm";

export const metadata: Metadata = { title: "Zugang anlegen" };
export const dynamic = "force-dynamic";

export default async function Registrieren({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await registrierungPruefen(token);
  if (!r) {
    return (
      <section className="mp-login mp-karte" aria-labelledby="reg-titel">
        <h1 id="reg-titel" className="mp-h1">Link abgelaufen</h1>
        <p>Der Link ist abgelaufen oder wurde schon benutzt. Fordere einfach einen neuen an, er gilt 14 Tage.</p>
        <p><Link className="mp-knopf" href="/marke/login">Zur Anmeldung</Link></p>
      </section>
    );
  }
  return (
    <section className="mp-login mp-karte" aria-labelledby="reg-titel">
      <h1 id="reg-titel" className="mp-h1">Zugang anlegen</h1>
      <p>
        Deine Adresse <b>{r.email}</b> ist bestätigt. Sag uns noch, für welche Marke du kommst. Danach bist du direkt im
        Portal und siehst die Stufen und den Vertrag.
      </p>
      <RegistrierForm token={token} />
    </section>
  );
}
