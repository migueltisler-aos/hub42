"use client";

import { useEffect } from "react";

/** Eingeklappte Abschnitte (Regeln) fürs Drucken aufklappen, sonst fehlen sie im PDF. */
function allesAufklappen() {
  document.querySelectorAll<HTMLDetailsElement>("details[data-druck-auf]").forEach((d) => (d.open = true));
}

/** Öffnet den Druckdialog des Browsers; dort geht auch „Als PDF speichern“. */
export default function DruckKnopf({ klein = false }: { klein?: boolean }) {
  // Auch Strg+P druckt die Regeln vollständig
  useEffect(() => {
    window.addEventListener("beforeprint", allesAufklappen);
    return () => window.removeEventListener("beforeprint", allesAufklappen);
  }, []);
  return (
    <button
      type="button"
      className={klein ? "mp-knopf mp-knopf--zweit mp-knopf--klein mp-druck-aus" : "mp-knopf mp-druck-aus"}
      onClick={() => {
        allesAufklappen();
        window.print();
      }}
    >
      Drucken oder als PDF speichern
    </button>
  );
}
