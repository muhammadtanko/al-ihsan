-- AlterTable
ALTER TABLE "code_request_items" ADD COLUMN "final" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "round" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "code_request_notes" (
    "id" SERIAL NOT NULL,
    "itemId" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "text" TEXT NOT NULL,
    "by" TEXT NOT NULL,
    "byId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "code_request_notes_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "code_request_notes_itemId_idx" ON "code_request_notes"("itemId");

-- AddForeignKey
ALTER TABLE "code_request_notes" ADD CONSTRAINT "code_request_notes_itemId_fkey" FOREIGN KEY ("itemId") REFERENCES "code_request_items"("id") ON DELETE CASCADE ON UPDATE CASCADE;
