// Zugangslink aus Angebot oder Login-Mail: 14 Tage gültig, mehrfach nutzbar (lib/zugangslink.ts).
import { NextResponse, type NextRequest } from "next/server";
import { zugangslinkEinloesen } from "@/lib/zugangslink";

export const dynamic = "force-dynamic";

export async function GET(request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const r = await zugangslinkEinloesen(token);
  if (r.ok) return NextResponse.redirect(new URL(r.ziel, request.url));
  return NextResponse.redirect(new URL(`/marke/login?link=${r.grund}`, request.url));
}
