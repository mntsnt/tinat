import assert from "node:assert/strict";
import crypto from "crypto";
import test from "node:test";
import {
  escapeTelegramHtml,
  getAppBaseUrl,
  sanitizeTelegramButtonUrl,
  truncateTelegramText,
  verifyTelegramWebhookSecret,
} from "../lib/telegram";
import {
  sanitizeMiniAppNextPath,
  verifyTelegramWebAppInitData,
} from "../lib/telegramWebApp";
import {
  buildHomeMenuView,
  buildMenuKeyboard,
  buildWalletView,
} from "../lib/telegramBotViews";
import {
  buildAskDeckSvg,
  generateQrBuffers,
  renderAskDeckPng,
} from "../lib/telegramMedia";

test("escapeTelegramHtml escapes HTML special characters safely", () => {
  assert.equal(
    escapeTelegramHtml(`Study <A & B> "Test"`),
    "Study &lt;A &amp; B&gt; &quot;Test&quot;"
  );
});

test("verifyTelegramWebhookSecret enforces exact secret header match and rejects unset secret", () => {
  const previous = process.env.TELEGRAM_WEBHOOK_SECRET;
  try {
    delete process.env.TELEGRAM_WEBHOOK_SECRET;
    assert.equal(verifyTelegramWebhookSecret("anything"), false);

    process.env.TELEGRAM_WEBHOOK_SECRET = "super-secret-token-123";
    assert.equal(verifyTelegramWebhookSecret(null), false);
    assert.equal(verifyTelegramWebhookSecret("wrong-secret"), false);
    assert.equal(verifyTelegramWebhookSecret("super-secret-token-12"), false);
    assert.equal(verifyTelegramWebhookSecret("super-secret-token-123"), true);
  } finally {
    if (previous === undefined) {
      delete process.env.TELEGRAM_WEBHOOK_SECRET;
    } else {
      process.env.TELEGRAM_WEBHOOK_SECRET = previous;
    }
  }
});

function signTestInitData(fields: Record<string, string>, botToken: string): string {
  const sorted = Object.keys(fields)
    .sort()
    .map((key) => `${key}=${fields[key]}`)
    .join("\n");
  const secretKey = crypto.createHmac("sha256", "WebAppData").update(botToken).digest();
  const hash = crypto.createHmac("sha256", secretKey).update(sorted).digest("hex");
  const params = new URLSearchParams({ ...fields, hash });
  return params.toString();
}

test("verifyTelegramWebAppInitData accepts valid HMAC and rejects tampering, wrong token, or stale auth_date", () => {
  const token = "123456:TEST_BOT_TOKEN";
  const now = 1_700_000_000;
  const userJson = JSON.stringify({ id: 987654321, username: "abebe", first_name: "Abebe" });
  const valid = signTestInitData({ auth_date: String(now - 60), user: userJson }, token);

  const parsed = verifyTelegramWebAppInitData(valid, token, now);
  assert.ok(parsed);
  assert.equal(parsed.telegramUserId, "987654321");
  assert.equal(parsed.username, "abebe");
  assert.equal(parsed.firstName, "Abebe");

  // Wrong token
  assert.equal(verifyTelegramWebAppInitData(valid, "999999:OTHER_TOKEN", now), null);
  // Tampered payload
  assert.equal(verifyTelegramWebAppInitData(valid.replace("abebe", "hacker"), token, now), null);
  // Expired auth_date (> 24h)
  const stale = signTestInitData({ auth_date: String(now - 90_000), user: userJson }, token);
  assert.equal(verifyTelegramWebAppInitData(stale, token, now), null);
});

test("sanitizeMiniAppNextPath allows only safe internal paths", () => {
  assert.equal(sanitizeMiniAppNextPath("/participant/studies/abc", "PARTICIPANT"), "/participant/studies/abc");
  assert.equal(sanitizeMiniAppNextPath("/researcher", "RESEARCHER"), "/researcher");
  assert.equal(sanitizeMiniAppNextPath("https://evil.example", "PARTICIPANT"), "/participant/studies");
  assert.equal(sanitizeMiniAppNextPath("//evil.example", "RESEARCHER"), "/researcher");
  assert.equal(sanitizeMiniAppNextPath("/\\evil", "PARTICIPANT"), "/participant/studies");
  assert.equal(sanitizeMiniAppNextPath(null, "RESEARCHER"), "/researcher");
});

