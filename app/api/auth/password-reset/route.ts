import { createHash } from "node:crypto";
import { after, NextResponse } from "next/server";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rateLimit";
import { validateBody } from "@/lib/validation";
import { prisma } from "@/lib/prisma";
import { sendPasswordResetEmail } from "@/lib/emailService";
import { SITE_URL } from "@/lib/siteUrl";
import {
  createPasswordResetToken,
  hashPasswordResetToken,
  PASSWORD_RESET_TTL_MS,
} from "@/lib/passwordResetTokens";

const RequestSchema = z.object({
  email: z.string().trim().email().max(254),
});

const GENERIC_RESPONSE = {
  message: "If an account exists for that email, a password reset link will be sent.",
};

export async function POST(request: Request) {
  const ipRateLimit = checkRateLimit(request, "PASSWORD_RESET");
  if (!ipRateLimit.allowed) return ipRateLimit.response;

  const validation = await validateBody(RequestSchema, request);
  if (!validation.ok) return validation.response;

  const email = validation.data.email.toLowerCase();
  const emailRateLimit = checkRateLimit(
    request,
    "PASSWORD_RESET",
    `email:${createHash("sha256").update(email).digest("hex")}`,
  );
  if (!emailRateLimit.allowed) return emailRateLimit.response;

  after(async () => {
    try {
      const user = await prisma.user.findUnique({
        where: { email },
        select: { id: true, name: true, email: true, isVerified: true },
      });

      if (!user?.isVerified) return;

      const token = createPasswordResetToken();
      const tokenHash = hashPasswordResetToken(token);
      const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);

      await prisma.passwordResetToken.upsert({
        where: { userId: user.id },
        create: { userId: user.id, tokenHash, expiresAt },
        update: { tokenHash, expiresAt, createdAt: new Date() },
      });

      const resetUrl = new URL("/reset-password", SITE_URL);
      resetUrl.searchParams.set("token", token);

      try {
        const delivery = await sendPasswordResetEmail({
          to: user.email,
          name: user.name,
          resetLink: resetUrl.toString(),
        });

        if (!delivery.success) {
          await prisma.passwordResetToken.deleteMany({
            where: { userId: user.id, tokenHash },
          });
          console.error("Password reset email was not delivered.", { userId: user.id });
        }
      } catch (error) {
        await prisma.passwordResetToken.deleteMany({
          where: { userId: user.id, tokenHash },
        });
        console.error("Password reset email delivery failed.", { userId: user.id, error });
      }
    } catch (error) {
      console.error("Password reset request processing failed.", error);
    }
  });

  return NextResponse.json(GENERIC_RESPONSE);
}
