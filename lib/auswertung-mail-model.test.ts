import { test } from "node:test";
import assert from "node:assert/strict";
import { besterTag, isoKw, montagVorwoche, monatsmail01, monatsmail02, wochenmail } from "./auswertung-mail-model";

test("ISO-Kalenderwoche und Montag der Vorwoche", () => {
  assert.equal(isoKw("2026-12-07"), 50);
  assert.equal(isoKw("2027-01-01"), 53);
  assert.equal(isoKw("2027-01-04"), 1);
  assert.equal(montagVorwoche("2026-12-10"), "2026-11-30");
  assert.equal(montagVorwoche("2026-12-07"), "2026-11-30");
});

test("bester Tag und Stunde", () => {
  const b = besterTag([
    { tag: "2026-12-05", stunde: 14, menge: 3 },
    { tag: "2026-12-05", stunde: 11, menge: 1 },
    { tag: "2026-12-02", stunde: 9, menge: 2 },
  ]);
  assert.deepEqual(b, { tag: "Samstag", von: 14, bis: 15 });
  assert.equal(besterTag([]), null);
});

test("Wochenmail nach Vorlage, Feedback nur mit Daten", () => {
  const m = wochenmail({
    vorname: "Lea", marke: "TEST", produkt: "Riegel", kw: 50, stueck: 12, stueckGesamt: 40,
    besterTag: { tag: "Samstag", von: 14, bis: 15 }, feedback: { anzahl: 3, zitat: "lecker" },
    bestand: 20, nachschubBis: "2026-12-17", portalLink: "http://x/marke",
  });
  assert.equal(m.betreff, "TEST, Woche 50: 12 verkauft");
  assert.match(m.text, /^Hallo Lea,/);
  assert.match(m.text, /letzte Woche hat Riegel 12 Mal an der Kasse gelegen, seit Start 40\. Am meisten verkauft wurde am Samstag zwischen 14 und 15 Uhr\./);
  assert.match(m.text, /3 Kundinnen und Kunden haben Feedback gegeben\. Ein Satz daraus: „lecker“/);
  assert.match(m.text, /Bestand: 20 Stück\. Bitte schick bis 17\.12\.2026 Nachschub\./);
  assert.equal(m.offen.length, 0);
  const ohne = wochenmail({ vorname: "Lea", marke: "T", produkt: "R", kw: 1, stueck: 0, stueckGesamt: 0, besterTag: null, feedback: null, bestand: 5, nachschubBis: null, portalLink: "l" });
  assert.doesNotMatch(ohne.text, /Feedback|Am meisten/);
});

test("Monatsmail 02 markiert fehlenden Befund als OFFEN", () => {
  const m = monatsmail02({ vorname: "Lea", monat: "2026-12", segment: "Frauen", hauptgrund: null, preisbefund: null, erloesCt: 123456, erloesVorlaeufig: false, portalLink: "l" });
  assert.equal(m.betreff, "Deine Auswertung des BIFI für Dezember 2026");
  assert.match(m.text, /- Wer kauft: Frauen/);
  assert.match(m.text, /\[OFFEN: Warum aus dem Befundbericht des BIFI\]/);
  assert.match(m.text, /1\.234,56 € gehen bis zum 10\. an dich/);
  assert.match(m.html, /<strong>Wer kauft:<\/strong>/);
  assert.ok(m.offen.some((o) => o.startsWith("Warum")));
});

test("Monatsmail 01 mit Brücke zur Mitte", () => {
  const m = monatsmail01({ vorname: null, monat: "2027-04", produkt: "Riegel", stueck: 7, erloesCt: 2500, erloesVorlaeufig: true, portalLink: "l", wechselLink: "w" });
  assert.equal(m.betreff, "Deine Abrechnung für April 2027");
  assert.match(m.text, /im April 2027 hat Riegel 7 Mal verkauft, das sind 25,00 € für dich/);
  assert.match(m.text, /Wechseln per Klick: w/);
  assert.ok(m.offen.length >= 3);
});
