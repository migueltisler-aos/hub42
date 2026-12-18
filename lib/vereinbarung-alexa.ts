/* Partnervereinbarung Testkaufhaus Alexa (Linie StartUp) als Text, eine Quelle für
 * /marke/spielregeln (lesen, drucken, Stufe wählen, zustimmen), die Checkliste auf
 * der Startseite und die Auswertungsmails.
 *
 * ENTWURF ZUR PRÜFUNG DURCH DAS BIFI. Wortlaut aus funnel-vorschlag-v2.md,
 * Abschnitt „5a StartUps: Partnervereinbarung Testkaufhaus Alexa“ (Stand 2026-12-09),
 * Pakete und Preise aus produkte/produkt-testkaufhaus/offer.md. Vor dem ersten
 * Einsatz mit echten Kunden: juristische Prüfung (Funnel v2, offene Entscheidung 11).
 *
 * Was dort fehlt oder noch nicht entschieden ist, steht als [OFFEN: …] im Text und
 * in ALEXA_OFFEN. Keine Kondition hier ist erfunden: Fehlt sie in 5a oder offer.md,
 * steht sie als OFFEN da.
 *
 * Jede inhaltliche Änderung hebt ALEXA_VERSION, damit klar ist, welcher Fassung eine
 * Marke zugestimmt hat. Solange "entwurf" in der Version steht, ist es kein Vertrag
 * für echte Kunden. */

import type { Absatz } from "./spielregeln";

export const ALEXA_VERSION = "2026-12-11-entwurf-bifi";
/** Interner Name der Fassung (Admin, Prüfansicht). Marken lesen ALEXA_SEITENTITEL. */
export const ALEXA_TITEL = "Partnervereinbarung Testkaufhaus Alexa";
/** Was Marken sehen: Menü „Vertrag“, Seitentitel und Überschrift. */
export const ALEXA_NAME = "Vertrag";
export const ALEXA_SEITENTITEL = "Dein Vertrag: Testkaufhaus Alexa";
export const ALEXA_STAND = "11.12.2026";
/** Nur in der Prüfansicht (?fassung=alexa&pruefung=1). Marken sehen „Stand …“. */
export const ALEXA_FASSUNG = `Entwurf zur Prüfung durch das BIFI, Stand ${ALEXA_STAND}`;
export const ALEXA_ENTWURF = ALEXA_VERSION.includes("entwurf");
export const ALEXA_ZUSTIMMUNG_TEXT =
  "Ich habe den Vertrag mit den Regeln 1 bis 19 gelesen und nehme ihn mit der gewählten Stufe für meine Marke an.";

/** Eröffnung im Alexa. Nach außen nur „Ostern 2027“, der Tag dient dem Countdown im Portal (offer.md, Angebotsrahmen). */
export const ALEXA_EROEFFNUNG = "2027-03-28";
export const ALEXA_EROEFFNUNG_TEXT = "Ostern 2027";

/** Hilfe am Rand der Checkliste (Funnel v2, Abschnitt 6). */
export const ALEXA_HILFE = "Frage? Ralf: 0171 824 62 62";

export type StufeId = "01" | "02" | "03";

export interface Stufe {
  id: StufeId;
  name: string;
  gebuehr_eur: number;
  produkte: number;
  laufzeit_monate: number;
  laufzeit_text: string;
  leistung: string;
  /** In der Wahl anklickbar (01, 02) oder nur als Hinweis (03). */
  waehlbar: boolean;
  empfohlen: boolean;
}

/** 02 ist empfohlen, 01 der Mitnehmer, 03 nur Hinweis. Angezeigt werden sie 01, 02, 03, mit 02 in der Mitte (ZusageForm). */
export const STUFEN: Stufe[] = [
  {
    id: "02",
    name: "Entscheider",
    gebuehr_eur: 3900,
    produkte: 3,
    laufzeit_monate: 6,
    laufzeit_text: "sechs Monate",
    leistung:
      "Regalplatz, Verkauf, wöchentliche Verkaufszahlen im Portal, dazu monatliche Auswertung des BIFI, Zwischenbericht nach 3 Monaten, Abschlussreport; die besten 10 % stellt das BIFI seinem Beirat vor.",
    waehlbar: true,
    empfohlen: true,
  },
  {
    id: "01",
    name: "Entdecker",
    gebuehr_eur: 390,
    produkte: 1,
    laufzeit_monate: 3,
    laufzeit_text: "drei Monate, danach monatlich verlängerbar für 130 € und monatlich kündbar",
    leistung: "Regalplatz, Verkauf, wöchentliche Verkaufszahlen im Portal.",
    waehlbar: true,
    empfohlen: false,
  },
  {
    id: "03",
    name: "Enthusiast",
    gebuehr_eur: 9900,
    produkte: 3,
    laufzeit_monate: 6,
    laufzeit_text: "sechs Monate",
    leistung: "Alles aus Stufe 02, dazu Promotion vor Ort, Coaching, Begleitung bei Listungsgesprächen.",
    waehlbar: false,
    empfohlen: false,
  },
];

