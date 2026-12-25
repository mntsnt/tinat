export const INN_NORMALIZATION_ALIASES: Record<string, string> = {
  paracetamol: "acetaminophen",
  salbutamol: "albuterol",
  adrenaline: "epinephrine",
  noradrenaline: "norepinephrine",
  lignocaine: "lidocaine",
  frusemide: "furosemide",
  glibenclamide: "glyburide",
  pethidine: "meperidine",
  "co-trimoxazole": "sulfamethoxazole trimethoprim",
  cotrimoxazole: "sulfamethoxazole trimethoprim",
};

export function normalizeDrugSearchTerm(input: string) {
  const rawInput = input.trim();
  const normalizedInput = rawInput.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const mapped = INN_NORMALIZATION_ALIASES[normalizedInput] ?? rawInput;

  return {
    rawInput,
    term: mapped,
    aliases: Array.from(
      new Set(
        [rawInput, normalizedInput, mapped]
          .map((value) => value.trim().toLowerCase())
          .filter(Boolean),
      ),
    ),
  };
}
