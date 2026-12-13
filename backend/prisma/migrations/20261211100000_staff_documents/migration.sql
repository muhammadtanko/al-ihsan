-- CreateTable
CREATE TABLE "staff_documents" (
    "id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "category" TEXT NOT NULL,
    "audience" TEXT NOT NULL,
    "uploadedBy" TEXT NOT NULL,
    "uploadedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "staff_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_document_files" (
    "id" TEXT NOT NULL,
    "documentId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "storedName" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "staff_document_files_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "staff_document_recipients" (
    "documentId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,

    CONSTRAINT "staff_document_recipients_pkey" PRIMARY KEY ("documentId","userId")
);

-- CreateIndex
CREATE INDEX "staff_documents_createdAt_idx" ON "staff_documents"("createdAt");

-- CreateIndex
CREATE INDEX "staff_document_files_documentId_idx" ON "staff_document_files"("documentId");

-- CreateIndex
CREATE INDEX "staff_document_recipients_userId_idx" ON "staff_document_recipients"("userId");

-- AddForeignKey
ALTER TABLE "staff_document_files" ADD CONSTRAINT "staff_document_files_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "staff_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_document_recipients" ADD CONSTRAINT "staff_document_recipients_documentId_fkey" FOREIGN KEY ("documentId") REFERENCES "staff_documents"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "staff_document_recipients" ADD CONSTRAINT "staff_document_recipients_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
