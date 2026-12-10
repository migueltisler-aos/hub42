// Auswertungsmails StartUp aus den Daten einer Marke erzeugen, nur als Vorschau.
// KEIN VERSAND: hier wird kein Mailweg (lib/mail.ts) importiert und nichts geplant.
// Datenquellen wie das Portal: Verkäufe, Bestand, Feedback, Käufer, Abrechnung (lib/marke.ts).
import "server-only";

import { getSupabaseAdmin } from "./supabase-admin";
import {
  ladeArtikel,
  ladeBestand,
  ladeKonditionen,
  ladeVerkaeufe,
  N_FEEDBACK,
  N_KAEUFER,
  rechneMonat,
} from "./marke";
import { berlinMitternacht, monatsGrenzen } from "./abrechnung-model";
import {
  besterTag,
  isoKw,
  monatsmail01,
  monatsmail02,
  vornameAus,
  wochenmail,
  type MailVorschau,
} from "./auswertung-mail-model";
import { stufe as stufeVon, type StufeId } from "./vereinbarung-alexa";

const berlin = (iso: string) => new Date(iso).toLocaleString("sv-SE", { timeZone: "Europe/Berlin" });
const plusTage = (tag: string, n: number) => {
  const [j, m, d] = tag.split("-").map(Number);
  return new Date(Date.UTC(j, m - 1, d + n)).toISOString().slice(0, 10);
};

export function portalBasis(): string {
  return (process.env.MARKEN_PORTAL_URL ?? "http://localhost:3000").replace(/\/$/, "");
}

async function markenName(brandId: string): Promise<string> {
  const { data, error } = await getSupabaseAdmin().from("pipeline_brands").select("name").eq("id", brandId).single();
  if (error) throw error;
  return data.name as string;
}

/** Stufe aus der Zustimmung, sonst die übergebene, sonst 01 (ohne Bericht). */
async function stufeFuer(brandId: string, gewuenscht?: string | null): Promise<StufeId> {
  if (stufeVon(gewuenscht)) return gewuenscht as StufeId;
  const k = await ladeKonditionen(brandId);
  return (stufeVon(k?.vereinbarung_stufe)?.id ?? "01") as StufeId;
}

// ── Woche ───────────────────────────────────────────────────────────────────

/** montag = erster Tag der ausgewerteten Woche (YYYY-MM-DD), Berliner Zeit. */
export async function wochenVorschau(brandId: string, montag: string, stufeWunsch?: string | null): Promise<MailVorschau> {
  const db = getSupabaseAdmin();
  const von = berlinMitternacht(montag);
  const bis = berlinMitternacht(plusTage(montag, 7));
  const [name, k, artikel, woche, gesamt, bestand, stufe] = await Promise.all([
    markenName(brandId),
    ladeKonditionen(brandId),
    ladeArtikel(brandId),
    ladeVerkaeufe(brandId, von, bis),
    ladeVerkaeufe(brandId, "2000-01-01T00:00:00Z", bis),
    ladeBestand(brandId),
    stufeFuer(brandId, stufeWunsch),
  ]);

  const zeilen = woche.map((v) => {
    const s = berlin(v.zeitstempel);
    return { tag: s.slice(0, 10), stunde: Number(s.slice(11, 13)), menge: v.menge };
  });

  // Feedback nur ab Stufe 02 (Funnel v2, Abschnitt 7: „dazu Feedbacks und Tastings“)
  let feedback: { anzahl: number; zitat: string | null } | null = null;
  if (stufe !== "01") {
    const { data: produkte, error } = await db.from("feedback_products").select("id").eq("brand_id", brandId);
    if (error) throw error;
    const ids = (produkte ?? []).map((p) => p.id);
    if (ids.length) {
      const [{ data: inWoche, error: e1 }, { count: gesamtN, error: e2 }] = await Promise.all([
        db.from("feedback_ratings").select("id").in("product_id", ids).gte("scanned_at", von).lt("scanned_at", bis).limit(5000),
        db.from("feedback_ratings").select("id", { count: "exact", head: true }).in("product_id", ids),
      ]);
      if (e1) throw e1;
      if (e2) throw e2;
      const ratingIds = (inWoche ?? []).map((r) => r.id);
      let zitat: string | null = null;
      // Zitat nur, wenn das Portal das Feedback auch zeigt (ab N_FEEDBACK Bewertungen)
      if (ratingIds.length && (gesamtN ?? 0) >= N_FEEDBACK) {
        const { data: texte, error: e3 } = await db
          .from("feedback_answers")
          .select("value_text, created_at")
          .in("rating_id", ratingIds.slice(0, 300))
          .not("value_text", "is", null)
          .order("created_at", { ascending: false })
          .limit(20);
        if (e3) throw e3;
        zitat = (texte ?? []).map((t) => String(t.value_text).trim()).find((t) => t.length > 2 && t.length <= 200) ?? null;
      }
      feedback = { anzahl: ratingIds.length, zitat };
    } else {
      feedback = { anzahl: 0, zitat: null };
    }
  }

  const summeBestand = bestand.zeilen.length ? bestand.zeilen.reduce((a, z) => a + z.bestand, 0) : null;
  const niedrig = bestand.zeilen.some((z) => z.nachbestellung_empfohlen);
  const heute = berlin(new Date().toISOString()).slice(0, 10);

  return wochenmail({
    vorname: vornameAus(k?.ansprechpartner),
    marke: name,
    produkt: artikel.length === 1 ? artikel[0].artikel_name : name,
    kw: isoKw(montag),
    stueck: woche.reduce((a, v) => a + v.menge, 0),
    stueckGesamt: gesamt.reduce((a, v) => a + v.menge, 0),
    besterTag: besterTag(zeilen),
    feedback,
    bestand: summeBestand,
    // Spielregel 10: Nachschub innerhalb von 7 Tagen
    nachschubBis: niedrig ? plusTage(heute, 7) : null,
    portalLink: `${portalBasis()}/marke`,
  });
}

