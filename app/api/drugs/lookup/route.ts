import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizeDrugSearchTerm } from "@/lib/drugNormalization";

export const dynamic = "force-dynamic";

const RXNAV_BASE = "https://rxnav.nlm.nih.gov/REST";
const OPENFDA_BASE = "https://api.fda.gov/drug/label.json";
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

async function fetchJson(url: string) {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) {
    return null;
  }
  return response.json();
}

function unique(values: unknown[] | undefined) {
  return Array.from(
    new Set(
      (values ?? [])
        .filter((value): value is string => typeof value === "string")
        .map((value) => value.trim())
        .filter(Boolean),
    ),
  );
}

function textValue(value: unknown) {
  if (Array.isArray(value)) {
    return value.filter((item): item is string => typeof item === "string").join("\n\n");
  }
  return typeof value === "string" ? value : null;
}

function asObject(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

async function findRxCui(term: string) {
  const exactUrl = `${RXNAV_BASE}/rxcui.json?${new URLSearchParams({
    name: term,
    search: "2",
  })}`;
  const exact = asObject(await fetchJson(exactUrl));
  const idGroup = asObject(exact.idGroup);
  const rxnormIds = unique(idGroup.rxnormId as unknown[] | undefined);
  if (rxnormIds[0]) return rxnormIds[0];

  const approximateUrl = `${RXNAV_BASE}/approximateTerm.json?${new URLSearchParams({
    term,
    maxEntries: "1",
  })}`;
  const approximate = asObject(await fetchJson(approximateUrl));
  const approximateGroup = asObject(approximate.approximateGroup);
  const candidates = Array.isArray(approximateGroup.candidate) ? approximateGroup.candidate : [];
  const first = asObject(candidates[0]);
  return typeof first.rxcui === "string" ? first.rxcui : null;
}

async function getRxNormName(rxcui: string, fallback: string) {
  const data = asObject(await fetchJson(`${RXNAV_BASE}/rxcui/${encodeURIComponent(rxcui)}/properties.json`));
  const properties = asObject(data.properties);
  return typeof properties.name === "string" && properties.name ? properties.name : fallback;
}

function openFdaUrl(search: string) {
  const params = new URLSearchParams({ search, limit: "1" });
  if (process.env.OPENFDA_API_KEY) params.set("api_key", process.env.OPENFDA_API_KEY);
  return `${OPENFDA_BASE}?${params}`;
}

async function findOpenFdaLabel(rxcui: string, name: string) {
  let data = asObject(await fetchJson(openFdaUrl(`openfda.rxcui:"${rxcui}"`)));
  let results = Array.isArray(data.results) ? data.results : [];

  if (!results.length) {
    const escapedName = name.replace(/["\\]/g, "\\$&");
    data = asObject(
      await fetchJson(
        openFdaUrl(`openfda.generic_name:"${escapedName}" OR openfda.brand_name:"${escapedName}"`),
      ),
    );
    results = Array.isArray(data.results) ? data.results : [];
  }

  return asObject(results[0]);
}

export async function GET(request: Request) {
  const q = new URL(request.url).searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) {
    return NextResponse.json({ error: "A drug name of at least 2 characters is required." }, { status: 400 });
  }

  const { rawInput, term, aliases } = normalizeDrugSearchTerm(q);
  const cacheAlias = aliases[0];

  const cached = await prisma.drugReference.findFirst({
    where: {
      OR: [
        { normalizedName: { equals: term, mode: "insensitive" } },
        { searchAliases: { has: cacheAlias } },
      ],
    },
  });

  if (cached && Date.now() - cached.updatedAt.getTime() < CACHE_TTL_MS) {
    return NextResponse.json({ source: "cache", drug: cached });
  }

  let rxcui: string | null;
  try {
    rxcui = await findRxCui(term);
  } catch {
    rxcui = null;
  }
  if (!rxcui) {
    return NextResponse.json({ error: "No RxNorm identity found." }, { status: 404 });
  }

  let normalizedName = term;
  let label: Record<string, unknown> = {};
  try {
    normalizedName = await getRxNormName(rxcui, term);
    label = await findOpenFdaLabel(rxcui, normalizedName);
  } catch {
    // RxNorm identity remains usable even if label lookup or upstream access fails.
  }

  const openFda = asObject(label.openfda);
  const existingAliases = cached?.searchAliases ?? [];
  const searchAliases = Array.from(new Set([...existingAliases, ...aliases].map((alias) => alias.toLowerCase()))).sort();

  const drug = await prisma.drugReference.upsert({
    where: { rxcui },
    create: {
      rxcui,
      normalizedName,
      searchAliases,
      brandNames: unique(openFda.brand_name as unknown[] | undefined),
      genericNames: unique(openFda.generic_name as unknown[] | undefined),
      route: unique(openFda.route as unknown[] | undefined),
      indications: textValue(label.indications_and_usage),
      dosage: textValue(label.dosage_and_administration),
      warnings: textValue(label.boxed_warning) ?? textValue(label.warnings),
      contraindications: textValue(label.contraindications),
      adverseReactions: textValue(label.adverse_reactions),
      drugInteractions: textValue(label.drug_interactions),
    },
    update: {
      normalizedName,
      searchAliases,
      brandNames: unique(openFda.brand_name as unknown[] | undefined),
      genericNames: unique(openFda.generic_name as unknown[] | undefined),
      route: unique(openFda.route as unknown[] | undefined),
      indications: textValue(label.indications_and_usage),
      dosage: textValue(label.dosage_and_administration),
      warnings: textValue(label.boxed_warning) ?? textValue(label.warnings),
      contraindications: textValue(label.contraindications),
      adverseReactions: textValue(label.adverse_reactions),
      drugInteractions: textValue(label.drug_interactions),
    },
  });

  return NextResponse.json({ source: "live", drug, rawInput });
}
