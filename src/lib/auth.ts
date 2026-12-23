import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import type { SessionPayload } from "./session";

const DEFAULT_ADMIN_SESSION: SessionPayload = {
  userId: "admin",
  username: "admin",
  name: process.env.ADMIN_NAME || "Levroun Admin",
  role: "admin",
  exp: Math.floor(Date.now() / 1000) + 60 * 60 * 24 * 365,
};

export async function hashPassword(password: string): Promise<string> {
  return bcrypt.hash(password, 12);
}

export async function verifyPassword(
  password: string,
  hash: string
): Promise<boolean> {
  return bcrypt.compare(password, hash);
}

export async function getSession(): Promise<SessionPayload> {
  return DEFAULT_ADMIN_SESSION;
}

export async function requireSession(): Promise<
  { session: SessionPayload; error: null } | { session: null; error: NextResponse }
> {
  return { session: DEFAULT_ADMIN_SESSION, error: null };
}

export async function ensureAdminUser() {
  return {
    _id: "admin",
    username: "admin",
    name: DEFAULT_ADMIN_SESSION.name,
    passwordHash: "",
    role: "admin" as const,
  };
}

export async function setSessionCookie(_user?: {
  id: string;
  username: string;
  name: string;
}) {
  return "";
}

export async function clearSessionCookie() {
  return;
}
