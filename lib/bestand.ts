import { getSupabaseAdmin } from "./supabase-admin";

export interface BestandReichweite {
  ean: string;
  standort_id: string;
  artikel_name: string | null;
  brand_name: string | null;
  bestand: number;
  verkauf_pro_tag: number;
  mindestbestand: number;
  nachbestellung_gesperrt: boolean;
  nachbestellung_empfohlen: boolean;
}

export type AbgangQuelle = "muster_entnahme" | "abschrift" | "korrektur";

export interface AbgangInput {
  ean: string;
  standort_id: string;
  menge: number;
  quelle: AbgangQuelle;
  notiz: string | null;
  gebucht_von: string;
}

export async function ladeBestandReichweite(standortId: string): Promise<BestandReichweite[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("bestand_reichweite")
    .select("*")
    .eq("standort_id", standortId)
    .order("nachbestellung_empfohlen", { ascending: false })
    .order("artikel_name", { ascending: true });
  if (error) throw error;
  return data as BestandReichweite[];
}

export async function abgangBuchen(input: AbgangInput): Promise<void> {
  const { error } = await getSupabaseAdmin().from("bestand_bewegungen").insert({
    ean: input.ean,
    standort_id: input.standort_id,
    menge_delta: -Math.abs(input.menge),
    quelle: input.quelle,
    notiz: input.notiz,
    gebucht_von: input.gebucht_von,
  });
  if (error) throw error;
}

export interface Entnahme {
  id: string;
  ean: string;
  artikel_name: string | null;
  brand_name: string | null;
  menge: number;
  quelle: "muster_entnahme" | "abschrift";
  notiz: string | null;
  gebucht_von: string | null;
  erstellt_am: string;
  storniert: boolean;
}

/**
 * Tasting-Entnahmen und Abschriften eines Ladens seit `seit`, neueste zuerst.
 *
 * Ein Storno loescht nie: er ist eine Korrektur-Buchung mit derselben Menge
 * und `referenz_id` = id der Entnahme. Die Marke sieht beide Zeilen im Portal,
 * der Verlauf bleibt ehrlich.
 */
export async function ladeEntnahmen(standortId: string, seit: Date): Promise<Entnahme[]> {
  const sb = getSupabaseAdmin();
  const { data, error } = await sb
    .from("bestand_bewegungen")
    .select("id, ean, menge_delta, quelle, notiz, gebucht_von, erstellt_am")
    .eq("standort_id", standortId)
    .in("quelle", ["muster_entnahme", "abschrift"])
    .gte("erstellt_am", seit.toISOString())
    .order("erstellt_am", { ascending: false });
  if (error) throw error;
  const zeilen = (data ?? []) as {
    id: string;
    ean: string;
    menge_delta: number;
    quelle: "muster_entnahme" | "abschrift";
    notiz: string | null;
    gebucht_von: string | null;
    erstellt_am: string;
  }[];
  if (zeilen.length === 0) return [];

  const [{ data: stornos, error: e2 }, { data: stamm, error: e3 }] = await Promise.all([
    sb
      .from("bestand_bewegungen")
      .select("referenz_id")
      .eq("quelle", "korrektur")
      .in("referenz_id", zeilen.map((z) => z.id)),
    sb
      .from("kasse_artikelstamm")
      .select("ean, artikel_name, brand_name")
      .eq("standort_id", standortId)
      .in("ean", [...new Set(zeilen.map((z) => z.ean))]),
  ]);
  if (e2) throw e2;
  if (e3) throw e3;

  const storniert = new Set(((stornos ?? []) as { referenz_id: string }[]).map((s) => s.referenz_id));
  const namen = new Map(
    ((stamm ?? []) as { ean: string; artikel_name: string | null; brand_name: string | null }[]).map((a) => [a.ean, a]),
  );

  return zeilen.map((z) => ({
    id: z.id,
    ean: z.ean,
    artikel_name: namen.get(z.ean)?.artikel_name ?? null,
    brand_name: namen.get(z.ean)?.brand_name ?? null,
    menge: -Number(z.menge_delta),
    quelle: z.quelle,
    notiz: z.notiz,
    gebucht_von: z.gebucht_von,
    erstellt_am: z.erstellt_am,
    storniert: storniert.has(z.id),
  }));
}

