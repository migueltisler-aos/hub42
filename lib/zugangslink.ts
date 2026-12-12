// Zugangslinks ins Marken-Portal: 14 Tage gültig, mehrfach nutzbar, jederzeit neu zu erzeugen.
//
// Warum nicht der Login-Link von Supabase: der gilt höchstens 24 Stunden und nur einmal, und
// Mail-Scanner, die Links vorab öffnen, verbrauchen ihn. Ein Angebot liegt aber oft Tage im Postfach.
// Hier liegt der Token nur als SHA-256 in brand_zugangslinks. Beim Klick erzeugt der Server einen
// frischen Supabase-Link und löst ihn sofort selbst ein; der Browser bekommt nur die Session.
import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { getSupabaseMarke } from "@/lib/supabase-marke";
import { BRAND_COOKIE } from "@/lib/marke";
import { sendMail } from "@/lib/mail";

export const GUELTIG_TAGE = 14;

const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export const tokenHash = (token: string) => hash(token);
export const neuerToken = () => randomBytes(32).toString("base64url");

export function datumDe(d: Date | string): string {
  return new Date(d).toLocaleDateString("de-DE", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Europe/Berlin" });
}

/** Neuer Link für eine Person einer Marke. Ältere, noch gültige Links derselben Person und Marke werden widerrufen. */
export async function zugangslinkErzeugen(opts: {
  brandId: string;
  userId: string;
  email: string;
  basisUrl: string;
  von: string;
  ziel?: string;
}): Promise<{ url: string; gueltigBis: Date }> {
  const db = getSupabaseAdmin();
  const jetzt = new Date().toISOString();
  const { error: wFehler } = await db
    .from("brand_zugangslinks")
    .update({ widerrufen_am: jetzt })
    .eq("brand_id", opts.brandId)
    .eq("user_id", opts.userId)
    .is("widerrufen_am", null);
  if (wFehler) throw wFehler;

  const token = randomBytes(32).toString("base64url");
  const gueltigBis = new Date(Date.now() + GUELTIG_TAGE * 24 * 60 * 60 * 1000);
  const ziel = opts.ziel?.startsWith("/marke") ? opts.ziel : "/marke/start";
  const { error } = await db.from("brand_zugangslinks").insert({
    token_hash: hash(token),
    brand_id: opts.brandId,
    user_id: opts.userId,
    email: opts.email.toLowerCase(),
    ziel,
    erstellt_von: opts.von,
    gueltig_bis: gueltigBis.toISOString(),
  });
  if (error) throw error;
  return { url: `${opts.basisUrl.replace(/\/$/, "")}/marke/zugang/${token}`, gueltigBis };
}

/** Zugang einer Adresse suchen; bei mehreren Marken die zuletzt eingeladene. */
export async function zugangZuEmail(email: string): Promise<{ brandId: string; userId: string; email: string } | null> {
  const { data, error } = await getSupabaseAdmin()
    .from("brand_nutzer")
    .select("brand_id, user_id, email, created_at")
    .eq("email", email.trim().toLowerCase())
    .order("created_at", { ascending: false })
    .limit(1);
  if (error) throw error;
  const z = data?.[0];
  return z ? { brandId: z.brand_id, userId: z.user_id, email: z.email } : null;
}

/** Session für eine Adresse herstellen (Cookies) und die Marke wählen. Nur serverseitig nach geprüftem Token aufrufen. */
export async function anmelden(email: string, brandId: string): Promise<boolean> {
  const db = getSupabaseAdmin();
  const { data: link, error: lFehler } = await db.auth.admin.generateLink({ type: "magiclink", email });
  if (lFehler || !link?.properties?.hashed_token) return false;
  const sb = await getSupabaseMarke();
  const { error: vFehler } = await sb.auth.verifyOtp({ token_hash: link.properties.hashed_token, type: "email" });
  if (vFehler) return false;
  (await cookies()).set(BRAND_COOKIE, brandId, { path: "/marke", httpOnly: true, sameSite: "lax", maxAge: 60 * 60 * 24 * 365 });
  return true;
}

export type Einloesung = { ok: true; ziel: string } | { ok: false; grund: "unbekannt" | "abgelaufen" | "fehler" };

/** Link einlösen: prüft Token und Frist, meldet die Person an (Session-Cookies) und wählt die Marke. */
export async function zugangslinkEinloesen(token: string): Promise<Einloesung> {
  const db = getSupabaseAdmin();
  const { data: z } = await db
    .from("brand_zugangslinks")
    .select("id, brand_id, user_id, email, ziel, gueltig_bis, widerrufen_am, benutzt_anzahl")
    .eq("token_hash", hash(token))
    .maybeSingle();
  if (!z) return { ok: false, grund: "unbekannt" };
  if (z.widerrufen_am || new Date(z.gueltig_bis) < new Date()) return { ok: false, grund: "abgelaufen" };

  // Zugang noch da? Ein entzogener Zugang macht auch den Link wertlos.
  const { data: nutzer } = await db
    .from("brand_nutzer")
    .select("user_id")
    .eq("brand_id", z.brand_id)
    .eq("user_id", z.user_id)
    .maybeSingle();
  if (!nutzer) return { ok: false, grund: "abgelaufen" };

  if (!(await anmelden(z.email, z.brand_id))) return { ok: false, grund: "fehler" };
  const jetzt = new Date().toISOString();
  await db
    .from("brand_zugangslinks")
    .update({ zuletzt_benutzt_am: jetzt, benutzt_anzahl: (z.benutzt_anzahl ?? 0) + 1 })
    .eq("id", z.id);
  await db.from("brand_nutzer").update({ letzter_login: jetzt }).eq("user_id", z.user_id);
  return { ok: true, ziel: z.ziel };
}

/** Link per Mail schicken, im Namen von Ralf (Postfach über MARKEN_MAIL_VON, Standard „ralf“). */
export async function zugangslinkSenden(opts: { an: string; url: string; gueltigBis: Date; basisUrl: string }) {
  await sendMail({
    to: opts.an,
    fromName: process.env.MARKEN_MAIL_VON ?? "ralf",
    absender: "Ralf Schmidt, Testkaufhaus",
    subject: "Dein Zugang zum Marken-Portal des Testkaufhaus",
    text: [
      "Hallo,",
      "",
      "hier ist dein Link ins Marken-Portal. Ein Passwort brauchst du nicht.",
      "",
      opts.url,
      "",
      `Der Link gilt bis ${datumDe(opts.gueltigBis)}. Danach forderst du unter ${opts.basisUrl.replace(/\/$/, "")}/marke/login einfach einen neuen an.`,
      "",
      "Ralf",
    ].join("\n"),
  });
}
