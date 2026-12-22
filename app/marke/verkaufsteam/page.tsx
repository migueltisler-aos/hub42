import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { konditionenFuerSeite, requireMarke, vereinbarungFuer } from "@/lib/marke";
import { VERKAUFSTEAM_FRAGEN } from "@/lib/spielregeln";
import { VERKAUFSTEAM_MIN } from "@/lib/onboarding-model";
import VerkaufsteamForm from "./VerkaufsteamForm";

export const metadata: Metadata = { title: "Fürs Verkaufsteam" };
export const dynamic = "force-dynamic";

/**
 * Onboarding Alexa, Schritt 5: was unser Verkaufsteam über dein Produkt erzählt.
 * Gespeichert in brand_konditionen.verkaufsteam (jsonb), dieselben Fragen wie in Beeskow.
 * Beeskow-Marken pflegen das weiter in den Stammdaten.
 */
export default async function MarkeVerkaufsteam() {
  const m = await requireMarke();
  const k = await konditionenFuerSeite(m.brandId);
  if (vereinbarungFuer(k) !== "alexa") redirect("/marke/daten#verkaufsteam");
  const vt = k?.verkaufsteam ?? {};

  return (
    <>
      <div className="mp-kopfzeile">
        <div>
          <h1 className="mp-h1">Fürs Verkaufsteam</h1>
          <p className="mp-leise">
            Du kennst dein Produkt am besten. Erzähl uns, wie wir es verkaufen sollen. Mindestens {VERKAUFSTEAM_MIN} Antworten, gern alle.
          </p>
        </div>
      </div>
      <VerkaufsteamForm
        werte={{
          vt_tasting: vt.tasting === true ? "ja" : vt.tasting === false ? "nein" : "",
          ...Object.fromEntries(VERKAUFSTEAM_FRAGEN.map((q) => [`vt_${q.key}`, typeof vt[q.key] === "string" ? (vt[q.key] as string) : ""])),
        }}
      />
    </>
  );
}
