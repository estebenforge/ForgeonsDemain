import { NextRequest, NextResponse } from "next/server";
import { getStore } from "@/lib/db";
import { canEdit, canReadProgram } from "@/lib/auth/guards";
import { exportProgramToJson, exportProgramToMarkdown } from "@/lib/export";
import type { Program } from "@/types";

export const dynamic = "force-dynamic";

export async function GET(
  req: NextRequest,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const format = (req.nextUrl.searchParams.get("format") ?? "md").toLowerCase();
  const preview = req.nextUrl.searchParams.get("preview");
  const draft = req.nextUrl.searchParams.get("draft") === "1";

  const store = getStore();
  const program = await store.getProgramBySlug(slug);
  if (!program) {
    return NextResponse.json({ error: "Programme introuvable." }, { status: 404 });
  }

  const access = await canReadProgram(program, preview);
  if (!access.allowed) {
    return NextResponse.json({ error: "Programme introuvable." }, { status: 404 });
  }

  const allowDraft = draft && (canEdit(access.role) || access.isPreviewMode);
  const publishedSnapshot =
    !allowDraft && program.publishedVersionId
      ? await store.getVersion(program.publishedVersionId)
      : null;

  const targetProgram: Program = publishedSnapshot
    ? {
        ...program,
        version: publishedSnapshot.version,
        blocs: publishedSnapshot.blocs,
        avantPropos: publishedSnapshot.avantPropos,
        macroBudget: publishedSnapshot.macroBudget ?? program.macroBudget,
      }
    : program;

  const safeSlug = program.slug.replace(/[^a-z0-9-_]/gi, "-");

  if (format === "json") {
    const payload = exportProgramToJson(targetProgram);
    return new NextResponse(JSON.stringify(payload, null, 2), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeSlug}-v${payload.program.version}.json"`,
        "Cache-Control": "no-store",
      },
    });
  }

  if (format === "md" || format === "markdown") {
    const md = exportProgramToMarkdown(targetProgram);
    return new NextResponse(md, {
      status: 200,
      headers: {
        "Content-Type": "text/markdown; charset=utf-8",
        "Content-Disposition": `attachment; filename="${safeSlug}.md"`,
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json(
    { error: "Format non supporté (utilisez ?format=md ou ?format=json)." },
    { status: 400 },
  );
}
