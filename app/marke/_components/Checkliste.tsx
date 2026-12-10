import Link from "next/link";
import { ladeOnboarding } from "@/lib/marke";
import { onboardingSchritte, tageBisEroeffnung } from "@/lib/onboarding-model";
import { ALEXA_HILFE } from "@/lib/vereinbarung-alexa";

/**
 * Onboarding-Checkliste der Linie StartUp im Alexa. Zuerst die Zusage, danach die Daten.
 * Hakt sich aus den Daten selbst ab und führt zum nächsten offenen Schritt.
 */
export default async function Checkliste({ brandId, brandName }: { brandId: string; brandName: string }) {
  const schritte = onboardingSchritte(await ladeOnboarding(brandId));
  const naechster = schritte.find((s) => !s.erledigt);
  const tage = tageBisEroeffnung();

  return (
    <section className="mp-karte" aria-labelledby="checkliste-titel">
      <div className="mp-kopfzeile">
        <div>
          <h2 id="checkliste-titel" className="mp-h1">
            Willkommen, {brandName}. Noch {tage} {tage === 1 ? "Tag" : "Tage"} bis zur Eröffnung.
          </h2>
          <p className="mp-leise">
            {schritte.length} Schritte, dann steht dein Produkt im Regal. Zuerst sagst du zu, danach kommen deine Daten.
          </p>
        </div>
        <span className="mp-mono mp-leise">{ALEXA_HILFE}</span>
      </div>

      {naechster ? (
        <ol className="mp-checkliste">
          {schritte.map((s) => (
            <li key={s.nr} data-erledigt={s.erledigt} aria-current={s === naechster ? "step" : undefined}>
              <span className="mp-checkliste__nr" aria-hidden>{s.erledigt ? "✓" : s.nr}</span>
              <span>
                <strong>{s.titel}</strong> {s.text}
                <br />
                <small className="mp-mono">
                  {s.erledigt ? "Erledigt" : s.gesperrt ? "Nach der Zusage" : "Offen"} · {s.stand}
                </small>
              </span>
              {s === naechster ? (
                <Link href={s.href} className="mp-knopf mp-knopf--klein">{s.nr === 1 ? "Jetzt zusagen" : "Jetzt erledigen"}</Link>
              ) : s.gesperrt ? (
                <span className="mp-mono mp-leise">{s.seite}</span>
              ) : (
                <Link href={s.href} className="mp-mono">{s.seite}</Link>
              )}
            </li>
          ))}
        </ol>
      ) : (
        <p className="mp-hinweis">
          <strong>Fertig. Wir melden uns, sobald dein Produkt steht, mit Foto.</strong>
        </p>
      )}
    </section>
  );
}
