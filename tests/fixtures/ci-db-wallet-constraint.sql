DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_constraint
    WHERE conname = 'Wallet_balance_check'
      AND conrelid = '"Wallet"'::regclass
  ) THEN
    ALTER TABLE "Wallet"
      ADD CONSTRAINT "Wallet_balance_check" CHECK ("balance" >= 0);
  END IF;
END $$;
