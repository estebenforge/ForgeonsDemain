import { NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { currentUserId } from "@/lib/auth/guards";

const PRIVATE_HEADERS = { "Cache-Control": "private, no-store" };

export async function GET(request: Request) {
  const programId = new URL(request.url).searchParams.get("programId");
  if (!programId) {
    return NextResponse.json({ role: null }, { headers: PRIVATE_HEADERS });
  }

  const uid = await currentUserId();
  if (!uid) {
    return NextResponse.json({ role: null }, { headers: PRIVATE_HEADERS });
  }

  const role = await getStore().getRole(programId, uid);
  return NextResponse.json({ role }, { headers: PRIVATE_HEADERS });
}
