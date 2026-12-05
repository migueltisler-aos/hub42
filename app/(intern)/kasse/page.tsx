import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { fehlerText } from "./fehler";
import { ladeLetzteZahlungen, speichereUmfrage, synchronisiereZahlungen } from "@/lib/sumup";
import { ALTERSGRUPPEN, ERFAHREN, GESCHLECHTER, type Altersgruppe, type Erfahren, type Geschlecht } from "@/lib/sumup-model";
import type { ActionState } from "@/lib/action-state";
import { PageShell } from "../_components/ui/surfaces";
import KasseClient from "./KasseClient";
import NachbestellPanel, { type NachbestellMeldung } from "./NachbestellPanel";
import {
  NACHBESTELL_STATUS,
  ladeMarkenAmLaden,
  ladeNachbestellMarken,
  nachbestellStatusSetzen,
  nachbestellungMarkeAusloesen,
} from "@/lib/nachbestellung";
import { ladeNachschubEmail } from "@/lib/wareneingang";

export const dynamic = "force-dynamic";

async function umfrageSpeichern(_prev: ActionState | null, formData: FormData): Promise<ActionState> {
  "use server";
  const id = String(formData.get("transaktion_id") ?? "");
  const g = String(formData.get("geschlecht") ?? "");
  const a = String(formData.get("alter_gruppe") ?? "");
  const q = String(formData.get("erfahren") ?? "");

  if (!id) return { ok: false, message: "Keine Zahlung ausgewählt.", stamp: Date.now() };
  const geschlecht = GESCHLECHTER.some((x) => x.value === g) ? (g as Geschlecht) : null;
  const alter_gruppe = (ALTERSGRUPPEN as readonly string[]).includes(a) ? (a as Altersgruppe) : null;
  const erfahren = (ERFAHREN as readonly string[]).includes(q) ? (q as Erfahren) : null;

  try {
    await speichereUmfrage(id, { geschlecht, alter_gruppe, erfahren });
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
  const hinweis = String(formData.get("hinweis") ?? "").trim() || null;
  const ok = await nachbestellungMarkeAusloesen(brandId, standortId, mengen, von, hinweis);
  revalidatePath("/kasse");
  redirect(`/kasse?${ok ? "nachbestellt" : "gesperrt"}=${brandId}`);
}

async function standMelden(formData: FormData) {
  "use server";
  const [brandId, standortId] = String(formData.get("marke") ?? "").split("|");
  const status = NACHBESTELL_STATUS.find((s) => s === formData.get("status"));
  if (!brandId || !standortId || !status) return;
  const hinweis = String(formData.get("hinweis") ?? "").trim() || null;
  const von = (await cookies()).get("pipeline_user")?.value ?? "Unbekannt";
  await nachbestellStatusSetzen(brandId, standortId, status, hinweis, von);
  revalidatePath("/kasse");
  redirect(`/kasse?status=${encodeURIComponent(status)}&marke=${brandId}`);
}

export default async function KassePage({
  searchParams,
}: {
  searchParams: Promise<{ nachbestellt?: string; gesperrt?: string; status?: string; marke?: string }>;
}) {
  const { nachbestellt, gesperrt, status, marke } = await searchParams;
  // SumUp-Abruf darf die Seite nicht killen: ohne Netz/Key trotzdem die
  // bereits gespeicherten Zahlungen zeigen, mit Hinweis.
  let syncFehler: string | null = null;
  try {
    await synchronisiereZahlungen();
  } catch (e) {
    syncFehler = fehlerText(e);
  }
  const [zahlungen, marken, alleMarken] = await Promise.all([
    ladeLetzteZahlungen(),
    ladeNachbestellMarken(),
    ladeMarkenAmLaden(),
  ]);

  const markenName = (id: string) => alleMarken.find((m) => m.brand_id === id)?.brand_name ?? "Marke";
  let meldung: NachbestellMeldung | null = null;
  if (nachbestellt) {
    meldung = { art: "ok", brandName: markenName(nachbestellt), email: await ladeNachschubEmail(nachbestellt) };
  } else if (gesperrt) {
    meldung = { art: "gesperrt", brandName: markenName(gesperrt) };
  } else if (status && marke) {
    meldung = { art: "status", brandName: markenName(marke), status };
  }

  return (
    <PageShell
      eyebrow="Hub42 Kasse"
      title="Kasse"
      lead="Erst in der SumUp-App kassieren, dann hier die Zahlung antippen und ergänzen."
    >
      <KasseClient zahlungen={zahlungen} syncFehler={syncFehler} speichernAction={umfrageSpeichern} />
      <NachbestellPanel
        marken={marken}
        alleMarken={alleMarken}
        meldung={meldung}
        ausloesenAction={nachbestellenMarke}
        statusAction={standMelden}
      />
    </PageShell>
  );
}
