import { randomUUID } from "node:crypto";
import { getSupabaseAdmin } from "./supabase-admin";
import { ladeNachschubEmail } from "./wareneingang";

/**
 * Nachbestellt wird immer die ganze Marke an einem Laden, nie ein einzelner
 * Artikel. Ausloeser und Mengen rechnen die Views `nachbestellung_marken` und
 * `nachbestellung_artikel` (supabase/nachbestellung_marke_migration.sql).
 */

export interface NachbestellArtikel {
  brand_id: string;
  standort_id: string;
  ean: string;
  artikel_name: string;
  bestand: number | null;
  verkauf_pro_tag: number;
  we_menge: number | null;
  unter_grenze: boolean;
  menge_vorschlag: number | null;
}

export interface NachbestellMarke {
  brand_id: string;
  standort_id: string;
  brand_name: string;
  artikel: number;
  artikel_unter_grenze: number;
  vertrag_ende: string | null;
  tage_bis_ende: number | null;
  menge_summe: number | null;
  gesperrt: boolean;
  empfohlen: boolean;
  artikel_oos: number;
  /** Laufende Nachbestellung: Kontaktiert oder Unterwegs, sonst null. */
  status: NachbestellStatus | null;
  hinweis: string | null;
  status_seit: string | null;
  zeilen: NachbestellArtikel[];
}

export const NACHBESTELL_STATUS = ["Kontaktiert", "Unterwegs"] as const;
export type NachbestellStatus = (typeof NACHBESTELL_STATUS)[number] | "Angefragt";

export interface MarkeAmLaden {
  brand_id: string;
  standort_id: string;
  brand_name: string;
}

/** Alle Marken mit Artikeln an einem Laden, für die Auswahl „Stand melden“. */
export async function ladeMarkenAmLaden(): Promise<MarkeAmLaden[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("nachbestellung_marken")
    .select("brand_id, standort_id, brand_name")
    .order("standort_id")
    .order("brand_name");
  if (error) throw error;
  return (data ?? []) as MarkeAmLaden[];
}

/** Marken, die nachbestellt werden sollten oder deren Nachbestellung läuft. */
export async function ladeNachbestellMarken(): Promise<NachbestellMarke[]> {
  const sb = getSupabaseAdmin();
  const { data: marken, error } = await sb
    .from("nachbestellung_marken")
    .select("*")
    .or("empfohlen.eq.true,gesperrt.eq.true")
    .order("standort_id")
    .order("brand_name");
  if (error) throw error;
  if (!marken || marken.length === 0) return [];

  const brandIds = [...new Set(marken.map((m) => m.brand_id as string))];
  const { data: artikel, error: artikelError } = await sb
    .from("nachbestellung_artikel")
    .select("brand_id, standort_id, ean, artikel_name, bestand, verkauf_pro_tag, we_menge, unter_grenze, menge_vorschlag")
    .in("brand_id", brandIds)
    .order("artikel_name");
  if (artikelError) throw artikelError;

  return (marken as Omit<NachbestellMarke, "zeilen">[]).map((m) => ({
    ...m,
    zeilen: ((artikel ?? []) as NachbestellArtikel[]).filter(
      (a) => a.brand_id === m.brand_id && a.standort_id === m.standort_id,
    ),
  }));
}

/**
 * Legt die Nachbestellung für alle Artikel der Marke am Laden an, als eine
 * Gruppe. `mengen` kommt aus dem Formular (je EAN), fehlt eine, gilt der
 * Vorschlag. Gibt false zurück, wenn die Marke gesperrt ist.
 */
export async function nachbestellungMarkeAusloesen(
  brandId: string,
  standortId: string,
  mengen: Map<string, number | null>,
  ausgeloestVon: string,
  hinweis: string | null = null,
  status: (typeof NACHBESTELL_STATUS)[number] = "Kontaktiert",
): Promise<boolean> {
  const sb = getSupabaseAdmin();
  const { data: gesperrt, error: sperrError } = await sb.rpc("nachbestellung_marke_gesperrt", {
    p_brand_id: brandId,
    p_standort_id: standortId,
  });
  if (sperrError) throw sperrError;
  if (gesperrt) return false;

  const { data: artikel, error } = await sb
    .from("nachbestellung_artikel")
    .select("ean, artikel_name, menge_vorschlag")
    .eq("brand_id", brandId)
    .eq("standort_id", standortId);
  if (error) throw error;
  if (!artikel || artikel.length === 0) return false;

  const nachschubEmail = await ladeNachschubEmail(brandId);
  const gruppeId = randomUUID();
  const zeilen = artikel.map((a) => ({
    gruppe_id: gruppeId,
    brand_id: brandId,
    standort_id: standortId,
    charge_id: null,
    ean: a.ean as string,
    artikel_name: a.artikel_name as string | null,
    menge_angefragt: mengen.has(a.ean) ? mengen.get(a.ean)! : (a.menge_vorschlag as number | null),
    nachschub_email: nachschubEmail,
    ausgeloest_von: ausgeloestVon,
    status,
    hinweis,
  }));
  const { error: insertError } = await sb.from("wareneingang_nachbestellungen").insert(zeilen);
  if (insertError) throw insertError;
  return true;
}

/**
 * Setzt den Stand einer Marke am Laden: Kontaktiert oder Unterwegs. Läuft
 * schon eine Nachbestellung, wechselt deren Status (der Hinweis bleibt, wenn
 * kein neuer kommt). Sonst wird eine neue Nachbestellung mit diesem Status
 * angelegt, mit Mengenvorschlag je Artikel.
 */
export async function nachbestellStatusSetzen(
  brandId: string,
  standortId: string,
  status: (typeof NACHBESTELL_STATUS)[number],
  hinweis: string | null,
  von: string,
): Promise<void> {
  const sb = getSupabaseAdmin();
  const { data: laufend, error } = await sb.rpc("nachbestellung_marke_laufend", {
    p_brand_id: brandId,
    p_standort_id: standortId,
  });
  if (error) throw error;
  const lauf = (laufend as { ausgeloest_am: string }[] | null)?.[0];

  if (!lauf) {
    await nachbestellungMarkeAusloesen(brandId, standortId, new Map(), von, hinweis, status);
    return;
  }

  const aenderung: Record<string, unknown> = { status, status_seit: new Date().toISOString() };
  if (hinweis) aenderung.hinweis = hinweis;
  const { error: updateError } = await sb
    .from("wareneingang_nachbestellungen")
    .update(aenderung)
    .eq("brand_id", brandId)
    .eq("standort_id", standortId)
    .eq("ausgeloest_am", lauf.ausgeloest_am);
  if (updateError) throw updateError;
}
