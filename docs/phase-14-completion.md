# Phase 14 — Hardening (31 Dec 2026) — সব phase শেষ

## যা করলাম
- নিয়মিত কাজ BullMQ repeatable job-এ: বই return reminder (প্রতিদিন সকাল ৯টা Dhaka, Library only), ওষুধের alarm (প্রতি মিনিট, Dhaka সময়), escrow auto-release (প্রতি ঘণ্টা)। Restart-এ schedule হারায় না, একাধিক instance-এ একবারই চলে।
- Security শেষ-যাচাই: code-এ hardcoded secret নেই, console.log নেই, ~275 route definition।
- পুরো live flow আবার চালানো: health/register/OTP/login/post/feed/community/channel সব 200/201।

## Launch-এর আগে বাকি (তোমার সিদ্ধান্ত/কাজ)
1. Coin অর্থনীতি review: 1 coin = 1 টাকা, browsing 1.6/min, daily cap 500 — config-এ আছে, launch-এর আগে ঠিক করো।
2. সব পুরনো secret rotate; .env-এ আসল credential (Agora, OneSignal, SMTP, EPS, AWS)।
3. EPS sandbox + S3 আসল test।
4. App-এ OneSignal SDK + Agora/CallKeep wiring, নতুন API-তে switch।
5. Migration বাকি mapper + cutover (আলাদা অনুমতি)।
6. Production deploy: Postgres/Redis, একাধিক instance হলে Socket.IO Redis adapter।
