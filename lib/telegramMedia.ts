import QRCode from "qrcode";
import { ImageResponse } from "next/og";

export type AskDeckThemeName = "day" | "night" | "emerald";

export interface AskDeckInput {
  questionText: string;
  answerText: string;
  displayName: string;
  username: string;
  theme?: string | null;
}

interface DeckPalette {
  bgTop: string;
  bgBottom: string;
  cardBg: string;
  cardBorder: string;
  hairline: string;
  eyebrow: string;
  question: string;
  answer: string;
  muted: string;
  accent: string;
  avatarBg: string;
  avatarText: string;
}

const DECK_PALETTES: Record<AskDeckThemeName, DeckPalette> = {
  day: {
    bgTop: "#fafaf8",
    bgBottom: "#f1f0eb",
    cardBg: "#ffffff",
    cardBorder: "rgba(15, 23, 42, 0.08)",
    hairline: "rgba(15, 23, 42, 0.10)",
    eyebrow: "#047857",
    question: "#0f172a",
    answer: "#334155",
    muted: "#64748b",
    accent: "#059669",
    avatarBg: "#ecfdf5",
    avatarText: "#047857",
  },
  night: {
    bgTop: "#111519",
    bgBottom: "#090b0e",
    cardBg: "#181d23",
    cardBorder: "rgba(255, 255, 255, 0.10)",
    hairline: "rgba(255, 255, 255, 0.10)",
    eyebrow: "#34d399",
    question: "#f8fafc",
    answer: "#cbd5e1",
    muted: "#8b98a8",
    accent: "#10b981",
    avatarBg: "rgba(16, 185, 129, 0.18)",
    avatarText: "#6ee7b7",
  },
  emerald: {
    bgTop: "#062b22",
    bgBottom: "#031813",
    cardBg: "#0a362b",
    cardBorder: "rgba(167, 243, 208, 0.18)",
    hairline: "rgba(167, 243, 208, 0.18)",
    eyebrow: "#6ee7b7",
    question: "#ffffff",
    answer: "#d1fae5",
    muted: "#86d5b8",
    accent: "#34d399",
    avatarBg: "rgba(52, 211, 153, 0.20)",
    avatarText: "#a7f3d0",
  },
};

function resolveTheme(theme?: string | null): AskDeckThemeName {
  if (theme === "night") return "night";
  if (theme === "emerald") return "emerald";
  return "day";
}

function escapeXml(text: string): string {
  return text
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function getInitials(name: string): string {
  const parts = (name || "T").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "T";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function wrapLines(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const paragraphs = text.replace(/\r\n/g, "\n").split("\n");
  const lines: string[] = [];

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      if (lines.length > 0 && lines.length < maxLines) lines.push("");
      continue;
    }

    let current = "";
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (test.length <= maxCharsPerLine) {
        current = test;
      } else {
        if (current) lines.push(current);
        current = word.length > maxCharsPerLine ? `${word.slice(0, maxCharsPerLine - 1)}…` : word;
        if (lines.length >= maxLines) break;
      }
    }
    if (current && lines.length < maxLines) {
      lines.push(current);
    }
    if (lines.length >= maxLines) break;
  }

  return lines.slice(0, maxLines);
}

export async function generateQrBuffers(
  url: string
): Promise<{ png: Buffer; svg: Buffer }> {
  const options = {
    width: 1024,
    margin: 2,
    errorCorrectionLevel: "M" as const,
    color: {
      dark: "#0f172a",
      light: "#ffffff",
    },
  };

  const [png, svgString] = await Promise.all([
    QRCode.toBuffer(url, { ...options, type: "png" }),
    QRCode.toString(url, { ...options, type: "svg" }),
  ]);

  return {
    png,
    svg: Buffer.from(svgString, "utf8"),
  };
}

