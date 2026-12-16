import { randomBytes } from "node:crypto";
import { PrismaPg } from "@prisma/adapter-pg";
import bcrypt from "bcryptjs";
import { Pool } from "pg";
import { PrismaClient, QuestionType } from "../generated/prisma/client";
import {
  computeDocumentHash,
  getCombinedDocumentText,
  PLATFORM_DOCUMENT_VERSIONS,
} from "../lib/legal/platformDocuments";
import { requireLocalTestDatabaseUrl } from "./localTestSeedGuard";

const researcherEmail = "synthetic.researcher@local.test";
const researcherName = "Synthetic Local Test Researcher";
const participantEmail = "synthetic.participant@local.test";
const participantName = "Synthetic Local Test Participant";
const studyTitle = "Synthetic Local Test Study - Community Health Access";
const participantCount = 60;

const questionDefinitions = [
  { text: "Participant age in years", type: QuestionType.NUMBER },
  {
    text: "Region",
    type: QuestionType.SINGLE_CHOICE,
    options: ["Addis Ababa", "Oromia", "Amhara", "Sidama"],
  },
  {
    text: "Place of residence",
    type: QuestionType.SINGLE_CHOICE,
    options: ["Urban", "Peri-urban", "Rural"],
  },
  {
    text: "Nearest healthcare service",
    type: QuestionType.SINGLE_CHOICE,
    options: [
      "Health post",
      "Health center",
      "Hospital",
      "Private clinic",
      "No nearby facility",
    ],
  },
  { text: "Travel time to care in minutes", type: QuestionType.NUMBER },
  {
    text: "Satisfaction with access to care (1-5)",
    type: QuestionType.LINEAR_SCALE,
    scaleMin: 1,
    scaleMax: 5,
    scaleMinLabel: "Very dissatisfied",
    scaleMaxLabel: "Very satisfied",
  },
  { text: "Currently has health insurance", type: QuestionType.YES_NO },
  {
    text: "Main reported barrier to care",
    type: QuestionType.SINGLE_CHOICE,
    options: [
      "Cost",
      "Distance",
      "Waiting time",
      "Staff availability",
      "Medicine availability",
      "None",
    ],
  },
] as const;

