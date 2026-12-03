import fs from "fs";
import path from "path";
import type { Activity, ActivityFile } from "@prisma/client";
import { prisma } from "../connections/prisma.conn";
import { ACTIVITY_DIR, removeActivityFiles, saveActivityFiles, type filesOf, type SavedFile } from "../middlewares/activity.middleware";
import type { AuthUser } from "../middlewares/auth.middleware";
import { newActivitySchema } from "../models/activity.model";
import { badRequest, forbidden, notFound } from "../utils/errors";
import { created, ok } from "../utils/http";
import { nextSeq } from "../utils/ids";
import { activityDto } from "../utils/mappers";

type Uploads = ReturnType<typeof filesOf>;
type ActivityRow = Activity & { files: ActivityFile[] };

const include = { files: { orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }] } };

const rows = (activityId: string, files: SavedFile[], from: number) =>
  files.map((f, i) => ({ id: `${activityId}-F${from + i}`, ...f }));

class ActivityController {
  async list() {
    const activities = await prisma.activity.findMany({ include, orderBy: [{ date: "desc" }, { createdAt: "desc" }] });
    return ok(activities.map(activityDto));
  }

  // Multipart (or JSON without files): the details, plus optional `reports` and `images`.
  async create(body: unknown, uploads: Uploads, user: AuthUser) {
    const input = newActivitySchema.parse(body);
    const saved = await saveActivityFiles(uploads);
    try {
      const activity = await prisma.$transaction(async (tx) => {
        const id = `ACT-${await nextSeq("ACT", tx)}`;
        return tx.activity.create({
          data: {
            id,
            ...input,
            createdBy: `${user.name} (${user.title})`,
            createdById: user.id,
            files: { create: rows(id, saved, 1) },
          },
          include,
        });
      });
      return created(activityDto(activity));
    } catch (err) {
      removeActivityFiles(saved.map((f) => f.storedName));
      throw err;
    }
  }

  private async load(id: string): Promise<ActivityRow> {
    const activity = await prisma.activity.findUnique({ where: { id }, include });
    if (!activity) throw notFound("Activity not found");
    return activity;
  }

  async addFiles(id: string, uploads: Uploads) {
    const activity = await this.load(id);
    if (uploads.reports.length + uploads.images.length === 0) throw badRequest("Choose at least one file to attach");
    const saved = await saveActivityFiles(uploads);
    try {
      // Numbering carries on past the highest so far, so a removed file's id isn't reused by accident.
      const last = Math.max(0, ...activity.files.map((f) => Number(f.id.split("-F")[1]) || 0));
      const updated = await prisma.activity.update({ where: { id }, data: { files: { create: rows(id, saved, last + 1) } }, include });
      return ok({ ...activityDto(updated), added: saved.length });
    } catch (err) {
      removeActivityFiles(saved.map((f) => f.storedName));
      throw err;
    }
  }

  async file(id: string, fileId: string) {
    const file = await prisma.activityFile.findFirst({ where: { id: fileId, activityId: id } });
    if (!file) throw notFound("File not found");
    const location = path.join(ACTIVITY_DIR, file.storedName);
    if (!fs.existsSync(location)) throw notFound("The file is missing from storage");
    return { ...file, location };
  }

  // Whoever registered the activity, or an administrator, can remove a wrong attachment.
  async removeFile(id: string, fileId: string, user: AuthUser) {
    const activity = await this.load(id);
    if (user.role !== "administrator" && activity.createdById !== user.id) {
      throw forbidden("Only the person who registered this activity, or an administrator, can remove its files");
    }
    const file = activity.files.find((f) => f.id === fileId);
    if (!file) throw notFound("File not found");
    await prisma.activityFile.delete({ where: { id: fileId } });
    removeActivityFiles([file.storedName]);
    return ok({ ...activityDto(await this.load(id)), removed: file.name });
  }

  async remove(id: string) {
    const activity = await this.load(id);
    await prisma.activity.delete({ where: { id } });
    removeActivityFiles(activity.files.map((f) => f.storedName));
    return ok({ id, title: activity.title });
  }
}

export default new ActivityController();
