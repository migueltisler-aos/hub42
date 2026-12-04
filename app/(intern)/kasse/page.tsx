import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { fehlerText } from "./fehler";
import { ladeLetzteZahlungen, speichereUmfrage, synchronisiereZahlungen } from "@/lib/sumup";
import { ALTERSGRUPPEN, GESCHLECHTER, type Altersgruppe, type Geschlecht } from "@/lib/sumup-model";
import type { ActionState } from "@/lib/action-state";
import { PageShell } from "../_components/ui/surfaces";
import KasseClient from "./KasseClient";
import NachbestellPanel from "./NachbestellPanel";
import { ladeNachbestellMarken, nachbestellungMarkeAusloesen } from "@/lib/nachbestellung";
import { ladeNachschubEmail } from "@/lib/wareneingang";

export const dynamic = "force-dynamic";

async function umfrageSpeichern(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  "use server";
  const id = String(formData.get("transaktion_id") ?? "");
  const g = String(formData.get("geschlecht") ?? "");
  const a = String(formData.get("alter_gruppe") ?? "");

  if (!id) return { ok: false, message: "Keine Zahlung ausgewählt.", stamp: Date.now() };
  const geschlecht = GESCHLECHTER.some((x) => x.value === g) ? (g as Geschlecht) : null;
  const alter_gruppe = (ALTERSGRUPPEN as readonly string[]).includes(a) ? (a as Altersgruppe) : null;

  try {
    await speichereUmfrage(id, { geschlecht, alter_gruppe });
  } catch (e) {
    return { ok: false, message: `Nicht gespeichert: ${fehlerText(e)}`, stamp: Date.now() };
  }
  revalidatePath("/kasse");
  return { ok: true, message: "Gespeichert.", stamp: Date.now() };
}

async function nachbestellenMarke(formData: FormData) {
  "use server";
  const brandId = String(formData.get("brand_id") ?? "");
  const standortId = String(formData.get("standort_id") ?? "");
  if (!brandId || !standortId) return;

  const mengen = new Map<string, number | null>();
  for (const [key, wert] of formData.entries()) {
    if (!key.startsWith("menge_")) continue;
    const roh = String(wert).trim();
    const zahl = Number(roh);
    mengen.set(key.slice("menge_".length), roh === "" || !Number.isFinite(zahl) ? null : Math.max(0, Math.round(zahl)));
  }

  const von = (await cookies()).get("pipeline_user")?.value ?? "Unbekannt";
  const ok = await nachbestellungMarkeAusloesen(brandId, standortId, mengen, von);
  revalidatePath("/kasse");
  redirect(`/kasse?${ok ? "nachbestellt" : "gesperrt"}=${brandId}`);
}

export default async function KassePage({
  searchParams,
}: {
  searchParams: Promise<{ nachbestellt?: string; gesperrt?: string }>;
}) {
  const { nachbestellt, gesperrt } = await searchParams;
  // SumUp-Abruf darf die Seite nicht killen: ohne Netz/Key trotzdem die
  // bereits gespeicherten Zahlungen zeigen, mit Hinweis.
  let syncFehler: string | null = null;
  try {
    await synchronisiereZahlungen();
  } catch (e) {
    syncFehler = fehlerText(e);
  }
  const [zahlungen, marken] = await Promise.all([ladeLetzteZahlungen(), ladeNachbestellMarken()]);

  const meldungId = nachbestellt ?? gesperrt;
  const meldungMarke = meldungId ? marken.find((m) => m.brand_id === meldungId) : undefined;
  const meldung = meldungId
    ? {
        art: (nachbestellt ? "ok" : "gesperrt") as "ok" | "gesperrt",
        brandName: meldungMarke?.brand_name ?? "Marke",
        email: nachbestellt ? await ladeNachschubEmail(meldungId) : null,
      }
    : null;

  return (
    <PageShell
      eyebrow="Hub42 Kasse"
      title="Kasse"
      lead="Erst in der SumUp-App kassieren, dann hier die Zahlung antippen und ergänzen."
    >
      <KasseClient zahlungen={zahlungen} syncFehler={syncFehler} speichernAction={umfrageSpeichern} />
      <NachbestellPanel marken={marken} meldung={meldung} ausloesenAction={nachbestellenMarke} />
    </PageShell>
  );
}
