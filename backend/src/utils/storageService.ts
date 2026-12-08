/**
 * Storage Service — Local Disk Adapter
 *
 * Keeps uploaded files OUTSIDE the web-served directory.
 * The upload directory is set via UPLOAD_DIR in .env.
 *
 * Interface is designed so an S3 adapter can drop in later:
 *   - saveFile(buffer, key) → void
 *   - deleteFile(key)       → void
 *   - getFilePath(key)      → absolute local path (local only)
 *   - fileExists(key)       → boolean
 */

import fs from "fs";
import path from "path";
import { config } from "../config";

/** Absolute path to the upload root directory. */
function uploadRoot(): string {
  const dir = config.upload.dir;
  // Resolve relative to backend project root (process.cwd())
  return path.isAbsolute(dir) ? dir : path.resolve(process.cwd(), dir);
}

/** Ensure the upload directory exists. */
export function ensureUploadDir(): void {
  const root = uploadRoot();
  if (!fs.existsSync(root)) {
    fs.mkdirSync(root, { recursive: true });
  }
}

/**
 * Save a buffer to storage under the given key.
 * The key is a relative path like "2026/uuid.pdf".
 */
export async function saveFile(buffer: Buffer, key: string): Promise<void> {
  const filePath = safeJoin(key);
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(filePath, buffer);
}

/**
 * Delete a file by its storage key.
 * Silently succeeds if the file does not exist.
 */
export async function deleteFile(key: string): Promise<void> {
  const filePath = safeJoin(key);
  if (fs.existsSync(filePath)) {
    fs.unlinkSync(filePath);
  }
}

/**
 * Returns the absolute local path for a key.
 * Used by serve-file routes — NEVER expose this path to clients.
 */
export function getFilePath(key: string): string {
  return safeJoin(key);
}

/** Check if a file exists in storage. */
export function fileExists(key: string): boolean {
  return fs.existsSync(safeJoin(key));
}

/**
 * Safely join a storage key to the upload root.
 * Throws if the resolved path escapes the upload root (path traversal guard).
 */
function safeJoin(key: string): string {
  const root = uploadRoot();
  // Normalise and strip any leading separators / ".." sequences
  const normalised = path.normalize(key).replace(/^(\.\.(\/|\\|$))+/, "");
  const resolved = path.join(root, normalised);

  if (!resolved.startsWith(root + path.sep) && resolved !== root) {
    throw new Error("Invalid storage key: path traversal detected.");
  }

  return resolved;
}
