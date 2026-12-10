/* Auswertungsmails der Linie StartUp (Funnel v2, Abschnitt 7): Wochenauswertung,
 * Monatsauswertung Stufe 02, Monatsauswertung Stufe 01. Rein rechnend, ohne
 * Datenbank und ohne Versand: liefert Betreff, Text und HTML zur Vorschau.
 *
 * KEIN VERSAND. Es gibt hier keinen Mailweg und keinen Cron. Wer eine dieser Mails
 * verschicken will, braucht die Freigabe des Nutzers und einen eigenen Schritt.
 *
 * Wortlaut aus funnel-vorschlag-v2.md, Stand 2026-12-09. Platzhalter ohne Datenquelle
 * (Befund des BIFI) erscheinen als [OFFEN: …] und stehen in `offen`, damit eine Mail
 * mit offener Stelle nie unbemerkt fertig aussieht. */

export interface MailVorschau {
  art: "woche" | "monat-02" | "monat-01";
  betreff: string;
  text: string;
  html: string;
  /** Stellen, die vor einem Versand noch jemand füllen oder entscheiden muss. */
  offen: string[];
}

export interface WochenDaten {
  vorname: string | null;
  marke: string;
  /** Name des Produkts; bei mehreren Produkten der Markenname. */
  produkt: string;
  kw: number;
  stueck: number;
  stueckGesamt: number;
  besterTag: { tag: string; von: number; bis: number } | null;
  /** Nur ab Stufe 02 (Funnel v2: „dazu Feedbacks und Tastings“). null = Satz entfällt. */
  feedback: { anzahl: number; zitat: string | null } | null;
  bestand: number | null;
  nachschubBis: string | null; // YYYY-MM-DD, gesetzt wenn der Bestand niedrig ist
  portalLink: string;
}

export interface Monat02Daten {
  vorname: string | null;
  monat: string; // YYYY-MM
  segment: string | null;
  hauptgrund: string | null;
  preisbefund: string | null;
  erloesCt: number;
  erloesVorlaeufig: boolean;
  portalLink: string;
}

export interface Monat01Daten {
  vorname: string | null;
  monat: string;
  produkt: string;
  stueck: number;
  erloesCt: number;
  erloesVorlaeufig: boolean;
  portalLink: string;
  wechselLink: string;
}

// ── Hilfen ──────────────────────────────────────────────────────────────────

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const betragDe = (ct: number) =>
  (ct / 100).toLocaleString("de-DE", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function monatDe(zeitraum: string): string {
  const [j, m] = zeitraum.split("-").map(Number);
  return new Date(Date.UTC(j, m - 1, 15)).toLocaleDateString("de-DE", { month: "long", year: "numeric", timeZone: "UTC" });
}

const datumDe = (tag: string) => `${tag.slice(8, 10)}.${tag.slice(5, 7)}.${tag.slice(0, 4)}`;

/** ISO-Kalenderwoche eines Tages (YYYY-MM-DD). */
export function isoKw(tag: string): number {
  const [j, m, d] = tag.split("-").map(Number);
  const t = new Date(Date.UTC(j, m - 1, d));
  const wt = (t.getUTCDay() + 6) % 7; // Mo = 0
  t.setUTCDate(t.getUTCDate() - wt + 3); // Donnerstag derselben Woche
  const jahresanfang = Date.UTC(t.getUTCFullYear(), 0, 1);
  return Math.ceil(((t.getTime() - jahresanfang) / 864e5 + 1) / 7);
}

/** Montag der Vorwoche zu einem Tag (YYYY-MM-DD), für den Lauf „jeden Montag“. */
export function montagVorwoche(heute: string): string {
  const [j, m, d] = heute.split("-").map(Number);
  const t = new Date(Date.UTC(j, m - 1, d));
  const wt = (t.getUTCDay() + 6) % 7;
  t.setUTCDate(t.getUTCDate() - wt - 7);
  return t.toISOString().slice(0, 10);
}

export const WOCHENTAG = ["Montag", "Dienstag", "Mittwoch", "Donnerstag", "Freitag", "Samstag", "Sonntag"];

/** Absätze → Text und HTML. Ein Absatz ist Text oder eine Liste; [OFFEN …] bleibt sichtbar. */
type Block = string | { liste: string[] } | { link: string; vor: string };

function rendern(bloecke: Block[]): { text: string; html: string } {
  const text = bloecke
    .map((b) => (typeof b === "string" ? b : "liste" in b ? b.liste.map((l) => `- ${l}`).join("\n") : `${b.vor}${b.link}`))
    .join("\n\n");
  const absatz = 'style="margin:0 0 14px 0"';
  const html = [
    '<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><title>Vorschau</title></head>',
    '<body style="font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.5;color:#101313;max-width:560px;margin:24px auto;padding:0 16px">',
    ...bloecke.map((b) => {
      if (typeof b === "string") return `<p ${absatz}>${fett(esc(b))}</p>`;
      if ("liste" in b) return `<ul style="margin:0 0 14px 0;padding-left:20px">${b.liste.map((l) => `<li>${fett(esc(l))}</li>`).join("")}</ul>`;
      return `<p ${absatz}>${esc(b.vor)}<a href="${esc(b.link)}">${esc(b.link)}</a></p>`;
    }),
    "</body></html>",
  ].join("\n");
  return { text, html };
}

/** **fett** aus dem Funnel-Dokument → <strong> (nur im HTML), [OFFEN …] rot markiert. */
function fett(s: string): string {
  return s
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/\[OFFEN:([^\]]*)\]/g, '<mark style="background:#FBE9E7;color:#B3261E">[OFFEN:$1]</mark>');
}
const ohneSterne = (s: string) => s.replace(/\*\*(.+?)\*\*/g, "$1");

