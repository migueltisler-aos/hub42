"use server";

import { cookies } from "next/headers";
import { rueckgaengig, setzeRegalplatz, zaehlen, type ZaehlArt } from "@/lib/zaehlung";

const wer = async () => (await cookies()).get("pipeline_user")?.value ?? "Team";

export async function zaehlAktion(art: ZaehlArt, brandId: string | null): Promise<{ ok: boolean; meldung?: string }> {
  if (!["besucher", "regal", "gekostet"].includes(art)) return { ok: false, meldung: "Unbekannte Zählart." };
  try {
    await zaehlen(art, brandId, await wer());
    return { ok: true };
  } catch (e) {
    return { ok: false, meldung: e instanceof Error ? e.message : String(e) };
  }
}

export async function rueckgaengigAktion(): Promise<{ art: ZaehlArt; brand_id: string | null } | null> {
  return rueckgaengig(await wer());
}

export async function regalplatzAktion(
  brandId: string,
  regal: number | null,
  boden: number | null,
): Promise<{ ok: boolean; meldung?: string }> {
  const gueltig = (n: number | null, max: number) => n == null || (Number.isInteger(n) && n >= 1 && n <= max);
  if (!gueltig(regal, 50) || !gueltig(boden, 20) || (regal == null) !== (boden == null)) {
    return { ok: false, meldung: "Regal 1–50 und Boden 1–20, beide oder keins." };
  }
  try {
    await setzeRegalplatz(brandId, regal, boden, await wer());
    return { ok: true };
  } catch (e) {
    return { ok: false, meldung: e instanceof Error ? e.message : String(e) };
  }
}
