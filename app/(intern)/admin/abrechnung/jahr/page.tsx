import Link from "next/link";
import { euro } from "@/lib/abrechnung-model";
import { STAND_TEXT, jahrAus, monatKurz, type MonatsStand } from "@/lib/leistungsmonate";
import { ladeJahrAlle } from "@/lib/leistungsmonate-daten";
import { PageShell } from "../../../_components/ui/surfaces";

export const dynamic = "force-dynamic";
export const metadata = { title: "Leistungsmonate · Intern" };

const FARBE: Record<MonatsStand, string> = {
  leer: "text-stone",
  laeuft: "text-stone",
  offen: "text-amber-300 border border-amber-300",
  abgerechnet: "text-cream border border-bronze",
  bezahlt: "bg-bronze text-green-dark font-semibold",
  verrechnet: "text-cream border border-stone-dark",
  vorab: "text-cream border border-stone-dark",
};

export default async function LeistungsmonateAdmin({ searchParams }: { searchParams: Promise<{ jahr?: string }> }) {
  const jahr = jahrAus((await searchParams).jahr);
  const marken = await ladeJahrAlle(jahr);
  const alle = marken.flatMap((m) => m.monate);
  const zahl = (s: MonatsStand) => alle.filter((m) => m.stand === s).length;
  const link = "text-bronze underline underline-offset-4";

  return (
    <PageShell
      eyebrow="Marken-Portal"
      title={`Leistungsmonate ${jahr}`}
      breit
      back={{ href: "/admin/abrechnung", label: "Monatsabrechnung" }}
      lead="Je Marke und Monat: abgerechnet und bezahlt. Ein Klick auf den Monat öffnet die Monatsabrechnung."
      actions={
        <nav className="flex gap-4 text-sm" aria-label="Jahr wechseln">
          <Link className={link} href={`/admin/abrechnung/jahr?jahr=${jahr - 1}`}>← {jahr - 1}</Link>
          <Link className={link} href={`/admin/abrechnung/jahr?jahr=${jahr + 1}`}>{jahr + 1} →</Link>
        </nav>
      }
    >
      <p className="text-cream text-sm mb-4">
        {zahl("offen")} offen · {zahl("abgerechnet")} abgerechnet, noch nicht bezahlt · {zahl("bezahlt")} bezahlt
      </p>
      {marken.length === 0 ? (
        <p className="text-stone">Keine Leistungsmonate in {jahr}.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-cream">
            <thead>
              <tr className="text-left text-stone font-mono uppercase border-b border-stone-dark">
                <th scope="col" className="py-2 pr-3 sticky left-0 bg-green-dark">Marke</th>
                {marken[0].monate.map((m) => (
                  <th key={m.nr} scope="col" className="py-2 px-1 font-normal">{m.nr}<br />{monatKurz(m.zeitraum)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {marken.map((b) => (
                <tr key={b.brandId} className="border-b border-stone-dark/50 align-top">
                  <th scope="row" className="py-2 pr-3 text-left text-sm font-normal sticky left-0 bg-green-dark">
                    <Link href={`/admin/marken/${b.brandId}`} className="underline underline-offset-4 hover:text-bronze">{b.name}</Link>
                  </th>
                  {b.monate.map((m) => (
                    <td key={m.nr} className="py-2 px-1 whitespace-nowrap">
                      {m.stand === "leer" ? (
                        <span className="text-stone">–</span>
                      ) : (
                        <Link href={`/admin/abrechnung?monat=${m.zeitraum}`} className={`inline-block px-1.5 py-0.5 ${FARBE[m.stand]}`}>
                          {STAND_TEXT[m.stand]}
                        </Link>
                      )}
                      {m.auszahlung_ct ? <div className="text-stone mt-1">{euro(m.auszahlung_ct)}</div> : null}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-stone text-xs mt-6">
        „Offen“ heißt: Monat zu Ende, im Portal noch nicht finalisiert. „Bezahlt“ heißt: überwiesen. „Verrechnet“: abgerechnet, nichts
        auszuzahlen. „Vorab bezahlt“: Verkäufe vor dem 20.11.2026, außerhalb des Portals ausbezahlt. Der 30.11.2026 zählt in den Dezember.
      </p>
    </PageShell>
  );
}
