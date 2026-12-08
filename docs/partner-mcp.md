# CRM-Zugang für Partner (MCP)

Ein Partner, der mit eigenem Claude Code Cold-Mails verschickt, prüft und trägt
über diesen Zugang ins Testkaufhaus-CRM ein. Erster Partner: BIFI.

## Was der Partner kann

| Werkzeug | Macht |
| --- | --- |
| `kontakt_pruefen` | Mailadresse, Domain, Website und Markenname gegen CRM, Mail-Log und Sperrliste: `frei` oder `belegt` |
| `versand_eintragen` | Erstmail ins Log, Marke anlegen (Segment und Besitzer aus dem Token), prüft unter Sperre ein zweites Mal |
| `antwort_eintragen` | Antwort auf eigene Mail, Marke springt auf „Antwort“; Art `stopp` sperrt die Adresse für alle |
| `meine_kontakte` | eigene Marken mit Stufe, Antwort, nächster Aktion |

Nicht möglich: fremde Mailtexte lesen, fremde Marken ändern, Kasse, Bestand,
Bewerbungen oder andere Tabellen. Frei ist eine Marke nur, wenn sie nie
Kontakt hatte, auf Recherche steht und dem Besitzer des Partners gehört; eine
von Ralf oder Miguel reservierte Marke ist belegt.

## Einrichten (Hub42, einmal)

1. `supabase/partner_outreach_migration.sql` im SQL Editor ausführen.
2. Token anlegen, im SQL Editor:
   `select public.crm_partner_token_neu('bifi', 'Anke', 'BIFI Research <bifi.research@…>');`
3. Den Wert über einen Passwortmanager weitergeben. Ein neuer Aufruf macht das alte Token ungültig.

Sperren: `update privat.partner_token set aktiv = false where partner = 'bifi';`
Protokoll aller Aufrufe: `select * from privat.partner_protokoll order by am desc;`

## Einrichten (Partner)

```
claude mcp add --transport http testkaufhaus https://www.tryhub42.de/api/mcp --header "Authorization: Bearer <TOKEN>"
```

Danach in Claude Code `/mcp`: der Server `testkaufhaus` zeigt vier Werkzeuge.
Der Server bringt seine Regeln selbst mit. Zusätzlich in die `CLAUDE.md` des Partners:

```
## Testkaufhaus-CRM
- Vor jeder Cold-Mail kontakt_pruefen mit Mailadresse, Website und Markenname. Nur bei "frei" schreiben.
- Direkt nach dem Senden versand_eintragen mit Betreff und Text wie gesendet.
- Antworten mit antwort_eintragen; wer keinen Kontakt will, Art "stopp".
- Eine Erstmail je Marke, keine Nachfassmails. Keine Marken mit breiter Handelslistung.
```

## Technik

- Route `app/api/mcp/route.ts`, Protokoll in `lib/partner-mcp.ts` (Streamable HTTP, stateless, JSON-Antworten).
- Die Route nutzt nur den Anon-Key. Jede Anfrage prüft das Token in der Datenbank (`crm_partner_wer`), die Funktionen prüfen es noch einmal.
- Tests: `pnpm test` (lib/partner-mcp.test.ts). Die SQL-Funktionen wurden am 08.12.2026 in einer zurückgerollten Transaktion gegen die Live-Datenbank geprüft.