test("buildMenuKeyboard and buildHomeMenuView return role-aware interactive buttons", () => {
  const rMenu = buildMenuKeyboard("RESEARCHER", "https://tinat.et").flat();
  assert.ok(rMenu.some((b) => b.callbackData === "my_studies"));
  assert.ok(rMenu.some((b) => b.callbackData === "collector_apps"));
  assert.ok(rMenu.some((b) => b.callbackData === "my_forms"));
  assert.ok(rMenu.some((b) => b.callbackData === "search_prompt"));
  assert.ok(!rMenu.some((b) => b.callbackData === "wallet"));
  assert.ok(!rMenu.some((b) => b.callbackData === "browse_studies"));
  assert.ok(!rMenu.some((b) => b.callbackData === "saved_studies"));
  assert.ok(!rMenu.some((b) => b.callbackData === "submissions"));
  assert.ok(!rMenu.some((b) => b.callbackData === "collector_mode"));
  assert.ok(rMenu.some((b) => b.webAppUrl?.includes("/tg?next=")));

  const pMenu = buildMenuKeyboard("PARTICIPANT", "https://tinat.et").flat();
  assert.ok(pMenu.some((b) => b.callbackData === "browse_studies"));
  assert.ok(pMenu.some((b) => b.callbackData === "saved_studies"));
  assert.ok(pMenu.some((b) => b.callbackData === "collector_mode"));
  assert.ok(pMenu.some((b) => b.callbackData === "wallet"));
  assert.ok(pMenu.some((b) => b.callbackData === "my_forms"));
  assert.ok(!pMenu.some((b) => b.callbackData === "search_prompt"));
  assert.ok(!pMenu.some((b) => b.callbackData === "my_studies"));
  assert.ok(!pMenu.some((b) => b.callbackData === "collector_apps"));
  assert.ok(!pMenu.some((b) => b.callbackData === "comments"));

  const aMenu = buildMenuKeyboard("ADMIN", "https://tinat.et").flat();
  assert.ok(aMenu.some((b) => b.callbackData === "admin_overview"));
  assert.ok(aMenu.some((b) => b.callbackData === "admin_ethics"));
  assert.ok(!aMenu.some((b) => b.callbackData === "wallet"));
  assert.ok(!aMenu.some((b) => b.callbackData === "search_prompt"));
  assert.ok(!aMenu.some((b) => b.callbackData === "ask_menu"));

  const home = buildHomeMenuView(
    {
      id: "u1",
      name: "Abebe Kebede",
      role: "RESEARCHER",
      wallet: { balance: 150, pendingBalance: 0, totalEarned: 300, totalWithdrawn: 0 },
    },
    "https://tinat.et"
  );
  assert.match(home.text, /Hello, <b>Abebe<\/b>/);
  assert.match(home.text, /<code>/);

  const participantHome = buildHomeMenuView(
    {
      id: "u2",
      name: "Sara Ali",
      role: "PARTICIPANT",
      wallet: { balance: 45, pendingBalance: 0, totalEarned: 80, totalWithdrawn: 0 },
    },
    "https://tinat.et"
  );
  assert.match(participantHome.text, /Hello, <b>Sara<\/b>/);
  assert.doesNotMatch(participantHome.text, /PubMed|ScholarXiv|ClinicalTrials/);

  const wallet = buildWalletView(
    {
      id: "u1",
      name: "Abebe Kebede",
      role: "PARTICIPANT",
      wallet: { balance: 45, pendingBalance: 10, totalEarned: 80, totalWithdrawn: 25 },
    },
    "https://tinat.et"
  );
  assert.match(wallet.text, /45 TC/);
  assert.match(wallet.text, /Pending: <b>10 TC<\/b>/);
  assert.ok(rMenu.some((b) => b.callbackData === "qr_hub"));
  assert.ok(rMenu.some((b) => b.callbackData === "ask_menu"));
  assert.ok(pMenu.some((b) => b.callbackData === "qr_hub"));
  assert.ok(pMenu.some((b) => b.callbackData === "ask_menu"));
});

