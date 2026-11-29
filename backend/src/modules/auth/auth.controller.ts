import { Request, Response, NextFunction } from "express";
import { config } from "../../config";
import { sendSuccess, sendError } from "../../utils/apiResponse";
import * as authService from "./auth.service";
import {
  RegisterInput,
  LoginInput,
  ForgotPasswordInput,
  ResetPasswordInput,
  ChangePasswordInput,
} from "./auth.validators";

const COOKIE_NAME = "access_token";

function setCookieToken(res: Response, token: string): void {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: config.cookie.secure,
    sameSite: config.cookie.sameSite,
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days in ms
    path: "/",
  });
}

function clearCookieToken(res: Response): void {
  res.clearCookie(COOKIE_NAME, { path: "/" });
}

// POST /api/auth/register
export async function register(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { user, token } = await authService.registerUser(
      req.body as RegisterInput
    );
    setCookieToken(res, token);
    sendSuccess(res, "Registration successful.", { user, token }, 201);
  } catch (err) {
    next(err);
  }
}

// POST /api/auth/login
export async function login(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const { user, token } = await authService.loginUser(
      req.body as LoginInput
    );
    setCookieToken(res, token);
    sendSuccess(res, "Login successful.", { user, token });
  } catch (err) {
    next(err);
  }
}

// POST /api/auth/logout
export async function logout(
  req: Request,
  res: Response,
  _next: NextFunction
): Promise<void> {
  clearCookieToken(res);
  sendSuccess(res, "Logged out successfully.");
}

// GET /api/auth/me  (requires authenticate middleware)
export async function getMe(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await authService.getMe(req.user!.id);
    sendSuccess(res, "User profile retrieved.", { user });
  } catch (err) {
    next(err);
  }
}

// POST /api/auth/forgot-password
export async function forgotPassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await authService.forgotPassword(req.body as ForgotPasswordInput);
    // Always respond with the same message to prevent user enumeration
    sendSuccess(
      res,
      "If that email is registered, a password reset link has been sent."
    );
  } catch (err) {
    next(err);
  }
}

// POST /api/auth/reset-password
export async function resetPassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await authService.resetPassword(req.body as ResetPasswordInput);
    sendSuccess(res, "Password reset successfully. Please log in.");
  } catch (err) {
    next(err);
  }
}

// POST /api/auth/change-password  (requires authenticate middleware)
export async function changePassword(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await authService.changePassword(
      req.user!.id,
      req.body as ChangePasswordInput
    );
    // Clear the cookie so the user must log in again with the new password
    clearCookieToken(res);
    sendSuccess(
      res,
      "Password changed successfully. Please log in with your new password."
    );
  } catch (err) {
    next(err);
  }
}
