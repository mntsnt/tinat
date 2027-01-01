import assert from "node:assert/strict";
import test from "node:test";
import { BUILT_IN_GAME_PACKS, getGamePackBySlug } from "../lib/games/packs";
import {
  ALLOWED_QUIZ_UPLOAD_MIMES,
  computeRaceScore,
  formatElapsedMs,
  GAME_CODE_ALPHABET,
  generateRoomCode,
  MAX_SOURCE_CONTENT_CHARS,
  normalizeGeneratedQuizPayload,
  normalizeRoomCode,
  rankPlayers,
  sanitizeNickname,
  sanitizeSourceContent,
} from "../lib/games/core";

test("all built-in research and medical packs are valid", () => {
  assert.ok(BUILT_IN_GAME_PACKS.length >= 5);
  const slugs = new Set<string>();
  for (const pack of BUILT_IN_GAME_PACKS) {
    assert.equal(slugs.has(pack.slug), false, `Duplicate pack slug: ${pack.slug}`);
    slugs.add(pack.slug);
    assert.ok(pack.questions.length >= 6);
    assert.equal(getGamePackBySlug(pack.slug)?.slug, pack.slug);
    for (const q of pack.questions) {
      assert.ok(q.prompt.trim().length > 10);
      assert.equal(q.options.length, 4);
      assert.ok(q.correctIndex >= 0 && q.correctIndex <= 3);
      assert.ok(q.explanation.trim().length > 5);
    }
  }
  assert.ok(getGamePackBySlug("clinical-medicine-quickfire"));
  assert.ok(getGamePackBySlug("public-health-ethiopia"));
});

test("room codes use safe alphabet and sanitize nicknames cleanly", () => {
  for (let i = 0; i < 20; i++) {
    const code = generateRoomCode(6);
    assert.equal(code.length, 6);
    for (const ch of code) {
      assert.ok(GAME_CODE_ALPHABET.includes(ch), `Unexpected char ${ch}`);
    }
  }
  assert.equal(normalizeRoomCode(" ab-12cd "), "AB12CD");
  assert.equal(sanitizeNickname("  Dr.   <b>Selam</b>\n"), "Dr. bSelam/b");
  assert.equal(sanitizeNickname("A".repeat(40)).length, 24);
});

test("race scoring rewards speed and penalizes wrong guesses", () => {
  const fast = computeRaceScore({ isCorrect: true, responseMs: 1000 });
  const slow = computeRaceScore({ isCorrect: true, responseMs: 15000 });
  const wrong = computeRaceScore({ isCorrect: false, responseMs: 500, wrongPenaltyMs: 3000 });

  assert.ok(fast.points > slow.points);
  assert.equal(fast.penaltyMs, 0);
  assert.equal(wrong.points, 0);
  assert.equal(wrong.penaltyMs, 3000);
});

test("rankPlayers orders finished players by accuracy then effective finish time", () => {
  const start = new Date("2026-12-31T10:00:00Z");
  const ranked = rankPlayers(
    [
      {
        id: "active",
        nickname: "Still Playing",
        color: "#000",
        currentIndex: 5,
        correctCount: 5,
        wrongCount: 0,
        score: 4500,
        penaltyMs: 0,
        finishedAt: null,
      },
      {
        id: "penalized",
        nickname: "Fast But Wrong",
        color: "#111",
        currentIndex: 8,
        correctCount: 7,
        wrongCount: 1,
        score: 6500,
        penaltyMs: 6000,
        finishedAt: new Date("2026-12-31T10:00:30Z"),
      },
      {
        id: "winner",
        nickname: "Accurate Runner",
        color: "#222",
        currentIndex: 8,
        correctCount: 8,
        wrongCount: 0,
        score: 7200,
        penaltyMs: 0,
        finishedAt: new Date("2026-12-31T10:00:40Z"),
      },
    ],
    start
  );

  assert.deepEqual(
    ranked.map((p) => p.id),
    ["winner", "penalized", "active"]
  );
  assert.equal(ranked[0].rank, 1);
  assert.equal(ranked[1].effectiveTimeMs, 36_000);
  assert.equal(formatElapsedMs(ranked[0].effectiveTimeMs), "40.0s");
  assert.equal(formatElapsedMs(75_000), "1m 15s");
});

test("normalizeGeneratedQuizPayload coerces string/letter indices and drops broken items", () => {
  const result = normalizeGeneratedQuizPayload(
    {
      title: "Cardiology Quiz",
      questions: [
        {
          prompt: "First valid question with string index?",
          options: ["Alpha", "Beta", "Gamma", "Delta"],
          correctIndex: "2",
          explanation: "Gamma is right.",
        },
        {
          prompt: "Second valid question with letter answer?",
          options: ["One", "Two", "Three", "Four"],
          correctIndex: "B",
          explanation: "Two is right.",
        },
        {
          prompt: "Third valid question matching option text?",
          options: ["Aspirin", "Water", "Sugar", "Salt"],
          correctIndex: "Aspirin",
        },
        {
          prompt: "Broken question missing valid correctIndex",
          options: ["A", "B", "C", "D"],
          correctIndex: "Z",
        },
      ],
    },
    "Fallback"
  );

  assert.equal(result.title, "Cardiology Quiz");
  assert.equal(result.questions.length, 3);
  assert.equal(result.questions[0].correctIndex, 2);
  assert.equal(result.questions[1].correctIndex, 1);
  assert.equal(result.questions[2].correctIndex, 0);
  assert.ok(result.questions[2].explanation.includes("Aspirin"));
});

test("sanitizeSourceContent trims control chars, collapses blanks, and caps length", () => {
  const dirty = `  Title\u0000\r\n\r\n\r\n\r\n\r\nParagraph two  `;
  assert.equal(sanitizeSourceContent(dirty), "Title\n\n\nParagraph two");

  const huge = "A".repeat(MAX_SOURCE_CONTENT_CHARS + 500);
  assert.equal(sanitizeSourceContent(huge).length, MAX_SOURCE_CONTENT_CHARS);

  assert.equal(ALLOWED_QUIZ_UPLOAD_MIMES.has("application/pdf"), true);
  assert.equal(ALLOWED_QUIZ_UPLOAD_MIMES.has("image/png"), true);
  assert.equal(ALLOWED_QUIZ_UPLOAD_MIMES.has("application/x-msdownload"), false);
});
