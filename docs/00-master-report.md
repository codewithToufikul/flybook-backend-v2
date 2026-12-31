# FlyBook Backend Re-Engineering — Master Analysis & Planning Report

তারিখ: 31 Dec 2026 · Status: **Analysis & Planning শেষ, implementation শুরু হয়নি — তোমার approval-এর অপেক্ষা**

> **সিদ্ধান্ত (31 Dec, Toufikul):** FlyConnect brand/app/server বাদ। Chat + audio/video call FlyBook backend-এর ভেতরেই থাকবে (`chat` + `call` module, একটাই socket, Agora media, CallKeep/CallKit + PushKit/FCM incoming call)। Calling-এর app-side spike পরে হবে; **আগে backend refactor/re-engineering**। Feasibility research: `04-calling-feasibility.md`।
Source of truth: `codewithToufikul/fly-book-server` commit `4406827` (29 Dec 2026)। Existing repo-তে কোনো change করা হয়নি।
সঙ্গের ফাইল: `api-inventory.md/.csv` (392 route), `audit/01-auth-social-realtime.md`, `audit/02-marketplace-wallet-jobs.md`, `audit/03-learning-hospital-admin.md` (মোট 1,090 line feature audit)।

---

## 1. Existing backend এক নজরে

| বিষয় | অবস্থা |
|---|---|
| Stack | Express 4.21, native MongoDB driver 4.1 (ORM নেই), Socket.IO 4.8, JWT + bcryptjs, node-cron |
| আকার | `index.js` 19,478 line; modules সহ ~23,329 line; **392 route**; 59 Mongo collection |
| Module | শুধু `modules/myHospital` আর `modules/epsPayment` আলাদা; বাকি সব এক file-এ |
| Auth | 121 route-এ middleware, 144টায় handler-এর ভেতরে manual check, **127টায় auth পাওয়া যায়নি**, role check মাত্র 24টায়; 3 রকম auth পদ্ধতি, 2টা JWT secret env নাম |
| Test/CI | নেই |
| Cache/Queue | Redis/BullMQ নেই; সব কাজ request-এর ভেতরে বা cron-এ (2টা cron: প্রতিদিন 9টা reminder, প্রতি মিনিটে একটা) |
| Integration | Firebase Admin/FCM, Cloudinary, AWS S3, EPS payment, MimSMS, Twilio, Resend/SendGrid, Stream Video, Gemini/HuggingFace/Google Search (কিছু), PDFKit/QR — 16টা ব্যবহৃত, 7টা unused dependency |
| Env var | 35টা নাম পাওয়া গেছে; কয়েক জায়গায় hardcoded fallback secret (value এই report-এ নেই) |

Feature group মোট **61টা** (auth/social 22 + marketplace/wallet/jobs 21 + learning/hospital/admin 18)। অর্থাৎ এটা একটা app না — social network + marketplace + wallet/payment + jobs/freelance + library + e-learning/exam + hospital + news, সব এক backend-এ।

## 2. সবচেয়ে গুরুত্বপূর্ণ সিদ্ধান্তগুলো (আগে পড়ো)

