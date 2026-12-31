# Phase 8 — EPS Payment (31 Dec 2026)

## যা বানানো হলো
- `payments` table: purpose (WALLET_TOPUP/ORDER_PAYMENT), amount poisa, status, merchantTransactionId unique।
- EPS client: GetToken (cache), InitializeEPS, CheckMerchantTransactionStatus, HMAC-SHA512 x-hash। **Credential শুধু env থেকে, code-এ fallback নেই** (পুরনো code-এর hardcoded fallback-ই ছিল বড় বিপদ — ওই credential rotate বাধ্যতামূলক)।
- Credential না থাকলে payment 503, বাকি সব চলে।
- Wallet top-up (কমপক্ষে 1 টাকা) ও order payment (full due / advance delivery)।
- **একমাত্র completion পথ server-side verification:** callback/client যাই বলুক, server EPS-কে জিজ্ঞেস করে Success + amount মিললেই credit। পুরনো `complete-from-client` bypass নেই।
- Idempotent: একই payment বারবার verify করলেও একবারই credit (conditional claim)।
- Amount mismatch হলে FAILED। Payment status শুধু মালিক দেখতে পারে।

## যাচাই
Typecheck পরিষ্কার, test 28/28। Mock EPS দিয়ে live: top-up initiate → redirect, verify → PAID, wallet 500 BDT, re-verify-তে balance অপরিবর্তিত, অজানা payment 404। আসল EPS sandbox test credential বসানোর পর।

## Mac-এ চালাও
```bash
cd ~/project/flybook-backend-v2
npm run db:migrate -- payment
npm run typecheck
npm test
npm run dev
```
EPS চালু করতে `.env`-এ নিজে বসাও: EPS_STORE_ID, EPS_USER_NAME, EPS_PASSWORD, EPS_HASH_KEY, EPS_IS_SANDBOX, PUBLIC_CALLBACK_BASE_URL।
