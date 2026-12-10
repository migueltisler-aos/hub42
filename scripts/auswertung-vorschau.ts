// Vorschau der Auswertungsmails StartUp für eine Marke, als HTML und Text auf der Konsole.
// KEIN VERSAND. Liest nur.
//
//   pnpm auswertung:vorschau <brand_id> woche [YYYY-MM-DD Montag] [--stufe 01|02] [--html datei.html]
//   pnpm auswertung:vorschau <brand_id> monat [YYYY-MM]           [--stufe 01|02] [--html datei.html]
import dotenv from "dotenv";
import { writeFileSync } from "node:fs";

// ENV_DATEI erlaubt den Lauf aus einem Worktree, z. B. ENV_DATEI=../../../.env.local
dotenv.config({ path: process.env.ENV_DATEI ?? ".env.local" });

async function main() {
  const { monatsVorschau, wochenVorschau } = await import("@/lib/auswertung-mail");
  const { montagVorwoche } = await import("@/lib/auswertung-mail-model");
  const args = process.argv.slice(2);
  const opt = (name: string) => {
    const i = args.indexOf(`--${name}`);
    if (i < 0) return null;
    const v = args[i + 1] ?? null;
    args.splice(i, 2);
    return v;
  };
  const stufe = opt("stufe");
  const htmlDatei = opt("html");
  const [brandId, art = "woche", wann] = args;
  if (!brandId) {
    console.error("Aufruf: pnpm auswertung:vorschau <brand_id> woche|monat [Montag|YYYY-MM] [--stufe 01|02] [--html datei.html]");
    process.exit(1);
  }
  const heute = new Date().toLocaleString("sv-SE", { timeZone: "Europe/Berlin" }).slice(0, 10);
  const mail =
    art === "monat"
      ? await monatsVorschau(brandId, wann ?? heute.slice(0, 7), stufe)
      : await wochenVorschau(brandId, wann ?? montagVorwoche(heute), stufe);

  console.log(`Betreff: ${mail.betreff}\n`);
  console.log(mail.text);
  if (mail.offen.length) console.log(`\nOffen vor einem Versand:\n${mail.offen.map((o) => `- ${o}`).join("\n")}`);
  if (htmlDatei) {
    writeFileSync(htmlDatei, mail.html, "utf8");
    console.log(`\nHTML: ${htmlDatei}`);
  } else {
    console.log(`\n--- HTML ---\n${mail.html}`);
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