1. **Modular monolith, microservice না।** একা/ছোট team, এক VPS — microservice শুধু খরচ আর জটিলতা বাড়াবে। এক codebase, feature module আলাদা, পরে দরকার হলে module ছিঁড়ে service করা যাবে।
2. **392 route হুবহু বানানো হবে না।** Duplicate/dead system বাদ যাবে (Books≈Onindo এক হবে, simple `/api/courses` বাদ, duplicate payment-confirm এক হবে)। v2-তে আনুমানিক **230–260টা পরিষ্কার endpoint** থাকবে। পুরনো app-এর জন্য compatibility layer পুরনো path/response shape ধরে রাখবে।
3. **টাকা/coin float-এ থাকবে না।** সব amount integer minor unit-এ (100 minor = 1 টাকা / 1 coin), wallet হবে ledger-ভিত্তিক — balance সরাসরি set করার কোনো endpoint-ই থাকবে না।
4. **Coin economics যাচাই দরকার।** Code অনুযায়ী 1 coin = 1 টাকা, browsing 1 minute = 1.6 coin — মানে ঘণ্টায় ~96 টাকার coin তৈরি হয়। এটা ইচ্ছাকৃত কিনা তুমি confirm করবে; v2-তে rate config-এ থাকবে, cap সহ।
5. **FlyConnect-এর কথা ভুললে চলবে না।** FlyConnect একই user account/SSO ব্যবহার করে — v2 auth এমনভাবে হবে যাতে FlyConnect-ও চলতে পারে, নাহলে cutover-এ calling app ভাঙবে।
6. **নতুন backend তৈরি না হওয়া পর্যন্ত পুরনোটাই live এবং ঝুঁকিতে।** Reset-token/wallet/hospital-admin-এর মতো P0 hole cutover পর্যন্ত খোলা থাকবে। আমার recommendation: analysis শেষ, এখন তুমি চাইলে পুরনো server-এ শুধু 4-5টা P0-র minimal hotfix আলাদা approval-এ করা — নাহলে ঝুঁকিটা জেনেশুনে নেওয়া হচ্ছে, সেটা পরিষ্কার থাকুক।

## 3. Security audit — সারসংক্ষেপ (বিস্তারিত audit ফাইলে)

P0 (account/টাকা/data সরাসরি ঝুঁকিতে):
- Password reset token verify হয় না → user id জানলেই takeover (index.js:6896)
- Wallet balance client থেকে set করা যায়, অন্যেরটাও; coin mint cap ছাড়া (6397, 6468, add-coins)
- ভুয়া earning → withdraw chain: payment confirm + seller delivered দুটোই unauthenticated (13548, 13612, 14132)
- EPS `complete-from-client` verification fail হলেও paid order বানায় (epsRoutes.js:443)
- Hospital admin endpoint + hospital socket সম্পূর্ণ unauthenticated; patient chat শোনা যায়, hospital delete করা যায়
- Channel প্রায় পুরোটাই auth ছাড়া; socket handshake auth নেই — অন্যের room-এ ঢোকা যায়
- দাম client-বিশ্বাসী (totalAmount/price/deliveryCharge server যাচাই করে না), stock check নেই
- সব upload unauthenticated (S3 presigned/direct, Cloudinary, এমনকি video delete)
- Medical/exam PDF public static; `/hospitals-and-doctors` passwordHash সহ data দেয়; `/peoples`/`/search`-এ email/number/location ফাঁস
- Hardcoded fallback secret + public repo → **সব secret rotate বাধ্যতামূলক** (EPS, AWS, JWT, hospital, Groq web-এরটাও)
- CORS allow-all + credentials; rate limit/helmet/validation নেই; OTP plaintext, attempt limit নেই (SMS bombing = সরাসরি খরচ); access token 30 দিন, refresh/revocation নেই; sub-admin permission save হয় কিন্তু enforce হয় না; নিজেই নিজেকে verified করা যায়

## 4. Performance audit — সারসংক্ষেপ

- `.toArray()` 149 জায়গায়, `.limit()` মাত্র 20 — বেশিরভাগ list pagination ছাড়া পুরো collection টানে
- 28টা Mongo index আছে (ভালো), কিন্তু query pattern অনুযায়ী composite index পরিকল্পনা নেই
- Cache নেই — feed/category/news প্রতিবার DB থেকে; React Query cache বন্ধ থাকায় web থেকেও বারবার hit
- Push/email/PDF সব request-এর ভেতরে synchronous; 50mb JSON limit; payload-এ অপ্রয়োজনীয় field (passwordHash পর্যন্ত)
- `connectToMongo()` 37 জায়গায় handler-এর ভেতরে; connection management ছড়ানো
- v2 target: cached read p95 < 200ms, সাধারণ write p95 < 400ms (local benchmark দিয়ে মাপা হবে), সব list-এ cursor pagination, payload DTO দিয়ে নিয়ন্ত্রিত

