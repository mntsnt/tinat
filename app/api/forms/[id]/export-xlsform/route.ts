import { NextResponse } from "next/server";
import { requireUser } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import { exportXLSForm } from "@/lib/xlsform";
import type { FieldFormSchema } from "@/lib/fieldCollection";

export async function GET(_request: Request, props: { params: Promise<{ id: string }> }) {
  const auth = await requireUser(_request);
  if (!auth.ok) return auth.response;
  const { id } = await props.params;
  const study = await prisma.study.findUnique({
    where: { id },
    select: { id: true, title: true, researcherId: true, formSchema: true, formRevision: true, questions: { include: { options: true }, orderBy: { order: "asc" } } },
  });
  if (!study) return NextResponse.json({ error: "Study not found." }, { status: 404 });
  if (study.researcherId !== auth.user.id) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const schema = (study.formSchema as unknown as FieldFormSchema | null) || {
    id: study.id,
    title: { default: study.title, en: study.title },
    revision: study.formRevision,
    languages: ["en"],
    questions: study.questions.map((question) => ({
      id: question.id,
      name: question.id,
      type: question.type === "NUMBER" ? "integer" as const : "text" as const,
      label: { default: question.text, en: question.text },
      required: question.required,
    })),
  };
  const buffer = exportXLSForm(schema);
  return new NextResponse(buffer as unknown as BodyInit, {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${study.title.replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase()}-xlsform.xlsx"`,
    },
  });
}
