import { DrugLookupField } from "@/app/components/drugs/DrugLookupField";

export default function DrugReferencePage() {
  return (
    <main className="mx-auto w-full max-w-4xl px-4 py-8 sm:px-6">
      <div className="mb-6">
        <p className="text-sm font-semibold uppercase tracking-wide text-primary">Research tool</p>
        <h1 className="mt-1 text-3xl font-bold">Drug reference</h1>
        <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
          Resolve clinical names to RxNorm identities and inspect available openFDA label information.
        </p>
      </div>
      <DrugLookupField />
    </main>
  );
}
