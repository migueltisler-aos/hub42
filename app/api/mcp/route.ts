import { bearer, bearbeite, RpcFehler, supabaseRpc } from "@/lib/partner-mcp";

export const dynamic = "force-dynamic";

/**
 * MCP-Endpunkt für Partner (Streamable HTTP, stateless). Einrichtung beim Partner:
 *   claude mcp add --transport http testkaufhaus https://www.tryhub42.de/api/mcp \
 *     --header "Authorization: Bearer <TOKEN>"
 * Token anlegen und sperren: supabase/partner_outreach_migration.sql.
 * Das Protokoll steht in lib/partner-mcp.ts.
 */

const MAX_BYTES = 256 * 1024;

const json = (body: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json", ...extra } });

export async function POST(req: Request) {
  const token = bearer(req.headers.get("authorization"));
  if (!token) return json({ error: "Authorization: Bearer <Token> fehlt" }, 401);

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return json({ error: "Server nicht eingerichtet" }, 500);

  const roh = await req.text();
  if (roh.length > MAX_BYTES) return json({ error: "Anfrage zu groß" }, 413);
  let nachricht: unknown;
  try {
    nachricht = JSON.parse(roh);
  } catch {
    return json({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Kein gültiges JSON" } }, 400);
  }

  const rpc = supabaseRpc(url, anonKey, token);

  // Jede Anfrage prüft das Token in der Datenbank, auch tools/list: ein
  // gesperrter Partner sieht sofort nichts mehr.
  let partner: string;
  try {
    partner = ((await rpc("crm_partner_wer", {})) as { partner: string }).partner;
  } catch (e) {
    if (e instanceof RpcFehler && e.code === "28000") return json({ error: "Token ungültig oder gesperrt" }, 401);
    console.error("MCP: Tokenprüfung fehlgeschlagen", e);
    return json({ error: "CRM nicht erreichbar" }, 502);
  }

  const liste = Array.isArray(nachricht) ? nachricht : [nachricht];
  const antworten = [];
  for (const n of liste) {
    if (!n || typeof n !== "object" || typeof (n as { method?: unknown }).method !== "string") {
      antworten.push({ jsonrpc: "2.0", id: null, error: { code: -32600, message: "Ungültige Anfrage" } });
      continue;
    }
    const a = await bearbeite(n as Parameters<typeof bearbeite>[0], rpc, partner);
    if (a) antworten.push(a);
  }

  if (antworten.length === 0) return new Response(null, { status: 202 });
  return json(Array.isArray(nachricht) ? antworten : antworten[0]);
}

// Kein Server-Stream und keine Sitzung: GET und DELETE sind laut Spezifikation dann 405.
export function GET() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}

export function DELETE() {
  return new Response(null, { status: 405, headers: { Allow: "POST" } });
}
