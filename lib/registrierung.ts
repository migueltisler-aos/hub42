// Selbst-Registrierung im Marken-Portal (Nutzer, 12.12.2026: jeder darf sich registrieren).
//
// 1. Unbekannte Adresse auf /marke/login → Mail mit Registrierungslink an genau diese Adresse.
// 2. Wer ihn aus dem eigenen Postfach öffnet, nennt auf /marke/registrieren/<token> seine Marke.
// 3. Dann legen wir Zugang, Marke im CRM (Stufe Interesse, StartUp, Ralf) und Alexa-Konditionen an,
//    melden die Person an und schicken dem Team eine Nachricht.
// Eine bestehende Marke wird nur übernommen, wenn ihre hinterlegte Mailadresse genau diese ist;
// über den Namen allein beansprucht niemand eine fremde Marke.
import "server-only";

import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { sendMail } from "@/lib/mail";
import { teamBenachrichtigen } from "@/lib/marke-benachrichtigung";
import { anmelden, datumDe, GUELTIG_TAGE, neuerToken, tokenHash } from "@/lib/zugangslink";

/** Höchstens so viele Registrierungsmails je Adresse in 24 Stunden und insgesamt je Stunde. */
const JE_ADRESSE_TAG = 3;
const GESAMT_STUNDE = 30;

export async function registrierungAnfordern(email: string, basisUrl: string): Promise<void> {
  const db = getSupabaseAdmin();
  const tag = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const stunde = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const [{ count: jeAdresse }, { count: gesamt }] = await Promise.all([
    db.from("brand_registrierungen").select("id", { count: "exact", head: true }).eq("email", email).gt("erstellt_am", tag),
    db.from("brand_registrierungen").select("id", { count: "exact", head: true }).gt("erstellt_am", stunde),
  ]);
  if ((jeAdresse ?? 0) >= JE_ADRESSE_TAG || (gesamt ?? 0) >= GESAMT_STUNDE) return;

  const token = neuerToken();
  const gueltigBis = new Date(Date.now() + GUELTIG_TAGE * 24 * 60 * 60 * 1000);
  const { error } = await db
    .from("brand_registrierungen")
    .insert({ token_hash: tokenHash(token), email, gueltig_bis: gueltigBis.toISOString() });
  if (error) throw error;
  const basis = basisUrl.replace(/\/$/, "");
  await sendMail({
    to: email,
    fromName: process.env.MARKEN_MAIL_VON ?? "ralf",
    absender: "Ralf Schmidt, Testkaufhaus",
    subject: "Dein Zugang zum Marken-Portal des Testkaufhaus",
    text: [
      "Hallo,",
      "",
      "für diese Adresse gibt es noch keinen Zugang zum Marken-Portal. Hier legst du ihn an, das dauert eine Minute:",
      "",
      `${basis}/marke/registrieren/${token}`,
      "",
      `Der Link gilt bis ${datumDe(gueltigBis)}. Hast du nichts angefordert, ignorier diese Mail einfach.`,
      "",
      "Ralf",
    ].join("\n"),
  });
}

export async function registrierungPruefen(token: string): Promise<{ id: string; email: string } | null> {
  const { data } = await getSupabaseAdmin()
    .from("brand_registrierungen")
    .select("id, email, gueltig_bis, eingeloest_am")
    .eq("token_hash", tokenHash(token))
    .maybeSingle();
  if (!data || data.eingeloest_am || new Date(data.gueltig_bis) < new Date()) return null;
  return { id: data.id, email: data.email };
}

async function nutzerId(email: string): Promise<string> {
  const db = getSupabaseAdmin();
  const angelegt = await db.auth.admin.createUser({ email, email_confirm: true });
  if (angelegt.data.user) return angelegt.data.user.id;
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw error;
    const u = data.users.find((x) => x.email?.toLowerCase() === email);
    if (u) return u.id;
    if (data.users.length < 200) break;
  }
  throw angelegt.error ?? new Error("Nutzer konnte nicht angelegt werden.");
}

export type Abschluss = { ok: true } | { ok: false; meldung: string };

export async function registrierungAbschliessen(
  token: string,
  eingabe: { marke: string; name: string; website: string | null }
): Promise<Abschluss> {
  const r = await registrierungPruefen(token);
  if (!r) return { ok: false, meldung: "Der Link ist abgelaufen oder wurde schon benutzt. Fordere auf der Anmeldeseite einen neuen an." };
  const db = getSupabaseAdmin();
  const email = r.email.toLowerCase();

  // Zuerst einlösen, damit derselbe Link nicht zweimal eine Marke anlegt.
  const { data: gesperrt } = await db
    .from("brand_registrierungen")
    .update({ eingeloest_am: new Date().toISOString() })
    .eq("id", r.id)
    .is("eingeloest_am", null)
    .select("id");
  if (!gesperrt?.length) return { ok: false, meldung: "Der Link wurde gerade schon benutzt." };

  const userId = await nutzerId(email);

  // Bestehende Marke nur über die bestätigte Mailadresse übernehmen.
  const { data: treffer } = await db.from("pipeline_brands").select("id, name").ilike("email", email).limit(2);
  let brandId: string;
  let neu = false;
  if (treffer && treffer.length === 1) {
    brandId = treffer[0].id;
  } else {
    const heute = new Date().toISOString().slice(0, 10);
    const { data: b, error } = await db
      .from("pipeline_brands")
      .insert({
        name: eingabe.marke,
        website: eingabe.website,
        email,
        ansprechpartner: eingabe.name,
        segment: "Startup",
        stufe: "Interesse",
        status: "Neu",
        kanal: "Marken-Portal",
        gefunden_via: "Selbst registriert im Marken-Portal",
        zugewiesen: "Ralf",
        created_by: "Marken-Portal",
        datum_erstkontakt: heute,
        datum_letzte_aktion: heute,
      })
      .select("id")
      .single();
    if (error || !b) throw error ?? new Error("Marke konnte nicht angelegt werden.");
    brandId = b.id;
    neu = true;
  }

  const { error: nFehler } = await db
    .from("brand_nutzer")
    .upsert({ user_id: userId, brand_id: brandId, email, eingeladen_von: "Selbst registriert" }, { onConflict: "user_id,brand_id" });
  if (nFehler) throw nFehler;
  const { data: k } = await db.from("brand_konditionen").select("brand_id").eq("brand_id", brandId).maybeSingle();
  if (!k) {
    const { error: kFehler } = await db
      .from("brand_konditionen")
      .insert({ brand_id: brandId, vereinbarung: "alexa", provision_pct: 7, provision_basis: "brutto" });
    if (kFehler) throw kFehler;
  }
  await db.from("brand_registrierungen").update({ brand_id: brandId }).eq("id", r.id);

  await teamBenachrichtigen(
    neu
      ? `Neue Registrierung im Marken-Portal: ${eingabe.marke} (${eingabe.name}, ${email}). Im CRM als Interesse bei Ralf.`
      : `Registrierung im Marken-Portal für eine bestehende Marke: ${treffer![0].name} (${eingabe.name}, ${email}).`
  );

  if (!(await anmelden(email, brandId))) {
    return { ok: false, meldung: "Dein Zugang steht, nur die Anmeldung hat nicht geklappt. Fordere auf der Anmeldeseite einen Link an." };
  }
  return { ok: true };
}
