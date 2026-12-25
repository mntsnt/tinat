CREATE TABLE "DrugReference" (
    "id" TEXT NOT NULL,
    "rxcui" TEXT NOT NULL,
    "normalizedName" TEXT NOT NULL,
    "searchAliases" TEXT[] NOT NULL,
    "brandNames" TEXT[] NOT NULL,
    "genericNames" TEXT[] NOT NULL,
    "route" TEXT[] NOT NULL,
    "indications" TEXT,
    "dosage" TEXT,
    "warnings" TEXT,
    "contraindications" TEXT,
    "adverseReactions" TEXT,
    "drugInteractions" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "DrugReference_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DrugReference_rxcui_key" ON "DrugReference"("rxcui");
CREATE INDEX "DrugReference_normalizedName_idx" ON "DrugReference"("normalizedName");
CREATE INDEX "DrugReference_searchAliases_idx" ON "DrugReference" USING GIN ("searchAliases");
