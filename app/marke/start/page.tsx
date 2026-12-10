import { redirect } from "next/navigation";
import { ladeKonditionen, requireMarke, vereinbarungFuer } from "@/lib/marke";

export const dynamic = "force-dynamic";

// Ziel nach dem Login: solange die Stammdaten nicht eingereicht sind, geht es
// zuerst dorthin (danach weiter zu den Artikeln), sonst zur Übersicht.
// Alexa-Marken landen immer auf der Übersicht: dort führt die Checkliste zum nächsten offenen Schritt.
export default async function MarkeStart() {
  const m = await requireMarke();
  const k = await ladeKonditionen(m.brandId);
  if (vereinbarungFuer(k) === "alexa") redirect("/marke");
  redirect(!k || k.status === "entwurf" ? "/marke/daten?willkommen=1" : "/marke");
}