const QUELLE_TEXT = { muster_entnahme: "Tasting", abschrift: "Abschrift" } as const;

/**
 * Nimmt eine Tasting-Entnahme oder Abschrift zurueck, per Gegenbuchung.
 * Zweimal stornieren geht nicht: existiert schon eine Korrektur mit dieser
 * Referenz, passiert nichts.
 */
export async function entnahmeStornieren(id: string, gebuchtVon: string): Promise<void> {
  const sb = getSupabaseAdmin();
  const { data: orig, error } = await sb
    .from("bestand_bewegungen")
    .select("id, ean, standort_id, menge_delta, quelle, notiz, erstellt_am")
    .eq("id", id)
    .maybeSingle();
  if (error) throw error;
  if (!orig || (orig.quelle !== "muster_entnahme" && orig.quelle !== "abschrift")) return;

  const { count, error: e2 } = await sb
    .from("bestand_bewegungen")
    .select("id", { count: "exact", head: true })
    .eq("quelle", "korrektur")
    .eq("referenz_id", id);
  if (e2) throw e2;
  if ((count ?? 0) > 0) return;

  const datum = new Date(orig.erstellt_am).toLocaleDateString("de-DE", {
    timeZone: "Europe/Berlin",
    day: "2-digit",
    month: "2-digit",
  });
  const art = QUELLE_TEXT[orig.quelle as keyof typeof QUELLE_TEXT];
  const { error: e3 } = await sb.from("bestand_bewegungen").insert({
    ean: orig.ean,
    standort_id: orig.standort_id,
    menge_delta: Math.abs(Number(orig.menge_delta)),
    quelle: "korrektur",
    referenz_id: orig.id,
    notiz: `Storno: ${art} vom ${datum}${orig.notiz ? ` (${orig.notiz})` : ""}`,
    gebucht_von: gebuchtVon,
  });
  if (e3) throw e3;
}

export interface NegativerBestand {
  ean: string;
  standort_id: string;
  artikel_name: string | null;
  brand_name: string | null;
  bestand: number;
}

/**
 * Artikel mit negativem Bestand, ueber alle Laeden.
 *
 * Ein Minus ist physikalisch unmoeglich: verkauft wurde, was nie als Zugang
 * gebucht wurde. Es heisst nicht "wenig Ware", sondern "der Wareneingang
 * fehlt" -- und solange er fehlt, ist jede Reichweite, jeder Mindestbestand
 * und jede Abverkaufsquote dieses Artikels falsch.
 *
 * Bewusst ohne Standort-Filter: die Bestandsseite zeigt immer genau einen
 * Laden, und der laufende ist seit Beeskow nicht mehr der, in dem das Minus
 * steht. Gefiltert waere die Warnung unsichtbar, genau solange sie gilt.
 */
export async function ladeNegativeBestaende(): Promise<NegativerBestand[]> {
  const { data, error } = await getSupabaseAdmin()
    .from("bestand_aktuell")
    .select("ean, standort_id, menge")
    .lt("menge", 0)
    .order("menge", { ascending: true });
  if (error) throw error;
  const zeilen = (data ?? []) as { ean: string; standort_id: string; menge: number }[];
  if (zeilen.length === 0) return [];

  // Namen getrennt holen: bestand_aktuell ist eine View ohne Fremdschluessel,
  // PostgREST kann darueber nicht joinen.
  const { data: stamm } = await getSupabaseAdmin()
    .from("kasse_artikelstamm")
    .select("ean, standort_id, artikel_name, brand_name")
    .in("ean", zeilen.map((z) => z.ean));
  const namen = new Map(
    ((stamm ?? []) as { ean: string; standort_id: string; artikel_name: string | null; brand_name: string | null }[]).map(
      (a) => [`${a.standort_id}|${a.ean}`, a],
    ),
  );

  return zeilen.map((z) => {
    const a = namen.get(`${z.standort_id}|${z.ean}`);
    return {
      ean: z.ean,
      standort_id: z.standort_id,
      artikel_name: a?.artikel_name ?? null,
      brand_name: a?.brand_name ?? null,
      bestand: z.menge,
    };
  });
}