## 5. Technical debt ও duplicate system

Books ≈ Onindo পুরো flow copy · community course বনাম unauthenticated simple course · একই route 2-3 বার · 3 রকম auth · referral logic 2 জায়গায় · coin rate 2 file-এ আলাদা constant · withdraw reject-এ টাকা ফেরত নেই (user-এর টাকা হারায়) · freelance flow অর্ধেক (accept-এর পর complete/payment নেই) · dead code, `s3Test.js`, `.DS_Store`, tracked PDF · পুরনো dependency (mongodb 4.1), nodemon production-এ।

## 6. প্রস্তাবিত নতুন architecture

```
flybook-backend-v2/
  src/
    main.ts                 → bootstrap (শুধু start)
    app.ts                  → express app, middleware chain
    config/                 → env (Zod দিয়ে validate, fail-fast), logger
    infra/
      db/                   → Prisma client, transaction helper
      redis/  queue/        → Redis client, BullMQ queue/worker registry
      socket/               → Socket.IO server, auth handshake, room নিয়ম
      storage/  mail/  sms/  push/  payment/   → integration adapter
    shared/
      middleware/           → auth, requireRole/permission, rateLimit, errorHandler, validate
      errors/  utils/  types/
    modules/
      identity/   social/   community/   channel/   chat/   call/   notification/
      wallet/     marketplace/  payment/  jobs/    freelance/
      books/      learning/   hospital/   social-response/  news/  admin/  upload/
        প্রতিটা module: *.routes.ts / *.controller.ts / *.service.ts /
                       *.repository.ts / *.schema.ts (Zod) / *.types.ts / *.test.ts
    compat/                 → পুরনো API path/response-এর adapter (app compatibility)
  prisma/schema.prisma + migrations/
  tests/  postman/  docs/
```

নিয়ম: controller পাতলা (শুধু HTTP), business logic service-এ, DB query repository-তে, প্রতি request Zod validate, কেন্দ্রীয় error handler, response envelope `{ success, data, error, meta }` (compat layer-এ পুরনো shape), API version `/api/v2`, strict TypeScript, `any` নিষেধের কাছাকাছি।

Technology-র যুক্তি: TypeScript (392 route-এর ভুল compile-time-এ ধরা), PostgreSQL (wallet/order/hospital-এ relation + transaction + constraint), Prisma (type-safe query, migration), Redis (cache + rate limit + socket adapter + queue-এর ভিত্তি — শুধু যেখানে মাপা লাভ), BullMQ (push/email/SMS/PDF/reminder request-এর বাইরে), Zod (validation + env), Pino (structured log, secret redact), Helmet + CORS whitelist, Vitest + Supertest। PostGIS শুধু Near Books geo query-র জন্য বিবেচনা — host-এ না থাকলে lat/lng + index দিয়ে শুরু।

## 7. PostgreSQL database design (প্রস্তাব)

মূল নীতি: প্রতি table-এ `id` (UUID), `legacy_mongo_id` (unique, migration-এর জন্য), `created_at/updated_at`, দরকারে `deleted_at` (soft delete); টাকা/coin `BIGINT` minor unit; status গুলো enum; JSONB শুধু snapshot/raw response-এ (order shipping snapshot, EPS raw, exam answer); প্রতি foreign key-তে index; unique constraint DB-তেই (phone, email, username, merchantTransactionId, idempotency key)।

