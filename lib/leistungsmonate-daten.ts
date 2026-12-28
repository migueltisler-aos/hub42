// Datenzugriff für die Leistungsmonate. Statuslogik steht in leistungsmonate.ts.
import "server-only";

import { getSupabaseAdmin } from "./supabase-admin";
import { jahresFenster, leistungsmonate, type GespeicherterMonat, type Leistungsmonat } from "./leistungsmonate";

const SEITE = 1000; // Supabase liefert höchstens 1000 Zeilen je Abfrage

async function ladeVerkaufZeiten(jahr: number, brandId?: string): Promise<{ brand_id: string; zeitstempel: string }[]> {
  const { von, bis } = jahresFenster(jahr);
  const alle: { brand_id: string; zeitstempel: string }[] = [];
  for (let ab = 0; ; ab += SEITE) {
    let q = getSupabaseAdmin()
      .from("kasse_verkaeufe")
      .select("brand_id, zeitstempel")
      .not("brand_id", "is", null)
      .gte("zeitstempel", von)
      .lt("zeitstempel", bis)
      .order("zeitstempel")
      .order("id")
      .range(ab, ab + SEITE - 1);
    if (brandId) q = q.eq("brand_id", brandId);
    const { data, error } = await q;
    if (error) throw error;
    alle.push(...((data ?? []) as typeof alle));
    if ((data ?? []).length < SEITE) return alle;
  }
}

export interface MarkenJahr {
  brandId: string;
  name: string;
  monate: Leistungsmonat[];
}

/** Ohne brandId alle Marken (intern), mit brandId nur diese eine. */
async function lade(jahr: number, brandId?: string): Promise<Map<string, Leistungsmonat[]>> {
  const db = getSupabaseAdmin();
  let kq = db.from("brand_konditionen").select("brand_id, miete_netto_monat, vertragsbeginn, status");
  let aq = db
    .from("abrechnungen")
    .select("brand_id, zeitraum, status, auszahlung_ct, bezahlt_am")
    .gte("zeitraum", `${jahr}-01`)
    .lte("zeitraum", `${jahr}-12`)
    .in("status", ["final", "bezahlt"]);
  if (brandId) {
    kq = kq.eq("brand_id", brandId);
    aq = aq.eq("brand_id", brandId);
  }
  const [verkaeufe, kond, abr] = await Promise.all([ladeVerkaufZeiten(jahr, brandId), kq, aq]);
  if (kond.error) throw kond.error;
  if (abr.error) throw abr.error;

  const zeiten = new Map<string, string[]>();
  for (const v of verkaeufe) zeiten.set(v.brand_id, [...(zeiten.get(v.brand_id) ?? []), v.zeitstempel]);
  const gespeichert = new Map<string, GespeicherterMonat[]>();
  for (const a of abr.data ?? []) {
    const zeile = { zeitraum: a.zeitraum, status: a.status, auszahlung_ct: Number(a.auszahlung_ct), bezahlt_am: a.bezahlt_am };
    gespeichert.set(a.brand_id, [...(gespeichert.get(a.brand_id) ?? []), zeile]);
  }
  const konditionen = new Map((kond.data ?? []).map((k) => [k.brand_id as string, k]));

  const ids = brandId ? [brandId] : [...new Set([...zeiten.keys(), ...gespeichert.keys(), ...konditionen.keys()])];
  return new Map(
    ids.map((id) => {
      const k = konditionen.get(id);
      return [
        id,
        leistungsmonate(jahr, {
          verkaufZeiten: zeiten.get(id) ?? [],
          gespeichert: gespeichert.get(id) ?? [],
          // Miete zählt erst mit freigegebenen Konditionen, wie im Monatslauf
          mieteNettoEuro: k?.status === "freigegeben" ? Number(k.miete_netto_monat ?? 0) : 0,
          vertragsbeginn: k?.vertragsbeginn ?? null,
        }),
      ];
    })
  );
}

export async function ladeJahrMarke(brandId: string, jahr: number): Promise<Leistungsmonat[]> {
  return (await lade(jahr, brandId)).get(brandId)!;
}

/** Alle Marken, die im Jahr mindestens einen Leistungsmonat haben. */
export async function ladeJahrAlle(jahr: number): Promise<MarkenJahr[]> {
  const aktiv = [...(await lade(jahr))].filter(([, m]) => m.some((x) => x.stand !== "leer"));
  if (aktiv.length === 0) return [];
  const { data, error } = await getSupabaseAdmin().from("pipeline_brands").select("id, name").in("id", aktiv.map(([id]) => id));
  if (error) throw error;
  const namen = new Map((data ?? []).map((b) => [b.id as string, b.name as string]));
  return aktiv
    .map(([brandId, monate]) => ({ brandId, name: namen.get(brandId) ?? "Unbekannte Marke", monate }))
    .sort((a, b) => a.name.localeCompare(b.name, "de"));
}
