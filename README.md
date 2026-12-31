# flybook-backend-v2

FlyBook-এর নতুন backend — Node.js + Express 5 + TypeScript (strict) + PostgreSQL + Prisma 7 + Redis + BullMQ + Socket.IO + Zod।
Chat + audio/video call এই backend-এর ভেতরেই থাকবে; FlyConnect আলাদা server থাকবে না।

**Status: Phase 1–14 সব বানানো শেষ (31 Dec 2026)। Launch-এর আগে বাকি কাজ: docs/phase-14-completion.md।**

## তোমার Mac-এ চালানো (প্রথমবার)

```bash
cd flybook-backend-v2
cp .env.example .env
docker compose up -d          # PostgreSQL (5433) + Redis (6380)
npm install
npx prisma migrate dev --name init
npx prisma generate
npm run dev                   # http://localhost:4000
```

যাচাই:
```bash
curl http://localhost:4000/
curl http://localhost:4000/api/v2/health
npm test
npm run typecheck
```

Postman: `postman/` folder-এর collection + local environment import করো।

## Structure

```
src/
  config/       env validation (Zod, fail-fast), logger (secret redact সহ)
  infra/        db (Prisma), redis, queue (BullMQ), socket (Socket.IO ভিত্তি)
  shared/       errors, middleware (validate/rate-limit/error-handler), response helper
  modules/      feature module — Phase 1-এ শুধু health
  app.ts        express app (helmet, CORS whitelist, rate limit)
  server.ts     bootstrap + graceful shutdown
prisma/         schema + migrations
tests/          Vitest + Supertest
postman/        collection + environment
docs/           analysis, master report, Phase 0 সিদ্ধান্ত, feasibility
```

## Docs
- `docs/00-master-report.md` — master analysis + roadmap
- `docs/05-phase0-decisions.md` — Phase 0-এর ৮ সিদ্ধান্ত
- `docs/phase-1-completion.md` — Phase 1-এ যা হলো, test ফল, সীমাবদ্ধতা
- `docs/api-inventory.md`, `docs/audit/*`, `docs/04-calling-feasibility.md`


Phase 4 — Community/Channel/News/Admin সম্পন্ন (docs/phase-4-completion.md)।
