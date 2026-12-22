import { redirect } from "next/navigation";
import { konditionenFuerSeite, requireMarke, vereinbarungFuer } from "@/lib/marke";
import { zusageAktuell } from "@/lib/onboarding-model";

export const dynamic = "force-dynamic";

// Ziel nach dem Login: solange die Stammdaten nicht eingereicht sind, geht es
// zuerst dorthin (danach weiter zu den Artikeln), sonst zur Übersicht.
// Alexa-Marken: zuerst die Zusage. Ohne Zusage zur aktuellen Fassung direkt zum Vertrag,
// danach zur Übersicht, dort führt die Checkliste zum nächsten offenen Schritt.
export default async function MarkeStart() {
  const m = await requireMarke();
  const k = await konditionenFuerSeite(m.brandId);
  if (vereinbarungFuer(k) === "alexa") redirect(zusageAktuell(k) ? "/marke" : "/marke/spielregeln");
  redirect(!k || k.status === "entwurf" ? "/marke/daten?willkommen=1" : "/marke");
}