export const stufe = (id: string | null | undefined) => STUFEN.find((s) => s.id === id) ?? null;
export const STUFE_VORAUSWAHL: StufeId = "02";
export const stufeLabel = (s: Stufe) =>
  `Stufe ${s.id} ${s.name}, ${s.gebuehr_eur.toLocaleString("de-DE")} € + 7 % Provision`;

/** Teilnahmegebühr als Text, zzgl. USt (Regel 5). */
export const gebuehrText = (eur: number) => `${eur.toLocaleString("de-DE")} € zzgl. USt`;

/**
 * Was wir nach einer Zusage in Rechnung stellen. Beim Wechsel nach oben rechnen wir die
 * Gebühr der unteren Stufe an (Regel 7), deshalb steht dann die Differenz da.
 */
export function rechnungsBetrag(neu: Stufe, bisher: Stufe | null): { eur: number; text: string } {
  if (!bisher || bisher.gebuehr_eur >= neu.gebuehr_eur) return { eur: neu.gebuehr_eur, text: gebuehrText(neu.gebuehr_eur) };
  const eur = neu.gebuehr_eur - bisher.gebuehr_eur;
  return {
    eur,
    text: `${gebuehrText(eur)} (${neu.gebuehr_eur.toLocaleString("de-DE")} € abzüglich ${bisher.gebuehr_eur.toLocaleString("de-DE")} € aus Stufe ${bisher.id}, sofern bezahlt)`,
  };
}

/** Ein Produkt, mehrere Varianten; Anlieferung ein Umkarton je Produkt (Nutzer, 10.12.2026). */
export const PRODUKT_REGEL = "Ein Produkt kann mehrere Varianten haben, zum Beispiel Sorten. Je Produkt lieferst du einen Umkarton an.";

/** Was BIFI oder Nutzer noch entscheiden müssen. Jede Zeile steht auch an ihrer Stelle im Text. */
export const ALEXA_OFFEN: string[] = [
  "Juristische Prüfung der Vereinbarung vor dem ersten Einsatz (Funnel v2, offene Entscheidung 11).",
  "Lieferadresse im Alexa und spätester Liefertermin (Anlage, offene Entscheidung 10).",
  "Fair-verteilt-Tabelle: 5a nennt nur die Themen, die Zeilen sind aus den Regeln 1 bis 19 abgeleitet und brauchen Freigabe.",
];

export const ALEXA_VERSPRECHEN: Absatz[] = [
  "Du hast ein Produkt, das gut ist. Das Problem: Es kommt nicht ins Regal. Der Einkauf fragt „Wie dreht das Produkt?“, und ohne echte Zahlen bekommst du kaum einen Termin.",
  "Deshalb gibt es das Testkaufhaus: einen Laden im Alexa am Alexanderplatz nur für Produkte, die noch nicht im Handel stehen, mit echter Kasse statt Umfrage. Das BIFI, Berliner Institut für Innovationsforschung, wertet aus, wer kauft und warum und welches Absatzpotenzial dein Produkt im Handel hat. Damit hast du was in der Hand vor der Listung, was dir und dem Einkauf hilft. Der Ergebnisbericht ist auch für Bank und Investoren belastbar.",
  "So läuft es:",
  {
    liste: [
      "Ins Regal. Du schickst uns deine Ware, wir stellen sie ins Regal.",
      "Verkaufen und messen. Wir verkaufen, verkosten und erzählen deine Geschichte. Jede Woche siehst du deine Zahlen.",
      "Weitergehen. Mit echten Verkäufen und, ab Stufe 02, dem Bericht des BIFI gehst du ins Listungsgespräch.",
    ],
  },
  "Ehrlich gesagt: Ein Laden ist ein Standort. Der Bericht zeigt, was echte Kundschaft am Alexanderplatz tut, er ist keine bundesweite Hochrechnung.",
  "Die Ware bleibt deine, der Preis bleibt deiner.",
];

