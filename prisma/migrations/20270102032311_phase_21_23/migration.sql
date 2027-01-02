-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "WithdrawMethod" ADD VALUE 'ROCKET';
ALTER TYPE "WithdrawMethod" ADD VALUE 'UPAY';

-- AlterTable
ALTER TABLE "banners" ADD COLUMN     "cta_link" TEXT,
ADD COLUMN     "cta_text" TEXT,
ADD COLUMN     "description" TEXT;

-- AlterTable
ALTER TABLE "book_transfers" ADD COLUMN     "confirmed_at" TIMESTAMP(3),
ADD COLUMN     "last_reminder_at" TIMESTAMP(3),
ADD COLUMN     "meet_location" TEXT;

-- AlterTable
ALTER TABLE "community_posts" ADD COLUMN     "course_id" TEXT;

-- AlterTable
ALTER TABLE "exam_attempts" ADD COLUMN     "identity_number" TEXT,
ADD COLUMN     "started_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "messages" ADD COLUMN     "mentioned_post_id" TEXT;

-- AlterTable
ALTER TABLE "payments" ADD COLUMN     "order_data" JSONB;

-- AlterTable
ALTER TABLE "post_comments" ADD COLUMN     "parent_id" TEXT;

-- AlterTable
ALTER TABLE "shops" ADD COLUMN     "map_location" TEXT,
ADD COLUMN     "shop_category" TEXT,
ADD COLUMN     "shop_owner_name" TEXT;

-- CreateTable
CREATE TABLE "event_transfers" (
    "id" TEXT NOT NULL,
    "event_id" TEXT NOT NULL,
    "from_org_id" TEXT NOT NULL,
    "to_org_id" TEXT NOT NULL,
    "requested_by_id" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "event_transfers_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "event_transfers_status_created_at_idx" ON "event_transfers"("status", "created_at");

-- AddForeignKey
ALTER TABLE "certificates" ADD CONSTRAINT "certificates_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
