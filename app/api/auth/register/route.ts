import { checkRateLimit } from "@/lib/rateLimit";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "../../../../lib/prisma";
import { logActivity } from "../../../../lib/activityLog";
import { generate6DigitCode, generateVerificationToken } from "@/lib/emailVerification";
import { sendVerificationEmail } from "@/lib/emailService";
import { notifyPlatformAdminByEmail } from "@/lib/platformEmailNotifications";
import { SITE_URL } from "@/lib/siteUrl";
import { getBaseUrl } from "@/lib/getRedirectUri";
import {
  PLATFORM_DOCUMENT_VERSIONS,
  getCombinedDocumentText,
  computeDocumentHash,
} from "@/lib/legal/platformDocuments";
import { hashIp } from "@/lib/legal/consentService";

export async function POST(request: Request) {
  try {
    const rateCheck = checkRateLimit(request, "REGISTER");
    if (!rateCheck.allowed) return rateCheck.response;
    const body = await request.json();

    const {
      name,
      email,
      password,
      role,
      termsAccepted,
      optionalContactConsent,
      documentHash,
      locale,
    } = body;

    if (!termsAccepted) {
      return NextResponse.json(
        { error: "You must read and agree to the Terms of Use and Privacy Notice to create an account." },
        { status: 400 }
      );
    }

    const currentCombinedText = getCombinedDocumentText();
    const currentHash = computeDocumentHash(currentCombinedText);

    if (documentHash && documentHash !== currentHash) {
      return NextResponse.json(
        { error: "Document version mismatch. Please review and accept the latest document text." },
        { status: 400 }
      );
    }

    if (!name || !email || !password) {
      return NextResponse.json(
        { error: "Name, email, and password are required." },
        { status: 400 }
      );
    }

    if (password.length < 8) {
      return NextResponse.json(
        { error: "Password must be at least 8 characters." },
        { status: 400 }
      );
    }

    const normalizedEmail = email.toLowerCase().trim();

    const existingUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingUser) {
      return NextResponse.json(
        { error: "An account with this email already exists." },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const userRole = role === "RESEARCHER" ? "RESEARCHER" : "PARTICIPANT";
    const ip = request.headers.get("x-forwarded-for") || request.headers.get("x-real-ip");
    const ipH = hashIp(ip);

    // Atomically create user, wallet, and PlatformConsentRecord
    const user = await prisma.$transaction(async (tx) => {
      const newUser = await tx.user.create({
        data: {
          name: name.trim(),
          email: normalizedEmail,
          passwordHash,
          role: userRole,
          privacyNoticeVersion: PLATFORM_DOCUMENT_VERSIONS.PRIVACY,
          privacyAcceptedAt: new Date(),
          termsAcceptedVersion: PLATFORM_DOCUMENT_VERSIONS.TERMS,
          termsAcceptedAt: new Date(),
          wallet: {
            create: { balance: 0 },
          },
          platformConsentRecords: {
            create: {
              termsVersion: PLATFORM_DOCUMENT_VERSIONS.TERMS,
              privacyVersion: PLATFORM_DOCUMENT_VERSIONS.PRIVACY,
              summaryVersion: PLATFORM_DOCUMENT_VERSIONS.SUMMARY,
              documentHash: currentHash,
              optionalContactConsent: Boolean(optionalContactConsent),
              ipHash: ipH,
              locale: locale || "en",
            },
          },
        },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
        },
      });

      return newUser;
    });

    // Log the registration activity
    await logActivity({
      userId: user.id,
      action: "USER_REGISTER",
      description: `Registered as ${user.role}`,
    });

    // Welcome notification for new joiners
    await prisma.notification.create({
      data: {
        userId: user.id,
        title: "Welcome to Tinat! 🎉",
        message: "Welcome to Tinat! Explore active research studies, ask questions on Tinat Ask, or contribute as a field data collector.",
        linkUrl: user.role === "RESEARCHER" ? "/researcher" : "/participant",
      },
    });

    await notifyPlatformAdminByEmail({
      subject: "New Tinat account registration",
      heading: "New account registered",
      message: "A new account has been created on the Tinat platform.",
      items: [{
        title: user.name,
        description: `Account type: ${user.role}`,
        href: `${SITE_URL}/admin/users`,
        actionLabel: "Open user administration",
      }],
    });

    let emailDeliveryFailed = false;

    // Generate verification code and dispatch email
    try {
      const code = generate6DigitCode();
      const token = await generateVerificationToken({
        userId: user.id,
        email: user.email,
        code,
      });

      const baseUrl = getBaseUrl(request);
      const verificationLink = `${baseUrl}/api/auth/verify-email?token=${encodeURIComponent(token)}`;

      const emailResult = await sendVerificationEmail({
        to: user.email,
        name: user.name,
        code,
        verificationLink,
      });

      if (!emailResult.success) {
        emailDeliveryFailed = true;
      }
    } catch (emailErr) {
      console.error("Failed to send initial verification email:", emailErr);
      emailDeliveryFailed = true;
    }

    return NextResponse.json(
      {
        message: emailDeliveryFailed
          ? "Account created, but we had trouble delivering the verification email. Please check your spam folder or click Resend Code on the verification page."
          : "Account created successfully. A 6-digit verification code has been sent to your email.",
        user,
        email: user.email,
        emailSent: !emailDeliveryFailed,
      },
      { status: 201 }
    );
  } catch (error) {
    console.error("Registration error:", error);
    return NextResponse.json(
      { error: "Something went wrong while creating the account." },
      { status: 500 }
    );
  }
}