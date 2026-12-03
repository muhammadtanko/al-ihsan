import crypto from "crypto";
import fs from "fs";
import path from "path";
import multer from "multer";
import type { NextFunction, Request, Response } from "express";
import { config } from "../config";
import { badRequest } from "../utils/errors";
import { imageExtension } from "./photo.middleware";

// Files attached to an activity: report documents and pictures, kept in their own
// directory under the upload folder and served only through authenticated routes.

export const ACTIVITY_DIR = path.join(config.uploadDir, "activities");
export const MAX_REPORTS = 3;
export const MAX_IMAGES = 10;
const MAX_REPORT_SIZE = 10 * 1024 * 1024;
const MAX_IMAGE_SIZE = 5 * 1024 * 1024;

fs.mkdirSync(ACTIVITY_DIR, { recursive: true });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_REPORT_SIZE, files: MAX_REPORTS + MAX_IMAGES },
  defParamCharset: "utf8", // keep accented file names readable
});

// Accepts optional `reports` and `images`. JSON requests pass straight through.
export const uploadActivityFiles = (req: Request, res: Response, next: NextFunction) =>
  upload.fields([
    { name: "reports", maxCount: MAX_REPORTS },
    { name: "images", maxCount: MAX_IMAGES },
  ])(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      const message =
        err.code === "LIMIT_FILE_SIZE"
          ? "Reports must be 10MB or smaller"
          : err.code === "LIMIT_UNEXPECTED_FILE" || err.code === "LIMIT_FILE_COUNT"
            ? `Attach at most ${MAX_REPORTS} reports and ${MAX_IMAGES} images at a time`
            : err.message;
      return next(badRequest(message));
    }
    next(err as Error | undefined);
  });

const OFFICE_ZIP: Record<string, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
};
const OFFICE_OLD: Record<string, string> = {
  doc: "application/msword",
  xls: "application/vnd.ms-excel",
  ppt: "application/vnd.ms-powerpoint",
};

// What a report really is, judged by its first bytes (and, for Office files, its extension).
const reportType = (file: Express.Multer.File): { ext: string; mime: string } | null => {
  const b = file.buffer;
  const ext = path.extname(file.originalname).slice(1).toLowerCase();
  if (b.toString("ascii", 0, 4) === "%PDF") return { ext: "pdf", mime: "application/pdf" };
  if (b.length > 4 && b[0] === 0x50 && b[1] === 0x4b && OFFICE_ZIP[ext]) return { ext, mime: OFFICE_ZIP[ext] };
  if (b.length > 8 && b.readUInt32BE(0) === 0xd0cf11e0 && OFFICE_OLD[ext]) return { ext, mime: OFFICE_OLD[ext] };
  return null;
};

export interface SavedFile {
  kind: "report" | "image";
  name: string;
  storedName: string;
  mime: string;
  size: number;
}

export const filesOf = (req: Request) => {
  const files = (req.files ?? {}) as Record<string, Express.Multer.File[]>;
  return { reports: files.reports ?? [], images: files.images ?? [] };
};

export const removeActivityFiles = (names: string[]) =>
  names.forEach((name) => fs.promises.unlink(path.join(ACTIVITY_DIR, name)).catch(() => undefined));

// Checks every file first, then writes them all under unguessable names.
export const saveActivityFiles = async ({ reports, images }: ReturnType<typeof filesOf>): Promise<SavedFile[]> => {
  const checked = [
    ...reports.map((file) => {
      const type = reportType(file);
      if (!type) throw badRequest(`"${file.originalname}" isn't a PDF, Word, Excel or PowerPoint report`);
      return { file, kind: "report" as const, ...type };
    }),
    ...images.map((file) => {
      const ext = imageExtension(file.buffer);
      if (!ext) throw badRequest(`"${file.originalname}" isn't a JPG, PNG or WebP picture`);
      if (file.size > MAX_IMAGE_SIZE) throw badRequest("Each picture must be 5MB or smaller");
      return { file, kind: "image" as const, ext, mime: ext === "jpg" ? "image/jpeg" : `image/${ext}` };
    }),
  ];
  const saved: SavedFile[] = [];
  try {
    for (const { file, kind, ext, mime } of checked) {
      const storedName = `${crypto.randomUUID().replace(/-/g, "")}.${ext}`;
      await fs.promises.writeFile(path.join(ACTIVITY_DIR, storedName), file.buffer);
      saved.push({ kind, name: file.originalname, storedName, mime, size: file.size });
    }
  } catch (err) {
    removeActivityFiles(saved.map((f) => f.storedName));
    throw err;
  }
  return saved;
};
