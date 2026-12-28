import { test } from "node:test";
import assert from "node:assert/strict";
import { betragInCent, pruefeExtern } from "./abrechnung-extern";

const ok = { gs_nr: " GS-2026-001 ", umsatz: "142,00", betrag: "132,06", ust: "8,64", bezahlt_tag: "2026-12-25" };

test("Beträge in deutscher und englischer Schreibweise", () => {
  assert.equal(betragInCent("1.234,56 €"), 123456);
  assert.equal(betragInCent("1.234"), 123400);
  assert.equal(betragInCent("132.06"), 13206);
  for (const s of ["", "abc", "-5", "1,234"]) assert.equal(betragInCent(s), null, s);
});

test("Netto, USt und Provision aus der Gutschrift", () => {
  assert.deepEqual(pruefeExtern(ok, "2026-12-28"), {
    gs_nr: "GS-2026-001", umsatz_brutto_ct: 14200, gs_brutto_ct: 13206, gs_netto_ct: 12342, gs_ust_ct: 864, provision_ct: 929, bezahlt_tag: "2026-12-25",
  });
  assert.equal(pruefeExtern({ ...ok, bezahlt_tag: "" }, "2026-12-28").bezahlt_tag, null);
});

test("lehnt falsche Eingaben ab", () => {
  for (const f of [{ gs_nr: " " }, { betrag: "0" }, { betrag: "150" }, { ust: "132,06" }, { ust: "" }, { bezahlt_tag: "2026-12-29" }, { bezahlt_tag: "25.12.2026" }])
    assert.throws(() => pruefeExtern({ ...ok, ...f }, "2026-12-28"), JSON.stringify(f));
});
