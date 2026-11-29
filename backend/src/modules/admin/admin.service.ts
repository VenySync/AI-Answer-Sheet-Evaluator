import bcrypt from "bcryptjs";
import { prisma } from "../../config/database";
import { Role, Language } from "@prisma/client";
import {
  CreateUserInput,
  UpdateUserInput,
  ChangeRoleInput,
  ChangeStatusInput,
} from "./admin.validators";

const SALT_ROUNDS = 12;

type SafeUser = {
  id: string;
  fullName: string;
  email: string;
  role: Role;
  preferredLanguage: Language;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
};

const USER_SELECT = {
  id: true,
  fullName: true,
  email: true,
  role: true,
  preferredLanguage: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

// ─── List users ──────────────────────────────────────────────────────────────

export async function listUsers(params: {
  page: number;
  limit: number;
  role?: Role;
  search?: string;
  isActive?: boolean;
}): Promise<{ users: SafeUser[]; total: number; page: number; totalPages: number }> {
  const { page, limit, role, search, isActive } = params;
  const skip = (page - 1) * limit;

  const where = {
    ...(role && { role }),
    ...(isActive !== undefined && { isActive }),
    ...(search && {
      OR: [
        { fullName: { contains: search, mode: "insensitive" as const } },
        { email: { contains: search, mode: "insensitive" as const } },
      ],
    }),
  };

  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: USER_SELECT,
      orderBy: { createdAt: "desc" },
      skip,
      take: limit,
    }),
    prisma.user.count({ where }),
  ]);

  return {
    users,
    total,
    page,
    totalPages: Math.ceil(total / limit),
  };
}

// ─── Get single user ─────────────────────────────────────────────────────────

export async function getUserById(id: string): Promise<SafeUser> {
  const user = await prisma.user.findUnique({
    where: { id },
    select: USER_SELECT,
  });

  if (!user) {
    const err = new Error("User not found.");
    (err as { statusCode?: number }).statusCode = 404;
    throw err;
  }

  return user;
}

// ─── Create user (admin only) ─────────────────────────────────────────────────

export async function createUser(
  input: CreateUserInput,
  createdByAdminId: string
): Promise<SafeUser> {
  void createdByAdminId; // reserved for audit log in later phase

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
      role: input.role as Role,
      preferredLanguage: input.preferredLanguage as Language,
    },
    select: USER_SELECT,
  });

  return user;
}

// ─── Update user profile ──────────────────────────────────────────────────────

export async function updateUser(
  id: string,
  input: UpdateUserInput
): Promise<SafeUser> {
  await getUserById(id); // throws 404 if not found

  const user = await prisma.user.update({
    where: { id },
    data: {
      ...(input.fullName && { fullName: input.fullName }),
      ...(input.preferredLanguage && {
        preferredLanguage: input.preferredLanguage as Language,
      }),
    },
    select: USER_SELECT,
  });

  return user;
}

// ─── Change role ──────────────────────────────────────────────────────────────

export async function changeUserRole(
  id: string,
  input: ChangeRoleInput,
  requestingAdminId: string
): Promise<SafeUser> {
  // Prevent admin from demoting themselves
  if (id === requestingAdminId) {
    const err = new Error("You cannot change your own role.");
    (err as { statusCode?: number }).statusCode = 403;
    throw err;
  }

  await getUserById(id); // throws 404 if not found

  const user = await prisma.user.update({
    where: { id },
    data: { role: input.role as Role },
    select: USER_SELECT,
  });

  return user;
}

// ─── Change status (activate / deactivate) ───────────────────────────────────

export async function changeUserStatus(
  id: string,
  input: ChangeStatusInput,
  requestingAdminId: string
): Promise<SafeUser> {
  if (id === requestingAdminId && !input.isActive) {
    const err = new Error("You cannot deactivate your own account.");
    (err as { statusCode?: number }).statusCode = 403;
    throw err;
  }

  await getUserById(id);

  const user = await prisma.user.update({
    where: { id },
    data: { isActive: input.isActive },
    select: USER_SELECT,
  });

  return user;
}

// ─── Delete user ──────────────────────────────────────────────────────────────

export async function deleteUser(
  id: string,
  requestingAdminId: string
): Promise<void> {
  if (id === requestingAdminId) {
    const err = new Error("You cannot delete your own account.");
    (err as { statusCode?: number }).statusCode = 403;
    throw err;
  }

  await getUserById(id);

  await prisma.user.delete({ where: { id } });
}