export function buildAskDeckSvg(input: AskDeckInput): Buffer {
  const w = 1080;
  const h = 1350;
  const padX = 92;
  const padY = 96;
  const cardW = w - padX * 2;
  const cardPadX = 64;
  const cardPadY = 64;

  const p = DECK_PALETTES[resolveTheme(input.theme)];
  const questionText = input.questionText.trim();
  const answerText = input.answerText.trim();
  const displayName = input.displayName.trim() || input.username;
  const username = input.username.trim().replace(/^@/, "");

  const qFontSize = questionText.length > 140 ? 38 : questionText.length > 80 ? 42 : 46;
  const qLineHeight = Math.round(qFontSize * 1.24);
  const qMaxChars = Math.max(20, Math.floor((cardW - cardPadX * 2) / (qFontSize * 0.56)));
  const qLines = wrapLines(questionText, qMaxChars, 6);
  const aFontSize = answerText.length > 420 ? 24 : answerText.length > 220 ? 28 : 32;
  const aLineHeight = Math.round(aFontSize * 1.48);
  const aMaxChars = Math.max(28, Math.floor((cardW - cardPadX * 2) / (aFontSize * 0.53)));
  const aLines = wrapLines(answerText, aMaxChars, 11);

  const eyebrowH = 38;
  const sectionGap = 36;
  const dividerH = 22;
  const contentH =
    eyebrowH +
    qLines.length * qLineHeight +
    (aLines.length > 0 ? sectionGap + dividerH + aLines.length * aLineHeight : 0);
  const cardH = Math.min(980, contentH + cardPadY * 2);
  const headerBottom = padY + 74;
  const footerTop = h - padY - 64;
  const cardY = headerBottom + Math.max(0, (footerTop - headerBottom - cardH) / 2);

  let cursorY = cardY + cardPadY;
  const textX = padX + cardPadX;

  const eyebrowEl = `<text x="${textX}" y="${cursorY + 14}" font-family="Figtree, system-ui, -apple-system, sans-serif" font-size="15" font-weight="700" letter-spacing="1.4" fill="${p.eyebrow}">QUESTION</text>`;
  cursorY += eyebrowH;

  const qEls = qLines
    .map((line) => {
      const el = `<text x="${textX}" y="${cursorY + qFontSize * 0.85}" font-family="Outfit, system-ui, -apple-system, sans-serif" font-size="${qFontSize}" font-weight="700" fill="${p.question}">${escapeXml(line)}</text>`;
      cursorY += qLineHeight;
      return el;
    })
    .join("\n");

  let answerSection = "";
  if (aLines.length > 0) {
    cursorY += sectionGap;
    const ruleY = cursorY;
    cursorY += dividerH;
    const aEls = aLines
      .map((line) => {
        const el = line
          ? `<text x="${textX}" y="${cursorY + aFontSize * 0.85}" font-family="Figtree, system-ui, -apple-system, sans-serif" font-size="${aFontSize}" font-weight="400" fill="${p.answer}">${escapeXml(line)}</text>`
          : "";
        cursorY += aLineHeight;
        return el;
      })
      .join("\n");
    answerSection = `
      <rect x="${textX}" y="${ruleY}" width="${cardW - cardPadX * 2}" height="1.5" fill="${p.hairline}" />
      <rect x="${textX}" y="${ruleY - 0.5}" width="44" height="3" rx="1.5" fill="${p.accent}" />
      ${aEls}
    `;
  }

  // 3x3 Tinat matrix dot mark
  const markSize = 30;
  const step = markSize / 3;
  const dotR = markSize * 0.115;
  const dots: string[] = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const isT = row === 0 || col === 1;
      dots.push(
        `<circle cx="${(padX + col * step + step / 2).toFixed(2)}" cy="${(padY + row * step + step / 2).toFixed(2)}" r="${dotR.toFixed(2)}" fill="${isT ? p.accent : p.hairline}" />`
      );
    }
  }

  const footerCenterY = h - padY - 22;
  const avatarR = 22;
  const svg = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
  <defs>
    <linearGradient id="bg" x1="0" y1="0" x2="0.35" y2="1">
      <stop offset="0" stop-color="${p.bgTop}" />
      <stop offset="1" stop-color="${p.bgBottom}" />
    </linearGradient>
    <radialGradient id="glow" cx="0.5" cy="0.12" r="0.72">
      <stop offset="0" stop-color="${p.accent}" stop-opacity="0.08" />
      <stop offset="1" stop-color="${p.accent}" stop-opacity="0" />
    </radialGradient>
  </defs>

  <rect width="${w}" height="${h}" fill="url(#bg)" />
  <rect width="${w}" height="${h}" fill="url(#glow)" />

  <!-- Top Editorial Header -->
  ${dots.join("\n  ")}
  <text x="${padX + markSize + 15}" y="${padY + markSize / 2 + 6}" font-family="Outfit, system-ui, -apple-system, sans-serif" font-size="19" font-weight="600" letter-spacing="1.2" fill="${p.muted}">TINAT ASK</text>
  <text x="${w - padX}" y="${padY + markSize / 2 + 6}" text-anchor="end" font-family="Figtree, system-ui, -apple-system, sans-serif" font-size="19" font-weight="500" fill="${p.muted}">@${escapeXml(username)}</text>

  <!-- Editorial Card -->
  <rect x="${padX}" y="${cardY}" width="${cardW}" height="${cardH}" rx="28" fill="${p.cardBg}" stroke="${p.cardBorder}" stroke-width="1.5" />
  ${eyebrowEl}
  ${qEls}
  ${answerSection}

  <!-- Minimalist Footer -->
  <circle cx="${padX + avatarR}" cy="${footerCenterY}" r="${avatarR}" fill="${p.avatarBg}" />
  <text x="${padX + avatarR}" y="${footerCenterY + 6}" text-anchor="middle" font-family="Outfit, system-ui, -apple-system, sans-serif" font-size="16" font-weight="700" fill="${p.avatarText}">${escapeXml(getInitials(displayName))}</text>
  <text x="${padX + avatarR * 2 + 14}" y="${footerCenterY + 6}" font-family="Outfit, system-ui, -apple-system, sans-serif" font-size="19" font-weight="600" fill="${p.question}">${escapeXml(displayName)}</text>
  <text x="${w - padX}" y="${footerCenterY + 6}" text-anchor="end" font-family="Figtree, system-ui, -apple-system, sans-serif" font-size="18" font-weight="500" fill="${p.muted}">tinat.et/ask/${escapeXml(username)}</text>
