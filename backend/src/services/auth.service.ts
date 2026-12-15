import type { Response } from "express";
import { env } from "../config/env.js";
import { getDb } from "../db/index.js";
import type { AuthUser, PublicUser, UserRole } from "../types.js";
import { conflict, unauthorized } from "../utils/errors.js";
import { hashPassword, newId, sha256, verifyPassword } from "../utils/crypto.js";
import {
  signAccessToken,
  signRefreshToken,
  verifyRefreshToken,
} from "../utils/jwt.js";

export const REFRESH_COOKIE = "hc_refresh";

interface UserRow extends Record<string, unknown> {
  id: string;
  email: string;
  password_hash: string;
  full_name: string;
  role: UserRole;
  created_at: Date | string;
}

interface RefreshRow extends UserRow {
  token_id: string;
  token_expires_at: Date | string;
  revoked_at: Date | string | null;
}

const cookieBase = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: env.cookieSecure,
  path: "/api/auth",
};

export function toPublicUser(row: UserRow): PublicUser {
  return {
    id: row.id,
    email: row.email,
    fullName: row.full_name,
    role: row.role,
    createdAt:
      row.created_at instanceof Date
        ? row.created_at.toISOString()
        : new Date(row.created_at).toISOString(),
  };
}

const toAuthUser = (row: UserRow): AuthUser => ({
  id: row.id,
  email: row.email,
  role: row.role,
});

export async function findUserByEmail(email: string): Promise<UserRow | null> {
  const db = await getDb();
  const rows = await db.query<UserRow>(
    `SELECT * FROM users WHERE lower(email) = lower($1) LIMIT 1`,
    [email],
  );
  return rows[0] ?? null;
}

export async function findUserById(id: string): Promise<UserRow | null> {
  const db = await getDb();
  const rows = await db.query<UserRow>(`SELECT * FROM users WHERE id = $1 LIMIT 1`, [
    id,
  ]);
  return rows[0] ?? null;
}

interface SessionTokens {
  accessToken: string;
  refreshToken: string;
  refreshExpiresAt: Date;
  user: PublicUser;
}

export async function issueSession(
  user: UserRow,
  userAgent: string | undefined,
): Promise<SessionTokens> {
  const db = await getDb();
  const accessToken = signAccessToken(toAuthUser(user));
  const refresh = signRefreshToken(user.id);
  await db.query(
    `INSERT INTO refresh_tokens (id, user_id, token_hash, user_agent, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [
      newId(),
      user.id,
      sha256(refresh.token),
      userAgent?.slice(0, 400) ?? null,
      refresh.expiresAt,
    ],
  );
  return {
    accessToken,
    refreshToken: refresh.token,
    refreshExpiresAt: refresh.expiresAt,
    user: toPublicUser(user),
  };
}

export function setRefreshCookie(res: Response, token: string, expiresAt: Date) {
  res.cookie(REFRESH_COOKIE, token, {
    ...cookieBase,
    expires: expiresAt,
  });
}

export function clearRefreshCookie(res: Response) {
  res.clearCookie(REFRESH_COOKIE, cookieBase);
}

export async function registerUser(input: {
  fullName: string;
  email: string;
  password: string;
}, userAgent?: string): Promise<{ user: UserRow; tokens: SessionTokens }> {
  const db = await getDb();
  const existing = await findUserByEmail(input.email);
  if (existing) {
    throw conflict("An account with this email already exists.", {
      email: "This email is already registered.",
    });
  }

  const userId = newId();
  const passwordHash = await hashPassword(input.password);

  try {
    await db.transaction(async (tx) => {
      await tx.query(
        `INSERT INTO users (id, email, password_hash, full_name, role)
         VALUES ($1, $2, $3, $4, 'customer')`,
        [userId, input.email, passwordHash, input.fullName],
      );
      await tx.query(
        `INSERT INTO carts (id, user_id, status) VALUES ($1, $2, 'active')`,
        [newId(), userId],
      );
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      (error as { code?: string }).code === "23505"
    ) {
      throw conflict("An account with this email already exists.");
    }
    throw error;
  }

  const user = await findUserById(userId);
  if (!user) throw new Error("User creation failed.");
  const tokens = await issueSession(user, userAgent);
  return { user, tokens };
}

export async function loginUser(
  email: string,
  password: string,
  userAgent?: string,
): Promise<{ user: UserRow; tokens: SessionTokens }> {
  const user = await findUserByEmail(email);
  if (!user) {
    throw unauthorized("Email or password is incorrect.");
  }
  const valid = await verifyPassword(password, user.password_hash);
  if (!valid) {
    throw unauthorized("Email or password is incorrect.");
  }
  const tokens = await issueSession(user, userAgent);
  return { user, tokens };
}

export async function rotateRefreshToken(
  rawToken: string,
  userAgent: string | undefined,
): Promise<{ user: UserRow; tokens: SessionTokens }> {
  const payload = verifyRefreshToken(rawToken);
  const db = await getDb();
  const tokenHash = sha256(rawToken);

  const row = await db.transaction(async (tx) => {
    const rows = await tx.query<RefreshRow>(
      `SELECT rt.id AS token_id, rt.expires_at AS token_expires_at, rt.revoked_at,
              u.id, u.email, u.password_hash, u.full_name, u.role, u.created_at
       FROM refresh_tokens rt
       JOIN users u ON u.id = rt.user_id
       WHERE rt.token_hash = $1
       FOR UPDATE`,
      [tokenHash],
    );
    const found = rows[0];
    if (!found) {
      throw unauthorized("Your session has expired. Please sign in again.");
    }
    if (found.revoked_at) {
      throw unauthorized("This session was already ended. Please sign in again.");
    }
    const expiresAt =
      found.token_expires_at instanceof Date
        ? found.token_expires_at
        : new Date(found.token_expires_at);
    if (expiresAt.getTime() <= Date.now()) {
      throw unauthorized("Your session has expired. Please sign in again.");
    }
    if (found.id !== payload.sub) {
      throw unauthorized("Invalid refresh token.");
    }
    await tx.query(
      `UPDATE refresh_tokens SET revoked_at = now() WHERE id = $1`,
      [found.token_id],
    );
    return found;
  });

  const user = await findUserById(row.id);
  if (!user) throw unauthorized("Your account no longer exists.");
  const tokens = await issueSession(user, userAgent);
  return { user, tokens };
}

export async function revokeRefreshToken(rawToken: string): Promise<void> {
  try {
    verifyRefreshToken(rawToken);
  } catch {
    return;
  }
  const db = await getDb();
  await db.query(
    `UPDATE refresh_tokens SET revoked_at = now()
     WHERE token_hash = $1 AND revoked_at IS NULL`,
    [sha256(rawToken)],
  );
}

export async function cleanupExpiredTokens(): Promise<void> {
  const db = await getDb();
  await db.query(
    `DELETE FROM refresh_tokens
     WHERE expires_at < now() - interval '1 day'
        OR (revoked_at IS NOT NULL AND revoked_at < now() - interval '7 days')`,
  );
}
