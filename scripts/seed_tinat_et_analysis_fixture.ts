import { QuestionType } from "../generated/prisma/client";
import { prisma } from "../lib/prisma";

const target = process.env.TINAT_TEST_FIXTURE_TARGET;
if (target !== "tinat.et") {
  throw new Error(
    'Refusing to seed: set TINAT_TEST_FIXTURE_TARGET="tinat.et" in the deployment runtime.'
  );
}

const researcherEmail = "researcher@tinat.et";
const studyTitle =
  "[TEST DATA ONLY] Maternal & Infant Nutrition Service Access Survey";
const responseCount = 80;

const questionDefinitions = [
  {
    text: "Which health facility do you usually visit for maternal or infant health services?",
    type: QuestionType.SINGLE_CHOICE,
    options: [
      "Kolfe Keranio Health Center",
      "Lideta Health Center",
      "Bole 17 Health Post",
      "Yeka Health Center",
      "Arada Health Post",
      "Akaki Kality Health Center",
      "Nifas Silk Lafto Health Center",
    ],
  },
  {
    text: "What is your main source of infant nutrition and vaccination advice?",
    type: QuestionType.SINGLE_CHOICE,
    options: [
      "Health Extension Worker",
      "Primary health center nurse or doctor",
      "Hospital specialist or pediatrician",
      "Family members or community elders",
    ],
  },
  {
    text: "How many antenatal care visits did you attend during your most recent pregnancy?",
    type: QuestionType.NUMBER,
  },
  {
    text: "Did you receive iron and folic acid supplements from a health facility?",
    type: QuestionType.YES_NO,
  },
  {
    text: "How satisfied were you with the nutrition counseling you received? (1-5)",
    type: QuestionType.LINEAR_SCALE,
    scaleMin: 1,
    scaleMax: 5,
    scaleMinLabel: "Very dissatisfied",
    scaleMaxLabel: "Very satisfied",
  },
  {
    text: "What additional support would be most helpful to mothers and infants in your community?",
    type: QuestionType.LONG_TEXT,
  },
] as const;

const comments = [
  "Weekend counseling sessions would help caregivers who work during the week.",
  "The health worker explained feeding guidance clearly and answered my questions.",
  "Iron tablets were unavailable during one visit, so a reliable supply would help.",
  "The counseling was useful, although the waiting time was long.",
  "Short Amharic handouts would make it easier to remember the advice at home.",
  "Travel is manageable, but clinic appointment times are limited.",
  "A follow-up from the health worker after delivery would be helpful.",
  "More demonstrations of age-appropriate complementary foods would be useful.",
];

async function main() {
  const result = await prisma.$transaction(
    async (tx) => {
      const researcher = await tx.user.findUnique({
        where: { email: researcherEmail },
        select: { id: true, role: true },
      });

      if (!researcher || researcher.role !== "RESEARCHER") {
        throw new Error(
          `Expected an existing RESEARCHER account for ${researcherEmail}. No account was changed.`
        );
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
              "Synthetic test fixture only. All 80 records are generated for platform analysis testing; they are not real participants or research findings.",
            status: "PAUSED",
            isPrivate: true,
            fundingType: "FREE",
            studyType: "SURVEY",
            category: "Maternal & Child Health",
            objective:
              "Test descriptive summaries and analysis tools with synthetic responses about maternal and infant nutrition service access.",
            targetPopulation: "Synthetic adult test records only; not a participant recruitment population.",
            populationDescription:
              "Generated data for software testing. No real people were surveyed.",
            recruitmentMethod: "Synthetic fixture; no recruitment.",
            participantTarget: 100,
            estimatedMinutes: 5,
            tags: ["SYNTHETIC TEST DATA", "NOT REAL RESEARCH"],
            ethicsExempt: false,
            researcherId: researcher.id,
            questions: {
              create: questionDefinitions.map((question, index) => ({
                text: question.text,
                type: question.type,
                order: index,
                required: true,
                ...("options" in question
                  ? {
                      options: {
                        create: question.options.map((option, optionIndex) => ({
                          text: option,
                          value: option,
                          order: optionIndex,
                        })),
                      },
                    }
                  : {}),
                ...("scaleMin" in question
                  ? {
                      scaleMin: question.scaleMin,
                      scaleMax: question.scaleMax,
                      scaleMinLabel: question.scaleMinLabel,
                      scaleMaxLabel: question.scaleMaxLabel,
                    }
                  : {}),
              })),
            },
          },
          include: { questions: { orderBy: { order: "asc" } } },
        });
      } else {
        if (study.questions.length !== questionDefinitions.length) {
          throw new Error(
            "The existing synthetic study has an unexpected question set; refusing to alter it."
          );
        }

        study = await tx.study.update({
          where: { id: study.id },
          data: { status: "PAUSED", isPrivate: true },
          include: { questions: { orderBy: { order: "asc" } } },
        });
      }

      const respondentCodes = Array.from(
        { length: responseCount },
        (_, index) =>
          `SYNTH-TINATET-${study.id}-${String(index + 1).padStart(3, "0")}`
      );
      const existingResponses = await tx.response.findMany({
        where: { respondentCode: { in: respondentCodes } },
        select: { respondentCode: true },
      });
      const existingCodes = new Set(
        existingResponses.map((response) => response.respondentCode)
      );

      const facilities = questionDefinitions[0].options;
      const adviceSources = questionDefinitions[1].options;
      let insertedResponses = 0;

      for (let index = 0; index < responseCount; index += 1) {
        const respondentCode = respondentCodes[index];
        if (existingCodes.has(respondentCode)) continue;

        await tx.response.create({
          data: {
            studyId: study.id,
            respondentCode,
            collectionMethod: "SELF",
            language: "en",
            submittedAt: new Date(
              Date.now() - ((index * 7) % 35) * 24 * 60 * 60 * 1000
            ),
            answers: {
              create: [
                {
                  questionId: study.questions[0].id,
                  textValue: facilities[index % facilities.length],
                },
                {
                  questionId: study.questions[1].id,
                  textValue: adviceSources[(index * 3) % adviceSources.length],
                },
                {
                  questionId: study.questions[2].id,
                  numberValue: (index * 3) % 9,
                },
                {
                  questionId: study.questions[3].id,
                  textValue: index % 5 === 0 ? "false" : "true",
                },
                {
                  questionId: study.questions[4].id,
                  numberValue: 1 + ((index * 2) % 5),
                },
                {
                  questionId: study.questions[5].id,
                  textValue: comments[(index * 5) % comments.length],
                },
              ],
            },
          },
        });
        insertedResponses += 1;
      }

      const totalResponses = await tx.response.count({
        where: { studyId: study.id },
      });

      return {
        studyId: study.id,
        insertedResponses,
        totalResponses,
      };
    },
    { maxWait: 15_000, timeout: 120_000 }
  );

  console.log("Private, paused synthetic test fixture is ready.");
  console.log(`Study ID: ${result.studyId}`);
  console.log(`New synthetic responses: ${result.insertedResponses}`);
  console.log(`Total responses: ${result.totalResponses}`);
  console.log("No user account, password, ethics status, or real participant data was changed.");
}

main()
  .catch((error: unknown) => {
    console.error("Could not seed the Tinat test fixture:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
