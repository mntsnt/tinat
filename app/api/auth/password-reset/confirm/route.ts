import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { checkRateLimit } from "@/lib/rateLimit";
import { validateBody } from "@/lib/validation";
import { prisma } from "@/lib/prisma";
import { hashPasswordResetToken } from "@/lib/passwordResetTokens";

const ConfirmSchema = z
  .object({
    token: z.string().min(32).max(128),
    password: z.string().min(8).max(128),
    confirmPassword: z.string().min(8).max(128),
  })
  .refine((value) => value.password === value.confirmPassword, {
    path: ["confirmPassword"],
    message: "Passwords do not match.",
  });

const INVALID_LINK_MESSAGE = "This reset link is invalid or expired. Request a new one.";

export async function POST(request: Request) {
  const rateLimit = checkRateLimit(request, "PASSWORD_RESET");
  if (!rateLimit.allowed) return rateLimit.response;

  const validation = await validateBody(ConfirmSchema, request);
  if (!validation.ok) return validation.response;

  const tokenHash = hashPasswordResetToken(validation.data.token);

  try {
    const resetToken = await prisma.passwordResetToken.findUnique({
      where: { tokenHash },
      select: { id: true, userId: true, expiresAt: true },
    });
    if (!resetToken || resetToken.expiresAt <= new Date()) {
      return NextResponse.json({ error: INVALID_LINK_MESSAGE }, { status: 400 });
    }

    const passwordHash = await bcrypt.hash(validation.data.password, 12);
    const now = new Date();
    const updated = await prisma.$transaction(async (transaction) => {
      const claim = await transaction.passwordResetToken.deleteMany({
        where: {
          id: resetToken.id,
          userId: resetToken.userId,
          tokenHash,
          expiresAt: { gt: now },
        },
      });
      if (claim.count !== 1) return false;

      const userUpdate = await transaction.user.updateMany({
        where: { id: resetToken.userId, isVerified: true },
        data: {
          passwordHash,
          sessionVersion: { increment: 1 },
        },
      });
      if (userUpdate.count !== 1) return false;

      await transaction.passwordResetToken.deleteMany({
        where: { userId: resetToken.userId },
      });
      return true;
    });

    if (!updated) {
      return NextResponse.json({ error: INVALID_LINK_MESSAGE }, { status: 400 });
    }

    return NextResponse.json({
      message: "Your password has been reset. Sign in with your new password.",
    });
  } catch (error) {
    console.error("Password reset confirmation failed.", error);
    return NextResponse.json(
      { error: "Unable to reset your password right now. Please try again." },
      { status: 500 },
    );
  }
}
