import fs from "fs";
import path from "path";
import type { Prisma } from "@prisma/client";
import { prisma } from "../connections/prisma.conn";
import type { AuthUser } from "../middlewares/auth.middleware";
import { acceptDocumentFiles, DOCUMENT_DIR, removeDocumentFiles } from "../middlewares/document.middleware";
import { newDocumentSchema, updateDocumentSchema } from "../models/document.model";
import { badRequest, forbidden, notFound } from "../utils/errors";
import { created, ok } from "../utils/http";
import { nextSeq } from "../utils/ids";

type DocumentRow = Prisma.StaffDocumentGetPayload<{ include: { files: true; recipients: { include: { user: { select: { id: true; name: true; role: true } } } } } }>;

const include = {
  files: { orderBy: [{ createdAt: "asc" as const }, { id: "asc" as const }] },
  recipients: { include: { user: { select: { id: true, name: true, role: true } } } },
};

// Who may open a document: its uploader, administrators, anyone it is shared with. A
// document for "all staff" reaches every staff login — facility accounts are not staff.
export const visibleTo = (user: AuthUser): Prisma.StaffDocumentWhereInput =>
  user.role === "administrator"
    ? {}
    : {
        OR: [
          ...(user.role === "facility" ? [] : [{ audience: "everyone" }]),
          { uploadedById: user.id },
          { recipients: { some: { userId: user.id } } },
        ],
      };

export const canManage = (user: AuthUser, doc: { uploadedById: string | null }) => user.role === "administrator" || doc.uploadedById === user.id;

const dto = (d: DocumentRow, user: AuthUser) => {
  const manage = canManage(user, d);
  return {
    id: d.id,
    title: d.title,
    description: d.description,
    category: d.category,
    audience: d.audience as "everyone" | "selected",
    uploadedBy: d.uploadedBy,
    uploadedById: d.uploadedById,
    createdAt: d.createdAt,
    updatedAt: d.updatedAt,
    files: d.files.map((f) => ({ id: f.id, name: f.name, mime: f.mime, size: f.size })),
    sharedWithCount: d.audience === "everyone" ? null : d.recipients.length,
    // Who it is shared with is for the people who manage it; everyone else just sees that it is for them.
    recipients: manage ? d.recipients.map((r) => ({ id: r.user.id, name: r.user.name, role: r.user.role })) : [],
    canManage: manage,
  };
};

class DocumentController {
  async list(user: AuthUser) {
    const rows = await prisma.staffDocument.findMany({ where: visibleTo(user), include, orderBy: { createdAt: "desc" } });
    return ok(rows.map((r) => dto(r, user)));
  }

  // Staff who can be chosen as recipients: everyone with a staff login (not facility accounts).
  async people() {
    const users = await prisma.user.findMany({
      where: { role: { not: "facility" }, status: { not: "Disabled" } },
      orderBy: [{ role: "asc" }, { name: "asc" }],
      select: { id: true, name: true, role: true, title: true, dept: true },
    });
    return ok(users);
  }

  private async checkRecipients(ids: string[]) {
    const unique = [...new Set(ids)];
    const found = await prisma.user.findMany({ where: { id: { in: unique }, role: { not: "facility" } }, select: { id: true } });
    if (found.length !== unique.length) throw badRequest("One of the people chosen isn't a staff member");
    return unique;
  }

  // Multipart: the details, plus 1–5 `files`.
  async create(body: unknown, files: Express.Multer.File[] = [], user: AuthUser) {
    try {
      const input = newDocumentSchema.parse(body);
      if (files.length === 0) throw badRequest("Attach at least one file");
      const recipientIds = input.audience === "selected" ? await this.checkRecipients(input.recipientIds) : [];
      const saved = await acceptDocumentFiles(files);
      try {
        const doc = await prisma.$transaction(async (tx) => {
          const id = `DOC-${await nextSeq("DOC", tx)}`;
          return tx.staffDocument.create({
            data: {
              id,
              title: input.title,
              description: input.description,
              category: input.category,
              audience: input.audience,
              uploadedBy: user.name,
              uploadedById: user.id,
              files: { create: saved.map((f, i) => ({ id: `${id}-F${i + 1}`, ...f })) },
              recipients: { create: recipientIds.map((userId) => ({ userId })) },
            },
            include,
          });
        });
        return created(dto(doc, user));
      } catch (err) {
        removeDocumentFiles(saved.map((f) => f.storedName));
        throw err;
      }
    } catch (err) {
      removeDocumentFiles(files.map((f) => path.basename(f.path))); // anything still waiting under a temporary name
      throw err;
    }
  }

  private async manageable(id: string, user: AuthUser) {
    const doc = await prisma.staffDocument.findFirst({ where: { id, ...visibleTo(user) }, include });
    if (!doc) throw notFound("Document not found");
    if (!canManage(user, doc)) throw forbidden("Only the person who uploaded this document, or an administrator, can change it");
    return doc;
  }

  // Change the details or who it is shared with. The files themselves stay as they are.
  async update(id: string, body: unknown, user: AuthUser) {
    const doc = await this.manageable(id, user);
    const input = updateDocumentSchema.parse(body ?? {});
    const audience = input.audience ?? (doc.audience as "everyone" | "selected");
    const recipientIds = input.recipientIds ?? doc.recipients.map((r) => r.user.id);
    if (audience === "selected" && recipientIds.length === 0) throw badRequest("Choose who this document is for, or share it with all staff");
    const ids = audience === "selected" ? await this.checkRecipients(recipientIds) : [];

    const updated = await prisma.$transaction(async (tx) => {
      await tx.staffDocumentRecipient.deleteMany({ where: { documentId: id } });
      return tx.staffDocument.update({
        where: { id },
        data: {
          ...(input.title !== undefined && { title: input.title }),
          ...(input.description !== undefined && { description: input.description || null }),
          ...(input.category !== undefined && { category: input.category }),
          audience,
          recipients: { create: ids.map((userId) => ({ userId })) },
        },
        include,
      });
    });
    return ok(dto(updated, user));
  }

  async remove(id: string, user: AuthUser) {
    const doc = await this.manageable(id, user);
    await prisma.staffDocument.delete({ where: { id } });
    removeDocumentFiles(doc.files.map((f) => f.storedName));
    return ok({ id, title: doc.title });
  }

  // A file, only for someone the document is visible to.
  async file(id: string, fileId: string, user: AuthUser) {
    const doc = await prisma.staffDocument.findFirst({ where: { id, ...visibleTo(user) }, select: { id: true, title: true, files: { where: { id: fileId } } } });
    const file = doc?.files[0];
    if (!doc || !file) throw notFound("File not found");
    const location = path.join(DOCUMENT_DIR, file.storedName);
    if (!fs.existsSync(location)) throw notFound("The file is missing from storage");
    return { ...file, location, documentTitle: doc.title };
  }
}

export default new DocumentController();
