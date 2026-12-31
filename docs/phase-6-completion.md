# Phase 6 — Wallet (31 Dec 2026)

## মূল নীতি
Balance কখনো সরাসরি বসানো যায় না (পুরনো `/wallet/update` P0 বন্ধ)। প্রতিটি পরিবর্তন ledger entry সহ, transaction-এ, conditional update দিয়ে — race-এও negative হয় না। Coin পূর্ণ সংখ্যা, cash poisa-তে (float নয়)।

## যা বানানো হলো
- `wallets`, `ledger_entries`, `withdraw_requests` table।
- Browsing reward: client minutes পাঠায় না; server শেষ claim থেকে আসল সময় মাপে, rate ও দৈনিক cap config থেকে। প্রথম claim baseline।
- Transfer: username দিয়ে, coin/cash, idempotency key (double submit আটকায়), দুই দিকের ledger এক transaction-এ, notification + socket।
- Withdraw: request-এই টাকা hold, admin approve→paid / reject→**টাকা ফেরত** (পুরনো reject-এ টাকা উধাও bug বন্ধ), transition যাচাই, audit log।
- Admin adjust: balance বসানো নয় — কারণসহ ledger + audit, `wallet.manage` permission লাগে।
- Escrow hold/release/refund service function (Phase 11 freelance-এর ভিত্তি)।
- Economics config (.env): COIN_VALUE_POISA, BROWSING_COINS_PER_MINUTE_X100, BROWSING_DAILY_COIN_CAP, ORDER_COIN_CAP_PERCENT, MIN_WITHDRAW_POISA। **Launch-এর আগে এই সংখ্যাগুলো review বাধ্যতামূলক** (Phase 0 সিদ্ধান্ত)।

## যাচাই
Typecheck পরিষ্কার, test 23/23। Live: wallet, browsing claim, transfer 100 coin, একই idempotency key আবার 409, balance-এর বেশি 400, withdraw hold (500→300 BDT + 200 held), admin endpoint সাধারণ user-এ 403।

## Mac-এ চালাও
```bash
cd ~/project/flybook-backend-v2
npm run db:migrate -- wallet_ledger
npm run typecheck
npm test
npm run dev
```
