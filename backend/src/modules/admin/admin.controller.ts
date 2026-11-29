import { Request, Response, NextFunction } from "express";
import { sendSuccess } from "../../utils/apiResponse";
import * as adminService from "./admin.service";
import { listUsersQuerySchema } from "./admin.validators";

// GET /api/admin/users
export async function listUsers(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const query = listUsersQuerySchema.parse(req.query);
    const result = await adminService.listUsers(query);
    sendSuccess(res, "Users retrieved.", result);
  } catch (err) {
    next(err);
  }
}

// GET /api/admin/users/:id
export async function getUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await adminService.getUserById(req.params.id);
    sendSuccess(res, "User retrieved.", { user });
  } catch (err) {
    next(err);
  }
}

// POST /api/admin/users
export async function createUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await adminService.createUser(req.body, req.user!.id);
    sendSuccess(res, "User created successfully.", { user }, 201);
  } catch (err) {
    next(err);
  }
}

// PATCH /api/admin/users/:id
export async function updateUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await adminService.updateUser(req.params.id, req.body);
    sendSuccess(res, "User updated.", { user });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/admin/users/:id/role
export async function changeRole(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await adminService.changeUserRole(
      req.params.id,
      req.body,
      req.user!.id
    );
    sendSuccess(res, "User role updated.", { user });
  } catch (err) {
    next(err);
  }
}

// PATCH /api/admin/users/:id/status
export async function changeStatus(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const user = await adminService.changeUserStatus(
      req.params.id,
      req.body,
      req.user!.id
    );
    sendSuccess(res, `User ${user.isActive ? "activated" : "deactivated"}.`, {
      user,
    });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/admin/users/:id
export async function deleteUser(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    await adminService.deleteUser(req.params.id, req.user!.id);
    sendSuccess(res, "User deleted.");
  } catch (err) {
    next(err);
  }
}