/** Abgeleitet aus den Regeln unten, Themen nach 5a („Tabelle wie Beeskow“). [OFFEN: Freigabe der Zeilen] */
export const ALEXA_FAIR: { thema: string; wir: string; du: string }[] = [
  { thema: "Ware", wir: "Wir lagern und verkaufen sorgfältig, Eigentum bleibt bei dir", du: "Du lieferst verkaufsfertige Ware mit allen Pflichtangaben" },
  { thema: "Preis", wir: "Wir verkaufen zu deinem Preis, Rabatte nur mit deiner Zustimmung", du: "Du legst den Verkaufspreis inkl. USt fest und meldest Änderungen 7 Tage vorher im Portal" },
  { thema: "Kosten", wir: "Regalplatz und Leistung nach deiner Stufe, Zahlungsabwicklung und Tastings in der Provision enthalten", du: "Du überweist die Teilnahmegebühr deiner Stufe vorab, zahlst 7 % Provision auf den Bruttoverkaufspreis und trägst den Versand bis in den Laden" },
  { thema: "Geld", wir: "Abrechnung bis zum 10. des Folgemonats, Erlös abzüglich Provision", du: "Du wählst: Gutschrift von uns oder Rechnung von dir" },
  { thema: "Verkauf", wir: "Tastings kostenlos, in der Provision enthalten", du: "Du stellst die Probierware" },
  { thema: "Schwund", wir: "Über 2 % je Quartal ersetzen wir je Stück 50 % des Verkaufspreises, höchstens 25 €", du: "Du trägst bis zu 2 % der gelieferten Menge je Quartal und Bruch durch unzureichende Verpackung" },
  { thema: "Nachschub", wir: "Wir melden niedrigen Bestand im Portal", du: "Du lieferst innerhalb von 7 Tagen nach" },
  { thema: "Ausstieg", wir: "Kündigen wir, schließen den Laden oder nehmen ein Produkt raus, zahlen wir den Rückversand", du: "Kündigst du, holst du die Ware ab oder zahlst den Rückversand" },
];

