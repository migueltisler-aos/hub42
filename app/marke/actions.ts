"use server";

import { SPIELREGELN_VERSION, VERKAUFSTEAM_FRAGEN } from "@/lib/spielregeln";
import { cookies, headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getSupabaseMarke } from "@/lib/supabase-marke";
import { BRAND_COOKIE, ladeKonditionen, requireMarkeFrisch, vereinbarungFuer } from "@/lib/marke";
import { ALEXA_LIEFERUNG, ALEXA_VERSION, rechnungsBetrag, stufe as stufeVon } from "@/lib/vereinbarung-alexa";
import {
  eanGueltig,
  GUTSCHRIFT_ZUSTIMMUNG_VERSION,
  ibanGueltig,
  ustIdPlausibel,
} from "@/lib/abrechnung-model";
import { teamBenachrichtigen } from "@/lib/marke-benachrichtigung";
import { artikelFreigeben } from "@/lib/marken-admin";
import { zugangslinkErzeugen, zugangslinkSenden, zugangZuEmail } from "@/lib/zugangslink";
import { registrierungAbschliessen, registrierungAnfordern } from "@/lib/registrierung";
import { redirect } from "next/navigation";

export interface FormStatus {
  ok: boolean;
  meldung: string;
  felder?: Record<string, string>;
  /** Eingaben zurück an das Formular, damit sie nach einem Fehler stehen bleiben. */
  werte?: Record<string, string | boolean>;
  stamp: number;
}

const s = (fd: FormData, k: string) => {
  const v = fd.get(k);
  return typeof v === "string" && v.trim() ? v.trim() : null;
};

// ── Login ───────────────────────────────────────────────────────────────────

async function herkunft() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

export async function loginAnfordern(_prev: FormStatus | null, fd: FormData): Promise<FormStatus> {
  const email = s(fd, "email")?.toLowerCase();
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
    return { ok: false, meldung: "Bitte eine gültige E-Mail-Adresse eingeben.", stamp: Date.now() };
  }
  // Eigener Zugangslink, 14 Tage gültig, aus Ralfs Postfach (lib/zugangslink.ts). Nur eingeladene
  // Adressen bekommen einen. Geht der Versand schief, bleibt der Login-Link von Supabase als Rückfall.
  const zugang = await zugangZuEmail(email).catch(() => null);
  if (zugang) {
    const basisUrl = await herkunft();
    try {
      const { url, gueltigBis } = await zugangslinkErzeugen({ ...zugang, basisUrl, von: "Login-Seite" });
      await zugangslinkSenden({ an: email, url, gueltigBis, basisUrl });
    } catch (e) {
      console.error("zugangslink:", e);
      const sb = await getSupabaseMarke();
      await sb.auth.signInWithOtp({ email, options: { shouldCreateUser: false, emailRedirectTo: `${basisUrl}/marke/auth/confirm` } });
    }
  } else {
    // Unbekannte Adresse: Registrierungslink an genau diese Adresse (lib/registrierung.ts).
    await registrierungAnfordern(email, await herkunft()).catch((e) => console.error("registrierung:", e));
  }
  // Immer dieselbe Antwort, damit niemand ausprobieren kann, welche Adressen es gibt.
  return {
    ok: true,
    meldung: "In wenigen Minuten kommt ein Link von Ralf. Er gilt 14 Tage. Ist deine Adresse neu bei uns, legst du darüber deinen Zugang an. Bitte auch im Spam-Ordner nachsehen.",
    stamp: Date.now(),
  };
}

export async function registrieren(_prev: FormStatus | null, fd: FormData): Promise<FormStatus> {
  const marke = s(fd, "marke");
  const name = s(fd, "name");
  const roh = s(fd, "website");
  const website = roh && /^https?:\/\/\S+\.\S+/.test(roh) ? roh : null;
  if (!marke || !name) return { ok: false, meldung: "Bitte Marke und Namen angeben.", stamp: Date.now() };
  const r = await registrierungAbschliessen(s(fd, "token") ?? "", { marke: marke.slice(0, 120), name: name.slice(0, 120), website });
  if (!r.ok) return { ok: false, meldung: r.meldung, stamp: Date.now() };
  redirect("/marke/start");
}

