# Phase 2 — Identity: Completion Report

তারিখ: 31 Dec 2026 · Status: **তৈরি, Toufikul-এর Mac-এ যাচাই বাকি**

## যা তৈরি হলো
- Table: `users`, `refresh_tokens`, `otp_codes`, `devices` (role/status enum সহ, legacy_mongo_id জায়গা রাখা)
- Register → email OTP verify (বাধ্যতামূলক) → login; OTP hashed, 10 মিনিট মেয়াদ, 5 attempt limit
- Access token JWT 15 মিনিট; refresh token opaque, DB-তে hash, rotation + reuse detection (চুরি হলে পুরো family বন্ধ)
- Password reset OTP দিয়ে (পুরনো token-verify-ছাড়া hole বন্ধ); reset-এ সব session বন্ধ
- Email আছে কিনা ফাঁস হয় না (forgot/resend generic response, login timing dummy hash)
- Auth/OTP rate limit Redis-backed (15 মিনিটে 20 / 10 বার)
- `GET /auth/me`, `PATCH /users/me` (email/phone/role বদলানো যায় না), public profile-এ email/phone নেই
- Device register (FCM + VoIP token) — chat/call push-এর ভিত্তি
- Audit log: login, password reset
- Postman-এ Phase 2 folder (12 request)

## OTP delivery
Development-এ OTP server console-এ ছাপা হয় (`OTP_DELIVERY=console`), production-এ env validation-এই নিষেধ।
আসল email/SMS sender notification phase-এ queue দিয়ে আসবে।

## Test
- Auth flow test 4/4 পাস (register→verify→login→refresh rotation→reuse detection, ভুল password/OTP, duplicate, reset-এ session বন্ধ) — in-memory fake Prisma দিয়ে
- Env + health test আগের মতো; আমার machine-এ Prisma client generate না হওয়ায় health suite এখানে import-এ আটকায়, Mac-এ চলার কথা

## তোমার Mac-এ যাচাই
```bash
cd ~/project/flybook-backend-v2
echo "JWT_ACCESS_SECRET=$(openssl rand -hex 32)" >> .env
echo "OTP_DELIVERY=console" >> .env
npm install
npx prisma migrate dev --name identity
npm run typecheck
npm test
npm run dev
```
তারপর Postman-এ: Register → server console-এ OTP দেখো → Verify email → Login → Me।
প্রত্যাশিত: migration সফল, typecheck পরিষ্কার, test সব পাস, login-এ accessToken+refreshToken।

## জানা সীমাবদ্ধতা
- আসল email/SMS OTP sender নেই (notification phase)
- Phone OTP verify endpoint এখনো নেই (schema-তে জায়গা আছে)
- Admin user management পরে (admin phase)
- npm audit 4 high (31 Dec যাচাই): `effect` (ReDoS) ও `mysql2` (SQL injection) — দুটোই Prisma CLI-র transitive dev dependency, production runtime-এ যায় না; আমরা PostgreSQL ব্যবহার করি, MySQL নয়। Fix শুধু Prisma 8 (breaking) দিয়ে, তাই এখন গ্রহণ করা হলো; Prisma 8 upgrade আলাদা phase-এ যাচাই করে হবে। `npm audit fix --force` চালানো যাবে না।