// ── Monat ───────────────────────────────────────────────────────────────────

const GESCHLECHT: Record<string, string> = { w: "Frauen", m: "Männer", d: "Divers", paar: "Paare" };

/** „Wer kauft“ aus den Kassenbeobachtungen des Monats, ab N_KAEUFER erfassten Käufen. */
async function segmentImMonat(brandId: string, von: string, bis: string): Promise<string | null> {
  const verkaeufe = await ladeVerkaeufe(brandId, von, bis);
  const txIds = [...new Set(verkaeufe.map((v) => v.sumup_transaktion_id).filter(Boolean))] as string[];
  const beob: { geschlecht: string | null; alter_gruppe: string | null }[] = [];
  for (let i = 0; i < txIds.length; i += 300) {
    const { data, error } = await getSupabaseAdmin()
      .from("kasse_beobachtungen")
      .select("geschlecht, alter_gruppe")
      .in("sumup_transaktion_id", txIds.slice(i, i + 300));
    if (error) throw error;
    beob.push(...(data ?? []));
  }
  if (beob.length < N_KAEUFER) return null;
  const haeufigster = (werte: (string | null)[]) => {
    const n = new Map<string, number>();
    for (const w of werte) if (w) n.set(w, (n.get(w) ?? 0) + 1);
    const top = [...n.entries()].sort((a, b) => b[1] - a[1])[0];
    return top ? { wert: top[0], anteil: top[1] / werte.filter(Boolean).length } : null;
  };
  const g = haeufigster(beob.map((b) => b.geschlecht));
  const a = haeufigster(beob.map((b) => b.alter_gruppe));
  const teile = [
    g && `${GESCHLECHT[g.wert] ?? g.wert} (${Math.round(g.anteil * 100)} %)`,
    a && `am häufigsten ${a.wert} Jahre (${Math.round(a.anteil * 100)} %)`,
  ].filter(Boolean);
  return teile.length ? `${teile.join(", ")}, aus ${beob.length} Käufen` : null;
}

/** Erlös des Monats: finale Abrechnung, sonst live gerechnet (vorläufig). */
async function erloesImMonat(brandId: string, zeitraum: string): Promise<{ ct: number; vorlaeufig: boolean }> {
  const { data, error } = await getSupabaseAdmin()
    .from("abrechnungen")
    .select("auszahlung_ct, status")
    .eq("brand_id", brandId)
    .eq("zeitraum", zeitraum)
    .in("status", ["final", "bezahlt"])
    .maybeSingle();
  if (error) throw error;
  if (data) return { ct: Number(data.auszahlung_ct), vorlaeufig: false };
  const { abrechnung } = await rechneMonat(brandId, zeitraum);
  return { ct: abrechnung.auszahlung_ct, vorlaeufig: true };
}

export interface BefundEingabe {
  hauptgrund?: string | null;
  preisbefund?: string | null;
  segment?: string | null;
}

/** zeitraum = YYYY-MM. Stufe 02/03 → Auswertung des BIFI, Stufe 01 → Abrechnung mit Brücke zur Mitte. */
export async function monatsVorschau(
  brandId: string,
  zeitraum: string,
  stufeWunsch?: string | null,
  befund: BefundEingabe = {}
): Promise<MailVorschau> {
  const { von, bis } = monatsGrenzen(zeitraum);
  const [name, k, artikel, stufe, erloes] = await Promise.all([
    markenName(brandId),
    ladeKonditionen(brandId),
    ladeArtikel(brandId),
    stufeFuer(brandId, stufeWunsch),
    erloesImMonat(brandId, zeitraum),
  ]);
  const vorname = vornameAus(k?.ansprechpartner);
  const basis = portalBasis();

  if (stufe === "01") {
    const verkaeufe = await ladeVerkaeufe(brandId, von, bis);
    return monatsmail01({
      vorname,
      monat: zeitraum,
      produkt: artikel.length === 1 ? artikel[0].artikel_name : name,
      stueck: verkaeufe.reduce((a, v) => a + v.menge, 0),
      erloesCt: erloes.ct,
      erloesVorlaeufig: erloes.vorlaeufig,
      portalLink: `${basis}/marke/abrechnungen`,
      wechselLink: `${basis}/marke/spielregeln#zusage`,
    });
  }
  return monatsmail02({
    vorname,
    monat: zeitraum,
    segment: befund.segment ?? (await segmentImMonat(brandId, von, bis)),
    hauptgrund: befund.hauptgrund ?? null,
    preisbefund: befund.preisbefund ?? null,
    erloesCt: erloes.ct,
    erloesVorlaeufig: erloes.vorlaeufig,
    portalLink: `${basis}/marke/kaeufer`,
  });
}
