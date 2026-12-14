-- Enforce strict privacy on existing standalone Tinat Forms so they never appear in public study discovery or landing showcases.
UPDATE "Study"
SET "isPrivate" = true,
    "tags" = ARRAY['Tinat Form']::text[],
    "ethicsExemptionReason" = 'Tinat Form: Private link-only form'
WHERE "category" = 'Tinat Form'
   OR 'Tinat Form' = ANY("tags");
