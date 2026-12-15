import { requireUser } from "@/lib/authGuard";
import { prisma } from "@/lib/prisma";
import { ProjectRole, ProjectVisibility } from "@/generated/prisma/enums";

export interface ProjectAuthContext {
  userId: string;
  userRole: string; // Tinat global role (RESEARCHER, PARTICIPANT, ADMIN)
  projectId: string;
  projectRole: ProjectRole;
  isLead: boolean;
  canManageProject: boolean;
  canManageTeam: boolean;
  canEditTasks: boolean;
  canUploadFiles: boolean;
  canAccessHealthData: boolean;
  canMakeDecisions: boolean;
  canManageStudies: boolean;
}

export function canUpdateProjectFile(
  auth: Pick<ProjectAuthContext, "canAccessHealthData" | "canManageProject">,
  fileIsSensitive: boolean,
  requestedSensitiveValue: unknown
): boolean {
  return (
    (!fileIsSensitive || auth.canAccessHealthData) &&
    (typeof requestedSensitiveValue !== "boolean" || auth.canManageProject)
  );
}

export function resolveProjectRole(
  isLead: boolean,
  memberRole: ProjectRole | undefined,
  isGlobalAdmin: boolean
): ProjectRole {
  if (isLead) return ProjectRole.PROJECT_OWNER;
  if (memberRole) return memberRole;
  if (isGlobalAdmin) return ProjectRole.PRINCIPAL_INVESTIGATOR;
  return ProjectRole.ADVISOR_VIEWER;
}

export function getProjectRolePermissions(
  projectRole: ProjectRole,
  isLead: boolean,
  isGlobalAdmin: boolean
) {
  const canManageProject =
    isLead ||
    projectRole === ProjectRole.PROJECT_OWNER ||
    projectRole === ProjectRole.PRINCIPAL_INVESTIGATOR ||
    isGlobalAdmin;
  const canEditTasks =
    canManageProject ||
    projectRole === ProjectRole.RESEARCHER ||
    projectRole === ProjectRole.DATA_ANALYST ||
    projectRole === ProjectRole.RESEARCH_ASSISTANT;

  return {
    canManageProject,
    canManageTeam: canManageProject,
    canEditTasks,
    canUploadFiles: canEditTasks,
    canAccessHealthData:
      canManageProject || projectRole === ProjectRole.DATA_ANALYST,
    canMakeDecisions: canManageProject,
    canManageStudies: canManageProject,
  };
}

export function sanitizeProjectFile<TFile extends {
  fileUrl: string;
  isSensitiveHealthData: boolean;
  versions: Array<{ fileUrl: string }>;
}>(file: TFile, canAccessHealthData: boolean) {
  const isRestrictedForUser =
    file.isSensitiveHealthData && !canAccessHealthData;
  return {
    ...file,
    fileUrl: isRestrictedForUser ? null : file.fileUrl,
    isRestrictedForUser,
    versions: file.versions.map((version) => ({
      ...version,
      fileUrl: isRestrictedForUser ? null : version.fileUrl,
    })),
  };
}

export function isInvitationEmailMatch(
  inviteeEmail: string,
  accountEmail: string | null | undefined
): boolean {
  return (
    typeof accountEmail === "string" &&
    inviteeEmail.trim().toLowerCase() === accountEmail.trim().toLowerCase()
  );
}

export function isInvitableProjectRole(role: unknown): role is ProjectRole {
  return (
    role !== ProjectRole.PROJECT_OWNER &&
    Object.values(ProjectRole).some((projectRole) => projectRole === role)
  );
}

export function canAssignProjectRole(
  auth: Pick<ProjectAuthContext, "isLead" | "userRole">,
  role: ProjectRole
): boolean {
  return (
    role !== ProjectRole.PROJECT_OWNER ||
    auth.isLead ||
    auth.userRole === "ADMIN"
  );
}

export async function authorizeProjectAccess(
  projectId: string,
  req?: Request
): Promise<{ auth: ProjectAuthContext | null; error?: string; status?: number }> {
  const userAuth = await requireUser(req);
  if (!userAuth.ok) {
    return { auth: null, error: "Unauthorized. Please sign in.", status: 401 };
  }
  const user = userAuth.user;

  const project = await prisma.researchProject.findUnique({
    where: { id: projectId },
    select: {
      id: true,
      projectLeadId: true,
      visibility: true,
      isArchived: true,
      members: {
        where: { userId: user.id },
        select: { role: true, customPermissions: true },
      },
    },
  });

  if (!project) {
    return { auth: null, error: "Research project not found.", status: 404 };
  }

  const isGlobalAdmin = user.role === "ADMIN";
  const isLead = project.projectLeadId === user.id;
  const memberRecord = project.members[0];
  const isPublic = project.visibility === ProjectVisibility.PUBLIC;
  const isTeamAccessible = project.visibility === ProjectVisibility.TEAM && (user.role === "RESEARCHER" || user.role === "ADMIN");

  // If not a member, not the lead, not admin, and not a public or team project:
  if (!memberRecord && !isLead && !isGlobalAdmin && !isPublic && !isTeamAccessible) {
    return {
      auth: null,
      error: "You are not a member of this research project workspace.",
      status: 403,
    };
  }

  const projectRole = resolveProjectRole(
    isLead,
    memberRecord?.role,
    isGlobalAdmin
  );
  const permissions = getProjectRolePermissions(
    projectRole,
    isLead,
    isGlobalAdmin
  );

  return {
    auth: {
      userId: user.id,
      userRole: user.role,
      projectId: project.id,
      projectRole,
      isLead,
      ...permissions,
    },
  };
}

export async function logProjectActivity(params: {
  projectId: string;
  userId: string;
  action: string;
  description: string;
  metadata?: any;
}) {
  try {
    await prisma.projectActivity.create({
      data: {
        projectId: params.projectId,
        userId: params.userId,
        action: params.action,
        description: params.description,
        metadata: params.metadata || null,
      },
    });
  } catch (error) {
    console.error("Failed to log project activity:", error);
  }
}