Table group (আনুমানিক 65-75 table):
- **Identity:** users, user_profiles, refresh_tokens, otp_codes (hashed, attempt/expiry), password_reset_tokens, roles/permissions, user_roles, admin_permissions, devices (FCM token), blocks, friend_requests, friendships, referrals
- **Social:** opinions/posts, post_media, comments, reactions (unique user+post), shares, reports, admin_posts, thesis, news_articles, news_portals
- **Community/Channel:** communities, community_members (role), community_posts, channels, channel_members, channel_messages
- **Chat/Call/Notification:** conversations, conversation_participants, messages, call_sessions, call_participants, devices (FCM + VoIP token), notifications
- **Wallet:** wallets, wallet_ledger (append-only, প্রতি entry-তে balance_after), coin_transfers, withdraw_requests, browsing_reward_sessions
- **Marketplace:** sellers, shops, shop_products, shop_posts, categories, products, product_images, carts, cart_items, addresses, orders, order_items (price snapshot), banners
- **Payment:** payment_transactions (EPS/COD, idempotency_key unique, status flow), refunds
- **Jobs/Freelance:** employers, jobs, job_applications, projects, proposals
- **Books/Learning:** books (Books+Onindo এক), book_requests, book_transactions, pdf_books, courses, chapters, lessons, enrollments, exams, exam_attempts, notes
- **Hospital/Social:** hospitals, hospital_doctors, hospital_tickets, hospital_conversations, hospital_messages, prescriptions, vault_transfers, medicine_alarms, organizations, events, event_registrations, social_professionals, complaints, appointments
- **System:** audit_logs, outbox_events (socket/push নির্ভরযোগ্যভাবে পাঠাতে), uploaded_files

Financial নিয়ম: order তৈরি + coin deduct + stock কমানো এক transaction-এ; wallet transfer-এ দুই wallet row lock; withdraw-এ hold → approve/reject-এ release/refund ledger entry; payment callback idempotent (একই merchantTransactionId দুইবার এলে একটাই order)।

## 8. Phase-by-phase roadmap

প্রতি phase শেষে: automated test চালানো, Postman collection + guide, completion report — তারপর **থামা, তোমার approval**। Size = আপেক্ষিক (S/M/L/XL), তারিখের প্রতিশ্রুতি না।

| Phase | কাজ | মূল DB | Size | নির্ভরতা |
|---|---|---|---|---|
| 0 | সিদ্ধান্ত (নিচের প্রশ্নগুলো) + পুরনো server P0 hotfix হবে কিনা | — | S | এই report |
| 1 | Foundation: TS/Express/Prisma/Postgres/Redis/BullMQ কাঠামো, env validation, error/log, health, test setup, Postman env | migration ভিত্তি | M | 0 |
| 2 | Identity: register/login/OTP/reset, access+refresh rotation, profile, role/permission, admin access, device/FCM | users ইত্যাদি | L | 1 |
| 3 | Social core: opinion/comment/reaction/share, friend/block, people/search (privacy সহ), referral | social | L | 2 |
| 4 | Community, channel, news, admin content | community/channel | M | 2-3 |
| 5 | Chat, **audio/video call** (Agora token, signaling, CallKeep/CallKit incoming-call push — FlyConnect-এর বদলে), notification, Socket.IO (auth সহ), push queue | chat/call/notify | XL | 2 |
| 6 | Wallet ledger, browsing reward (cap সহ), transfer, withdraw (hold/refund সহ) | wallet | M | 2 |
| 7 | Marketplace: seller/shop/product/category/cart/address/order (server-side দাম, stock) | marketplace | XL | 2, 6 |
| 8 | Payment: EPS initiate/callback (idempotent), COD confirm, refund | payment | M | 7 |
| 9 | Books (একীভূত), PDF/audio, upload service (auth, type/size যাচাই, signed URL) | books/files | M | 2 |
| 10 | Learning: course/chapter/lesson/enroll, exam/attempt/grading, notes/thesis | learning | L | 2, 4 |
| 11 | Jobs, employer, freelance (complete/payment flow সিদ্ধান্তসহ) | jobs | M | 2 |
| 12 | Hospital portal/desk/ticket, social response, prescription vault (consent সহ), organization/event | hospital | XL | 2, 5 |
| 13 | Mongo→Postgres migration tool, reconciliation, legacy compat layer, shadow test | সব | L | 2-12 |
| 14 | Hardening: load test, cache tuning, observability, backup/restore drill, deploy পরিকল্পনা | — | M | 13 |

