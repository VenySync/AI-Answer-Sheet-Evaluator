/**
 * Auth Service
 * All business logic for authentication.
 * Controllers stay thin; this layer owns the rules.
 */

import bcrypt from "bcryptjs";
import crypto from "crypto";
import { prisma } from "../../config/database";
import { config } from "../../config";
import { signToken } from "../../utils/tokenUtils";
import { sendPasswordResetEmail } from "../../utils/emailService";
import {
  RegisterInput,
  LoginInput,
  ForgotPasswordInput,
  ResetPasswordInput,
  ChangePasswordInput,
} from "./auth.validators";

const SALT_ROUNDS = 12;

// ─── Types returned to controllers ───────────────────────────────────────────

export interface SafeUser {
  id: string;
  fullName: string;
  email: string;
  role: string;
  preferredLanguage: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// Never expose passwordHash, passwordResetToken in API responses
function toSafeUser(user: {
  id: string;
  fullName: string;
  email: string;
  role: string;
  preferredLanguage: string;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}): SafeUser {
  return {
    id: user.id,
    fullName: user.fullName,
    email: user.email,
    role: user.role,
    preferredLanguage: user.preferredLanguage,
    isActive: user.isActive,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

// ─── Service methods ──────────────────────────────────────────────────────────

export async function registerUser(input: RegisterInput): Promise<{
  user: SafeUser;
  token: string;
}> {
  const existing = await prisma.user.findUnique({
    where: { email: input.email },
  });

  if (existing) {
    const err = new Error("An account with this email already exists.");
    (err as { statusCode?: number }).statusCode = 409;
    throw err;
  }

  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);

  const user = await prisma.user.create({
    data: {
      fullName: input.fullName,
      email: input.email,
      passwordHash,
      // Public registration is ALWAYS STUDENT — no privilege escalation possible
      role: "STUDENT",
      preferredLanguage: input.preferredLanguage as "ENGLISH" | "TAMIL" | "SINHALA",
    },
  });

  const token = signToken({
    userId: user.id,
    email: user.email,
    role: user.role,
  });

  return { user: toSafeUser(user), token };
}

export async function loginUser(input: LoginInput): Promise<{
  user: SafeUser;
  token: string;
}> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
  });

  // Use the same error message for both "not found" and "wrong password"
  // to prevent user enumeration
  const genericError = new Error("Invalid email or password.");
  (genericError as { statusCode?: number }).statusCode = 401;

  if (!user) throw genericError;

  if (!user.isActive) {
    const err = new Error(
      "Your account has been deactivated. Contact an administrator."
    );
    (err as { statusCode?: number }).statusCode = 403;
    throw err;
  }

  const passwordMatch = await bcrypt.compare(input.password, user.passwordHash);
  if (!passwordMatch) throw genericError;

  const token = signToken({
    userId: user.id,
    email: user.email,
    role: user.role,
  });

  return { user: toSafeUser(user), token };
}

export async function getMe(userId: string): Promise<SafeUser> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
  });

  if (!user) {
    const err = new Error("User not found.");
    (err as { statusCode?: number }).statusCode = 404;
    throw err;
  }

  return toSafeUser(user);
}

export async function forgotPassword(input: ForgotPasswordInput): Promise<void> {
  const user = await prisma.user.findUnique({
    where: { email: input.email },
  });

  // Always respond with the same message to prevent user enumeration
  if (!user || !user.isActive) return;

  const token = crypto.randomBytes(32).toString("hex");
  const expiresAt = new Date(
    Date.now() + config.passwordReset.expiresMinutes * 60 * 1000
  );

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordResetToken: token,
      passwordResetExpiresAt: expiresAt,
    },
  });

  await sendPasswordResetEmail(user.email, user.fullName, token);
}

export async function resetPassword(input: ResetPasswordInput): Promise<void> {
  const user = await prisma.user.findFirst({
    where: {
      passwordResetToken: input.token,
      passwordResetExpiresAt: { gt: new Date() },
    },
  });

  if (!user) {
    const err = new Error("Reset token is invalid or has expired.");
    (err as { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const passwordHash = await bcrypt.hash(input.password, SALT_ROUNDS);

  await prisma.user.update({
    where: { id: user.id },
    data: {
      passwordHash,
      passwordResetToken: null,
      passwordResetExpiresAt: null,
    },
  });
}

export async function changePassword(
  userId: string,
  input: ChangePasswordInput
): Promise<void> {
  const user = await prisma.user.findUnique({ where: { id: userId } });

  if (!user) {
    const err = new Error("User not found.");
    (err as { statusCode?: number }).statusCode = 404;
    throw err;
  }

  const passwordMatch = await bcrypt.compare(
    input.currentPassword,
    user.passwordHash
  );

  if (!passwordMatch) {
    const err = new Error("Current password is incorrect.");
    (err as { statusCode?: number }).statusCode = 400;
    throw err;
  }

  if (input.currentPassword === input.newPassword) {
    const err = new Error(
      "New password must be different from the current password."
    );
    (err as { statusCode?: number }).statusCode = 400;
    throw err;
  }

  const passwordHash = await bcrypt.hash(input.newPassword, SALT_ROUNDS);

  await prisma.user.update({
    where: { id: user.id },
    data: { passwordHash },
  });
}
