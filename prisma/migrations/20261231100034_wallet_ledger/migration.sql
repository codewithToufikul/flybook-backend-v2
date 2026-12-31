-- CreateEnum
CREATE TYPE "WalletAsset" AS ENUM ('COIN', 'CASH');

-- CreateEnum
CREATE TYPE "LedgerType" AS ENUM ('BROWSING_REWARD', 'TRANSFER_IN', 'TRANSFER_OUT', 'ORDER_PAYMENT', 'ORDER_REFUND', 'SELLER_EARNING', 'WITHDRAW_HOLD', 'WITHDRAW_REFUND', 'WITHDRAW_PAID', 'ESCROW_HOLD', 'ESCROW_RELEASE', 'ESCROW_REFUND', 'ADMIN_ADJUST', 'PAYMENT_TOPUP', 'REFERRAL_BONUS');

-- CreateEnum
CREATE TYPE "WithdrawStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'PAID');

-- CreateEnum
CREATE TYPE "WithdrawMethod" AS ENUM ('BKASH', 'NAGAD', 'BANK');

-- CreateTable
CREATE TABLE "wallets" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "coin_balance" INTEGER NOT NULL DEFAULT 0,
    "cash_balance_poisa" INTEGER NOT NULL DEFAULT 0,
    "held_coin" INTEGER NOT NULL DEFAULT 0,
    "held_cash_poisa" INTEGER NOT NULL DEFAULT 0,
    "last_browsing_claim_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "wallets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ledger_entries" (
    "id" TEXT NOT NULL,
    "legacy_mongo_id" TEXT,
    "wallet_id" TEXT NOT NULL,
    "asset" "WalletAsset" NOT NULL,
    "type" "LedgerType" NOT NULL,
    "amount" INTEGER NOT NULL,
    "balance_after" INTEGER NOT NULL,
    "reference_type" TEXT,
    "reference_id" TEXT,
    "idempotency_key" TEXT,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ledger_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "withdraw_requests" (
    "id" TEXT NOT NULL,
    "legacy_mongo_id" TEXT,
    "user_id" TEXT NOT NULL,
    "amount_poisa" INTEGER NOT NULL,
    "method" "WithdrawMethod" NOT NULL,
    "account_number" TEXT NOT NULL,
    "status" "WithdrawStatus" NOT NULL DEFAULT 'PENDING',
    "reviewed_by_id" TEXT,
    "review_note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "withdraw_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "wallets_user_id_key" ON "wallets"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entries_legacy_mongo_id_key" ON "ledger_entries"("legacy_mongo_id");

-- CreateIndex
CREATE UNIQUE INDEX "ledger_entries_idempotency_key_key" ON "ledger_entries"("idempotency_key");

-- CreateIndex
CREATE INDEX "ledger_entries_wallet_id_created_at_idx" ON "ledger_entries"("wallet_id", "created_at");

-- CreateIndex
CREATE INDEX "ledger_entries_reference_type_reference_id_idx" ON "ledger_entries"("reference_type", "reference_id");

-- CreateIndex
CREATE UNIQUE INDEX "withdraw_requests_legacy_mongo_id_key" ON "withdraw_requests"("legacy_mongo_id");

-- CreateIndex
CREATE INDEX "withdraw_requests_status_created_at_idx" ON "withdraw_requests"("status", "created_at");

-- CreateIndex
CREATE INDEX "withdraw_requests_user_id_created_at_idx" ON "withdraw_requests"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "wallets" ADD CONSTRAINT "wallets_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ledger_entries" ADD CONSTRAINT "ledger_entries_wallet_id_fkey" FOREIGN KEY ("wallet_id") REFERENCES "wallets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "withdraw_requests" ADD CONSTRAINT "withdraw_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
