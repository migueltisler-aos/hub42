import Link from "next/link";
import QRCode from "qrcode";
import { ladeSendungMitChargen } from "@/lib/wareneingang";

export const dynamic = "force-dynamic";

export default async function SendungDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const sendung = await ladeSendungMitChargen(id);

  if (!sendung) {
    return (
      <div className="min-h-screen bg-green-dark flex items-center justify-center">
        <p className="text-cream font-mono">Paket nicht gefunden.</p>
      </div>
    );
  }

  const chargenMitQr = await Promise.all(
    sendung.chargen.map(async (c) => ({
      ...c,
      qr: await QRCode.toDataURL(c.charge_code, { margin: 1, width: 180 }),
    }))
  );

  return (
    <div className="min-h-screen bg-green-dark">
      <div className="max-w-3xl mx-auto px-4 sm:px-6 py-10">
        <Link href="/wareneingang" className="text-stone text-xs font-mono hover:text-bronze transition-colors">
          ← Wareneingang
        </Link>
        <h1
          className="text-cream text-4xl tracking-widest mt-3 mb-2"
          style={{ fontFamily: "var(--font-bebas)" }}
        >
          Paket vom {new Date(sendung.eingegangen_am).toLocaleDateString("de-DE")}
        </h1>
        <p className="text-stone text-xs font-mono mb-8">
          {sendung.dhl_tracking_nr ?? "kein DHL-Tracking"} · {sendung.standort_id} · erfasst von{" "}
          {sendung.eingegangen_von ?? "Unbekannt"}
        </p>

        <p className="text-stone text-xs font-mono mb-6">
          Nachbestellt wird je Marke im{" "}
          <Link href="/kasse" className="text-bronze hover:underline">
            Kassen-Dashboard
          </Link>
          , sobald der Bestand knapp wird.
        </p>

        <div className="space-y-6">
          {chargenMitQr.map((c) => (
            <div key={c.id} className="grid sm:grid-cols-[180px_1fr] gap-6 border border-stone-dark p-5">
              <div className="bg-sage-warm p-3 flex flex-col items-center text-center h-fit">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={c.qr} alt={`QR-Code für Charge ${c.charge_code}`} className="w-full" />
                <p className="text-green-dark text-[11px] font-mono mt-2">{c.charge_code}</p>
                <p className="text-stone-dark text-[9px] font-mono mt-1">Für Pufferlager-Etikett</p>
              </div>

              <div>
                <p className="text-cream text-lg">{c.artikel_name ?? c.ean}</p>
                <div className="space-y-1 text-sm font-mono mt-2">
                  <p className="text-stone">
                    EAN <span className="text-cream ml-2">{c.ean}</span>
                  </p>
                  <p className="text-stone">
                    Menge <span className="text-cream ml-2">{c.menge} Stk</span>
                  </p>
                  {c.mhd && (
                    <p className="text-stone">
                      MHD <span className="text-cream ml-2">{c.mhd}</span>
                    </p>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
