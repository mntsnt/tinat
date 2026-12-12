import { prisma } from "@/lib/prisma";
import { academyModulesData, getLearningPath, getModuleBySlug } from "./content";

export async function issueAcademyCertificatesForModulePass(params: {
  userId: string;
  learnerName: string;
  moduleSlug: string;
  score: number;
}) {
  const { userId, learnerName, moduleSlug, score } = params;
  const academyModule = getModuleBySlug(moduleSlug);
  if (!academyModule) {
    return { moduleCertificate: null, pathCertificate: null };
  }

  // 1. Upsert module-level certificate (keep highest achieved score)
  const existingModuleCert = await prisma.academyCertificate.findFirst({
    where: {
      userId,
      type: "MODULE",
      targetSlug: moduleSlug,
    },
  });

  const moduleCertificate = existingModuleCert
    ? score > existingModuleCert.averageScore
      ? await prisma.academyCertificate.update({
          where: { id: existingModuleCert.id },
          data: {
            averageScore: score,
            learnerName,
            issueDate: new Date(),
          },
        })
      : existingModuleCert
    : await prisma.academyCertificate.create({
        data: {
          userId,
          learnerName,
          type: "MODULE",
          targetSlug: moduleSlug,
          title: academyModule.title,
          averageScore: score,
        },
      });

  // 2. Check if learner has passed every module in this module's learning path
  const pathModules = academyModulesData.filter((m) => m.pathId === academyModule.pathId);
  const path = getLearningPath(academyModule.pathId);
  let pathCertificate = null;

  if (path && pathModules.length > 0) {
    const passedAttempts = await prisma.academyQuizAttempt.findMany({
      where: {
        userId,
        passed: true,
        moduleSlug: { in: pathModules.map((m) => m.slug) },
      },
      select: {
        moduleSlug: true,
        score: true,
      },
    });

    const bestScoreBySlug = new Map<string, number>();
    for (const attempt of passedAttempts) {
      const prev = bestScoreBySlug.get(attempt.moduleSlug) ?? 0;
      if (attempt.score > prev) {
        bestScoreBySlug.set(attempt.moduleSlug, attempt.score);
      }
    }
    // Ensure current pass is reflected even before caller reads back
    const currentBest = bestScoreBySlug.get(moduleSlug) ?? 0;
    if (score > currentBest) {
      bestScoreBySlug.set(moduleSlug, score);
    }

    const allPathModulesPassed = pathModules.every((m) => bestScoreBySlug.has(m.slug));
    if (allPathModulesPassed) {
      const scores = pathModules.map((m) => bestScoreBySlug.get(m.slug) ?? 0);
      const averageScore = Math.round(
        (scores.reduce((sum, s) => sum + s, 0) / scores.length) * 10
      ) / 10;

      const existingPathCert = await prisma.academyCertificate.findFirst({
        where: {
          userId,
          type: "PATH",
          targetSlug: path.id,
        },
      });

      pathCertificate = existingPathCert
        ? averageScore > existingPathCert.averageScore
          ? await prisma.academyCertificate.update({
              where: { id: existingPathCert.id },
              data: {
                averageScore,
                learnerName,
                issueDate: new Date(),
              },
            })
          : existingPathCert
        : await prisma.academyCertificate.create({
            data: {
              userId,
              learnerName,
              type: "PATH",
              targetSlug: path.id,
              title: path.title,
              averageScore,
            },
          });
    }
  }

  return { moduleCertificate, pathCertificate };
}
