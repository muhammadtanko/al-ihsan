-- CreateTable
CREATE TABLE "code_request_items" (
    "id" TEXT NOT NULL,
    "requestId" TEXT NOT NULL,
    "position" INTEGER NOT NULL,
    "investigationId" TEXT,
    "name" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'Pending',
    "reason" TEXT,

    CONSTRAINT "code_request_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "code_request_items_requestId_idx" ON "code_request_items"("requestId");

-- AddForeignKey
ALTER TABLE "code_request_items" ADD CONSTRAINT "code_request_items_requestId_fkey" FOREIGN KEY ("requestId") REFERENCES "code_requests"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Every existing request asked for one thing: carry it over as its only item,
-- decided the same way the request was.
INSERT INTO "code_request_items" ("id", "requestId", "position", "investigationId", "name", "status", "reason")
SELECT
    r."id" || '-IT-1',
    r."id",
    0,
    (SELECT i."id" FROM "investigations" i WHERE i."service" = r."proc" ORDER BY i."sortOrder" LIMIT 1),
    r."proc",
    CASE WHEN r."status" IN ('Approved', 'Rejected') THEN r."status" ELSE 'Pending' END,
    CASE WHEN r."status" = 'Rejected' THEN r."reason" END
FROM "code_requests" r;
