-- Allow platform-issued Tinat Credits to be tracked in Study.creditsSpent for FREE
-- data collection studies, while preserving the strict creditsSpent <= creditBudget cap
-- on researcher-funded (FUNDED) studies.
ALTER TABLE "Study" DROP CONSTRAINT IF EXISTS "Study_creditsSpent_check";
ALTER TABLE "Study" ADD CONSTRAINT "Study_creditsSpent_check"
CHECK ("fundingType" = 'FREE' OR "creditsSpent" <= "creditBudget");
