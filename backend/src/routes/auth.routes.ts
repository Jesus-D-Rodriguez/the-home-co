import { Router } from "express";
import { env } from "../config/env.js";
import {
  REFRESH_COOKIE,
  clearRefreshCookie,
  findUserById,
  loginUser,
  registerUser,
  revokeRefreshToken,
  rotateRefreshToken,
  setRefreshCookie,
  toPublicUser,
} from "../services/auth.service.js";
import { asyncHandler } from "../utils/async-handler.js";
import { unauthorized } from "../utils/errors.js";
import { requireAuth } from "../middleware/auth.js";
import { validate } from "../middleware/validate.js";
import { loginSchema, registerSchema } from "../validation/schemas.js";

export const authRouter = Router();

const userAgent = (value: string | undefined) => value?.slice(0, 400);

authRouter.post(
  "/register",
  validate(registerSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as { fullName: string; email: string; password: string };
    const { tokens } = await registerUser(body, userAgent(req.headers["user-agent"]));
    setRefreshCookie(res, tokens.refreshToken, tokens.refreshExpiresAt);
    res.status(201).json({
      user: tokens.user,
      accessToken: tokens.accessToken,
      accessTokenExpiresIn: env.accessTokenTtl,
    });
  }),
);

authRouter.post(
  "/login",
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const body = req.body as { email: string; password: string };
    const { tokens } = await loginUser(
      body.email,
      body.password,
      userAgent(req.headers["user-agent"]),
    );
    setRefreshCookie(res, tokens.refreshToken, tokens.refreshExpiresAt);
    res.json({
      user: tokens.user,
      accessToken: tokens.accessToken,
      accessTokenExpiresIn: env.accessTokenTtl,
    });
  }),
);

authRouter.post(
  "/refresh",
  asyncHandler(async (req, res) => {
    const token = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (!token) throw unauthorized("No active session. Please sign in.");

    const agent = userAgent(req.headers["user-agent"]);
    try {
      const { tokens } = await rotateRefreshToken(token, agent);
      setRefreshCookie(res, tokens.refreshToken, tokens.refreshExpiresAt);
      res.json({
        user: tokens.user,
        accessToken: tokens.accessToken,
        accessTokenExpiresIn: env.accessTokenTtl,
      });
    } catch (error) {
      clearRefreshCookie(res);
      throw error;
    }
  }),
);

authRouter.post(
  "/logout",
  asyncHandler(async (req, res) => {
    const token = req.cookies?.[REFRESH_COOKIE] as string | undefined;
    if (token) await revokeRefreshToken(token);
    clearRefreshCookie(res);
    res.json({ success: true });
  }),
);

authRouter.get(
  "/me",
  requireAuth,
  asyncHandler(async (req, res) => {
    const user = await findUserById(req.user!.id);
    if (!user) throw unauthorized("Your account no longer exists.");
    res.json({ user: toPublicUser(user) });
  }),
);
