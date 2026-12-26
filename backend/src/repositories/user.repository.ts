import { prisma } from "../config/prisma";

export const USER_PUBLIC_SELECT = {
  id: true,
  fullName: true,
  email: true,
  phone: true,
  role: true,
  isActive: true,
  createdAt: true,
  updatedAt: true,
} as const;

export async function findUserByEmail(email: string) {
  return prisma.user.findUnique({
    where: { email: email.trim().toLowerCase() },
  });
}

export async function findUserById(id: string) {
  return prisma.user.findUnique({
    where: { id },
    select: USER_PUBLIC_SELECT,
  });
}

export async function findUserAuthStateById(id: string) {
  return prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      role: true,
      isActive: true,
      tokenVersion: true,
    },
  });
}

export async function findUserWithPasswordById(id: string) {
  return prisma.user.findUnique({
    where: { id },
    select: {
      id: true,
      email: true,
      role: true,
      isActive: true,
      passwordHash: true,
      tokenVersion: true,
    },
  });
}

export async function createCustomerUser(input: {
  fullName: string;
  email: string;
  phone: string | null;
  passwordHash: string;
}) {
  return prisma.user.create({
    data: {
      fullName: input.fullName,
      email: input.email.trim().toLowerCase(),
      phone: input.phone,
      passwordHash: input.passwordHash,
      role: "CUSTOMER",
      isActive: true,
      tokenVersion: 1,
    },
    select: USER_PUBLIC_SELECT,
  });
}

export async function updateUserProfile(
  id: string,
  input: { fullName?: string; phone?: string | null }
) {
  return prisma.user.update({
    where: { id },
    data: {
      ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
    },
    select: USER_PUBLIC_SELECT,
  });
}

export async function incrementUserTokenVersion(id: string): Promise<void> {
  await prisma.user.update({
    where: { id },
    data: {
      tokenVersion: { increment: 1 },
    },
    select: { id: true },
  });
}

export async function updatePasswordAndInvalidateSessions(
  id: string,
  passwordHash: string
): Promise<void> {
  await prisma.user.update({
    where: { id },
    data: {
      passwordHash,
      tokenVersion: { increment: 1 },
    },
    select: { id: true },
  });
}
