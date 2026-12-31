# Phase 13 — Migration + Compat (31 Dec 2026)

## Migration script (`scripts/migrate/migrate.ts`)
- চালানো: `MONGO_URI=... npm run migrate:legacy` → **dry-run** (শুধু report)। আসল লেখা: `npm run migrate:legacy -- --apply`।
- MONGO_URI শুধু environment-এ, কখনো chat/code-এ নয়। Read-only user ব্যবহার করো।
- Idempotent (`legacy_mongo_id` upsert) — আবার চালালে duplicate নয়।
- User-এর bcrypt password hash যেমন আছে তেমন যায় — পুরনো password-ই চলবে।
- Wallet opening balance ledger entry দিয়ে আসে, সরাসরি balance নয়।
- এখন mapper আছে: users (+wallet), opinion posts, library books, onindo books, jobs।
- বাকি (orders, courses, chat, communities, hospital, marketplace...) cutover-এর আগে একই pattern-এ যোগ করে প্রতিটার dry-run report মিলিয়ে নিতে হবে। **এখনই production data-তে চালানো যাবে না** — আগে dump/backup + তোমার আলাদা অনুমতি।

## Compat layer
বিপজ্জনক পুরনো endpoint v2-তে 410 Gone: wallet set-balance/add-coins, s3-direct upload, EPS complete-from-client, diagnostics।
বাকি পুরনো route নতুন `/api/v2` route-এ map হবে app update-এর সময় — পুরনো app চলতে থাকলে cutover-এর দিন পুরনো server বন্ধ করে নতুন app বাধ্যতামূলক update দেওয়াই নিরাপদ পথ (dual-write নয়)।

## Cutover checklist (আলাদা অনুমতি লাগবে)
1. সব secret rotate (পুরনো server-এর hardcoded fallback, EPS, AWS, APNs, JWT)।
2. MongoDB dump/backup, dry-run report মেলানো, তারপর `--apply`।
3. Maintenance window-এ final sync, reconciliation (user সংখ্যা, wallet মোট)।
4. App-এ নতুন API + OneSignal/Agora wiring, store update।
5. পুরনো server বন্ধ, `connect` subdomain বন্ধ (FlyConnect sunset)।