async function main() {
  const connectionString = requireLocalTestDatabaseUrl({
    APP_ENV: process.env.APP_ENV,
    RUN_LOCAL_TEST_SEED: process.env.RUN_LOCAL_TEST_SEED,
    LOCAL_TEST_DATABASE_URL: process.env.LOCAL_TEST_DATABASE_URL,
  });
  const pool = new Pool({ connectionString, max: 2, connectionTimeoutMillis: 5000 });
  const prisma = new PrismaClient({
    adapter: new PrismaPg(pool),
    log: ["error"],
  });

  try {
    const password = randomBytes(24).toString("base64url");
    const participantPassword = randomBytes(24).toString("base64url");
    const passwordHash = await bcrypt.hash(password, 10);
    const participantPasswordHash = await bcrypt.hash(participantPassword, 10);
    const now = new Date();
    const documentHash = computeDocumentHash(getCombinedDocumentText());
    const acceptedPolicy = {
      termsAcceptedVersion: PLATFORM_DOCUMENT_VERSIONS.TERMS,
      termsAcceptedAt: now,
      privacyNoticeVersion: PLATFORM_DOCUMENT_VERSIONS.PRIVACY,
      privacyAcceptedAt: now,
    };

    const result = await prisma.$transaction(
      async (tx) => {
        const researcher = await tx.user.upsert({
          where: { email: researcherEmail },
          update: {
            name: researcherName,
            username: "local_synthetic_researcher",
            passwordHash,
            role: "RESEARCHER",
            institution: "Local Testing Environment",
            fieldOfStudy: "Public Health",
            bio: "Synthetic local-only test profile. Fayda verification is simulated for UI testing; this is not a real person's identity.",
            isVerified: true,
            faydaVerified: true,
            faydaVerifiedAt: now,
            faydaFanHash: null,
            ...acceptedPolicy,
          },
          create: {
            email: researcherEmail,
            name: researcherName,
            username: "local_synthetic_researcher",
            passwordHash,
            role: "RESEARCHER",
            institution: "Local Testing Environment",
            fieldOfStudy: "Public Health",
            bio: "Synthetic local-only test profile. Fayda verification is simulated for UI testing; this is not a real person's identity.",
            isVerified: true,
            faydaVerified: true,
            faydaVerifiedAt: now,
            ...acceptedPolicy,
          },
        });

        const participant = await tx.user.upsert({
          where: { email: participantEmail },
          update: {
            name: participantName,
            username: "local_synthetic_participant",
            passwordHash: participantPasswordHash,
            role: "PARTICIPANT",
            institution: "Local Testing Environment",
            fieldOfStudy: "Public Health",
            bio: "Synthetic local-only test profile. Fayda verification is simulated for UI testing; this is not a real person's identity.",
            isVerified: true,
            faydaVerified: true,
            faydaVerifiedAt: now,
            faydaFanHash: null,
            ...acceptedPolicy,
          },
          create: {
            email: participantEmail,
            name: participantName,
            username: "local_synthetic_participant",
            passwordHash: participantPasswordHash,
            role: "PARTICIPANT",
            institution: "Local Testing Environment",
            fieldOfStudy: "Public Health",
            bio: "Synthetic local-only test profile. Fayda verification is simulated for UI testing; this is not a real person's identity.",
            isVerified: true,
            faydaVerified: true,
            faydaVerifiedAt: now,
            ...acceptedPolicy,
          },
        });

        for (const user of [researcher, participant]) {
          await tx.wallet.upsert({
            where: { userId: user.id },
            update: {},
            create: { userId: user.id },
          });

          const currentConsent = await tx.platformConsentRecord.findFirst({
            where: { userId: user.id },
            orderBy: { acceptedAt: "desc" },
            select: {
              termsVersion: true,
              privacyVersion: true,
              summaryVersion: true,
              documentHash: true,
            },
          });

          if (
            !currentConsent ||
            currentConsent.termsVersion !== PLATFORM_DOCUMENT_VERSIONS.TERMS ||
            currentConsent.privacyVersion !== PLATFORM_DOCUMENT_VERSIONS.PRIVACY ||
            currentConsent.summaryVersion !== PLATFORM_DOCUMENT_VERSIONS.SUMMARY ||
            currentConsent.documentHash !== documentHash
          ) {
            await tx.platformConsentRecord.create({
              data: {
                userId: user.id,
                termsVersion: PLATFORM_DOCUMENT_VERSIONS.TERMS,
                privacyVersion: PLATFORM_DOCUMENT_VERSIONS.PRIVACY,
                summaryVersion: PLATFORM_DOCUMENT_VERSIONS.SUMMARY,
                documentHash,
                locale: "en",
              },
            });
          }
        }

        let study = await tx.study.findFirst({
          where: { researcherId: researcher.id, title: studyTitle },
          include: { questions: { orderBy: { order: "asc" } } },
        });

        if (!study) {
          study = await tx.study.create({
            data: {
              title: studyTitle,
              description:
                "Synthetic local-only survey fixture for testing study publication, response summaries, and dataset exports. All 60 participant records are generated and are not real research data.",
              status: "ACTIVE",
              fundingType: "FREE",
              studyType: "SURVEY",
              category: "Public Health",
              objective:
                "Exercise study workflows with generated, non-identifiable responses about access to healthcare.",
              targetPopulation: "Synthetic adult participants for local software testing only.",
              participantTarget: participantCount + 40,
              estimatedMinutes: 5,
              tags: ["Synthetic Test Data", "Local Only", "Public Health"],
              isPrivate: false,
              researcherId: researcher.id,
              questions: {
                create: questionDefinitions.map((question, index) => ({
                  text: question.text,
                  type: question.type,
                  order: index,
                  required: true,
                  scaleMin: "scaleMin" in question ? question.scaleMin : undefined,
                  scaleMax: "scaleMax" in question ? question.scaleMax : undefined,
                  scaleMinLabel:
                    "scaleMinLabel" in question
                      ? question.scaleMinLabel
                      : undefined,
                  scaleMaxLabel:
                    "scaleMaxLabel" in question
                      ? question.scaleMaxLabel
                      : undefined,
                  options:
                    "options" in question
                      ? {
                          create: question.options.map((option, optionIndex) => ({
                            text: option,
                            value: option,
                            order: optionIndex,
                          })),
                        }
                      : undefined,
                })),
              },
            },
            include: { questions: { orderBy: { order: "asc" } } },
          });
        } else if (study.questions.length !== questionDefinitions.length) {
          throw new Error(
            "The existing local synthetic study has an unexpected question set; refusing to add responses."
          );
        } else if (study.participantTarget !== participantCount + 40) {
          study = await tx.study.update({
            where: { id: study.id },
            data: { participantTarget: participantCount + 40 },
            include: { questions: { orderBy: { order: "asc" } } },
          });
        }

        const existingCodes = new Set(
          (
            await tx.response.findMany({
              where: { studyId: study.id },
              select: { respondentCode: true },
            })
          ).map((response) => response.respondentCode)
        );

        let insertedResponses = 0;
        const regions = ["Addis Ababa", "Oromia", "Amhara", "Sidama"];
        const residences = ["Urban", "Peri-urban", "Rural"];
        const services = [
          "Health post",
          "Health center",
          "Hospital",
          "Private clinic",
          "No nearby facility",
        ];
        const barriers = [
          "Cost",
          "Distance",
          "Waiting time",
          "Staff availability",
          "Medicine availability",
          "None",
        ];

        for (let index = 0; index < participantCount; index += 1) {
          const respondentCode = `LOCAL-SYNTH-HACCESS-${String(index + 1).padStart(3, "0")}`;
          if (existingCodes.has(respondentCode)) continue;

          const daysAgo = (index * 13) % 31;
          const submittedAt = new Date(
            now.getTime() - daysAgo * 24 * 60 * 60 * 1000
          );

          await tx.response.create({
            data: {
              studyId: study.id,
              respondentCode,
              collectionMethod: "SELF",
              language: "en",
              submittedAt,
              answers: {
                create: [
                  {
                    questionId: study.questions[0].id,
                    numberValue: 18 + ((index * 7) % 48),
                  },
                  {
                    questionId: study.questions[1].id,
                    textValue: regions[index % regions.length],
                  },
                  {
                    questionId: study.questions[2].id,
                    textValue: residences[(index * 2) % residences.length],
                  },
                  {
                    questionId: study.questions[3].id,
                    textValue: services[(index * 3) % services.length],
                  },
                  {
                    questionId: study.questions[4].id,
                    numberValue: 10 + ((index * 11) % 91),
                  },
                  {
                    questionId: study.questions[5].id,
                    numberValue: 1 + ((index * 3) % 5),
                  },
                  {
                    questionId: study.questions[6].id,
                    textValue: index % 4 === 0 ? "true" : "false",
                  },
                  {
                    questionId: study.questions[7].id,
                    textValue: barriers[(index * 5) % barriers.length],
                  },
                ],
              },
            },
          });
          insertedResponses += 1;
        }

        return {
          researcherId: researcher.id,
          participantId: participant.id,
          studyId: study.id,
          responseCount: existingCodes.size + insertedResponses,
          insertedResponses,
        };
      },
      { maxWait: 10_000, timeout: 60_000 }
    );

    console.log("Created or refreshed local synthetic test fixture.");
    console.log(`Researcher: ${researcherName} (${researcherEmail})`);
    console.log(`Researcher temporary password: ${password}`);
    console.log(`Participant: ${participantName} (${participantEmail})`);
    console.log(`Participant temporary password: ${participantPassword}`);
    console.log(`Study ID: ${result.studyId}`);
    console.log(`Synthetic responses: ${result.responseCount}`);
    console.log(
      `New responses added this run: ${result.insertedResponses}`
    );
    console.log("Fayda verification is simulated and exists only in this local test database.");
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

main().catch((error: unknown) => {
  console.error("Local synthetic seed failed:", error);
  process.exitCode = 1;
});
