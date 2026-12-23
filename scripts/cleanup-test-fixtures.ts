import "dotenv/config";
import { prisma } from "../lib/prisma";

const remove = process.argv.includes("--remove");
const participantsOnly = process.argv.includes("--participants");

async function main() {
  const accountWhere = {
    email: { endsWith: "@tinat.test" },
    ...(participantsOnly ? { role: "PARTICIPANT" as const } : {}),
  };

  const accounts = await prisma.user.findMany({
    where: accountWhere,
    select: {
      id: true,
      email: true,
      name: true,
      role: true,
      wallet: { select: { id: true, transactions: { select: { id: true } } } },
      ledgerAccount: { select: { id: true, entries: { select: { id: true, journalId: true } } } },
    },
  });

  if (accounts.length === 0) {
    console.log(participantsOnly ? "No test participants found." : "No @tinat.test accounts found.");
    return;
  }

  const accountIds = accounts.map((account) => account.id);
  const walletIds = accounts.flatMap((account) => (account.wallet ? [account.wallet.id] : []));
  const ledgerAccountIds = accounts.flatMap((account) =>
    account.ledgerAccount ? [account.ledgerAccount.id] : [],
  );

  const [payments, payouts, withdrawals, collectorWithdrawals, creditTransactions, ledgerEntries] =
    await Promise.all([
      prisma.studyPayment.count({ where: { researcherId: { in: accountIds } } }),
      prisma.collectorPayout.count({
        where: {
          OR: [{ collectorUserId: { in: accountIds } }, { recordedByUserId: { in: accountIds } }],
        },
      }),
      prisma.withdrawal.count({ where: { userId: { in: accountIds } } }),
      prisma.collectorWithdrawalRequest.count({ where: { userId: { in: accountIds } } }),
      prisma.tinatCreditTransaction.count({ where: { walletId: { in: walletIds } } }),
      prisma.ledgerEntry.count({ where: { accountId: { in: ledgerAccountIds } } }),
    ]);

  console.log(
    `Found ${accounts.length} @tinat.test ${participantsOnly ? "participant" : "account"}(s).`,
  );
  console.log(
    `Financial fixtures: ${payments} payment(s), ${payouts} payout(s), ${withdrawals} withdrawal(s), ` +
      `${collectorWithdrawals} collector withdrawal(s), ${creditTransactions} credit transaction(s), ` +
      `${ledgerEntries} ledger entry/entries.`,
  );

  if (!remove) {
    console.log(
      `Dry run only. Re-run with ${participantsOnly ? "--participants " : ""}--remove to delete matching fixtures and accounts.`,
    );
    return;
  }

  if (ledgerEntries > 0) {
    console.error(
      "Cleanup aborted: LedgerEntry is append-only and cannot be deleted. " +
        "Remove or migrate ledger fixtures through an approved ledger correction process instead.",
    );
    process.exitCode = 1;
    return;
  }

  await prisma.$transaction(async (tx) => {
    await tx.collectorPayout.deleteMany({
      where: {
        OR: [{ collectorUserId: { in: accountIds } }, { recordedByUserId: { in: accountIds } }],
      },
    });
    await tx.studyPayment.deleteMany({ where: { researcherId: { in: accountIds } } });
    await tx.withdrawal.deleteMany({ where: { userId: { in: accountIds } } });
    await tx.collectorWithdrawalRequest.deleteMany({ where: { userId: { in: accountIds } } });

    await tx.tinatCreditTransaction.deleteMany({ where: { walletId: { in: walletIds } } });
    await tx.ledgerAccount.deleteMany({ where: { userId: { in: accountIds } } });
    await tx.wallet.deleteMany({ where: { userId: { in: accountIds } } });
    await tx.user.deleteMany({ where: { id: { in: accountIds } } });
  });

  console.log(`Removed ${accounts.length} matching account(s) and staged financial fixtures.`);
}

main()
  .catch((error) => {
    console.error("Test-fixture cleanup failed:", error instanceof Error ? error.message : error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
