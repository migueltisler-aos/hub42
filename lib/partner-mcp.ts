// MCP-Server für Partner, die mit eigenem Claude Code Cold-Mails verschicken
// (zuerst BIFI). Stateless nach Streamable HTTP: jede Anfrage ein POST mit
// JSON-RPC, die Antwort als JSON, kein SSE, keine Session.
//
// Das Protokoll steht hier ohne Abhängigkeit, damit es sich ohne Netz testen
// lässt (lib/partner-mcp.test.ts). Die Route app/api/mcp reicht nur das Token
// und den RPC-Aufruf herein.
//
// Sicherheit liegt in der Datenbank, nicht hier: jedes Werkzeug ruft eine
// Funktion aus supabase/partner_outreach_migration.sql mit dem Anon-Key, und
// die prüft das Token selbst. Diese Datei kennt keinen Service-Role-Key.

export const PROTOKOLL_VERSIONEN = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"] as const;

/** Ruft eine Postgres-Funktion; wirft RpcFehler mit dem Text aus der Datenbank. */
export type Rpc = (name: string, args: Record<string, unknown>) => Promise<unknown>;

export class RpcFehler extends Error {
  constructor(message: string, readonly code?: string) {
    super(message);
  }
}

type JsonRpcAnfrage = { jsonrpc: "2.0"; id?: string | number | null; method: string; params?: Record<string, unknown> };
type JsonRpcAntwort =
  | { jsonrpc: "2.0"; id: string | number | null; result: unknown }
  | { jsonrpc: "2.0"; id: string | number | null; error: { code: number; message: string } };

export const ANLEITUNG = `CRM des Testkaufhaus. Ihr schreibt Hersteller an, die auch Ralf, Miguel oder Anke anschreiben könnten; dieses CRM verhindert, dass jemand doppelt Post bekommt.

Ablauf je Mail, ohne Ausnahme:
1. Vor dem Schreiben kontakt_pruefen mit Mailadresse, Website und Markenname. Nur bei status "frei" weiter. Bei "belegt" die Marke auslassen und den Treffer nennen, nie eine andere Adresse derselben Firma versuchen.
2. Direkt nach dem Senden versand_eintragen mit genau dem gesendeten Betreff und Text. Lehnt es ab, hat jemand die Marke in der Zwischenzeit angeschrieben: melden, nichts weiter senden.
3. Kommt eine Antwort, antwort_eintragen mit der Art. Bittet jemand um keinen weiteren Kontakt, Art "stopp": die Adresse ist dann für alle Versender gesperrt.

Regeln: nur eine Erstmail je Marke, keine Nachfassmails. Keine Marken mit breiter Listung im Lebensmittel- oder Drogeriehandel. Den Stand der eigenen Kontakte zeigt meine_kontakte.`;