const gruss = (vorname: string | null) => (vorname ? `Hallo ${vorname},` : "Hallo,");

// ── Wochenauswertung StartUp (jeden Montag) ─────────────────────────────────

export function wochenmail(d: WochenDaten): MailVorschau {
  const offen: string[] = [];
  const bloecke: Block[] = [gruss(d.vorname)];
  let satz = `letzte Woche hat ${d.produkt} ${d.stueck} Mal an der Kasse gelegen, seit Start ${d.stueckGesamt}.`;
  if (d.besterTag && d.stueck > 0) {
    satz += ` Am meisten verkauft wurde am ${d.besterTag.tag} zwischen ${d.besterTag.von} und ${d.besterTag.bis} Uhr.`;
  }
  bloecke.push(satz);
  if (d.feedback && d.feedback.anzahl > 0) {
    bloecke.push(
      `${d.feedback.anzahl} Kundinnen und Kunden haben Feedback gegeben.${d.feedback.zitat ? ` Ein Satz daraus: „${d.feedback.zitat}“` : ""}`
    );
  }
  if (d.bestand == null) {
    bloecke.push("Bestand: [OFFEN: kein Bestand gebucht] Stück.");
    offen.push("Kein Bestand gebucht: Wareneingang fehlt.");
  } else {
    bloecke.push(`Bestand: ${d.bestand} Stück.${d.nachschubBis ? ` Bitte schick bis ${datumDe(d.nachschubBis)} Nachschub.` : ""}`);
  }
  bloecke.push({ vor: "Alle Zahlen im Portal: ", link: d.portalLink });
  if (!d.vorname) offen.push("Vorname fehlt (Ansprechperson in den Stammdaten).");
  const { text, html } = rendern(bloecke);
  return { art: "woche", betreff: `${d.marke}, Woche ${d.kw}: ${d.stueck} verkauft`, text, html, offen };
}

// ── Monatsauswertung StartUp Stufe 02 (bis zum 10. des Folgemonats) ─────────

