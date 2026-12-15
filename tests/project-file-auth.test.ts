import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { ProjectRole } from "../generated/prisma/enums";
import {
  canAssignProjectRole,
  canUpdateProjectFile,
  getProjectRolePermissions,
  isInvitationEmailMatch,
  isInvitableProjectRole,
  resolveProjectRole,
  sanitizeProjectFile,
} from "../lib/projects/auth";

describe("Project file sensitivity permissions", () => {
  const researchAssistant = {
    canAccessHealthData: false,
    canManageProject: false,
  };
  const dataAnalyst = {
    canAccessHealthData: true,
    canManageProject: false,
  };
  const projectManager = {
    canAccessHealthData: true,
    canManageProject: true,
  };

  test("research assistants cannot update sensitive files or change sensitivity", () => {
    assert.equal(canUpdateProjectFile(researchAssistant, true, undefined), false);
    assert.equal(canUpdateProjectFile(researchAssistant, false, true), false);
    assert.equal(canUpdateProjectFile(researchAssistant, false, false), false);
  });

  test("data analysts can update sensitive files but cannot change sensitivity", () => {
    assert.equal(canUpdateProjectFile(dataAnalyst, true, undefined), true);
    assert.equal(canUpdateProjectFile(dataAnalyst, false, true), false);
  });

  test("project managers can update files and sensitivity status", () => {
    assert.equal(canUpdateProjectFile(projectManager, true, false), true);
  });

  test("public nonmembers receive viewer permissions regardless of global researcher role", () => {
    const role = resolveProjectRole(false, undefined, false);
    const permissions = getProjectRolePermissions(role, false, false);

    assert.equal(role, ProjectRole.ADVISOR_VIEWER);
    assert.equal(permissions.canManageProject, false);
    assert.equal(permissions.canManageTeam, false);
    assert.equal(permissions.canEditTasks, false);
    assert.equal(permissions.canAccessHealthData, false);
  });

  test("research project members receive only role-based capabilities", () => {
    const researcher = getProjectRolePermissions(ProjectRole.RESEARCHER, false, false);
    assert.equal(researcher.canManageProject, false);
    assert.equal(researcher.canManageTeam, false);
    assert.equal(researcher.canEditTasks, true);
    assert.equal(researcher.canAccessHealthData, false);

    const principalInvestigator = getProjectRolePermissions(
      ProjectRole.PRINCIPAL_INVESTIGATOR,
      false,
      false
    );
    assert.equal(principalInvestigator.canManageProject, true);
    assert.equal(principalInvestigator.canManageTeam, true);
    assert.equal(principalInvestigator.canAccessHealthData, true);
  });

  test("project owner role cannot be granted by invitation or non-leads", () => {
    assert.equal(isInvitableProjectRole(ProjectRole.RESEARCHER), true);
    assert.equal(isInvitableProjectRole(ProjectRole.PROJECT_OWNER), false);
    assert.equal(isInvitableProjectRole("NOT_A_ROLE"), false);
    assert.equal(
      canAssignProjectRole({ isLead: false, userRole: "RESEARCHER" }, ProjectRole.PROJECT_OWNER),
      false
    );
    assert.equal(
      canAssignProjectRole({ isLead: true, userRole: "RESEARCHER" }, ProjectRole.PROJECT_OWNER),
      true
    );
  });

  test("invitation actions require the invited account email", () => {
    assert.equal(
      isInvitationEmailMatch("Researcher@Example.org", "researcher@example.org"),
      true
    );
    assert.equal(
      isInvitationEmailMatch("researcher@example.org", "other@example.org"),
      false
    );
    assert.equal(isInvitationEmailMatch("researcher@example.org", null), false);
  });

  test("sensitive file and version URLs are removed for users without clearance", () => {
    const file = sanitizeProjectFile(
      {
        fileUrl: "https://files.example.org/current",
        isSensitiveHealthData: true,
        versions: [{ fileUrl: "https://files.example.org/previous" }],
      },
      false
    );

    assert.equal(file.fileUrl, null);
    assert.equal(file.isRestrictedForUser, true);
    assert.equal(file.versions[0].fileUrl, null);
  });
});