export const WERKZEUGE = [
  {
    name: "kontakt_pruefen",
    title: "Kontakt prüfen",
    description:
      "Prüft vor dem Versand, ob ein Hersteller schon im CRM steht oder angeschrieben wurde: über Mailadresse, Domain (auch der Website) und Markenname, dazu die Sperrliste. Gibt status frei oder belegt zurück, bei belegt mit Marke, Stufe, Besitzer und Datum des letzten Kontakts.",
    inputSchema: {
      type: "object",
      properties: {
        email: { type: "string", description: "Mailadresse, an die geschrieben werden soll" },
        website: { type: "string", description: "Website der Marke, z. B. marke.de" },
        marke: { type: "string", description: "Name der Marke" },
      },
    },
    annotations: { readOnlyHint: true },
    rpc: "crm_partner_pruefen",
    args: (a: Record<string, unknown>) => ({ p_email: a.email, p_website: a.website, p_name: a.marke }),
  },
  {
    name: "versand_eintragen",
    title: "Versand eintragen",
    description:
      "Trägt eine gesendete Erstmail ins CRM ein und legt die Marke an, falls sie fehlt. Prüft vorher ein zweites Mal; ist der Kontakt inzwischen belegt, kommt ok false mit den Treffern zurück.",
    inputSchema: {
      type: "object",
      properties: {
        email: { type: "string", description: "Empfängeradresse" },
        marke: { type: "string", description: "Name der Marke" },
        betreff: { type: "string", description: "Betreff wie gesendet" },
        text: { type: "string", description: "Mailtext wie gesendet" },
        website: { type: "string" },
        ansprechpartner: { type: "string", description: "Name der angeschriebenen Person" },
        message_id: { type: "string", description: "Message-ID der gesendeten Mail, schützt vor doppeltem Eintrag" },
        gesendet_am: { type: "string", description: "ISO-Zeitpunkt des Versands, Standard jetzt" },
      },
      required: ["email", "marke", "betreff", "text"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false },
    rpc: "crm_partner_gesendet",
    args: (a: Record<string, unknown>) => ({
      p_email: a.email, p_name: a.marke, p_betreff: a.betreff, p_text: a.text, p_website: a.website,
      p_ansprechpartner: a.ansprechpartner, p_message_id: a.message_id, p_gesendet_am: a.gesendet_am,
    }),
  },
  {
    name: "antwort_eintragen",
    title: "Antwort eintragen",
    description:
      "Vermerkt eine Antwort auf eine eigene Mail. Die Marke springt im CRM auf die Stufe Antwort. Art stopp setzt die Adresse auf die Sperrliste für alle Versender.",
    inputSchema: {
      type: "object",
      properties: {
        email: { type: "string", description: "Adresse, von der die Antwort kam" },
        art: { type: "string", enum: ["interesse", "preis", "spaeter", "nein", "stopp"] },
        am: { type: "string", description: "ISO-Zeitpunkt der Antwort, Standard jetzt" },
      },
      required: ["email"],
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    rpc: "crm_partner_antwort",
    args: (a: Record<string, unknown>) => ({ p_email: a.email, p_art: a.art, p_am: a.am }),
  },
  {
    name: "meine_kontakte",
    title: "Meine Kontakte",
    description:
      "Alle Marken, die ihr angeschrieben habt, mit Stufe im CRM, Antwort und nächster Aktion. nur_offen blendet Kunde, Verloren und Gesperrt aus.",
    inputSchema: { type: "object", properties: { nur_offen: { type: "boolean" } } },
    annotations: { readOnlyHint: true },
    rpc: "crm_partner_meine",
    args: (a: Record<string, unknown>) => ({ p_nur_offen: a.nur_offen === true }),
  },
] as const;

/** Leere Strings und fehlende Felder gehen nicht an die Datenbank, dort gilt dann der Standard. */
function ohneLeere(args: Record<string, unknown>): Record<string, unknown> {
  return Object.fromEntries(Object.entries(args).filter(([, v]) => v !== undefined && v !== null && v !== ""));
}

/**
 * Bearbeitet eine JSON-RPC-Nachricht. null heißt: Benachrichtigung, keine Antwort.
 * Das Token ist zu diesem Zeitpunkt schon geprüft (Route), rpc trägt es.
 */
export async function bearbeite(n: JsonRpcAnfrage, rpc: Rpc, partner: string): Promise<JsonRpcAntwort | null> {
  const id = n.id ?? null;
  const ok = (result: unknown): JsonRpcAntwort => ({ jsonrpc: "2.0", id, result });
  const fehler = (code: number, message: string): JsonRpcAntwort => ({ jsonrpc: "2.0", id, error: { code, message } });

  if (n.id === undefined) return null; // notifications/initialized und andere Benachrichtigungen

  switch (n.method) {
    case "initialize": {
      const gewuenscht = String(n.params?.protocolVersion ?? "");
      const version = (PROTOKOLL_VERSIONEN as readonly string[]).includes(gewuenscht) ? gewuenscht : PROTOKOLL_VERSIONEN[0];
      return ok({
        protocolVersion: version,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "testkaufhaus-crm", title: `Testkaufhaus CRM (${partner})`, version: "1.0.0" },
        instructions: ANLEITUNG,
      });
    }
    case "ping":
      return ok({});
    case "tools/list":
      return ok({
        tools: WERKZEUGE.map(({ name, title, description, inputSchema, annotations }) => ({ name, title, description, inputSchema, annotations })),
      });
    case "tools/call": {
      const name = String(n.params?.name ?? "");
      const w = WERKZEUGE.find((x) => x.name === name);
      if (!w) return fehler(-32602, `Unbekanntes Werkzeug: ${name}`);
      const a = (n.params?.arguments ?? {}) as Record<string, unknown>;
      try {
        const ergebnis = await rpc(w.rpc, ohneLeere(w.args(a)));
        const abgelehnt = typeof ergebnis === "object" && ergebnis !== null && (ergebnis as { ok?: unknown }).ok === false;
        const strukturiert = Array.isArray(ergebnis) ? { kontakte: ergebnis } : typeof ergebnis === "object" && ergebnis ? ergebnis : undefined;
        return ok({
          content: [{ type: "text", text: JSON.stringify(ergebnis, null, 2) }],
          ...(strukturiert ? { structuredContent: strukturiert } : {}),
          isError: abgelehnt,
        });
      } catch (e) {
        const text = e instanceof RpcFehler ? e.message : "CRM nicht erreichbar, bitte später erneut versuchen.";
        return ok({ content: [{ type: "text", text }], isError: true });
      }
    }
    default:
      return fehler(-32601, `Methode nicht unterstützt: ${n.method}`);
  }
}

/** Liest den Bearer-Token aus dem Authorization-Header. */
export function bearer(header: string | null): string | null {
  const m = header?.match(/^Bearer\s+(\S+)$/i);
  return m ? m[1] : null;
}

/** PostgREST-Aufruf einer Funktion mit dem Anon-Key. Das Token geht als p_token mit. */
export function supabaseRpc(url: string, anonKey: string, token: string, f: typeof fetch = fetch): Rpc {
  return async (name, args) => {
    const r = await f(`${url}/rest/v1/rpc/${name}`, {
      method: "POST",
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ p_token: token, ...args }),
      cache: "no-store",
    });
    const body = await r.text();
    if (!r.ok) {
      let message = `HTTP ${r.status}`;
      let code: string | undefined;
      try {
        const j = JSON.parse(body) as { message?: string; code?: string };
        message = j.message ?? message;
        code = j.code;
      } catch {}
      throw new RpcFehler(message, code);
    }
    return body ? JSON.parse(body) : null;
  };
}
