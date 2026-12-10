import { test } from "node:test";
import assert from "node:assert/strict";
import { onboardingSchritte, tageBisEroeffnung } from "./onboarding-model";
import { ALEXA_VERSION } from "./vereinbarung-alexa";

const leer = {
  firma: null, ansprechpartner: null, ust_idnr: null, steuernummer: null, kleinunternehmer: false,
  iban: null, kontoinhaber: null, verkaufsteam: null,
};

test("ohne Daten ist Schritt 1 der nächste offene", () => {
  const s = onboardingSchritte({ konditionen: null, produkte: [], lieferungen: [] });
  assert.equal(s.length, 5);
  assert.equal(s.find((x) => !x.erledigt)?.nr, 1);
  assert.equal(s[1].stand, "Noch kein Produkt");
});

test("alles erledigt", () => {
  const s = onboardingSchritte({
    konditionen: {
      ...leer, firma: "F", ansprechpartner: "A", ust_idnr: "DE1", iban: "DE00", kontoinhaber: "K",
      verkaufsteam: { tasting: true, ein_satz: "a", fuer_wen: "b", story: "c" },
      vereinbarung_stufe: "02", vereinbarung_version: ALEXA_VERSION, vereinbarung_angenommen_am: "2026-12-10T10:00:00Z",
    },
    produkte: [{ ean: "4006381333931", vk_brutto: 4.99, hat_bild: true }],
    lieferungen: [{ liefertag: "2027-03-20", kartons: 2 }],
  });
  assert.ok(s.every((x) => x.erledigt), JSON.stringify(s));
  assert.match(s[2].stand, /Stufe 02 Entscheider/);
});

test("alte Fassung zählt nicht als angenommen", () => {
  const s = onboardingSchritte({
    konditionen: { ...leer, vereinbarung_stufe: "01", vereinbarung_version: "alt", vereinbarung_angenommen_am: "2026-12-01T00:00:00Z" },
    produkte: [], lieferungen: [],
  });
  assert.equal(s[2].erledigt, false);
});

test("Countdown nie negativ", () => {
  assert.equal(tageBisEroeffnung(new Date("2028-01-01T12:00:00Z")), 0);
  assert.equal(tageBisEroeffnung(new Date("2027-03-27T12:00:00Z")), 1);
});
