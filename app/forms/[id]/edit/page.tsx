"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Plus, Save, Trash2 } from "lucide-react";
import { Button, ButtonLink } from "../../../components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "../../../components/ui/Card";
import { ImageUploadField } from "../../../components/ui/ImageUploadField";
import { DEFAULT_BANNER_ASPECT, normalizeBannerAspect, type BannerAspectRatio } from "@/lib/studyBanners";
import { FormAiGeneratorModal } from "../../components/FormAiGeneratorModal";
import { FormSkipLogicControl, type DraftSkipRule } from "../../components/FormSkipLogicControl";
import { parseFormSkipRule } from "@/lib/forms/skipLogic";

type EditableQuestion = {
  id: string;
  text: string;
  type: string;
  required: boolean;
  scaleMin?: number | null;
  scaleMax?: number | null;
  scaleMinLabel?: string | null;
  scaleMaxLabel?: string | null;
  imageUrl?: string | null;
  imageAspect?: "16:9" | "1:1" | "4:3" | "3:4";
  options: Array<{ text: string; imageUrl?: string | null }>;
  skipRule?: DraftSkipRule | null;
};

export default function EditFormPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [coverImageUrl, setCoverImageUrl] = useState<string | null>(null);
  const [coverImageAspect, setCoverImageAspect] = useState<BannerAspectRatio>(DEFAULT_BANNER_ASPECT);
  const [questions, setQuestions] = useState<EditableQuestion[]>([]);
  const [formStatus, setFormStatus] = useState("DRAFT");
  const [responsesCount, setResponsesCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");

  useEffect(() => {
    async function load() {
      const response = await fetch(`/api/forms/${params.id}`);
      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Unable to load form.");
        setLoading(false);
        return;
      }
      const form = data.form;
      setFormStatus(form.status);
      setResponsesCount(form._count?.responses ?? 0);
      setTitle(form.title || "");
      setDescription(form.description || "");
      setCoverImageUrl(form.coverImageUrl || null);
      setCoverImageAspect(normalizeBannerAspect(form.coverImageAspect));
      const rawQuestions = Array.isArray(form.questions) ? form.questions : [];
      setQuestions(rawQuestions.map((question: any, idx: number) => {
        const parsedRule = parseFormSkipRule(question.relevant, idx);
        const parentQuestion =
          parsedRule && parsedRule.dependsOnOrder >= 0 && parsedRule.dependsOnOrder < idx
            ? rawQuestions[parsedRule.dependsOnOrder]
            : null;
        return {
          id: question.id,
          text: question.text,
          type: question.type,
          required: question.required,
          scaleMin: question.scaleMin,
          scaleMax: question.scaleMax,
          scaleMinLabel: question.scaleMinLabel,
          scaleMaxLabel: question.scaleMaxLabel,
          imageUrl: question.imageUrl,
          imageAspect: question.imageAspect || "4:3",
          options: (question.options || []).map((option: any) => ({ text: option.text, imageUrl: option.imageUrl })),
          skipRule:
            parsedRule && parentQuestion
              ? {
                  dependsOnId: parentQuestion.id,
                  operator: parsedRule.operator,
                  value: parsedRule.value,
                }
              : null,
        };
      }));
      setLoading(false);
    }
    void load();
  }, [params.id]);

  async function save(saveAsDraft = false, publish = false) {
    setSaving(true);
    setError("");
    setSuccessMessage("");
    try {
      if (!saveAsDraft && !title.trim()) throw new Error("Form title is required.");
      if (!saveAsDraft && questions.length === 0) throw new Error("Add at least one question.");
      if (!saveAsDraft && questions.some((question) => !question.text.trim())) throw new Error("Every question requires text.");
      if (
        !saveAsDraft &&
        questions.some((question) =>
          ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "DROPDOWN"].includes(question.type) &&
          (question.options.length === 0 || question.options.some((option) => !option.text.trim()))
        )
      ) {
        throw new Error("Every choice question needs at least one completed option.");
      }
      const response = await fetch(`/api/forms/${params.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: title.trim(),
          description,
          coverImageUrl,
          coverImageAspect,
          saveAsDraft,
          ...(publish ? { status: "ACTIVE" } : {}),
          ...(responsesCount === 0
            ? {
                questions: questions.map((question, idx) => {
                  let skipRule: { dependsOnOrder: number; operator: string; value: string } | null = null;
                  if (question.skipRule && question.skipRule.value.trim()) {
                    const depIndex = questions.findIndex((item) => item.id === question.skipRule?.dependsOnId);
                    if (depIndex >= 0 && depIndex < idx) {
                      skipRule = {
                        dependsOnOrder: depIndex,
                        operator: question.skipRule.operator,
                        value: question.skipRule.value.trim(),
                      };
                    }
                  }
                  return {
                    text: question.text,
                    type: question.type,
                    required: question.required,
                    skipRule,
                    scaleMin: question.scaleMin,
                    scaleMax: question.scaleMax,
                    scaleMinLabel: question.scaleMinLabel,
                    scaleMaxLabel: question.scaleMaxLabel,
                    imageUrl: question.imageUrl,
                    imageAspect: question.imageAspect,
                    options: question.options.map((option) => option.text),
                    optionImages: question.options.map((option) => option.imageUrl || ""),
                  };
                }),
              }
            : {}),
        }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Failed to save form.");
      if (publish) {
        setFormStatus("ACTIVE");
        router.push(`/forms/${params.id}/responses`);
      } else if (saveAsDraft) {
        setSuccessMessage("Draft saved. Only you can access it until you publish.");
      } else {
        router.push(`/forms/${params.id}/responses`);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to save form.");
    } finally {
      setSaving(false);
    }
  }

  function addQuestion() {
    setQuestions((previous) => [
      ...previous,
      {
        id: `new_${Date.now()}`,
        text: "",
        type: "SHORT_TEXT",
        required: false,
        options: [],
      },
    ]);
  }

  if (loading) return <div className="px-4 py-20 text-center text-muted-foreground">Loading form editor...</div>;

  return (
    <div className="mx-auto w-full max-w-4xl px-4 py-8 md:px-8">
      <ButtonLink
        href={formStatus === "DRAFT" ? "/forms" : `/forms/${params.id}/responses`}
        variant="ghost"
        className="mb-6 gap-2"
      >
        <ArrowLeft className="h-4 w-4" /> {formStatus === "DRAFT" ? "Back to forms" : "Back to responses"}
      </ButtonLink>
      <Card>
        <CardHeader>
          <CardTitle>{formStatus === "DRAFT" ? "Continue editing draft" : "Edit form"}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {error && <p className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">{error}</p>}
          {successMessage && <p role="status" className="rounded-md border border-emerald-500/30 bg-emerald-500/5 px-3 py-2 text-sm text-emerald-700">{successMessage}</p>}
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold">Form title</span>
            <input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Form title"
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            />
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs font-semibold">Description</span>
            <textarea
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              placeholder="Form description or instructions (optional)"
              rows={3}
              className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
            />
          </label>
          <ImageUploadField
            label="Form cover image"
            value={coverImageUrl}
            aspect={coverImageAspect}
            onChange={(value, aspect) => { setCoverImageUrl(value); setCoverImageAspect(aspect); }}
          />
          <div className="space-y-4">
            {responsesCount > 0 && (
              <p className="rounded-md border border-border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
                Questions are locked because {responsesCount} {responsesCount === 1 ? "response has" : "responses have"} already been collected. You can still update the form title, description, and cover image.
              </p>
            )}
            {questions.map((question, index) => (
              <div key={question.id} className="rounded-lg border border-border p-4">
                <p className="mb-2 text-xs font-bold text-primary">QUESTION {index + 1}</p>
                <input
                  value={question.text}
                  disabled={responsesCount > 0}
                  onChange={(event) => setQuestions((prev) => prev.map((item) => item.id === question.id ? { ...item, text: event.target.value } : item))}
                  placeholder={`Question ${index + 1}`}
                  className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm disabled:opacity-70"
                />
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <select value={question.type} disabled={responsesCount > 0} onChange={(event) => setQuestions((prev) => prev.map((item) => {
                    if (item.id !== question.id) return item;
                    const type = event.target.value;
                    const hasOptions = ["SINGLE_CHOICE", "MULTIPLE_CHOICE", "DROPDOWN"].includes(type);
                    return {
                      ...item,
                      type,
                      options: hasOptions ? (item.options.length > 0 ? item.options : [{ text: "" }]) : [],
                    };
                  }))} className="rounded-md border border-border bg-background px-2 py-1.5 text-xs disabled:opacity-70">
                    {["SHORT_TEXT", "LONG_TEXT", "SINGLE_CHOICE", "MULTIPLE_CHOICE", "DROPDOWN", "LINEAR_SCALE", "YES_NO", "DATE", "NUMBER"].map((type) => <option key={type} value={type}>{type}</option>)}
                  </select>
                  <label className="flex items-center gap-2 text-xs"><input type="checkbox" disabled={responsesCount > 0} checked={question.required} onChange={(event) => setQuestions((prev) => prev.map((item) => item.id === question.id ? { ...item, required: event.target.checked } : item))} /> Required</label>
                  {formStatus === "DRAFT" && responsesCount === 0 && (
                    <button
                      type="button"
                      onClick={() => setQuestions((prev) => prev.filter((item) => item.id !== question.id))}
                      className="inline-flex items-center gap-1 text-xs text-destructive"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </button>
                  )}
                </div>
                {["SINGLE_CHOICE", "MULTIPLE_CHOICE", "DROPDOWN"].includes(question.type) && (
                  <div className="mt-3 space-y-2">
                    {question.options.map((option, optionIndex) => (
                      <input
                        key={optionIndex}
                        value={option.text}
                        disabled={responsesCount > 0}
                        placeholder={`Option ${optionIndex + 1}`}
                        onChange={(event) => setQuestions((prev) => prev.map((item) => item.id === question.id ? { ...item, options: item.options.map((value, idx) => idx === optionIndex ? { ...value, text: event.target.value } : value) } : item))}
                        className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm disabled:opacity-70"
                      />
                    ))}
                    {formStatus === "DRAFT" && responsesCount === 0 && (
                      <button
                        type="button"
                        onClick={() => setQuestions((prev) => prev.map((item) => item.id === question.id ? { ...item, options: [...item.options, { text: "" }] } : item))}
                        className="inline-flex items-center gap-1 text-xs text-primary"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add option
                      </button>
                    )}
                  </div>
                )}
                {index > 0 && (
                  <FormSkipLogicControl
                    disabled={responsesCount > 0}
                    priorQuestions={questions.slice(0, index).map((pq, pIdx) => ({
                      id: pq.id,
                      order: pIdx,
                      text: pq.text,
                      type: pq.type,
                      options: pq.options.map((opt) => opt.text),
                      scaleMin: pq.scaleMin,
                      scaleMax: pq.scaleMax,
                    }))}
                    rule={question.skipRule}
                    onChange={(nextRule) =>
                      setQuestions((prev) =>
                        prev.map((item) =>
                          item.id === question.id ? { ...item, skipRule: nextRule } : item
                        )
                      )
                    }
                  />
                )}
              </div>
            ))}
          </div>
          {responsesCount === 0 && (
            <div className="flex flex-wrap items-center gap-2">
              {formStatus === "DRAFT" && (
                <Button variant="outline" onClick={addQuestion} disabled={saving} className="gap-2">
                  <Plus className="h-4 w-4" /> Add question
                </Button>
              )}
              <FormAiGeneratorModal
                disabled={saving}
                entityLabel="form"
                hasExistingQuestions={questions.some((q) => Boolean(q.text.trim()))}
                onApply={({ mode, title: aiTitle, description: aiDesc, questions: aiQuestions }) => {
                  const now = Date.now();
                  const mappedIds = aiQuestions.map((_, idx) => `new_ai_${now}_${idx}`);
                  const mapped: EditableQuestion[] = aiQuestions.map((q, idx) => ({
                    id: mappedIds[idx],
                    text: q.text,
                    type: q.type,
                    required: q.required,
                    scaleMin: q.scaleMin,
                    scaleMax: q.scaleMax,
                    scaleMinLabel: q.scaleMinLabel,
                    scaleMaxLabel: q.scaleMaxLabel,
                    options: q.options.map((text) => ({ text })),
                    skipRule:
                      q.showIf &&
                      q.showIf.dependsOnOrder >= 0 &&
                      q.showIf.dependsOnOrder < idx &&
                      mappedIds[q.showIf.dependsOnOrder]
                        ? {
                            dependsOnId: mappedIds[q.showIf.dependsOnOrder],
                            operator: q.showIf.operator,
                            value: q.showIf.value,
                          }
                        : null,
                  }));
                  if (!title.trim() && aiTitle) setTitle(aiTitle);
                  if (!description.trim() && aiDesc) setDescription(aiDesc);
                  setQuestions((prev) =>
                    mode === "append"
                      ? [...prev.filter((q) => q.text.trim().length > 0), ...mapped]
                      : mapped
                  );
                }}
              />
            </div>
          )}
          <div className="flex flex-wrap gap-2">
            {formStatus === "DRAFT" ? (
              <>
                <Button variant="outline" onClick={() => save(true)} disabled={saving} className="gap-2">
                  <Save className="h-4 w-4" /> {saving ? "Saving..." : "Save draft"}
                </Button>
                <Button onClick={() => save(false, true)} disabled={saving} className="gap-2">
                  <Save className="h-4 w-4" /> {saving ? "Publishing..." : "Publish form"}
                </Button>
              </>
            ) : (
              <Button onClick={() => save()} disabled={saving} className="gap-2">
                <Save className="h-4 w-4" /> {saving ? "Saving..." : "Save changes"}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
