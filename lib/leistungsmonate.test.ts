import { test } from "node:test";
import assert from "node:assert/strict";
import { jahrAus, leistungsmonate } from "./leistungsmonate";

const JETZT = new Date("2026-12-28T12:00:00Z");
const leer = { verkaufZeiten: [], gespeichert: [], mieteNettoEuro: 0, vertragsbeginn: null };
const stand = (d: Partial<Parameters<typeof leistungsmonate>[1]>, jetzt = JETZT, jahr = 2026) =>
  leistungsmonate(jahr, { ...leer, ...d }, jetzt).map((m) => m.stand);

test("immer zwölf Monate, ohne Umsatz leer", () => {
  assert.deepEqual(stand({}), Array(12).fill("leer"));
});

test("Verkauf vor dem Stichtag gilt nie als bezahlt, danach zählt das Portal", () => {
  const s = stand({ verkaufZeiten: ["2026-10-17T10:00:00Z", "2026-11-10T10:00:00Z"] });
  assert.equal(s[9], "vorab");
  assert.equal(s[10], "vorab");
  assert.equal(stand({ verkaufZeiten: ["2026-11-10T10:00:00Z", "2026-11-25T10:00:00Z"] })[10], "offen");
});

test("30.11.2026 zählt in den Dezember, der noch läuft", () => {
  const s = stand({ verkaufZeiten: ["2026-11-30T10:00:00Z"] });
  assert.equal(s[10], "leer");
  assert.equal(s[11], "laeuft");
});

test("Dezember wird mit dem Jahreswechsel in Berlin offen", () => {
  const d = { verkaufZeiten: ["2026-12-05T10:00:00Z"] };
  assert.equal(stand(d, new Date("2026-12-31T22:59:00Z"))[11], "laeuft");
  assert.equal(stand(d, new Date("2026-12-31T23:00:00Z"))[11], "offen");
});

test("final, bezahlt und nichts auszuzahlen; Entwurf zählt nicht", () => {
  const g = (zeitraum: string, status: string, auszahlung_ct: number) => ({ zeitraum, status, auszahlung_ct, bezahlt_am: null });
  const m = leistungsmonate(2027, { ...leer, gespeichert: [
    g("2027-01", "final", 500), g("2027-02", "bezahlt", 500), g("2027-03", "bezahlt", 0), g("2027-04", "entwurf", 500),
  ] }, new Date("2027-06-10T10:00:00Z"));
  assert.deepEqual(m.slice(0, 4).map((x) => [x.stand, x.abgerechnet, x.bezahlt]), [
    ["abgerechnet", true, false], ["bezahlt", true, true], ["verrechnet", true, false], ["leer", false, false],
  ]);
});

test("Miete ab Vertragsbeginn, nicht in künftigen Monaten", () => {
  const s = stand({ mieteNettoEuro: 100, vertragsbeginn: "2027-02-01" }, new Date("2027-03-10T10:00:00Z"), 2027);
  assert.deepEqual(s.slice(0, 5), ["leer", "offen", "laeuft", "leer", "leer"]);
});

test("Jahr aus der URL, sonst das laufende", () => {
  assert.equal(jahrAus("2027", JETZT), 2027);
  assert.equal(jahrAus("abc", JETZT), 2026);
});
