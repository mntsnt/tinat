import { NextResponse } from "next/server";
import { requireUser, requireRole } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import { CollectorPayType, QuestionType } from "@/generated/prisma/client";
import { logActivity } from "@/lib/activityLog";
import { isStudyBannerTheme, normalizeBannerAspect } from "@/lib/studyBanners";
import { checkResearcherAgreements } from "@/lib/governance/policies";
import { calculateCollectorBudgetCents } from "@/lib/payments/collectorCompensation";
import { calculateStudyRewardCredits } from "@/lib/credits/studyRewards";
import { NON_FORM_STUDY_WHERE } from "@/lib/forms/classification";

/*
|--------------------------------------------------------------------------
| GET /api/auth/studies
|--------------------------------------------------------------------------
| Returns ACTIVE studies for participants.
*/
export async function GET(request: Request) {
  try {
    const auth = await requireUser(request);
    if (!auth.ok) return auth.response;
    const user = auth.user;
/*
    |--------------------------------------------------------------------------
    | Participant studies
    |--------------------------------------------------------------------------
    */

    if (user.role === "PARTICIPANT") {
      const studies = await prisma.study.findMany({
        where: {
          status: "ACTIVE",
          AND: [
            NON_FORM_STUDY_WHERE,
            {
              OR: [
                { isPrivate: false },
                { assignedParticipants: { some: { userId: user.id } } },
                { dataCollectors: { some: { userId: user.id } } },
              ],
            },
          ],
        },

        include: {
          researcher: {
            select: {
              name: true,
            },
          },

          _count: {
            select: {
              questions: true,
              responses: true,
            },
          },
        },

        orderBy: {
          createdAt: "desc",
        },
      });

      return NextResponse.json({
        studies,
      });
    }

    /*
    |--------------------------------------------------------------------------
    | Researcher studies
    |--------------------------------------------------------------------------
    */

    if (user.role === "RESEARCHER") {
      const studies = await prisma.study.findMany({
        where: {
          researcherId: user.id,
          ...NON_FORM_STUDY_WHERE,
        },

        include: {
          _count: {
            select: {
              questions: true,
              responses: true,
            },
          },
        },

        orderBy: {
          createdAt: "desc",
        },
      });

      return NextResponse.json({
        studies,
      });
    }

    /*
    |--------------------------------------------------------------------------
    | Admin
    |--------------------------------------------------------------------------
    */

    if (user.role === "ADMIN") {
      const studies = await prisma.study.findMany({
        where: NON_FORM_STUDY_WHERE,
        include: {
          researcher: {
            select: {
              name: true,
              email: true,
            },
          },

          _count: {
            select: {
              questions: true,
              responses: true,
            },
          },
        },

        orderBy: {
          createdAt: "desc",
        },
      });

      return NextResponse.json({
        studies,
      });
    }

    return NextResponse.json(
      { error: "Unauthorized." },
      { status: 403 }
    );
  } catch (error) {
    console.error("Get studies error:", error);

    return NextResponse.json(
      { error: "Failed to load studies." },
      { status: 500 }
    );
  }
}

/*
|--------------------------------------------------------------------------
| POST /api/auth/studies
|--------------------------------------------------------------------------
| Creates a new research study.
|
| IMPORTANT:
| A newly created study starts as DRAFT.
| A study must complete the configured review process before
| it can become ACTIVE.
|--------------------------------------------------------------------------
*/

