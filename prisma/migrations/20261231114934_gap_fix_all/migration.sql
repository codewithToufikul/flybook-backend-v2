-- AlterTable
ALTER TABLE "projects" ADD COLUMN     "budget_type" TEXT NOT NULL DEFAULT 'FIXED';

-- AlterTable
ALTER TABLE "proposals" ADD COLUMN     "hourly_rate_poisa" INTEGER;

-- AlterTable
ALTER TABLE "shops" ADD COLUMN     "status" "ApprovalStatus" NOT NULL DEFAULT 'PENDING';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "cover_url" TEXT,
ADD COLUMN     "current_city" TEXT,
ADD COLUMN     "date_of_birth" TEXT,
ADD COLUMN     "hometown" TEXT,
ADD COLUMN     "is_verified" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION,
ADD COLUMN     "studies" TEXT,
ADD COLUMN     "work" TEXT;

-- CreateTable
CREATE TABLE "vault_shares" (
    "id" TEXT NOT NULL,
    "patient_id" TEXT NOT NULL,
    "hospital_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vault_shares_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "vault_reports" (
    "id" TEXT NOT NULL,
    "patient_id" TEXT NOT NULL,
    "hospital_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "file_url" TEXT NOT NULL,
    "file_type" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "vault_reports_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "vault_shares_patient_id_hospital_id_idx" ON "vault_shares"("patient_id", "hospital_id");

-- CreateIndex
CREATE INDEX "vault_reports_patient_id_status_idx" ON "vault_reports"("patient_id", "status");

-- AddForeignKey
ALTER TABLE "exam_attempts" ADD CONSTRAINT "exam_attempts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
