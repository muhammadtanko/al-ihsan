import crypto from "crypto";
import fs from "fs";
import path from "path";
import multer from "multer";
import type { NextFunction, Request, Response } from "express";
import { config } from "../config";
import { badRequest } from "../utils/errors";

// Enrollee passport photos, kept in their own directory under the upload folder.
// The upload comes from the public enrollment form, so the file's own first bytes
// decide what it is — not the name or type the browser claims. Photos are personal
// data: they are only served through an authenticated route (see enrollee.route.ts).

export const PHOTO_DIR = path.join(config.uploadDir, "enrollees");
const MAX_PHOTO_SIZE = 5 * 1024 * 1024;

fs.mkdirSync(PHOTO_DIR, { recursive: true });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_PHOTO_SIZE, files: 1 },
});

// Accepts an optional picture in `fieldName`. JSON requests pass straight through.
export const uploadPhoto = (fieldName: string) => (req: Request, res: Response, next: NextFunction) =>
  upload.single(fieldName)(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      return next(badRequest(err.code === "LIMIT_FILE_SIZE" ? "The photo must be 5MB or smaller" : err.message));
    }
    next(err as Error | undefined);
  });

export const imageExtension = (b: Buffer): "jpg" | "png" | "webp" | null => {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  if (b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "webp";
  return null;
};

// Writes the picture under an unguessable name and returns that name.
export const savePhoto = async (file: Express.Multer.File): Promise<string> => {
  const ext = imageExtension(file.buffer);
  if (!ext) throw badRequest("The photo must be a JPG, PNG or WebP image");
  const name = `${crypto.randomUUID().replace(/-/g, "")}.${ext}`;
  await fs.promises.writeFile(path.join(PHOTO_DIR, name), file.buffer);
  return name;
};

export const removePhoto = (name: string | null | undefined) => {
  if (name) fs.promises.unlink(path.join(PHOTO_DIR, name)).catch(() => undefined);
};
