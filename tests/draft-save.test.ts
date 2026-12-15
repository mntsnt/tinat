import test, { after, before } from "node:test";
import assert from "node:assert/strict";
import "dotenv/config";
import { SignJWT } from "jose";

process.env.AUTH_SECRET = process.env.AUTH_SECRET || "tinat-auth-secret-for-draft-save-tests-min-32-chars!";
(process.env as Record<string, string>).NODE_ENV = "test";

import { prisma } from "../lib/prisma";
import { UserRole } from "@/generated/prisma/enums";
import { POST as createStudy } from "../app/api/studies/route";
import { GET as getStudy, PATCH as updateStudy } from "../app/api/studies/[id]/route";
import { POST as createForm } from "../app/api/forms/route";
import { GET as getPublicForm } from "../app/api/f/[id]/route";

const createdStudyIds: string[] = [];
let researcherId: string;
let participantId: string;
let collectorId: string;

function getTestSecretKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not configured");
  return new TextEncoder().encode(secret);
}

async function tokenFor(userId: string) {
  return new SignJWT({ userId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("2h")
    .sign(getTestSecretKey());
}

function jsonRequest(path: string, method: string, token: string, body?: unknown) {
  return new Request(`http://localhost:3000${path}`, {
    method,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

before(async () => {
  const researcher = await prisma.user.upsert({
    where: { email: "draft-feature-researcher@tinat.test" },
    update: {
      role: UserRole.RESEARCHER,
      isVerified: true,
      faydaVerified: false,
      codeOfConductAcceptedAt: new Date(),
      dpaAcceptedAt: new Date(),
    },
    create: {
      email: "draft-feature-researcher@tinat.test",
      name: "Draft Feature Researcher",
      passwordHash: "$2a$10$abcdefghijklmnopqrstuvwxyz012345",
      role: UserRole.RESEARCHER,
      isVerified: true,
      faydaVerified: false,
      codeOfConductAcceptedAt: new Date(),
      dpaAcceptedAt: new Date(),
    },
  });
  researcherId = researcher.id;

  const participant = await prisma.user.upsert({
    where: { email: "draft-feature-participant@tinat.test" },
    update: { role: UserRole.PARTICIPANT },
    create: {
      email: "draft-feature-participant@tinat.test",
      name: "Draft Feature Participant",
      passwordHash: "$2a$10$abcdefghijklmnopqrstuvwxyz012345",
      role: UserRole.PARTICIPANT,
      isVerified: true,
    },
  });
  participantId = participant.id;

  const collector = await prisma.user.upsert({
    where: { email: "private-study-collector@tinat.test" },
    update: { role: UserRole.PARTICIPANT },
    create: {
      email: "private-study-collector@tinat.test",
      name: "Private Study Collector",
      passwordHash: "$2a$10$abcdefghijklmnopqrstuvwxyz012345",
      role: UserRole.PARTICIPANT,
      isVerified: true,
    },
  });
  collectorId = collector.id;
});

after(async () => {
  if (createdStudyIds.length > 0) {
    await prisma.study.deleteMany({ where: { id: { in: createdStudyIds } } });
  }
});

test("incomplete study drafts persist privately while normal study creation stays strict", async () => {
  const researcherToken = await tokenFor(researcherId);
  const incompleteStudy = {
    title: "",
    bannerTheme: "canopy",
    category: "Public Health",
    participantTarget: 0,
    collectorsNeeded: 0,
    collectorPayRateCents: 0,
    questions: [{ text: "", type: "SHORT_TEXT", required: true, options: [] }],
    saveAsDraft: true,
  };
  const createResponse = await createStudy(
    jsonRequest("/api/studies", "POST", researcherToken, incompleteStudy)
  );
  assert.equal(createResponse.status, 201);
  const created = await createResponse.json();
  createdStudyIds.push(created.study.id);
  assert.equal(created.study.status, "DRAFT");
  assert.equal(created.study.title, "Untitled study");
  assert.equal(created.study.questions[0].text, "");

  const ownerRead = await getStudy(
    jsonRequest(`/api/studies/${created.study.id}`, "GET", researcherToken),
    { params: Promise.resolve({ id: created.study.id }) }
  );
  assert.equal(ownerRead.status, 200);

  const participantRead = await getStudy(
    jsonRequest(`/api/studies/${created.study.id}`, "GET", await tokenFor(participantId)),
    { params: Promise.resolve({ id: created.study.id }) }
  );
  assert.notEqual(participantRead.status, 200);

  const updateResponse = await updateStudy(
    jsonRequest(`/api/studies/${created.study.id}`, "PATCH", researcherToken, {
      title: "",
      saveAsDraft: true,
      questions: [{ text: "", type: "SHORT_TEXT", required: false, options: [] }],
    }),
    { params: Promise.resolve({ id: created.study.id }) }
  );
  assert.equal(updateResponse.status, 200);
  const savedStudy = await prisma.study.findUnique({
    where: { id: created.study.id },
    include: { questions: true },
  });
  assert.equal(savedStudy?.status, "DRAFT");
  assert.equal(savedStudy?.title, "Untitled study");
  assert.equal(savedStudy?.questions[0].text, "");

  const strictCreate = await createStudy(
    jsonRequest("/api/studies", "POST", researcherToken, {
      ...incompleteStudy,
      saveAsDraft: false,
    })
  );
  assert.equal(strictCreate.status, 400);
});

test("incomplete form drafts are saved but not exposed through public form links", async () => {
  const researcherToken = await tokenFor(researcherId);
  const incompleteForm = {
    title: "",
    questions: [{ text: "", type: "SINGLE_CHOICE", options: [] }],
    saveAsDraft: true,
  };
  const createResponse = await createForm(
    jsonRequest("/api/forms", "POST", researcherToken, incompleteForm)
  );
  assert.equal(createResponse.status, 200);
  const created = await createResponse.json();
  createdStudyIds.push(created.form.id);
  assert.equal(created.form.status, "DRAFT");
  assert.equal(created.form.title, "Untitled Form");
  assert.equal(created.form.questions[0].text, "");

  const publicRead = await getPublicForm(
    new Request(`http://localhost:3000/api/f/${created.form.id}`, { method: "GET" }),
    { params: Promise.resolve({ id: created.form.id }) }
  );
  assert.equal(publicRead.status, 404);

  const strictCreate = await createForm(
    jsonRequest("/api/forms", "POST", researcherToken, {
      ...incompleteForm,
      saveAsDraft: false,
    })
  );
  assert.equal(strictCreate.status, 400);
});

test("private published studies are visible only to owners, assigned users, and collectors", async () => {
  const assignedStudy = await prisma.study.create({
    data: {
      title: "Private assigned study access test",
      status: "ACTIVE",
      isPrivate: true,
      researcherId,
    },
  });
  createdStudyIds.push(assignedStudy.id);
  await prisma.studyParticipant.create({
    data: { studyId: assignedStudy.id, userId: participantId },
  });

  const collectorStudy = await prisma.study.create({
    data: {
      title: "Private collector access test",
      status: "ACTIVE",
      isPrivate: true,
      researcherId,
    },
  });
  createdStudyIds.push(collectorStudy.id);
  await prisma.studyDataCollector.create({
    data: { studyId: collectorStudy.id, userId: collectorId },
  });

  const publicStudy = await prisma.study.create({
    data: {
      title: "Public study access test",
      status: "ACTIVE",
      researcherId,
    },
  });
  createdStudyIds.push(publicStudy.id);

  const outsiderRead = await getStudy(
    jsonRequest(`/api/studies/${assignedStudy.id}`, "GET", await tokenFor(collectorId)),
    { params: Promise.resolve({ id: assignedStudy.id }) }
  );
  assert.equal(outsiderRead.status, 404);

  const assignedRead = await getStudy(
    jsonRequest(`/api/studies/${assignedStudy.id}`, "GET", await tokenFor(participantId)),
    { params: Promise.resolve({ id: assignedStudy.id }) }
  );
  assert.equal(assignedRead.status, 200);

  const collectorRead = await getStudy(
    jsonRequest(`/api/studies/${collectorStudy.id}`, "GET", await tokenFor(collectorId)),
    { params: Promise.resolve({ id: collectorStudy.id }) }
  );
  assert.equal(collectorRead.status, 200);

  const publicRead = await getStudy(
    new Request(`http://localhost:3000/api/studies/${publicStudy.id}`, { method: "GET" }),
    { params: Promise.resolve({ id: publicStudy.id }) }
  );
  assert.equal(publicRead.status, 200);
});
