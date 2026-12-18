import { GraphBuilder } from "../GraphBuilder";

export default async function GraphBuilderPage({
  searchParams,
}: {
  searchParams: Promise<{ studyId?: string }>;
}) {
  const resolved = await searchParams;
  const initialStudyId = typeof resolved.studyId === "string" ? resolved.studyId : undefined;
  return <GraphBuilder initialStudyId={initialStudyId} />;
}
