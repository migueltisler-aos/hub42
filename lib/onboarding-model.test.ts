import { test } from "node:test";
import assert from "node:assert/strict";
import { onboardingSchritte, tageBisEroeffnung } from "./onboarding-model";
import { ALEXA_VERSION } from "./vereinbarung-alexa";

const leer = {
  firma: null, ansprechpartner: null, ust_idnr: null, steuernummer: null, kleinunternehmer: false,
  iban: null, kontoinhaber: null, verkaufsteam: null,
};

test("ohne Daten ist die Zusage der nächste offene Schritt, der Rest wartet", () => {
  const s = onboardingSchritte({ konditionen: null, produkte: [], lieferungen: [] });
  assert.equal(s.length, 6);
  assert.equal(s.find((x) => !x.erledigt)?.nr, 1);
  assert.equal(s[0].titel, "Zusagen.");
  assert.equal(s[0].gesperrt, false);
  assert.ok(s.slice(1).every((x) => x.gesperrt));
  assert.equal(s[2].stand, "Noch kein Produkt");
});

test("nach der Zusage sind die Daten dran", () => {
  const s = onboardingSchritte({
    konditionen: { ...leer, vereinbarung_stufe: "02", vereinbarung_version: ALEXA_VERSION, vereinbarung_angenommen_am: "2026-12-10T10:00:00Z" },
    produkte: [], lieferungen: [],
  });
  assert.equal(s.find((x) => !x.erledigt)?.nr, 2);
  assert.ok(s.every((x) => !x.gesperrt));
});

test("Verkaufsteam ist ein eigener Schritt, Produkte zählen ohne ihn", () => {
  const s = onboardingSchritte({
    konditionen: { ...leer, verkaufsteam: { ein_satz: "a" } },
    produkte: [{ ean: "4006381333931", vk_brutto: 4.99, hat_bild: true }],
    lieferungen: [],
  });
  assert.equal(s[2].erledigt, true);
  assert.equal(s[4].erledigt, false);
  assert.match(s[4].stand, /1 von mindestens 3/);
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
  assert.match(s[0].stand, /Stufe 02 Entscheider/);
});

test("alte Fassung zählt nicht als angenommen", () => {
  const s = onboardingSchritte({
    konditionen: { ...leer, vereinbarung_stufe: "01", vereinbarung_version: "alt", vereinbarung_angenommen_am: "2026-12-01T00:00:00Z" },
    produkte: [], lieferungen: [],
  });
  assert.equal(s[0].erledigt, false);
  assert.match(s[0].stand, /Neue Fassung/);
});

test("Countdown nie negativ", () => {
  assert.equal(tageBisEroeffnung(new Date("2028-01-01T12:00:00Z")), 0);
  assert.equal(tageBisEroeffnung(new Date("2027-03-27T12:00:00Z")), 1);
});
