// Eingaben für „extern abgerechnet“: Beleg wurde außerhalb des Portals erstellt.
// Reine Prüfung, kein Datenzugriff.

export interface ExternEingabe {
  gs_nr: string;
  umsatz_brutto_ct: number;
  gs_brutto_ct: number;
  gs_netto_ct: number;
  gs_ust_ct: number;
  provision_ct: number; // netto, wie in den Portal-Abrechnungen
  bezahlt_tag: string | null; // YYYY-MM-DD, null = abgerechnet, noch nicht bezahlt
}

/** „1.234,56“, „132,06“, „132.06“ → Cent. null bei allem, was kein Betrag ist. */
export function betragInCent(roh: string): number | null {
  const s = roh.replace(/[\s€]/g, "");
  if (/^(\d+|\d{1,3}(\.\d{3})+)(,\d{1,2})?$/.test(s)) return Math.round(Number(s.replace(/\./g, "").replace(",", ".")) * 100);
  if (/^\d+\.\d{1,2}$/.test(s)) return Math.round(Number(s) * 100);
  return null;
}

/** heute = Tag in Berlin (YYYY-MM-DD). Wirft mit einer Meldung für die Seite. */
export function pruefeExtern(
  roh: { gs_nr: string; umsatz: string; betrag: string; ust: string; bezahlt_tag: string },
  heute: string
): ExternEingabe {
  const gs_nr = roh.gs_nr.trim();
  if (!gs_nr) throw new Error("Belegnummer fehlt.");
  const umsatz = betragInCent(roh.umsatz);
  const betrag = betragInCent(roh.betrag);
  const ust = betragInCent(roh.ust);
  if (umsatz == null || betrag == null || ust == null) throw new Error("Umsatz, Betrag und USt bitte als Betrag eintragen, zum Beispiel 132,06.");
  if (betrag <= 0) throw new Error("Der Betrag muss über 0 € liegen.");
  if (betrag > umsatz) throw new Error("Der Betrag ist höher als der Umsatz.");
  if (ust >= betrag) throw new Error("Die USt ist höher als der Betrag.");
  const tag = roh.bezahlt_tag.trim();
  if (tag && (!/^\d{4}-\d{2}-\d{2}$/.test(tag) || Number.isNaN(Date.parse(tag)))) throw new Error("Zahldatum ist ungültig.");
  if (tag > heute) throw new Error("Das Zahldatum liegt in der Zukunft.");
  const netto = betrag - ust;
  return {
    gs_nr,
    umsatz_brutto_ct: umsatz,
    gs_brutto_ct: betrag,
    gs_netto_ct: netto,
    gs_ust_ct: ust,
    provision_ct: Math.round(((umsatz - betrag) * netto) / betrag),
    bezahlt_tag: tag || null,
  };
}
