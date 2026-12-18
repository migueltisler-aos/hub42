import type { Metadata } from "next";
import Link from "next/link";
import { ladeVertrag, requireMarke, vereinbarungFuer } from "@/lib/marke";
import { ALEXA_EROEFFNUNG_TEXT, ALEXA_SEITENTITEL, ALEXA_STAND, ALEXA_VERSION, stufe, stufeLabel } from "@/lib/vereinbarung-alexa";
import { euro, inCent } from "@/lib/abrechnung-model";
import { datum } from "../format";

export async function generateMetadata(): Promise<Metadata> {
  const m = await requireMarke();
  const { konditionen } = await ladeVertrag(m.brandId);
  // Alexa: „Vertrag“ ist die Zusage-Seite, diese Seite heißt dort nur „Regal“
  return { title: vereinbarungFuer(konditionen) === "alexa" ? "Regal" : "Vertrag & Regal" };
}
export const dynamic = "force-dynamic";

function restlaufzeit(beginn: string | null, monate: number | null): string | null {
  if (!beginn || !monate) return null;
  const ende = new Date(beginn);
  ende.setMonth(ende.getMonth() + monate);
  const tage = Math.ceil((ende.getTime() - Date.now()) / 864e5);
  if (tage <= 0) return `Mindestlaufzeit endete am ${datum(ende.toISOString())}, jetzt monatlich kündbar`;
  return `noch ${Math.ceil(tage / 30)} Monate, bis ${datum(ende.toISOString())}`;
}

export default async function MarkeVertrag() {
  const m = await requireMarke();
  const { konditionen: k, zusagen, foto } = await ladeVertrag(m.brandId);
  const regalCm = k?.regal_cm ?? zusagen.reduce((a, z) => a + (z.regal_cm ?? 0), 0);
  const laufzeit = k?.laufzeit_monate ?? zusagen[0]?.laufzeit_monate ?? null;
  const beginn = k?.vertragsbeginn ?? zusagen[0]?.gebucht_am ?? null;
  const rest = restlaufzeit(beginn, laufzeit);
  const alexa = vereinbarungFuer(k) === "alexa";
  const angenommen = alexa && k?.vereinbarung_version === ALEXA_VERSION && k?.vereinbarung_angenommen_am ? k : null;
  const gewaehlt = stufe(angenommen?.vereinbarung_stufe);

  return (
    <>
      <div className="mp-kopfzeile">
        <h1 className="mp-h1">{alexa ? "Regal" : "Vertrag & Regal"}</h1>
      </div>

      {alexa && (
        <section className="mp-karte" aria-labelledby="vereinbarung-titel">
          <h2 id="vereinbarung-titel" className="mp-h2">{ALEXA_SEITENTITEL}</h2>
          {angenommen ? (
            <p>
              Zugesagt am {datum(angenommen.vereinbarung_angenommen_am!)}: {gewaehlt ? stufeLabel(gewaehlt) : ""}. Regalstart ab Eröffnung zu{" "}
              {ALEXA_EROEFFNUNG_TEXT}.
            </p>
          ) : (
            <p className="mp-hinweis mp-hinweis--warn">Noch nicht zugesagt. Stufe wählen, Vertrag annehmen, ein Klick.</p>
          )}
          <p className="mp-leise mp-mono">Stand {ALEXA_STAND}</p>
          {/* Früher ein Knopf nach #zusage: der landete am Seitenende vor dem gesperrten Knopf „Stufe … ist zugesagt“ */}
          <p className="mp-aktionen">
            {angenommen ? (
              <>
                <Link href="/marke/spielregeln" className="mp-knopf mp-knopf--zweit">Vertrag ansehen</Link>
                <Link href="/marke/spielregeln#stufe" className="mp-knopf mp-knopf--zweit">Stufe wechseln</Link>
              </>
            ) : (
              <Link href="/marke/spielregeln#stufe" className="mp-knopf mp-knopf--zweit">Jetzt zusagen</Link>
            )}
          </p>
        </section>
      )}

      <section className="mp-raster" aria-label="Konditionen">
        <Wert titel="Regalfläche" wert={regalCm ? `${regalCm} cm` : "–"} unter={k?.regal_lage ?? zusagen[0]?.klasse ?? undefined} />
        <Wert titel="Regalmiete" wert={k?.miete_netto_monat ? `${euro(inCent(Number(k.miete_netto_monat)))} netto` : "–"} unter="je Monat, wird mit der Auszahlung verrechnet" />
        <Wert titel="Provision" wert={`${Number(k?.provision_pct ?? 7).toLocaleString("de-DE")} %`} unter="auf den Verkaufserlös, Kartengebühren inklusive" />
        <Wert titel="Vertragsbeginn" wert={beginn ? datum(beginn) : "–"} unter={laufzeit ? `Mindestlaufzeit ${laufzeit} Monate` : undefined} />
      </section>

      <section className="mp-karte" aria-labelledby="lauf-titel">
        <h2 id="lauf-titel" className="mp-h2">Laufzeit</h2>
        <ul style={{ display: "grid", gap: 6 }}>
          {rest && <li>Restlaufzeit: {rest}</li>}
          <li>Kündigungsfrist: {k?.kuendigungsfrist ?? "monatlich nach der Mindestlaufzeit"}</li>
          <li>Auszahlung: monatlich bis zum 10. des Folgemonats per Überweisung, mit Gutschrift und Rechnung als Beleg</li>
          <li>Die Ware bleibt bis zum Verkauf dein Eigentum (Kommission nach § 383 HGB). Unverkaufte Ware geht zurück.</li>
        </ul>
      </section>

      <section className="mp-karte" aria-labelledby="foto-titel">
        <h2 id="foto-titel" className="mp-h2">So steht deine Ware gerade</h2>
        {foto?.url ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- signierte, kurzlebige Storage-URL */}
            <img src={foto.url} alt={`Regal mit ${m.brandName} im Testkaufhaus`} className="mp-foto" />
            <p className="mp-mono mp-leise">Aufgenommen am {datum(foto.aufgenommen_am)}</p>
          </>
        ) : (
          <p className="mp-leise">Noch kein Foto. Wir fotografieren dein Regal, sobald die Ware steht.</p>
        )}
      </section>
    </>
  );
}

function Wert({ titel, wert, unter }: { titel: string; wert: string; unter?: string }) {
  return (
    <div className="mp-kachel">
      <span className="mp-mono">{titel}</span>
      <span className="mp-zahl" style={{ fontSize: 26 }}>{wert}</span>
      {unter && <span className="mp-leise" style={{ fontSize: 13 }}>{unter}</span>}
    </div>
  );
}
