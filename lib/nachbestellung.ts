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
  zeilen: NachbestellArtikel[];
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
  }));
  const { error: insertError } = await sb.from("wareneingang_nachbestellungen").insert(zeilen);
  if (insertError) throw insertError;
  return true;
}
