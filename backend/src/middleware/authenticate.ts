/**
 * Authentication Middleware
 *
 * Verifies the JWT from either the HttpOnly cookie or the
 * Authorization: Bearer header, then attaches the decoded
 * user identity to req.user.
 */

import { Request, Response, NextFunction } from "express";
import { prisma } from "../config/database";
import { verifyToken, extractToken } from "../utils/tokenUtils";
import { sendError } from "../utils/apiResponse";
import { Role } from "@prisma/client";

// Extend Express Request so downstream handlers can read req.user
declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        email: string;
        role: Role;
        fullName: string;
      };
    }
  }
}

export async function authenticate(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const token = extractToken(
    req.cookies as Record<string, string>,
    req.headers.authorization
  );

  if (!token) {
    sendError(res, "Authentication required.", 401);
    return;
  }

  try {
    const payload = verifyToken(token);

    // Verify the user still exists and is active
    const user = await prisma.user.findUnique({
      where: { id: payload.userId },
      select: {
        id: true,
        email: true,
        role: true,
        fullName: true,
        isActive: true,
      },
    });

    if (!user || !user.isActive) {
      sendError(res, "Account not found or deactivated.", 401);
      return;
    }

    req.user = {
      id: user.id,
      email: user.email,
      role: user.role,
      fullName: user.fullName,
    };

    next();
  } catch {
    sendError(res, "Invalid or expired token.", 401);
  }
}
