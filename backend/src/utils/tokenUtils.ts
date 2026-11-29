import jwt from "jsonwebtoken";
import { config } from "../config";

export interface JwtPayload {
  userId: string;
  email: string;
  role: string;
}

/**
 * Signs a JWT containing non-sensitive identity claims.
 * Password hash and reset tokens are NEVER included.
 */
export function signToken(payload: JwtPayload): string {
  return jwt.sign(payload, config.jwt.secret, {
    expiresIn: config.jwt.expiresIn as jwt.SignOptions["expiresIn"],
  });
}

export function verifyToken(token: string): JwtPayload {
  return jwt.verify(token, config.jwt.secret) as JwtPayload;
}

/**
 * Extracts the token from either:
 *  1. HttpOnly cookie named "access_token"
 *  2. Authorization: Bearer <token> header
 */
export function extractToken(
  cookies: Record<string, string>,
  authHeader?: string
): string | null {
  if (cookies?.access_token) return cookies.access_token;
  if (authHeader?.startsWith("Bearer ")) return authHeader.slice(7);
  return null;
}