export async function markeWaehlen(fd: FormData) {
  const m = await requireMarkeFrisch();
  const id = s(fd, "brand_id");
  if (id && m.alle.some((a) => a.brandId === id)) {
    (await cookies()).set(BRAND_COOKIE, id, { path: "/marke", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  }
  revalidatePath("/marke", "layout");
}

// ── Stammdaten ──────────────────────────────────────────────────────────────

export async function stammdatenSpeichern(_prev: FormStatus | null, fd: FormData): Promise<FormStatus> {
  const m = await requireMarkeFrisch();
  const einreichen = fd.get("aktion") === "einreichen";
  const alt = await ladeKonditionen(m.brandId);
  // Alexa-Marken stimmen der Partnervereinbarung unter /marke/spielregeln zu, nicht hier.
  const alexa = vereinbarungFuer(alt) === "alexa";
  const felder: Record<string, string> = {};

  const iban = s(fd, "iban")?.replace(/\s+/g, "").toUpperCase() ?? null;
  const ust = s(fd, "ust_idnr")?.replace(/\s+/g, "").toUpperCase() ?? null;
  const zustimmung = fd.get("gutschrift_zustimmung") === "on";
  const regeln = fd.get("spielregeln_zustimmung") === "on";
  const tasting = s(fd, "vt_tasting");
  const verkaufsteam: Record<string, string | boolean | null> = {
    tasting: tasting === "ja" ? true : tasting === "nein" ? false : null,
    ...Object.fromEntries(VERKAUFSTEAM_FRAGEN.map((q) => [q.key, s(fd, `vt_${q.key}`)])),
  };

  if (iban && !ibanGueltig(iban)) felder.iban = "Die IBAN stimmt nicht, bitte die Prüfziffer kontrollieren.";
  if (ust && !ustIdPlausibel(ust)) felder.ust_idnr = "Eine deutsche USt-IdNr. hat die Form DE123456789.";

  const daten = {
    brand_id: m.brandId,
    firma: s(fd, "firma"),
    strasse: s(fd, "strasse"),
    plz: s(fd, "plz"),
    ort: s(fd, "ort"),
    land: s(fd, "land") ?? "DE",
    rechnungs_email: s(fd, "rechnungs_email"),
    ansprechpartner: s(fd, "ansprechpartner"),
    telefon: s(fd, "telefon"),
    logistik_kontakt: s(fd, "logistik_kontakt"),
    nachschub_email: s(fd, "nachschub_email"),
    ust_idnr: ust,
    steuernummer: s(fd, "steuernummer"),
    iban,
    bic: s(fd, "bic")?.toUpperCase() ?? null,
    kontoinhaber: s(fd, "kontoinhaber"),
    gutschrift_zustimmung_am: zustimmung ? alt?.gutschrift_zustimmung_am ?? new Date().toISOString() : null,
    gutschrift_zustimmung_version: zustimmung ? alt?.gutschrift_zustimmung_version ?? GUTSCHRIFT_ZUSTIMMUNG_VERSION : null,
    // Neue Fassung der Spielregeln = neue Zustimmung, sonst bleibt das erste Datum
    spielregeln_angenommen_am: alexa
      ? alt?.spielregeln_angenommen_am ?? null
      : regeln
        ? alt?.spielregeln_version === SPIELREGELN_VERSION ? alt.spielregeln_angenommen_am ?? new Date().toISOString() : new Date().toISOString()
        : null,
    spielregeln_version: alexa ? alt?.spielregeln_version ?? null : regeln ? SPIELREGELN_VERSION : null,
    // Alexa: Verkaufsteam ist ein eigener Schritt (/marke/verkaufsteam), das Stammdaten-Formular hat die Felder nicht
    verkaufsteam: alexa ? alt?.verkaufsteam ?? null : verkaufsteam,
    updated_at: new Date().toISOString(),
  };

  if (einreichen || alt?.status === "freigegeben") {
    const pflicht: [keyof typeof daten, string][] = [
      ["firma", "Firma fehlt."],
      ["strasse", "Straße fehlt."],
      ["plz", "PLZ fehlt."],
      ["ort", "Ort fehlt."],
      ["rechnungs_email", "E-Mail für Abrechnungen fehlt."],
      ["iban", "IBAN fehlt."],
      ["kontoinhaber", "Kontoinhaber fehlt."],
    ];
    for (const [k, t] of pflicht) if (!daten[k] && !felder[k]) felder[k] = t;
    if (!ust && !daten.steuernummer) felder.steuernummer = "USt-IdNr. oder Steuernummer angeben, eins von beiden ist Pflicht.";
    // Alexa (Regel 8): du wählst Gutschrift von uns oder Rechnung von dir, beides ist gültig
    if (!zustimmung && !alexa) felder.gutschrift_zustimmung = "Ohne Zustimmung können wir keine Gutschrift ausstellen.";
    if (alexa && !zustimmung && fd.get("gutschrift_zustimmung") !== "rechnung") {
      felder.gutschrift_zustimmung = "Bitte wählen: Gutschrift von uns oder Rechnung von dir.";
    }
    if (!regeln && !alexa) felder.spielregeln_zustimmung = "Bitte die Spielregeln lesen und annehmen.";
    // Artikel kommen nach den Stammdaten (eigener Schritt), deshalb hier keine Pflicht mehr.
  }

  if (Object.keys(felder).length) {
    const werte: Record<string, string | boolean> = {
      gutschrift_zustimmung: zustimmung,
      spielregeln_zustimmung: regeln,
      // Alexa: Auswahl Gutschrift („on“) oder Rechnung („rechnung“) bleibt nach einem Fehler stehen
      abrechnung: fd.get("gutschrift_zustimmung") === "rechnung" ? "rechnung" : zustimmung ? "gutschrift" : "",
    };
    for (const [k, v] of fd.entries()) if (typeof v === "string" && !(k in werte) && !k.startsWith("$")) werte[k] = v;
    return { ok: false, meldung: "Bitte die markierten Felder prüfen.", felder, werte, stamp: Date.now() };
  }

  // Ohne Freigabe: Einreichen macht die Stammdaten sofort gültig. Danach ist jedes Speichern ein Einreichen.
  const status = einreichen || alt?.status === "freigegeben" || alt?.status === "eingereicht" ? "freigegeben" : "entwurf";
  // Einzige Kontrolle: eine nachträglich geänderte IBAN (Schutz vor gekapertem Login)
  const ibanNeu = Boolean(alt?.iban && iban && alt.iban !== iban && alt.status !== "entwurf");
  const jetzt = new Date().toISOString();
  const { error } = await getSupabaseAdmin()
    .from("brand_konditionen")
    .upsert(
      {
        ...daten,
        status,
        eingereicht_am: status === "freigegeben" ? alt?.eingereicht_am ?? jetzt : null,
        ...(status === "freigegeben" && alt?.status !== "freigegeben" ? { freigegeben_von: "Marke", freigegeben_am: jetzt } : {}),
        ...(ibanNeu ? { iban_geaendert_am: jetzt } : {}),
        // Unser Prüfhinweis hat sich mit dem Speichern erledigt
        ...(status === "freigegeben" ? { pruef_notiz: null } : {}),
      },
      { onConflict: "brand_id" }
    );
  if (error) return { ok: false, meldung: `Nicht gespeichert: ${error.message}`, stamp: Date.now() };

  if (ibanNeu) {
    await teamBenachrichtigen(`Marken-Portal: ${m.brandName} hat die IBAN geändert. Vor der nächsten Auszahlung bitte prüfen.`);
  } else if (status === "freigegeben" && alt?.status !== "freigegeben") {
    await teamBenachrichtigen(`Marken-Portal: ${m.brandName} hat die Stammdaten eingetragen.`);
  }
  revalidatePath("/marke", "layout");
  return {
    ok: true,
    meldung: status === "freigegeben" ? "Gespeichert." : "Zwischengespeichert.",
    stamp: Date.now(),
  };
}

// ── Fürs Verkaufsteam (Alexa, Onboarding Schritt 5) ─────────────────────────

export async function verkaufsteamSpeichern(_prev: FormStatus | null, fd: FormData): Promise<FormStatus> {
  const m = await requireMarkeFrisch();
  const tasting = s(fd, "vt_tasting");
  const verkaufsteam: Record<string, string | boolean | null> = {
    tasting: tasting === "ja" ? true : tasting === "nein" ? false : null,
    ...Object.fromEntries(VERKAUFSTEAM_FRAGEN.map((q) => [q.key, s(fd, `vt_${q.key}`)])),
  };
  // Nur die eine Spalte, alles andere in brand_konditionen bleibt unberührt
  const { error } = await getSupabaseAdmin()
    .from("brand_konditionen")
    .upsert({ brand_id: m.brandId, verkaufsteam, updated_at: new Date().toISOString() }, { onConflict: "brand_id" });
  if (error) return { ok: false, meldung: `Nicht gespeichert: ${error.message}`, stamp: Date.now() };
  revalidatePath("/marke", "layout");
  return { ok: true, meldung: "Gespeichert. Danke, damit kann unser Team arbeiten.", stamp: Date.now() };
}

// ── Artikel ─────────────────────────────────────────────────────────────────

export async function artikelHinzufuegen(_prev: FormStatus | null, fd: FormData): Promise<FormStatus> {
  const m = await requireMarkeFrisch();
  const felder: Record<string, string> = {};
  // Artikel im Regal: Schlüssel bleibt fest (EAN oder TK-Nummer), die Änderung geht als Antrag in die Prüfung
  const regalEan = s(fd, "regal_ean");
  const antragId = s(fd, "antrag_id");
  const ean = regalEan ?? s(fd, "ean")?.replace(/\s+/g, "") ?? "";
  const name = s(fd, "artikel_name");
  // "5,99 €", "5.99", " 5,99" – Währung und Leerzeichen weg, Komma als Dezimalzeichen
  const vk = Number(String(fd.get("vk_brutto") ?? "").replace(/[€\s]/g, "").replace(",", "."));
  const satz = Number(fd.get("mwst_satz"));

  if (ean && !regalEan && !eanGueltig(ean)) felder.ean = "Die EAN stimmt nicht: 8 oder 13 Ziffern, die letzte ist eine Prüfziffer. Bitte vom Barcode abschreiben.";
  if (!name) felder.artikel_name = "Name fehlt.";
  if (!(vk > 0) || vk > 10000) felder.vk_brutto = "Verkaufspreis in Euro, z. B. 5,99.";
  if (![0, 7, 19].includes(satz)) felder.mwst_satz = "MwSt-Satz wählen.";
  const bild = fd.get("bild");
  const hatBild = bild instanceof File && bild.size > 0;
  if (hatBild && (!bild.type.startsWith("image/") || bild.size > 4 * 1024 * 1024)) {
    felder.bild = "Bitte ein Bild (JPG, PNG, WebP) bis 4 MB.";
  }
  if (Object.keys(felder).length) return { ok: false, meldung: "Artikel nicht gespeichert.", felder, stamp: Date.now() };

  let bild_pfad: string | null = null;
  if (hatBild) {
    const endung = (bild.type.split("/")[1] ?? "jpg").replace("jpeg", "jpg");
    bild_pfad = `produktbilder/${m.brandId}/${Date.now()}.${endung}`;
    const up = await getSupabaseAdmin().storage.from("marken").upload(bild_pfad, bild, { contentType: bild.type });
    if (up.error) return { ok: false, meldung: `Bild nicht gespeichert: ${up.error.message}`, stamp: Date.now() };
  }

  const zeile = {
    brand_id: m.brandId,
    // Ohne EAN: NULL, die Freigabe vergibt dann eine interne Nummer
    ean: ean || null,
    ...(bild_pfad ? { bild_pfad } : {}),
    artikel_name: name,
    vk_brutto: Math.round(vk * 100) / 100,
    mwst_satz: satz,
    inhalt: s(fd, "inhalt"),
    status: "eingereicht",
    entschieden_am: null,
  };
  // Bestehender Antrag (Vorschlag, eingereicht, abgelehnt): genau diese Zeile ändern, nur eigene, nie freigegebene
  const db = getSupabaseAdmin();
  const { data: gespeichert, error } = antragId
    ? await db.from("brand_artikel_antrag").update(zeile).eq("id", antragId).eq("brand_id", m.brandId).neq("status", "freigegeben").select("id").single()
    : await db.from("brand_artikel_antrag").upsert({ ...zeile, ...(regalEan ? { quelle: "aenderung" } : {}) }, { onConflict: "brand_id,ean" }).select("id").single();
  if (error || !gespeichert) return { ok: false, meldung: `Nicht gespeichert: ${error?.message ?? "Artikel nicht gefunden"}`, stamp: Date.now() };

  // Ohne Freigabe: direkt in den Kassenstamm. Was in SumUp zu tun ist, landet auf der Team-Liste.
  const k = await ladeKonditionen(m.brandId);
  try {
    const { hinweis } = await artikelFreigeben({ antragId: gespeichert.id, brandId: m.brandId, kassenName: name!, regalLage: k?.regal_lage ?? null });
    if (hinweis) await teamBenachrichtigen(`SumUp: ${m.brandName} – ${hinweis}`);
  } catch (e) {
    return { ok: false, meldung: `Gespeichert, aber nicht in die Kasse übernommen: ${e instanceof Error ? e.message : e}`, stamp: Date.now() };
  }
  revalidatePath("/marke/artikel");
  return { ok: true, meldung: `${name} gespeichert, gilt ab sofort.`, stamp: Date.now() };
}

export async function artikelEntfernen(fd: FormData) {
  const m = await requireMarkeFrisch();
  const id = s(fd, "id");
  if (!id) return;
  // Nur eigene, noch nicht freigegebene Anträge
  await getSupabaseAdmin()
    .from("brand_artikel_antrag")
    .delete()
    .eq("id", id)
    .eq("brand_id", m.brandId)
    .neq("status", "freigegeben");
  revalidatePath("/marke/artikel");
}

// ── Partnervereinbarung Alexa: Stufe wählen und zustimmen ───────────────────

export async function vereinbarungAnnehmen(_prev: FormStatus | null, fd: FormData): Promise<FormStatus> {
  const m = await requireMarkeFrisch();
  const alt = await ladeKonditionen(m.brandId);
  if (vereinbarungFuer(alt) !== "alexa") {
    return { ok: false, meldung: "Für deine Marke gilt eine andere Vereinbarung.", stamp: Date.now() };
  }
  const gewaehlt = stufeVon(s(fd, "stufe"));
  const felder: Record<string, string> = {};
  if (!gewaehlt || !gewaehlt.waehlbar) felder.stufe = "Bitte Stufe 01 oder Stufe 02 wählen.";
  if (fd.get("zustimmung") !== "on") felder.zustimmung = "Bitte den Vertrag lesen und den Haken setzen.";
  // Wechsel nur nach oben (Spielregel 7), solange die Fassung dieselbe ist
  const bisher = alt?.vereinbarung_version === ALEXA_VERSION ? alt?.vereinbarung_stufe ?? null : null;
  if (gewaehlt && bisher && gewaehlt.id < bisher) felder.stufe = `Du hast Stufe ${bisher} angenommen. Wechseln geht nur in eine höhere Stufe.`;
  if (Object.keys(felder).length) {
    return { ok: false, meldung: "Noch nicht angenommen.", felder, werte: { stufe: s(fd, "stufe") ?? "" }, stamp: Date.now() };
  }
  if (gewaehlt!.id === bisher) {
    return { ok: true, meldung: `Stufe ${bisher} ist bereits zugesagt.`, stamp: Date.now() };
  }

  const jetzt = new Date().toISOString();
  const db = getSupabaseAdmin();
  // Erst der Nachweis, dann der Stand: ohne Nachweis keine Zusage
  const log = await db.from("brand_vereinbarung_zustimmungen").insert({
    brand_id: m.brandId,
    vereinbarung: "alexa",
    version: ALEXA_VERSION,
    stufe: gewaehlt!.id,
    user_id: m.userId,
    email: m.email,
    angenommen_am: jetzt,
  });
  if (log.error) return { ok: false, meldung: `Nicht gespeichert: ${log.error.message}`, stamp: Date.now() };
  const { error } = await db
    .from("brand_konditionen")
    .upsert(
      {
        brand_id: m.brandId,
        vereinbarung: "alexa",
        vereinbarung_stufe: gewaehlt!.id,
        vereinbarung_version: ALEXA_VERSION,
        vereinbarung_angenommen_am: jetzt,
        vereinbarung_angenommen_von: m.userId,
        vereinbarung_angenommen_email: m.email,
        laufzeit_monate: gewaehlt!.laufzeit_monate,
        updated_at: jetzt,
      },
      { onConflict: "brand_id" }
    );
  if (error) return { ok: false, meldung: `Nicht gespeichert: ${error.message}`, stamp: Date.now() };

  const betrag = rechnungsBetrag(gewaehlt!, stufeVon(bisher));
  await teamBenachrichtigen(
    `Marken-Portal: ${m.brandName} hat die Partnervereinbarung Alexa angenommen, Stufe ${gewaehlt!.id} ${gewaehlt!.name}${bisher ? ` (Wechsel von ${bisher})` : ""}. Rechnung über ${betrag.text} 14 Tage vor dem Regalstart stellen.`
  );
  revalidatePath("/marke", "layout");
  return {
    ok: true,
    meldung: `Zugesagt: Stufe ${gewaehlt!.id} ${gewaehlt!.name}. Die Rechnung über ${betrag.text} bekommst du 14 Tage vor dem Start, du überweist vorab.`,
    stamp: Date.now(),
  };
}

// ── Lieferung anmelden ──────────────────────────────────────────────────────

export async function lieferungAnmelden(_prev: FormStatus | null, fd: FormData): Promise<FormStatus> {
  const m = await requireMarkeFrisch();
  const felder: Record<string, string> = {};
  const tag = s(fd, "liefertag");
  const kartons = Number(s(fd, "kartons"));
  const heute = new Date().toLocaleString("sv-SE", { timeZone: "Europe/Berlin" }).slice(0, 10);
  if (!tag || !/^\d{4}-\d{2}-\d{2}$/.test(tag)) felder.liefertag = "Bitte ein Lieferdatum wählen.";
  else if (tag < heute) felder.liefertag = "Das Datum liegt in der Vergangenheit.";
  else if (ALEXA_LIEFERUNG.spaetestens && tag > ALEXA_LIEFERUNG.spaetestens)
    felder.liefertag = `Zu spät: spätester Liefertermin ist der ${ALEXA_LIEFERUNG.spaetestens.split("-").reverse().join(".")}.`;
  if (!Number.isInteger(kartons) || kartons < 1 || kartons > 500) felder.kartons = "Anzahl Kartons, eine ganze Zahl ab 1.";
  if (Object.keys(felder).length) {
    const werte: Record<string, string | boolean> = { kuehlware: fd.get("kuehlware") === "on" };
    for (const [k, v] of fd.entries()) if (typeof v === "string" && !(k in werte) && !k.startsWith("$")) werte[k] = v;
    return { ok: false, meldung: "Lieferung nicht angemeldet.", felder, werte, stamp: Date.now() };
  }
  const { error } = await getSupabaseAdmin().from("brand_lieferanmeldungen").insert({
    brand_id: m.brandId,
    liefertag: tag,
    kartons,
    kuehlware: fd.get("kuehlware") === "on",
    notiz: s(fd, "notiz"),
    user_id: m.userId,
    email: m.email,
  });
  if (error) return { ok: false, meldung: `Nicht gespeichert: ${error.message}`, stamp: Date.now() };
  await teamBenachrichtigen(`Marken-Portal: ${m.brandName} hat eine Lieferung angemeldet, ${tag}, ${kartons} Kartons.`);
  revalidatePath("/marke", "layout");
  return { ok: true, meldung: "Lieferung angemeldet.", stamp: Date.now() };
}