export function monatsmail02(d: Monat02Daten): MailVorschau {
  const offen: string[] = [];
  const feld = (wert: string | null, name: string) => {
    if (wert && wert.trim()) return wert.trim();
    offen.push(`${name} fehlt: kommt aus dem Befundbericht des BIFI.`);
    return `[OFFEN: ${name} aus dem Befundbericht des BIFI]`;
  };
  const m = monatDe(d.monat);
  const bloecke: Block[] = [
    gruss(d.vorname),
    { vor: `deine Auswertung für ${m} liegt im Portal: `, link: d.portalLink },
    "Das Wichtigste in drei Zeilen:",
    {
      liste: [
        `**Wer kauft:** ${feld(d.segment, "Wer kauft")}`,
        `**Warum:** ${feld(d.hauptgrund, "Warum")}`,
        `**Preis:** ${feld(d.preisbefund, "Preis")}`,
      ],
    },
    `Die Abrechnung liegt daneben: ${betragDe(d.erloesCt)} € gehen bis zum 10. an dich.`,
    "Ralf",
  ];
  if (d.erloesVorlaeufig) offen.push("Erlös ist vorläufig: die Abrechnung des Monats ist noch nicht final.");
  if (!d.vorname) offen.push("Vorname fehlt (Ansprechperson in den Stammdaten).");
  offen.push("Eine eigene Seite für die Auswertung des BIFI gibt es im Portal noch nicht, der Link führt auf „Käufer“.");
  const r = rendern(bloecke);
  return { art: "monat-02", betreff: `Deine Auswertung des BIFI für ${m}`, text: ohneSterne(r.text), html: r.html, offen };
}

// ── Monatsauswertung StartUp Stufe 01 (Abrechnung, mit Brücke zur Mitte) ────

export function monatsmail01(d: Monat01Daten): MailVorschau {
  const offen: string[] = [];
  const m = monatDe(d.monat);
  const bloecke: Block[] = [
    gruss(d.vorname),
    `im ${m} hat ${d.produkt} ${d.stueck} Mal verkauft, das sind ${betragDe(d.erloesCt)} € für dich. Die Gutschrift liegt im Portal.`,
    "Was die Zahl nicht zeigt: wer kauft, warum und ob der Preis passt. Das wertet das BIFI in Stufe 02 aus. Wechselst du jetzt, hast du den Bericht vor deinem Listungsgespräch. [OFFEN: Die 390 € rechnen wir an.]",
    { vor: "Wechseln per Klick: ", link: d.wechselLink },
    "Ralf",
  ];
  offen.push("Anrechnung der 390 € beim Wechsel ist nicht entschieden (Funnel v2, offene Entscheidung 4). Ohne Entscheidung fällt der Satz weg.");
  if (d.erloesVorlaeufig) offen.push("Erlös ist vorläufig: die Abrechnung des Monats ist noch nicht final.");
  if (!d.vorname) offen.push("Vorname fehlt (Ansprechperson in den Stammdaten).");
  const r = rendern(bloecke);
  return { art: "monat-01", betreff: `Deine Abrechnung für ${m}`, text: r.text, html: r.html, offen };
}

// ── Bester Tag und Stunde aus Verkäufen ─────────────────────────────────────

/** Verkäufe mit Berliner Tag (YYYY-MM-DD) und Stunde → Wochentag mit den meisten Stück, darin die stärkste Stunde. */
export function besterTag(verkaeufe: { tag: string; stunde: number; menge: number }[]): WochenDaten["besterTag"] {
  if (verkaeufe.length === 0) return null;
  const jeTag = new Map<string, number>();
  for (const v of verkaeufe) jeTag.set(v.tag, (jeTag.get(v.tag) ?? 0) + v.menge);
  const [tag] = [...jeTag.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  const jeStunde = new Map<number, number>();
  for (const v of verkaeufe.filter((x) => x.tag === tag)) jeStunde.set(v.stunde, (jeStunde.get(v.stunde) ?? 0) + v.menge);
  const [stunde] = [...jeStunde.entries()].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
  const [j, m, d] = tag.split("-").map(Number);
  const wt = (new Date(Date.UTC(j, m - 1, d)).getUTCDay() + 6) % 7;
  return { tag: WOCHENTAG[wt], von: stunde, bis: stunde + 1 };
}

/** „Hallo {{vorname}}“: erstes Wort der Ansprechperson. */
export const vornameAus = (ansprechpartner: string | null | undefined) => ansprechpartner?.trim().split(/\s+/)[0] || null;
