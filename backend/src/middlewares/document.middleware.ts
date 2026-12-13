import crypto from "crypto";
import fs from "fs";
import path from "path";
import multer from "multer";
import type { NextFunction, Request, Response } from "express";
import { config } from "../config";
import { badRequest } from "../utils/errors";
import { imageExtension } from "./photo.middleware";

// Staff documents: kept in their own directory under the upload folder and served
// only through authenticated routes. What a file is is judged by its first bytes.

export const DOCUMENT_DIR = path.join(config.uploadDir, "documents");
export const MAX_DOCUMENT_FILES = 5;
const MAX_FILE_SIZE = 25 * 1024 * 1024;

fs.mkdirSync(DOCUMENT_DIR, { recursive: true });

// Files land on disk under a throwaway name first, and are renamed once they pass the check.
const upload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, DOCUMENT_DIR),
    filename: (_req, _file, cb) => cb(null, `${crypto.randomUUID().replace(/-/g, "")}.part`),
  }),
  limits: { fileSize: MAX_FILE_SIZE, files: MAX_DOCUMENT_FILES },
  defParamCharset: "utf8", // keep accents and dashes in file names readable
});

export const uploadDocumentFiles = (req: Request, res: Response, next: NextFunction) =>
  upload.array("files", MAX_DOCUMENT_FILES)(req, res, (err: unknown) => {
    if (err instanceof multer.MulterError) {
      const message =
        err.code === "LIMIT_FILE_SIZE"
          ? "Each file must be 25MB or smaller"
          : err.code === "LIMIT_UNEXPECTED_FILE" || err.code === "LIMIT_FILE_COUNT"
            ? `Attach at most ${MAX_DOCUMENT_FILES} files to one document`
            : err.message;
      return next(badRequest(message));
    }
    next(err as Error | undefined);
  });

const OFFICE: Record<string, string> = {
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  doc: "application/msword",
  xls: "application/vnd.ms-excel",
  ppt: "application/vnd.ms-powerpoint",
};

const detect = (head: Buffer, name: string): { ext: string; mime: string } | null => {
  const ext = path.extname(name).slice(1).toLowerCase();
  if (head.toString("ascii", 0, 4) === "%PDF") return { ext: "pdf", mime: "application/pdf" };
  if (head.length > 4 && head[0] === 0x50 && head[1] === 0x4b && ["docx", "xlsx", "pptx"].includes(ext)) return { ext, mime: OFFICE[ext] };
  if (head.length > 8 && head.readUInt32BE(0) === 0xd0cf11e0 && ["doc", "xls", "ppt"].includes(ext)) return { ext, mime: OFFICE[ext] };
  const image = imageExtension(head);
  if (image) return { ext: image, mime: image === "jpg" ? "image/jpeg" : `image/${image}` };
  // Plain text and spreadsheets in text form have no signature: they must say so by name and contain no binary.
  if ((ext === "txt" || ext === "csv") && !head.includes(0)) return { ext, mime: ext === "csv" ? "text/csv" : "text/plain" };
  return null;
};

export interface SavedDocumentFile {
  name: string;
  storedName: string;
  mime: string;
  size: number;
}

export const removeDocumentFiles = (names: string[]) =>
  names.forEach((name) => fs.promises.unlink(path.join(DOCUMENT_DIR, name)).catch(() => undefined));

// Checks every uploaded file; if all are fine they get their final names, otherwise none are kept.
export async function acceptDocumentFiles(files: Express.Multer.File[]): Promise<SavedDocumentFile[]> {
  const accepted: SavedDocumentFile[] = [];
  try {
    for (const file of files) {
      const fd = await fs.promises.open(file.path, "r");
      const head = Buffer.alloc(4096);
      const { bytesRead } = await fd.read(head, 0, head.length, 0);
      await fd.close();
      const kind = detect(head.subarray(0, bytesRead), file.originalname);
      if (!kind) throw badRequest(`"${file.originalname}" isn't a PDF, Word, Excel, PowerPoint, text, CSV or image file`);
      const storedName = `${crypto.randomUUID().replace(/-/g, "")}.${kind.ext}`;
      await fs.promises.rename(file.path, path.join(DOCUMENT_DIR, storedName));
      accepted.push({ name: file.originalname, storedName, mime: kind.mime, size: file.size });
    }
    return accepted;
  } catch (err) {
    removeDocumentFiles(accepted.map((f) => f.storedName));
    removeDocumentFiles(files.map((f) => path.basename(f.path))); // the ones not renamed yet
    throw err;
  }
}
