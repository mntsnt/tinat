import type { GeneratedFormPayload } from "./aiGenerator";

const FORM_DRAFT_KEY = "tinat_ai_form_draft_v1";
const STUDY_DRAFT_KEY = "tinat_ai_study_draft_v1";

export function saveAiDraftForBuilder(
  target: "form" | "study",
  payload: GeneratedFormPayload
): boolean {
  if (typeof window === "undefined") return false;
  try {
    const key = target === "study" ? STUDY_DRAFT_KEY : FORM_DRAFT_KEY;
    window.sessionStorage.setItem(key, JSON.stringify(payload));
    return true;
  } catch {
    return false;
  }
}

export function consumeAiDraftForBuilder(
  target: "form" | "study"
): GeneratedFormPayload | null {
  if (typeof window === "undefined") return null;
  try {
    const key = target === "study" ? STUDY_DRAFT_KEY : FORM_DRAFT_KEY;
    const raw = window.sessionStorage.getItem(key);
    if (!raw) return null;
    window.sessionStorage.removeItem(key);
    const parsed = JSON.parse(raw) as GeneratedFormPayload;
    if (!parsed || !Array.isArray(parsed.questions) || parsed.questions.length === 0) {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}
