-- CreateEnum
CREATE TYPE "BookType" AS ENUM ('LIBRARY', 'ONINDO');

-- CreateEnum
CREATE TYPE "BookStatus" AS ENUM ('AVAILABLE', 'LENT');

-- CreateEnum
CREATE TYPE "BookRequestStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELLED', 'RETURN_REQUESTED', 'RETURNED');

-- CreateTable
CREATE TABLE "books" (
    "id" TEXT NOT NULL,
    "legacy_mongo_id" TEXT,
    "type" "BookType" NOT NULL DEFAULT 'LIBRARY',
    "owner_id" TEXT NOT NULL,
    "current_holder_id" TEXT,
    "title" TEXT NOT NULL,
    "writer" TEXT,
    "details" TEXT,
    "image_url" TEXT,
    "latitude" DOUBLE PRECISION,
    "longitude" DOUBLE PRECISION,
    "return_days" INTEGER NOT NULL DEFAULT 14,
    "status" "BookStatus" NOT NULL DEFAULT 'AVAILABLE',
    "deleted_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "books_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "book_requests" (
    "id" TEXT NOT NULL,
    "book_id" TEXT NOT NULL,
    "requester_id" TEXT NOT NULL,
    "face_photo_url" TEXT,
    "status" "BookRequestStatus" NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "book_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "book_transfers" (
    "id" TEXT NOT NULL,
    "book_id" TEXT NOT NULL,
    "from_user_id" TEXT NOT NULL,
    "to_user_id" TEXT NOT NULL,
    "due_at" TIMESTAMP(3),
    "returned_at" TIMESTAMP(3),
    "condition_photos" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "book_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pdf_books" (
    "id" TEXT NOT NULL,
    "legacy_mongo_id" TEXT,
    "title" TEXT NOT NULL,
    "writer" TEXT,
    "category" TEXT,
    "description" TEXT,
    "pdf_url" TEXT NOT NULL,
    "cover_url" TEXT,
    "page_count" INTEGER,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "pdf_books_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "books_legacy_mongo_id_key" ON "books"("legacy_mongo_id");

-- CreateIndex
CREATE INDEX "books_type_status_created_at_idx" ON "books"("type", "status", "created_at");

-- CreateIndex
CREATE INDEX "books_owner_id_idx" ON "books"("owner_id");

-- CreateIndex
CREATE INDEX "book_requests_book_id_status_idx" ON "book_requests"("book_id", "status");

-- CreateIndex
CREATE INDEX "book_requests_requester_id_created_at_idx" ON "book_requests"("requester_id", "created_at");

-- CreateIndex
CREATE INDEX "book_transfers_book_id_created_at_idx" ON "book_transfers"("book_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "pdf_books_legacy_mongo_id_key" ON "pdf_books"("legacy_mongo_id");

-- AddForeignKey
ALTER TABLE "books" ADD CONSTRAINT "books_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "book_requests" ADD CONSTRAINT "book_requests_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "book_requests" ADD CONSTRAINT "book_requests_requester_id_fkey" FOREIGN KEY ("requester_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "book_transfers" ADD CONSTRAINT "book_transfers_book_id_fkey" FOREIGN KEY ("book_id") REFERENCES "books"("id") ON DELETE CASCADE ON UPDATE CASCADE;