export async function POST(request: Request) {
  try {
    const auth = await requireRole(["RESEARCHER"], request);
    if (!auth.ok) return auth.response;
    const user = auth.user;

    if (!user.isVerified) {
      return NextResponse.json(
        {
          error: "Please verify your email address before creating studies.",
        },
        { status: 403 }
      );
    }

    /*
    |--------------------------------------------------------------------------
    | 3. Read request body
    |--------------------------------------------------------------------------
    */

    const body = await request.json();

    const {
      title,
      description,
      bannerTheme = "canopy",
      coverImageUrl,
      coverImageAspect,
      category,
      objective,
      targetPopulation,
      populationDescription,
      recruitmentMethod,
      containsSensitiveTopics = false,
      involvesMinors = false,
      safetyProtocolText,
      estimatedMinutes,
      participantTarget,
      collectorsNeeded = 0,
      collectorPayType,
      collectorPayRateCents = 0,
      questions = [],
      publishImmediately = false,
      saveAsDraft = false,
      isPrivate = false,
      assignedParticipants = [],
    } = body;
    const isDraftSave = saveAsDraft === true;

    // Prohibited Topic: Studies involving minors are blocked
    if (involvesMinors) {
      return NextResponse.json(
        { error: "Studies involving minors are not yet supported on Tinat." },
        { status: 400 }
      );
    }

    // Extra-Review Topic: Sensitive studies require safety/distress protocol
    if (!isDraftSave && containsSensitiveTopics && (!safetyProtocolText || !safetyProtocolText.trim())) {
      return NextResponse.json(
        { error: "A safety protocol (including support helplines) is required when research involves sensitive topics." },
        { status: 400 }
      );
    }

    // Governance: Researchers must accept Code of Conduct and DPA before creating studies
    const agreements = checkResearcherAgreements(user);
    if (!agreements.canCreateStudy && user.role !== "ADMIN") {
      return NextResponse.json(
        {
          error: `Accept the ${agreements.missing.join(" and ")} before creating a study.`,
          code: "RESEARCHER_AGREEMENTS_REQUIRED",
          missingPolicies: agreements.missing.flatMap((agreement) =>
            agreement === "Code of Conduct"
              ? ["code-of-conduct"]
              : agreement === "Data Processing Agreement (DPA)"
                ? ["dpa"]
                : []
          ),
        },
        { status: 403 }
      );
    }

    if (!isStudyBannerTheme(bannerTheme)) {
      return NextResponse.json(
        { error: "Choose a valid study banner." },
        { status: 400 }
      );
    }

    /*
    |--------------------------------------------------------------------------
    | Fayda Verification Check
    |--------------------------------------------------------------------------
    | Researchers are required to verify themselves with their Ethiopian Fayda
    | National ID before publishing a research study.
    */
    if (publishImmediately && !isDraftSave && !user.faydaVerified) {
      return NextResponse.json(
        {
          error:
            "You must complete identity verification with your Ethiopian Fayda National ID before publishing a research study. Please verify in Settings.",
        },
        { status: 403 }
      );
    }

    /*
    |--------------------------------------------------------------------------
    | 4. Validate title
    |--------------------------------------------------------------------------
    */

    if (!isDraftSave && (typeof title !== "string" || !title.trim())) {
      return NextResponse.json(
        {
          error: "Study title is required.",
        },
        { status: 400 }
      );
    }

    /*
    |--------------------------------------------------------------------------
    | 5. Validate reward & budget based on study type
    |--------------------------------------------------------------------------
    */

    const parsedParticipantTarget =
      participantTarget === undefined ||
      participantTarget === null ||
      participantTarget === ""
        ? 0
        : Number(participantTarget);

    const parsedEstimatedMinutes =
      estimatedMinutes === undefined ||
      estimatedMinutes === null ||
      estimatedMinutes === ""
        ? 5
        : Number(estimatedMinutes);

    if (
      !Number.isInteger(parsedEstimatedMinutes) ||
      parsedEstimatedMinutes < 1 ||
      parsedEstimatedMinutes > 120
    ) {
      return NextResponse.json(
        { error: "Estimated time must be a whole number between 1 and 120 minutes" },
        { status: 400 },
      );
    }

    if (
      !Number.isInteger(parsedParticipantTarget) ||
      parsedParticipantTarget < 0
    ) {
      return NextResponse.json(
        {
          error:
            "Participant target must be a valid non-negative integer.",
        },
        { status: 400 }
      );
    }

    const parsedCollectorsNeeded = Number(collectorsNeeded);
    const parsedCollectorPayRateCents = Number(collectorPayRateCents);
    if (
      !Number.isSafeInteger(parsedCollectorsNeeded) ||
      parsedCollectorsNeeded < 0 ||
      parsedCollectorsNeeded > 2_147_483_647 ||
      !Number.isSafeInteger(parsedCollectorPayRateCents) ||
      parsedCollectorPayRateCents < 0 ||
      parsedCollectorPayRateCents > 2_147_483_647
    ) {
      return NextResponse.json(
        { error: "Collector count and ETB compensation must be valid non-negative amounts." },
        { status: 400 }
      );
    }

    const validCollectorPayType =
      collectorPayType === CollectorPayType.FIXED
        ? CollectorPayType.FIXED
        : collectorPayType === CollectorPayType.PER_RESPONSE
          ? CollectorPayType.PER_RESPONSE
          : null;

    // Field collection options: Free (Volunteer, rate = 0) vs Paid (Compensated in ETB, rate > 0)
    if (!isDraftSave && parsedCollectorsNeeded > 0) {
      if (parsedCollectorPayRateCents > 0 && !validCollectorPayType) {
        return NextResponse.json(
          { error: "Choose a collector payment model (fixed or per response) for paid field collection." },
          { status: 400 }
        );
      }
    }

    if (!isDraftSave && parsedCollectorsNeeded === 0 && parsedCollectorPayRateCents > 0) {
      return NextResponse.json(
        { error: "Set a number of collectors to use an ETB collector rate." },
        { status: 400 }
      );
    }

    if (!isDraftSave) {
      try {
        calculateCollectorBudgetCents({
          collectorPayType: parsedCollectorPayRateCents > 0 ? validCollectorPayType : null,
          collectorPayRateCents: parsedCollectorPayRateCents,
          collectorsNeeded: parsedCollectorsNeeded,
          participantTarget: parsedParticipantTarget,
        });
      } catch {
        return NextResponse.json(
          { error: "The ETB collector budget is too large." },
          { status: 400 }
        );
      }
    }

    // Platform automatically calculates participant TC reward based on estimated time and question depth.
    // All research studies are Data Collection studies; researchers do not deposit TC budgets.
    const questionCount = Array.isArray(questions) && questions.length > 0 ? questions.length : 1;
    const finalRewardCredits = isDraftSave ? 0 : calculateStudyRewardCredits(parsedEstimatedMinutes, questionCount);
    const finalFundingType = "FREE";
    const finalStudyType = "SURVEY";
    const finalCreditPerResponse = 0;
    const finalCreditBudget = 0;

    /*
    |--------------------------------------------------------------------------
    | 9. Validate questions
    |--------------------------------------------------------------------------
    */

    if (
      !Array.isArray(questions) ||
      (!isDraftSave && questions.length === 0)
    ) {
      return NextResponse.json(
        {
          error:
            "Add at least one question.",
        },
        { status: 400 }
      );
    }

    /*
    |--------------------------------------------------------------------------
    | 10. Validate each question
    |--------------------------------------------------------------------------
    */

    for (const question of questions) {
      if (
        !question ||
        typeof question !== "object"
      ) {
        return NextResponse.json(
          {
            error:
              "Invalid question data.",
          },
          { status: 400 }
        );
      }

      if (
        typeof question.text !== "string" ||
        (!isDraftSave && !question.text.trim())
      ) {
        return NextResponse.json(
          {
            error:
              "Every question needs text.",
          },
          { status: 400 }
        );
      }

      if (
        !Object.values(QuestionType).includes(
          question.type
        )
      ) {
        return NextResponse.json(
          {
            error:
              `Invalid question type: ${question.type}`,
          },
          { status: 400 }
        );
      }

      if (
        (question.options !== undefined && !Array.isArray(question.options)) ||
        (question.rows !== undefined && !Array.isArray(question.rows))
      ) {
        return NextResponse.json({ error: "Invalid question options or rows." }, { status: 400 });
      }
      if (
        (Array.isArray(question.options) && question.options.some((option: unknown) => typeof option !== "string")) ||
        (Array.isArray(question.rows) && question.rows.some((row: unknown) => typeof row !== "string"))
      ) {
        return NextResponse.json({ error: "Invalid question options or rows." }, { status: 400 });
      }

      /*
      |--------------------------------------------------------------------------
      | Choice questions require options
      |--------------------------------------------------------------------------
      */

      if (
        question.type === "SINGLE_CHOICE" ||
        question.type === "MULTIPLE_CHOICE" ||
        question.type === "DROPDOWN" ||
        question.type === "MULTIPLE_CHOICE_GRID" ||
        question.type === "CHECKBOX_GRID"
      ) {
        if (
          !isDraftSave &&
          (!Array.isArray(question.options) || question.options.length === 0)
        ) {
          return NextResponse.json(
            {
              error:
                `Question "${question.text}" needs at least one option.`,
            },
            { status: 400 }
          );
        }

        for (const option of Array.isArray(question.options) ? question.options : []) {
          if (typeof option !== "string" || (!isDraftSave && !option.trim())) {
            return NextResponse.json(
              {
                error:
                  `Every option in "${question.text}" must have text.`,
              },
              { status: 400 }
            );
          }
        }
      }

      if (
        question.type === "MULTIPLE_CHOICE_GRID" ||
        question.type === "CHECKBOX_GRID"
      ) {
        if (!isDraftSave && (!Array.isArray(question.rows) || question.rows.length === 0)) {
          return NextResponse.json(
            { error: `Question "${question.text}" needs at least one row.` },
            { status: 400 }
          );
        }

        for (const row of Array.isArray(question.rows) ? question.rows : []) {
          if (typeof row !== "string" || (!isDraftSave && !row.trim())) {
            return NextResponse.json(
              { error: `Every row in "${question.text}" must have text.` },
              { status: 400 }
            );
          }
        }
      }
    }

    /*
    |--------------------------------------------------------------------------
    | 11. Create study
    |--------------------------------------------------------------------------
    |
    | IMPORTANT:
    | Status is DRAFT.
    |
    | Studies remain DRAFT until the configured review process
    | approves activation.
    |--------------------------------------------------------------------------
    */

    const healthCategory = typeof category === "string" && category.trim() ? category.trim() : "Other Health Research";
    const studyTitle = typeof title === "string" && title.trim() ? title.trim() : "Untitled study";
    // Funded studies require admin approval to activate; Free studies with verified Fayda can publish immediately
    // Studies require verified ethics approval or admin exemption to become ACTIVE
    const initialStatus = "DRAFT";

    const study = await prisma.study.create({
      data: {
        title: studyTitle,
        bannerTheme,
        coverImageUrl:
          typeof coverImageUrl === "string" &&
          (coverImageUrl.startsWith("data:image/") || coverImageUrl.startsWith("/") || coverImageUrl.startsWith("http"))
            ? coverImageUrl
            : null,
        coverImageAspect: normalizeBannerAspect(coverImageAspect),
        description:
          typeof description === "string" && description.trim()
            ? description.trim()
            : null,
        status: initialStatus,
        fundingType: finalFundingType,
        creditPerResponse: finalCreditPerResponse,
        creditBudget: finalCreditBudget,
        creditsSpent: 0,
        requiresReapproval: false,
        studyType: finalStudyType,
        category: healthCategory,
        objective: typeof objective === "string" && objective.trim() ? objective.trim() : null,
        targetPopulation: typeof targetPopulation === "string" && targetPopulation.trim() ? targetPopulation.trim() : null,
        populationDescription: typeof populationDescription === "string" && populationDescription.trim()
          ? populationDescription.trim()
          : isDraftSave
            ? null
            : typeof targetPopulation === "string"
              ? targetPopulation.trim()
              : "General adult cohort",
        recruitmentMethod: typeof recruitmentMethod === "string" && recruitmentMethod.trim() ? recruitmentMethod.trim() : "Tinat verified cohort",
        containsSensitiveTopics: Boolean(containsSensitiveTopics),
        involvesMinors: false,
        safetyProtocolText: typeof safetyProtocolText === "string" && safetyProtocolText.trim() ? safetyProtocolText.trim() : null,
        estimatedMinutes: parsedEstimatedMinutes,
        tags: [healthCategory, "Data Collection"],
        rewardCredits: finalRewardCredits,
        participantTarget: parsedParticipantTarget,
        collectorsNeeded: parsedCollectorsNeeded,
        collectorPayType:
          parsedCollectorsNeeded > 0 && (parsedCollectorPayRateCents > 0 || isDraftSave)
            ? validCollectorPayType
            : null,
        collectorPayRateCents: parsedCollectorPayRateCents,
        budgetCredits: finalCreditBudget,
        creditsPaid: 0,
        researcherId: user.id,
        isPrivate: Boolean(isPrivate),

    questions: {
      create: questions.map(
        (
          question: {
            text: string;
            type: string;
            required?: boolean;
            options?: string[];
            rows?: string[];
            scaleMin?: number;
            scaleMax?: number;
            scaleMinLabel?: string;
            scaleMaxLabel?: string;
            imageUrl?: string;
            imageAspect?: string;
            optionImages?: string[];
          },
          index: number
        ) => ({
          text: question.text.trim(),
          type: question.type as QuestionType,
          required: question.required ?? true,
          order: index,
          imageUrl: typeof question.imageUrl === "string" && question.imageUrl.startsWith("data:image/") ? question.imageUrl : null,
          imageAspect: ["16:9", "1:1", "4:3", "3:4"].includes(question.imageAspect || "") ? question.imageAspect : "4:3",
          
          scaleMin: question.scaleMin,
          scaleMax: question.scaleMax,
          scaleMinLabel: question.scaleMinLabel,
          scaleMaxLabel: question.scaleMaxLabel,

          options: {
            create: Array.isArray(question.options)
              ? question.options.map((option: string | { text: string; imageUrl?: string }, optionIndex) => ({
                  text: typeof option === "string" ? option.trim() : option.text.trim(),
                  value: typeof option === "string" ? option.trim() : option.text.trim(),
                  order: optionIndex,
                  imageUrl: typeof option === "object" && option.imageUrl?.startsWith("data:image/")
                    ? option.imageUrl
                    : Array.isArray(question.optionImages) && typeof question.optionImages[optionIndex] === "string" && question.optionImages[optionIndex].startsWith("data:image/")
                      ? question.optionImages[optionIndex]
                      : null,
              })).filter((option) => option.text)
              : [],
          },
          rows: {
            create: Array.isArray(question.rows)
              ? question.rows.map((row, rowIndex) => ({
                  text: row.trim(),
                  value: row.trim(),
                  order: rowIndex,
              })).filter((row) => row.text)
              : [],
          },
        })
      ),
    },
  },

  include: {
    questions: {
      include: {
        options: true,
        rows: true,
      },
      orderBy: {
        order: "asc",
      },
    },
  },
});

if (Boolean(isPrivate) && Array.isArray(assignedParticipants) && assignedParticipants.length > 0) {
  const identifiers = assignedParticipants
    .filter((p: unknown): p is string => typeof p === "string" && Boolean(p.trim()))
    .map((p: string) => p.trim().replace(/^@/, ""));

  if (identifiers.length > 0) {
    const matchedUsers = await prisma.user.findMany({
      where: {
        OR: [
          { email: { in: identifiers, mode: "insensitive" } },
          { username: { in: identifiers, mode: "insensitive" } },
        ],
      },
      select: { id: true, name: true },
    });

    if (matchedUsers.length > 0) {
      await prisma.studyParticipant.createMany({
        data: matchedUsers.map((u) => ({
          studyId: study.id,
          userId: u.id,
        })),
        skipDuplicates: true,
      });

      // Send invitations notifications to assigned participants
      if (!isDraftSave) {
        await prisma.notification.createMany({
          data: matchedUsers.map((u) => ({
            userId: u.id,
            title: "Private Study Invitation",
            message: `You have been assigned to private research study: "${studyTitle}". You can now access and participate in it.`,
            linkUrl: `/participant/studies/${study.id}`,
          })),
        }).catch(() => {});
      }
    }
  }
}

await logActivity({
  userId: user.id,
  action: "STUDY_CREATED",
  description: `${isDraftSave ? "Saved draft study" : "Created study"} "${studyTitle}"`,
  resourceId: study.id,
  resourceType: "Study",
});

return NextResponse.json(
  {
    message:
      "Research study created successfully.",

    study,
  },
  { status: 201 }
);
  } catch (error) {
    console.error(
      "Study creation error:",
      error
    );

    return NextResponse.json(
      {
        error:
          error instanceof Error ? error.message : "Failed to create research study.",
      },
      { status: 500 }
    );
  }
}