</svg>`;

  return Buffer.from(svg, "utf8");
}

export async function renderAskDeckPng(input: AskDeckInput): Promise<Buffer> {
  const p = DECK_PALETTES[resolveTheme(input.theme)];
  const questionText = input.questionText.trim();
  const answerText = input.answerText.trim();
  const safeQuestion = questionText.length > 260 ? `${questionText.slice(0, 259).trimEnd()}…` : questionText;
  const safeAnswer = answerText.length > 760 ? `${answerText.slice(0, 759).trimEnd()}…` : answerText;
  const displayName = input.displayName.trim() || input.username;
  const username = input.username.trim().replace(/^@/, "");

  const qFontSize = safeQuestion.length > 140 ? 38 : safeQuestion.length > 80 ? 42 : 46;
  const aFontSize = safeAnswer.length > 420 ? 24 : safeAnswer.length > 220 ? 28 : 32;

  const dotElements = [];
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const isT = row === 0 || col === 1;
      dotElements.push({
        type: "div",
        key: `${row}-${col}`,
        props: {
          style: {
            width: 7,
            height: 7,
            borderRadius: 999,
            backgroundColor: isT ? p.accent : p.hairline,
          },
        },
      });
    }
  }

  const element = {
    type: "div",
    props: {
      style: {
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
        width: "100%",
        height: "100%",
        padding: "96px 92px",
        backgroundImage: `linear-gradient(155deg, ${p.bgTop} 0%, ${p.bgBottom} 100%)`,
        fontFamily: "sans-serif",
      },
      children: [
        // Header
        {
          type: "div",
          props: {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
            },
            children: [
              {
                type: "div",
                props: {
                  style: { display: "flex", alignItems: "center", gap: 14 },
                  children: [
                    {
                      type: "div",
                      props: {
                        style: {
                          display: "flex",
                          flexWrap: "wrap",
                          width: 27,
                          height: 27,
                          gap: 3,
                        },
                        children: dotElements,
                      },
                    },
                    {
                      type: "div",
                      props: {
                        style: {
                          fontSize: 19,
                          fontWeight: 600,
                          letterSpacing: 1.5,
                          color: p.muted,
                        },
                        children: "TINAT ASK",
                      },
                    },
                  ],
                },
              },
              {
                type: "div",
                props: {
                  style: { fontSize: 19, color: p.muted },
                  children: `@${username}`,
                },
              },
            ],
          },
        },
        // Card
        {
          type: "div",
          props: {
            style: {
              display: "flex",
              flexDirection: "column",
              width: "100%",
              padding: "64px",
              borderRadius: 28,
              backgroundColor: p.cardBg,
              border: `1.5px solid ${p.cardBorder}`,
              boxShadow: "0 20px 48px rgba(15, 23, 42, 0.08)",
            },
            children: [
              {
                type: "div",
                props: {
                  style: {
                    fontSize: 15,
                    fontWeight: 700,
                    letterSpacing: 1.6,
                    color: p.eyebrow,
                    marginBottom: 18,
                  },
                  children: "QUESTION",
                },
              },
              {
                type: "div",
                props: {
                  style: {
                    fontSize: qFontSize,
                    fontWeight: 700,
                    lineHeight: 1.24,
                    color: p.question,
                  },
                  children: safeQuestion,
                },
              },
              {
                type: "div",
                props: {
                  style: {
                    display: "flex",
                    alignItems: "center",
                    width: "100%",
                    height: 2,
                    marginTop: 36,
                    marginBottom: 24,
                    backgroundColor: p.hairline,
                  },
                  children: {
                    type: "div",
                    props: {
                      style: {
                        width: 48,
                        height: 3,
                        borderRadius: 2,
                        backgroundColor: p.accent,
                      },
                    },
                  },
                },
              },
              {
                type: "div",
                props: {
                  style: {
                    fontSize: aFontSize,
                    lineHeight: 1.48,
                    color: p.answer,
                  },
                  children: safeAnswer,
                },
              },
            ],
          },
        },
        // Footer
        {
          type: "div",
          props: {
            style: {
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              width: "100%",
            },
            children: [
              {
                type: "div",
                props: {
                  style: { display: "flex", alignItems: "center", gap: 14 },
                  children: [
                    {
                      type: "div",
                      props: {
                        style: {
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          width: 44,
                          height: 44,
                          borderRadius: 999,
                          backgroundColor: p.avatarBg,
                          color: p.avatarText,
                          fontSize: 16,
                          fontWeight: 700,
                        },
                        children: getInitials(displayName),
                      },
                    },
                    {
                      type: "div",
                      props: {
                        style: { fontSize: 19, fontWeight: 600, color: p.question },
                        children: displayName,
                      },
                    },
                  ],
                },
              },
              {
                type: "div",
                props: {
                  style: { fontSize: 18, color: p.muted },
                  children: `tinat.et/ask/${username}`,
                },
              },
            ],
          },
        },
      ],
    },
  };

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const response = new ImageResponse(element as any, { width: 1080, height: 1350 });
  const arrayBuffer = await response.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
