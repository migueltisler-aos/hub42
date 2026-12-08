import { test } from "node:test";
import assert from "node:assert/strict";
import { bearer, bearbeite, RpcFehler, supabaseRpc, WERKZEUGE, type Rpc } from "./partner-mcp";

const aufrufe: { name: string; args: Record<string, unknown> }[] = [];
const rpc: Rpc = async (name, args) => {
  aufrufe.push({ name, args });
  if (name === "crm_partner_gesendet" && args.p_email === "belegt@marke.de") return { ok: false, grund: "belegt" };
  if (name === "crm_partner_meine") return [{ marke: "A" }];
  if (name === "crm_partner_antwort") throw new RpcFehler("Art muss interesse, preis, spaeter, nein oder stopp sein", "22023");
  return { status: "frei", treffer: [] };
};

test("initialize nennt die gewünschte Version, sonst die neueste", async () => {
  const a = (await bearbeite({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18" } }, rpc, "bifi")) as { result: { protocolVersion: string; instructions: string } };
  assert.equal(a.result.protocolVersion, "2025-06-18");
  assert.match(a.result.instructions, /keine Nachfassmails/);
  const b = (await bearbeite({ jsonrpc: "2.0", id: 2, method: "initialize", params: { protocolVersion: "1999-01-01" } }, rpc, "bifi")) as { result: { protocolVersion: string } };
  assert.equal(b.result.protocolVersion, "2025-11-25");
});

test("Benachrichtigung bekommt keine Antwort", async () => {
  assert.equal(await bearbeite({ jsonrpc: "2.0", method: "notifications/initialized" }, rpc, "bifi"), null);
});

test("tools/list zeigt vier Werkzeuge ohne interne Felder", async () => {
  const a = (await bearbeite({ jsonrpc: "2.0", id: 3, method: "tools/list" }, rpc, "bifi")) as { result: { tools: Record<string, unknown>[] } };
  assert.deepEqual(a.result.tools.map((t) => t.name), ["kontakt_pruefen", "versand_eintragen", "antwort_eintragen", "meine_kontakte"]);
  assert.ok(a.result.tools.every((t) => !("rpc" in t) && !("args" in t)));
});

test("tools/call reicht nur gesetzte Felder an die Funktion", async () => {
  aufrufe.length = 0;
  await bearbeite({ jsonrpc: "2.0", id: 4, method: "tools/call", params: { name: "kontakt_pruefen", arguments: { email: "info@marke.de", website: "" } } }, rpc, "bifi");
  assert.deepEqual(aufrufe[0], { name: "crm_partner_pruefen", args: { p_email: "info@marke.de" } });
});

test("abgelehnter Versand ist isError, mit Treffer im Text", async () => {
  const a = (await bearbeite({ jsonrpc: "2.0", id: 5, method: "tools/call", params: { name: "versand_eintragen", arguments: { email: "belegt@marke.de", marke: "M", betreff: "B", text: "T" } } }, rpc, "bifi")) as { result: { isError: boolean; content: { text: string }[] } };
  assert.equal(a.result.isError, true);
  assert.match(a.result.content[0].text, /belegt/);
});

test("Fehler der Datenbank kommt als Werkzeugfehler mit ihrem Text", async () => {
  const a = (await bearbeite({ jsonrpc: "2.0", id: 6, method: "tools/call", params: { name: "antwort_eintragen", arguments: { email: "x@y.de", art: "vielleicht" } } }, rpc, "bifi")) as { result: { isError: boolean; content: { text: string }[] } };
  assert.equal(a.result.isError, true);
  assert.match(a.result.content[0].text, /Art muss/);
});

test("meine_kontakte liefert die Liste strukturiert", async () => {
  const a = (await bearbeite({ jsonrpc: "2.0", id: 7, method: "tools/call", params: { name: "meine_kontakte", arguments: {} } }, rpc, "bifi")) as { result: { structuredContent: { kontakte: unknown[] } } };
  assert.equal(a.result.structuredContent.kontakte.length, 1);
});

test("unbekanntes Werkzeug und unbekannte Methode", async () => {
  const a = (await bearbeite({ jsonrpc: "2.0", id: 8, method: "tools/call", params: { name: "alles_loeschen" } }, rpc, "bifi")) as { error: { code: number } };
  assert.equal(a.error.code, -32602);
  const b = (await bearbeite({ jsonrpc: "2.0", id: 9, method: "resources/list" }, rpc, "bifi")) as { error: { code: number } };
  assert.equal(b.error.code, -32601);
});

test("Bearer-Token", () => {
  assert.equal(bearer("Bearer abc123"), "abc123");
  assert.equal(bearer("bearer abc123"), "abc123");
  assert.equal(bearer("Basic abc"), null);
  assert.equal(bearer(null), null);
});

test("supabaseRpc schickt Token mit und liest den Datenbankfehler", async () => {
  let gesendet: { url: string; body: string } | null = null;
  const f = (async (url: string, init: RequestInit) => {
    gesendet = { url, body: String(init.body) };
    return new Response(JSON.stringify({ code: "28000", message: "partner: Token ungültig oder gesperrt" }), { status: 400 });
  }) as unknown as typeof fetch;
  await assert.rejects(supabaseRpc("https://x.supabase.co", "anon", "tok", f)("crm_partner_wer", {}), (e: RpcFehler) => e.code === "28000");
  assert.equal(gesendet!.url, "https://x.supabase.co/rest/v1/rpc/crm_partner_wer");
  assert.deepEqual(JSON.parse(gesendet!.body), { p_token: "tok" });
});

test("jedes Werkzeug zeigt auf eine Funktion der Migration", () => {
  for (const w of WERKZEUGE) assert.match(w.rpc, /^crm_partner_(pruefen|gesendet|antwort|meine)$/);
});
