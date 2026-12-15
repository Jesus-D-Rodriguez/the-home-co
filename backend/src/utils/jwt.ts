import jwt, { type JwtPayload, type SignOptions } from "jsonwebtoken";
import { env } from "../config/env.js";
import type { AuthUser, UserRole } from "../types.js";
import { unauthorized } from "./errors.js";
import { newId } from "./crypto.js";

const ISSUER = "the-home-co";
const AUDIENCE = "the-home-co-web";

export interface AccessTokenPayload extends JwtPayload {
  sub: string;
  email: string;
  role: UserRole;
  type: "access";
}

export interface RefreshTokenPayload extends JwtPayload {
  sub: string;
  jti: string;
  type: "refresh";
}

const baseOptions: SignOptions = {
  issuer: ISSUER,
  audience: AUDIENCE,
  algorithm: "HS256",
};

export function signAccessToken(user: AuthUser): string {
  return jwt.sign(
    { sub: user.id, email: user.email, role: user.role, type: "access" },
    env.accessTokenSecret,
    { ...baseOptions, expiresIn: env.accessTokenTtl as SignOptions["expiresIn"] },
  );
}

export function signRefreshToken(userId: string): {
  token: string;
  jti: string;
  expiresAt: Date;
} {
  const jti = newId();
  const token = jwt.sign(
    { sub: userId, jti, type: "refresh" },
    env.refreshTokenSecret,
    {
      ...baseOptions,
      expiresIn: `${env.refreshTokenTtlDays}d` as SignOptions["expiresIn"],
    },
  );
  const expiresAt = new Date(
    Date.now() + env.refreshTokenTtlDays * 24 * 60 * 60 * 1000,
  );
  return { token, jti, expiresAt };
}

export function verifyAccessToken(token: string): AccessTokenPayload {
  try {
    const payload = jwt.verify(token, env.accessTokenSecret, {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ["HS256"],
    });
    if (
      typeof payload === "string" ||
      payload.type !== "access" ||
      typeof payload.sub !== "string" ||
      typeof payload.email !== "string" ||
      (payload.role !== "customer" && payload.role !== "admin")
    ) {
      throw unauthorized("Invalid access token.");
    }
    return payload as AccessTokenPayload;
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw unauthorized("Your session has expired. Please sign in again.");
    }
    throw unauthorized("Invalid or expired access token.");
  }
}

export function verifyRefreshToken(token: string): RefreshTokenPayload {
  try {
    const payload = jwt.verify(token, env.refreshTokenSecret, {
      issuer: ISSUER,
      audience: AUDIENCE,
      algorithms: ["HS256"],
    });
    if (
      typeof payload === "string" ||
      payload.type !== "refresh" ||
      typeof payload.sub !== "string" ||
      typeof payload.jti !== "string"
    ) {
      throw unauthorized("Invalid refresh token.");
    }
    return payload as RefreshTokenPayload;
  } catch {
    throw unauthorized("Your session has expired. Please sign in again.");
  }
}