test("generateQrBuffers produces valid PNG and SVG QR buffers", async () => {
  const { png, svg } = await generateQrBuffers("https://tinat.et/participant/studies/demo123");
  assert.equal(png.subarray(0, 4).toString("hex"), "89504e47");
  assert.ok(png.length > 500);
  const svgText = svg.toString("utf8");
  assert.match(svgText, /<svg/);
  assert.match(svgText, /<\/svg>/);
});

test("buildAskDeckSvg and renderAskDeckPng generate valid SVG and PNG Ask decks", async () => {
  const input = {
    questionText: "How do I choose a sample size for a cross-sectional study?",
    answerText: "Start with expected prevalence, precision (usually 5%), and 95% confidence level.",
    displayName: "Dr. Hana Tesfaye",
    username: "hana",
    theme: "emerald",
  };

  const svg = buildAskDeckSvg(input).toString("utf8");
  assert.match(svg, /<svg/);
  assert.match(svg, /TINAT ASK/);
  assert.match(svg, /@hana/);
  assert.match(svg, /cross-sectional study/);
  assert.match(svg, /tinat\.et\/ask\/hana/);

  const png = await renderAskDeckPng(input);
  assert.equal(png.subarray(0, 4).toString("hex"), "89504e47");
  assert.ok(png.length > 5000);
});

test("sanitizeTelegramButtonUrl allows only valid http(s) URLs", () => {
  assert.equal(sanitizeTelegramButtonUrl("https://tinat.et/studies/1"), "https://tinat.et/studies/1");
  assert.equal(sanitizeTelegramButtonUrl("http://example.com/paper"), "http://example.com/paper");
  assert.equal(sanitizeTelegramButtonUrl("javascript:alert(1)"), null);
  assert.equal(sanitizeTelegramButtonUrl("/relative/path"), null);
  assert.equal(sanitizeTelegramButtonUrl("not a url"), null);
  assert.equal(sanitizeTelegramButtonUrl(""), null);
});

test("truncateTelegramText respects max length without splitting HTML tags or entities", () => {
  assert.equal(truncateTelegramText("Hello", 20), "Hello");
  const withTag = "Hello <b>world</b> test";
  const cutTag = truncateTelegramText(withTag, 9);
  assert.ok(cutTag.endsWith("…"));
  assert.ok(!cutTag.includes("<b"));

  const withEntity = "A &amp; B";
  const cutEntity = truncateTelegramText(withEntity, 6);
  assert.ok(cutEntity.endsWith("…"));
  assert.ok(!cutEntity.includes("&am"));
});

test("getAppBaseUrl blocks ngrok URLs in production and falls back to https://tinat.et", () => {
  const env = process.env as Record<string, string | undefined>;
  const prevNodeEnv = env.NODE_ENV;
  const prevAppUrl = env.APP_URL;
  const prevPublicUrl = env.NEXT_PUBLIC_APP_URL;
  try {
    env.NODE_ENV = "production";
    env.APP_URL = "https://inconsiderately-unsarcastical-valentino.ngrok-free.dev";
    env.NEXT_PUBLIC_APP_URL = "https://inconsiderately-unsarcastical-valentino.ngrok-free.dev";
    assert.equal(getAppBaseUrl(), "https://tinat.et");

    env.APP_URL = "https://tinat.et/";
    assert.equal(getAppBaseUrl(), "https://tinat.et");
  } finally {
    env.NODE_ENV = prevNodeEnv;
    if (prevAppUrl === undefined) delete env.APP_URL;
    else env.APP_URL = prevAppUrl;
    if (prevPublicUrl === undefined) delete env.NEXT_PUBLIC_APP_URL;
    else env.NEXT_PUBLIC_APP_URL = prevPublicUrl;
  }
});
