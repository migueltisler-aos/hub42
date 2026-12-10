import { notFound } from "next/navigation";
import { getSupabaseAdmin } from "@/lib/supabase-admin";
import { monatsVorschau, wochenVorschau } from "@/lib/auswertung-mail";
import { montagVorwoche, type MailVorschau } from "@/lib/auswertung-mail-model";
import { PageShell } from "../../../../_components/ui/surfaces";

export const dynamic = "force-dynamic";

const feld =
  "w-full min-h-11 bg-green-dark/70 border border-stone-dark text-cream text-sm px-3 py-2 focus:outline-none focus:border-bronze";
const label = "block text-stone text-xs font-mono uppercase tracking-widest mb-1";
const knopf = "px-4 py-2 min-h-11 bg-bronze text-green-dark text-sm font-semibold hover:bg-bronze-light";

type Params = { art?: string; stufe?: string; montag?: string; monat?: string; hauptgrund?: string; preisbefund?: string };

/**
 * Vorschau der Auswertungsmails StartUp (Funnel v2, Abschnitt 7) für eine Marke.
 * NUR VORSCHAU: kein Versand, kein Cron, kein Mailweg. Betreff, Text und HTML
 * entstehen aus den echten Daten der Marke.
 */
export default async function AuswertungVorschau({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<Params> }) {
  const { id } = await params;
  const q = await searchParams;
  const { data: marke } = await getSupabaseAdmin().from("pipeline_brands").select("name").eq("id", id).maybeSingle();
  if (!marke) notFound();

  const heute = new Date().toLocaleString("sv-SE", { timeZone: "Europe/Berlin" }).slice(0, 10);
  const [j, m] = heute.split("-").map(Number);
  const vormonat = m === 1 ? `${j - 1}-12` : `${j}-${String(m - 1).padStart(2, "0")}`;
  const art = q.art === "monat" ? "monat" : "woche";
  const montag = /^\d{4}-\d{2}-\d{2}$/.test(q.montag ?? "") ? q.montag! : montagVorwoche(heute);
  const monat = /^\d{4}-\d{2}$/.test(q.monat ?? "") ? q.monat! : vormonat;
  const stufe = ["01", "02", "03"].includes(q.stufe ?? "") ? q.stufe! : "";

  let mail: MailVorschau | null = null;
  let fehler: string | null = null;
  try {
    mail =
      art === "woche"
        ? await wochenVorschau(id, montag, stufe || null)
        : await monatsVorschau(id, monat, stufe || null, { hauptgrund: q.hauptgrund || null, preisbefund: q.preisbefund || null });
  } catch (e) {
    fehler = e instanceof Error ? e.message : typeof e === "object" && e && "message" in e ? String((e as { message: unknown }).message) : String(e);
  }

  return (
    <PageShell
      eyebrow="Auswertungsmail · Vorschau, kein Versand"
      title={marke.name as string}
      breit
      back={{ href: `/admin/marken/${id}`, label: "Zur Marke" }}
    >
      <form method="get" className="grid sm:grid-cols-3 gap-4 mb-6 border border-stone-dark bg-green-mid/30 p-5">
        <div>
          <label className={label}>Art</label>
          <select name="art" defaultValue={art} className={feld}>
            <option value="woche">Wochenauswertung</option>
            <option value="monat">Monatsauswertung</option>
          </select>
        </div>
        <div>
          <label className={label}>Stufe (leer = aus der Zustimmung)</label>
          <select name="stufe" defaultValue={stufe} className={feld}>
            <option value="">aus der Zustimmung</option>
            <option value="01">01 Entdecker</option>
            <option value="02">02 Entscheider</option>
          </select>
        </div>
        <div>
          <label className={label}>Woche ab Montag / Monat</label>
          <div className="grid grid-cols-2 gap-2">
            <input name="montag" type="date" defaultValue={montag} className={feld} />
            <input name="monat" type="month" defaultValue={monat} className={feld} />
          </div>
        </div>
        <div className="sm:col-span-3 grid sm:grid-cols-2 gap-4">
          <div>
            <label className={label}>Warum (Befund BIFI, nur Stufe 02)</label>
            <input name="hauptgrund" defaultValue={q.hauptgrund ?? ""} className={feld} />
          </div>
          <div>
            <label className={label}>Preis (Befund BIFI, nur Stufe 02)</label>
            <input name="preisbefund" defaultValue={q.preisbefund ?? ""} className={feld} />
          </div>
        </div>
        <div className="sm:col-span-3"><button className={knopf}>Vorschau erzeugen</button></div>
      </form>

      {fehler && <p className="mb-6 border-l-4 border-amber-300 bg-green-mid/40 px-4 py-3 text-cream text-sm">Fehler: {fehler}</p>}

      {mail && (
        <>
          <p className="text-stone text-xs font-mono uppercase tracking-widest mb-1">Betreff</p>
          <p className="text-cream text-lg mb-4">{mail.betreff}</p>
          {mail.offen.length > 0 && (
            <div className="mb-6 border-l-4 border-amber-300 bg-green-mid/40 px-4 py-3 text-cream text-sm">
              <strong>Vor einem Versand offen:</strong>
              <ul className="list-disc pl-5 mt-1">
                {mail.offen.map((o) => <li key={o}>{o}</li>)}
              </ul>
            </div>
          )}
          <div className="grid lg:grid-cols-2 gap-6">
            <div>
              <p className="text-stone text-xs font-mono uppercase tracking-widest mb-1">HTML</p>
              <iframe title="HTML-Vorschau" srcDoc={mail.html} sandbox="" className="w-full h-[520px] bg-white border border-stone-dark" />
            </div>
            <div>
              <p className="text-stone text-xs font-mono uppercase tracking-widest mb-1">Text</p>
              <pre className="whitespace-pre-wrap text-cream text-sm border border-stone-dark p-4 h-[520px] overflow-auto">{mail.text}</pre>
            </div>
          </div>
        </>
      )}
    </PageShell>
  );
}
