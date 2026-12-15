import { createHash, randomUUID } from "node:crypto";
import bcrypt from "bcryptjs";
import { env } from "../config/env.js";

export const newId = (): string => randomUUID();

export const hashPassword = (password: string): Promise<string> =>
  bcrypt.hash(password, env.bcryptRounds);

export const verifyPassword = (password: string, hash: string): Promise<boolean> =>
  bcrypt.compare(password, hash);

export const sha256 = (value: string): string =>
  createHash("sha256").update(value).digest("hex");
