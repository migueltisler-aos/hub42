// Leistungsmonate 1–12 eines Jahres: abgerechnet? bezahlt? – reine Logik, kein Datenzugriff.
// Eine Quelle für /admin/abrechnung/jahr (intern) und /marke/abrechnungen (Marke).
import { ABRECHNUNG_AB, abrechnungsGrenzen, aktuellePeriode, aktuellerZeitraum, berlinMitternacht, mieteImMonat } from "./abrechnung-model";

export type MonatsStand =
  | "leer" // kein Umsatz, keine Miete, oder Monat liegt in der Zukunft
  | "laeuft" // Leistungsmonat noch nicht zu Ende
  | "offen" // zu Ende, noch nicht abgerechnet
  | "abgerechnet" // Belege erstellt, Auszahlung steht aus
  | "bezahlt" // Auszahlung überwiesen
  | "verrechnet" // abgerechnet, aber nichts auszuzahlen (Miete, Vortrag)
  | "vorab"; // Verkäufe vor ABRECHNUNG_AB, im Portal nicht erfasst, Zahlstand unbekannt

export interface GespeicherterMonat {
  zeitraum: string;
  status: string;
  auszahlung_ct: number;
  bezahlt_am: string | null;
}

export interface Leistungsmonat {
  zeitraum: string; // YYYY-MM
  nr: number; // 1–12
  stand: MonatsStand;
  abgerechnet: boolean;
  bezahlt: boolean;
  auszahlung_ct: number | null; // nur bei gespeicherter Abrechnung
  bezahlt_am: string | null;
}

export const STAND_TEXT: Record<MonatsStand, string> = {
  leer: "–",
  laeuft: "läuft",
  offen: "offen",
  abgerechnet: "abgerechnet",
  bezahlt: "bezahlt",
  verrechnet: "verrechnet",
  vorab: "vor Portalstart",
};

export function leistungsmonate(
  jahr: number,
  d: {
    verkaufZeiten: string[]; // Zeitstempel der Verkäufe dieser Marke
    gespeichert: GespeicherterMonat[];
    mieteNettoEuro: number;
    vertragsbeginn: string | null;
  },
  jetzt = new Date()
): Leistungsmonat[] {
  const stichtag = Date.parse(berlinMitternacht(ABRECHNUNG_AB));
  const mitUmsatz = new Set<string>();
  const mitVorab = new Set<string>();
  for (const z of d.verkaufZeiten) {
    const t = new Date(z);
    if (t.getTime() < stichtag) mitVorab.add(aktuellerZeitraum(t));
    else mitUmsatz.add(aktuellePeriode(t)); // Sondergrenzen: 30.11.2026 zählt in den Dezember
  }

  return Array.from({ length: 12 }, (_, i) => {
    const zeitraum = `${jahr}-${String(i + 1).padStart(2, "0")}`;
    const basis = { zeitraum, nr: i + 1, auszahlung_ct: null, bezahlt_am: null };
    const g = d.gespeichert.find((x) => x.zeitraum === zeitraum && (x.status === "final" || x.status === "bezahlt"));
    if (g) {
      const stand: MonatsStand = g.auszahlung_ct === 0 ? "verrechnet" : g.status === "bezahlt" ? "bezahlt" : "abgerechnet";
      return { ...basis, stand, abgerechnet: true, bezahlt: stand === "bezahlt", auszahlung_ct: g.auszahlung_ct, bezahlt_am: g.bezahlt_am };
    }

    const { von, bis } = abrechnungsGrenzen(zeitraum);
    const begonnen = jetzt.getTime() >= Date.parse(von);
    const miete = von !== bis && mieteImMonat(d.mieteNettoEuro, d.vertragsbeginn, zeitraum) > 0;
    if (begonnen && (mitUmsatz.has(zeitraum) || miete)) {
      return { ...basis, stand: jetzt.getTime() < Date.parse(bis) ? "laeuft" : "offen", abgerechnet: false, bezahlt: false };
    }
    if (mitVorab.has(zeitraum)) return { ...basis, stand: "vorab", abgerechnet: false, bezahlt: false };
    return { ...basis, stand: "leer", abgerechnet: false, bezahlt: false };
  });
}

/** Zeitfenster, das alle Verkäufe der zwölf Leistungsmonate enthält. */
export const jahresFenster = (jahr: number) => ({
  von: berlinMitternacht(`${jahr - 1}-12-01`),
  bis: berlinMitternacht(`${jahr + 1}-01-01`),
});

export const jahrAus = (roh: string | undefined, jetzt = new Date()) =>
  roh && /^20\d{2}$/.test(roh) ? Number(roh) : Number(aktuellePeriode(jetzt).slice(0, 4));

export const monatKurz = (zeitraum: string) => {
  const [j, m] = zeitraum.split("-").map(Number);
  return new Date(Date.UTC(j, m - 1, 15)).toLocaleDateString("de-DE", { month: "short", timeZone: "UTC" });
};
