import { NextResponse } from "next/server";
import { requireUser } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import { parseXLSForm } from "@/lib/xlsform";

export async function POST(request: Request) {
  const auth = await requireUser(request);
  if (!auth.ok) return auth.response;

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "A multipart form is required." }, { status: 400 });
  }

  const file = formData.get("file");
  const studyId = formData.get("studyId");
  if (!(file instanceof File)) return NextResponse.json({ error: "Upload an .xlsx file in field \"file\"." }, { status: 400 });
  if (typeof studyId !== "string" || !studyId.trim()) {
    return NextResponse.json({ error: "studyId is required." }, { status: 400 });
  }

  const study = await prisma.study.findUnique({ where: { id: studyId }, select: { id: true, researcherId: true } });
  if (!study) return NextResponse.json({ error: "Study not found." }, { status: 404 });
  if (study.researcherId !== auth.user.id) return NextResponse.json({ error: "Forbidden." }, { status: 403 });

  const parsed = parseXLSForm(await file.arrayBuffer());
  const errors = parsed.validation.filter((item) => item.severity === "error");
  if (errors.length) {
    return NextResponse.json({ success: false, validation: parsed.validation }, { status: 422 });
  }

  const schema = { ...parsed.schema, id: studyId };
  await prisma.study.update({
    where: { id: studyId },
    data: { formSchema: schema as object, formRevision: { increment: 1 } },
  });

  return NextResponse.json({ success: true, schema, validation: parsed.validation });
}