export const ALEXA_REGELN: { titel: string; text: Absatz[] }[] = [
  { titel: "Wer mit wem", text: ["Vertragspartner sind die Hub42 UG (haftungsbeschränkt), Betreiberin des Testkaufhaus („wir“), und die Marke aus der Anlage („du“). Die Forschungsleistung ab Stufe 02 erbringt das BIFI im Auftrag der Hub42 UG."] },
  { titel: "Kommission", text: ["Wir verkaufen deine Ware im eigenen Namen auf deine Rechnung (§ 383 HGB). Wir kaufen nichts an."] },
  { titel: "Eigentum", text: ["Die Ware bleibt dein Eigentum, bis ein Kunde sie bezahlt."] },
  { titel: "Preis", text: ["Du legst den Verkaufspreis inkl. USt fest. Änderungen meldest du 7 Tage vorher im Portal. Rabatte nur mit deiner Zustimmung."] },
  {
    titel: "Vergütung",
    text: [
      "Teilnahmegebühr nach der Stufe in der Anlage. Die Rechnung stellen wir 14 Tage vor dem Regalstart, du überweist vorab. Dazu 7 % Provision auf den Bruttoverkaufspreis, Zahlungsabwicklung inklusive. Teilnahmegebühr zzgl. USt.",
    ],
  },
  { titel: "Leistung je Stufe", text: ["Stufe 01: Regalplatz, Verkauf, wöchentliche Verkaufszahlen im Portal. Stufe 02: dazu monatliche Auswertung des BIFI, Zwischenbericht nach 3 Monaten, Abschlussreport; die besten 10 % stellt das BIFI seinem Beirat vor. Stufe 03: dazu Promotion vor Ort, Coaching, Begleitung bei Listungsgesprächen. Ein Produkt kann mehrere Varianten haben, zum Beispiel Sorten."] },
  { titel: "Wechsel", text: ["Du kannst jederzeit in eine höhere Stufe wechseln. Die bezahlte Gebühr der unteren Stufe rechnen wir an."] },
  { titel: "Abrechnung", text: ["Bis zum 10. des Folgemonats bekommst du die Abrechnung mit allen Verkäufen und den Erlös abzüglich Provision, als Gutschrift oder gegen deine Rechnung, du wählst in der Anlage."] },
  { titel: "Lieferung und Ware", text: ["Du trägst Versand und Transportrisiko bis in den Laden. Je Produkt lieferst du einen Umkarton an. Jedes Produkt braucht die Pflichtangaben nach LMIV (Lebensmittel), GPSR und eine LUCID-Registrierung. Du haftest für Qualität, Kennzeichnung und Produktsicherheit."] },
  { titel: "Nachschub und MHD", text: ["Wir melden niedrigen Bestand im Portal, du lieferst innerhalb von 7 Tagen nach. Ware mit MHD melden wir 4 Wochen vor Ablauf, du entscheidest: Abholung oder Abverkauf reduziert."] },
  { titel: "Schwund", text: ["Du trägst bis zu 2 % der gelieferten Menge je Quartal. Darüber ersetzen wir je Stück 50 % des Verkaufspreises, höchstens 25 €. Bruch durch unzureichende Verpackung trägst du."] },
  { titel: "Haftung", text: ["Sorgfalt eines ordentlichen Kaufmanns; unbegrenzt bei Vorsatz, grober Fahrlässigkeit und Verletzung von Leben, Körper, Gesundheit; sonst nur für wesentliche Pflichten, begrenzt auf den typischen Schaden."] },
  { titel: "Tastings", text: ["Kostenlos und in der Provision enthalten. Du stellst die Probierware."] },
  { titel: "Daten", text: ["Welche erhobenen Daten du bekommst, hängt von deiner Stufe ab. In Stufe 01 bekommst du die Abverkaufsdaten. Ab Stufe 02 stellt dir das BIFI die erhobenen Daten zur Verfügung, wie unter „Leistung je Stufe“ beschrieben. Wir und das BIFI dürfen Daten anonymisiert und zusammengefasst auswerten. Als Referenz nennen wir dich nur mit deiner Zustimmung."] },
  { titel: "Marke und Bilder", text: ["Du erlaubst uns, Namen, Logo und Produktbilder für Laden, Website und Social Media zu nutzen, bis du in Textform widerrufst."] },
  { titel: "Laufzeit", text: ["Wie in der Anlage: Stufe 01 drei Monate, danach monatlich verlängerbar für 130 € und monatlich kündbar; Stufe 02 und 03 sechs Monate. Aus wichtigem Grund können beide früher aussteigen."] },
  {
    titel: "Ende und Rückversand",
    text: [
      "Wer beendet, zahlt. Endet die Laufzeit regulär oder kündigst du, holst du die Ware ab oder zahlst den Rückversand. Kündigen wir, schließen den Laden oder nehmen ein Produkt raus, zahlen wir.",
    ],
  },
  { titel: "Wenn die Eröffnung sich verschiebt", text: ["Wir sagen dir sofort Bescheid. Die Laufzeit beginnt erst mit dem Regalstart. Findet sie nicht statt, bekommst du die Teilnahmegebühr zurück."] },
  { titel: "Schluss", text: ["Änderungen in Textform. Ist eine Regel unwirksam, gilt der Rest. Deutsches Recht."] },
];

/** Daten der Anlage, die für alle StartUps im Alexa gleich sind. */
export const ALEXA_ANLAGE = {
  regalstart: `ab Eröffnung zu ${ALEXA_EROEFFNUNG_TEXT}`,
  lieferadresse: "[OFFEN: Lieferadresse Alexa]",
  lieferfrist: "[OFFEN: spätester Liefertermin]",
};

/** Lieferung im Alexa für die Seite /marke/lieferung. null = steht noch nicht fest.
 * spaetestens als YYYY-MM-DD: begrenzt dann auch die Datumswahl und die Prüfung beim Anmelden. */
export const ALEXA_LIEFERUNG: { adresse: string | null; spaetestens: string | null } = {
  adresse: "Bilstein GmbH, Birkenweg 5, 15834 Rangsdorf",
  spaetestens: null,
};

/** Was eine Marke statt einer offenen Stelle liest. Die [OFFEN]-Fassung sieht nur die Prüfansicht. */
export const ALEXA_ANLAGE_MARKE = {
  lieferadresse: "nennen wir dir mit der Lieferanmeldung",
  lieferfrist: "nennen wir dir mit der Lieferanmeldung",
};
