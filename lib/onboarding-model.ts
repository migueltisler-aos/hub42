/* Onboarding-Checkliste der Linie StartUp im Alexa (Funnel v2, Abschnitt 6
 * „Portal, Startseite“). Rein rechnend, ohne Datenbank, damit testbar.
 * Reihenfolge seit 10.12.2026: zuerst die Zusage, danach die Datenarbeit. */

import { ALEXA_EROEFFNUNG, ALEXA_VERSION, stufe } from "./vereinbarung-alexa";

export interface OnboardingEingabe {
  konditionen: {
    firma: string | null;
    ansprechpartner: string | null;
    ust_idnr: string | null;
    steuernummer: string | null;
    kleinunternehmer: boolean;
    iban: string | null;
    kontoinhaber: string | null;
    verkaufsteam: Record<string, string | boolean | null> | null;
    vereinbarung_stufe?: string | null;
    vereinbarung_version?: string | null;
    vereinbarung_angenommen_am?: string | null;
  } | null;
  produkte: { ean: string | null; vk_brutto: number | null; hat_bild: boolean }[];
  lieferungen: { liefertag: string; kartons: number }[];
}

export interface OnboardingSchritt {
  nr: number;
  titel: string;
  text: string;
  href: string;
  seite: string;
  erledigt: boolean;
  /** Erst nach der Zusage dran: in der Checkliste ohne Link. */
  gesperrt: boolean;
  stand: string;
}

/** Mindestens so viele Antworten fürs Verkaufsteam („drei Sätze“). */
export const VERKAUFSTEAM_MIN = 3;

const deDatum = (tag: string) => `${tag.slice(8, 10)}.${tag.slice(5, 7)}.${tag.slice(0, 4)}`;

export function onboardingSchritte(e: OnboardingEingabe): OnboardingSchritt[] {
  const k = e.konditionen;

  const datenFehlt = [
    !k?.firma && "Firma",
    !k?.ansprechpartner && "Ansprechperson",
    !(k?.ust_idnr || k?.steuernummer || k?.kleinunternehmer) && "USt",
  ].filter(Boolean) as string[];

  const vtAntworten = Object.entries(k?.verkaufsteam ?? {}).filter(
    ([key, v]) => key !== "tasting" && typeof v === "string" && v.trim().length > 0
  ).length;
  const p = e.produkte;
  const ohneEan = p.filter((x) => !x.ean).length;
  const ohnePreis = p.filter((x) => !(Number(x.vk_brutto) > 0)).length;
  const ohneFoto = p.filter((x) => !x.hat_bild).length;
  const produkteLuecken = [
    ohneEan && `${ohneEan} ohne EAN`,
    ohnePreis && `${ohnePreis} ohne Verkaufspreis`,
    ohneFoto && `${ohneFoto} ohne Foto`,
  ].filter(Boolean) as string[];
  const produkteOk = p.length > 0 && produkteLuecken.length === 0;
  const vtOk = vtAntworten >= VERKAUFSTEAM_MIN;

  const angenommen = Boolean(k?.vereinbarung_angenommen_am) && k?.vereinbarung_version === ALEXA_VERSION;
  const s = stufe(k?.vereinbarung_stufe);
  const zusageStand = angenommen
    ? `Zugesagt${s ? `, Stufe ${s.id} ${s.name}` : ""}`
    : k?.vereinbarung_angenommen_am
      ? "Neue Fassung, bitte noch einmal zusagen"
      : "Offen";

  const bankOk = Boolean(k?.iban && k?.kontoinhaber);
  const letzte = e.lieferungen[0];

  // Zuerst die Zusage, danach die Datenarbeit: vor der Zusage ist kein späterer Schritt offen anklickbar.
  const nachZusage = (x: Omit<OnboardingSchritt, "gesperrt">): OnboardingSchritt => ({ ...x, gesperrt: !angenommen });

  return [
    {
      nr: 1,
      titel: "Zusagen.",
      text: "Stufe wählen, Vertrag annehmen, ein Klick.",
      href: "/marke/spielregeln#zusage",
      seite: "Vertrag",
      erledigt: angenommen,
      gesperrt: false,
      stand: zusageStand,
    },
    nachZusage({
      nr: 2,
      titel: "Deine Daten prüfen.",
      text: "Firma, Ansprechperson, USt.",
      href: "/marke/daten",
      seite: "Stammdaten",
      erledigt: datenFehlt.length === 0,
      stand: datenFehlt.length === 0 ? "Erledigt" : `Fehlt: ${datenFehlt.join(", ")}`,
    }),
    nachZusage({
      nr: 3,
      titel: "Produkte anlegen.",
      text: "EAN, Verkaufspreis, Foto.",
      href: "/marke/artikel",
      seite: "Artikel",
      erledigt: produkteOk,
      stand:
        p.length === 0
          ? "Noch kein Produkt"
          : `${p.length} ${p.length === 1 ? "Produkt" : "Produkte"}${produkteLuecken.length ? `, ${produkteLuecken.join(", ")}` : ", vollständig"}`,
    }),
    nachZusage({
      nr: 4,
      titel: "Bankverbindung eintragen.",
      text: "Hierhin gehen deine 93 %. Dazu: Gutschrift von uns oder Rechnung von dir.",
      href: "/marke/daten#bank",
      seite: "Stammdaten",
      erledigt: bankOk,
      stand: bankOk ? "Erledigt" : "Offen",
    }),
    nachZusage({
      nr: 5,
      titel: "Fürs Verkaufsteam.",
      text: "Wie wir verkosten und was wir über dein Produkt erzählen.",
      href: "/marke/verkaufsteam",
      seite: "Verkaufsteam",
      erledigt: vtOk,
      stand: vtOk ? `${vtAntworten} Antworten` : `${vtAntworten} von mindestens ${VERKAUFSTEAM_MIN} Antworten`,
    }),
    nachZusage({
      nr: 6,
      titel: "Lieferung anmelden.",
      text: "Datum und Anzahl Kartons, Kühlware einen Tag vorher.",
      href: "/marke/lieferung",
      seite: "Lieferung",
      erledigt: Boolean(letzte),
      stand: letzte ? `Angemeldet für ${deDatum(letzte.liefertag)}, ${letzte.kartons} ${letzte.kartons === 1 ? "Karton" : "Kartons"}` : "Offen",
    }),
  ];
}

/** Hat die Marke der aktuellen Fassung zugesagt? Steuert /marke/start. */
export function zusageAktuell(k: OnboardingEingabe["konditionen"]): boolean {
  return Boolean(k?.vereinbarung_angenommen_am) && k?.vereinbarung_version === ALEXA_VERSION;
}

/** Ganze Tage bis zur Eröffnung, Berliner Datum, nie negativ. */
export function tageBisEroeffnung(jetzt = new Date()): number {
  const heute = jetzt.toLocaleString("sv-SE", { timeZone: "Europe/Berlin" }).slice(0, 10);
  const ms = Date.parse(`${ALEXA_EROEFFNUNG}T00:00:00Z`) - Date.parse(`${heute}T00:00:00Z`);
  return Math.max(0, Math.round(ms / 864e5));
}
