import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Endpoint de santé Docker / Coolify : vérifie la connectivité DB réelle. */
export async function GET() {
  try {
    await getStore().ping();
    return NextResponse.json(
      { ok: true, status: "healthy" },
      { status: 200, headers: { "Cache-Control": "no-store" } },
    );
  } catch (err) {
    console.error("[health] DB ping failed:", err);
    return NextResponse.json(
      { ok: false, status: "unhealthy" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
