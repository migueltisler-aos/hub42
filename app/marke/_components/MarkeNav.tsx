"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/marke", label: "Übersicht" },
  { href: "/marke/artikel", label: "Artikel" },
  { href: "/marke/kaeufer", label: "Käufer" },
  { href: "/marke/abrechnungen", label: "Abrechnungen" },
  { href: "/marke/vertrag", label: "Vertrag & Regal" },
  { href: "/marke/daten", label: "Stammdaten" },
  { href: "/marke/spielregeln", label: "Spielregeln" },
];

/** Alexa: ein Name für den Vertrag. „Spielregeln“ heißt dort „Vertrag“, die Regalseite nur „Regal“. */
const ALEXA_LABEL: Record<string, string> = {
  "/marke/vertrag": "Regal",
  "/marke/spielregeln": "Vertrag",
};

export default function MarkeNav({ alexa = false }: { alexa?: boolean }) {
  const pfad = usePathname();
  const aktiv = LINKS.filter((l) => pfad === l.href || pfad.startsWith(`${l.href}/`)).sort(
    (a, b) => b.href.length - a.href.length
  )[0]?.href;
  return (
    <nav className="mp-nav" aria-label="Portal">
      <ul className="mp-spiegel">
        {LINKS.map((l) => (
          <li key={l.href}>
            <Link href={l.href} aria-current={l.href === aktiv ? "page" : undefined}>
              {(alexa && ALEXA_LABEL[l.href]) || l.label}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