Cutover Phase 14-এর পর আলাদা approval-এ: maintenance window-তে final data sync → v2 live → পুরনো server read-only rollback হিসেবে কিছুদিন।

## 9. Migration ও backward compatibility

- আগে production Mongo-র আসল data volume/shape জানতে হবে (read-only access বা dump — তোমার সিদ্ধান্ত)। Code থেকে schema অনুমান করা হয়েছে; আসল data-তে অপ্রত্যাশিত field/type থাকবেই।
- ETL script idempotent হবে (`legacy_mongo_id` ধরে upsert), প্রতি collection-এ count + wallet/order টাকার যোগফল মিলিয়ে reconciliation report।
- Dual-write করবো না (জটিলতা/ভুলের ঝুঁকি বেশি); বরং short maintenance window + final delta sync। Rollback = পুরনো server-এ ফেরত, data loss-এর সীমা আগে থেকে লিখিত থাকবে।
- FlyConnect-এর chat/call data v2-এর conversation/message/call table-এ merge হবে; FlyConnect app sunset notice দিয়ে বন্ধ, `connect` subdomain cutover-এর পর বন্ধ।
- App/web পুরনো API ধরে চলবে compat layer দিয়ে; নতুন client ধীরে ধীরে `/api/v2`-তে যাবে। Breaking change শুধু তোমার লিখিত approval-এ।
- Password hash (bcrypt) migrate করা যাবে — user-দের আবার password দিতে হবে না। Refresh token নতুন করে login লাগতে পারে, সেটা cutover-এর আগে জানানো হবে।

## 10. Testing ও acceptance

Vitest + Supertest; test DB হিসেবে আলাদা PostgreSQL/Redis (Docker); প্রতি phase-এ success/invalid/auth/authz/edge case; wallet/payment-এ concurrency test (একসঙ্গে দুই transfer/withdraw/callback); legacy response-এর সঙ্গে contract test compat layer-এর জন্য; কোনো phase "200 আসছে" বলে complete না — acceptance criteria phase শুরুর আগেই লিখে তোমাকে দেখানো হবে।

## 11. যা verify করা যায়নি / তোমার সিদ্ধান্ত দরকার

1. Production Mongo data-র আসল আকার ও shape; VPS-এ কোন commit deploy করা
2. Coin rate (1 coin = 1 টাকা, 1.6/min) ইচ্ছাকৃত কিনা; cash wallet-এ টাকার উৎস কী
3. Delivery charge-এর আসল rule; seller commission আছে কিনা; shop `paymentPercentage`-এর অর্থ
4. Books + Onindo এক করা যাবে কিনা; simple course বাদ যাবে কিনা
5. Prescription vault-এ patient consent-এর নিয়ম; hospital seed doctor data আসল কিনা; demo hospital account বন্ধ হবে কিনা
6. Freelance-এ accept-এর পর complete/payment flow কী হবে
7. Local machine-এ Docker/PostgreSQL/Redis চালানোর ব্যবস্থা (FlyConnect আলাদা থাকবে না — সিদ্ধান্ত হয়ে গেছে, chat/call v2-এর ভেতরে)
8. পুরনো server-এ P0 hotfix এখন হবে, নাকি cutover পর্যন্ত ঝুঁকি নেওয়া হবে

---

**পরের ধাপ:** তুমি এই report পড়ে Phase 0-এর সিদ্ধান্তগুলো দিলে, তারপর Phase 1 (foundation) শুরু হবে। তার আগে কোনো implementation code লেখা হবে না।
