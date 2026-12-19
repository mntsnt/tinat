import { GraphBuilder } from "../GraphBuilder";

export default async function GraphBuilderPage({
  searchParams,
}: {
  searchParams: Promise<{ studyId?: string; source?: string }>;
}) {
  const resolved = await searchParams;
  const initialStudyId = typeof resolved.studyId === "string" ? resolved.studyId : undefined;
  const initialDatasetSource = typeof resolved.source === "string" ? resolved.source : undefined;
  return (
    <GraphBuilder
      initialStudyId={initialStudyId}
      initialDatasetSource={initialDatasetSource}
    />
  );
}
