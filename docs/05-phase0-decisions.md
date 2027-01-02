# Phase 0 সিদ্ধান্তসমূহ

তারিখ: 31 Dec 2026 · Toufikul-এর সঙ্গে একে একে ঠিক করা হচ্ছে।

1. **Coin rate:** পরে ঠিক হবে। v2-তে coin value, browsing earning rate, daily cap, order coin cap — সব config-এ থাকবে, code-এ hardcoded না। বর্তমান code-এর rate (1 coin = 1 টাকা, 1.6 coin/min) launch-এর আগে অবশ্যই review করতে হবে।
2. **পুরনো server P0 hotfix:** হবে না। Toufikul জেনেশুনে cutover পর্যন্ত ঝুঁকি নিচ্ছেন (31 Dec 2026)। Existing server untouched থাকবে; সব fix v2-তে।
3. **Books বনাম Onindo:** আলাদাই থাকবে। Business rule (Toufikul, 31 Dec): **My Library-র বই return দিতে হয়** (lending, due date/reminder প্রযোজ্য), **Onindo-র বই return দিতে হয় না**। v2-তে দুটো আলাদা flow/module; ভেতরে search/location-এর মতো common অংশ share করা যাবে, কিন্তু return-এর নিয়ম মেশানো যাবে না।
4. **Course system:** দুটোই থাকবে — community course (chapter/lesson/exam/progress) এবং simple course। v2-তে simple course-এর unauthenticated CRUD ঠিক হয়ে auth+role সহ আসবে।
5. **Marketplace টাকার নিয়ম:** Phase 7 শুরুর আগে ঠিক হবে — delivery charge rule, seller commission, cash wallet-এর উৎস, shop `paymentPercentage`-এর অর্থ। ততদিন config-এ জায়গা রাখা হবে।
6. **Hospital/vault:** এখনকার access model-ই থাকবে (patient consent-এর নতুন নিয়ম এখন না)। Phase 12-তে আবার review হবে। Demo account ও seed doctor data-র বিষয়টাও Phase 12-র আগে যাচাই হবে।
7. **Freelance payment:** Escrow হবে — client-এর টাকা wallet-এ hold থাকবে, কাজ শেষে approve হলে freelancer-কে release; dispute/refund-এর নিয়ম Phase 11-র আগে বিস্তারিত ঠিক হবে। Wallet ledger-এ escrow hold/release আলাদা entry type থাকবে।
8. **Local setup:** Toufikul-এর Mac-এ Docker আছে — PostgreSQL + Redis Docker Compose দিয়ে চলবে। Production Mongo data-র read-only access/dump Phase 13-তে ঠিক হবে; credential chat-এ নয়।

## Phase 7-এর আগে সিদ্ধান্ত (31 Dec 2026)
- Delivery charge: সারা দেশে একটাই 80 টাকা (config DELIVERY_CHARGE_POISA=8000)।
- Seller commission: নেই (0%, config-এ রাখা)।
- Cash wallet source: seller-এর বিক্রির টাকা wallet-এ জমবে + EPS top-up (Phase 8)।
- Shop `paymentPercentage`: বাদ (মনে নেই, দরকার নেই)।
- Coin discount: order-এ সর্বোচ্চ 30%, 100-এর multiple (আগের নিয়ম)।

## Phase 11 escrow সিদ্ধান্ত (31 Dec 2026)
Freelance escrow: proposal accept-এ client-এর cash wallet থেকে agreed price hold; freelancer submit-এর পর client approve করলে release; **7 দিনে client সাড়া না দিলে auto-release**; dispute হলে admin সিদ্ধান্ত (release বা refund)।

## সিদ্ধান্ত (2 Jan 2027)
- Coin order-এ delivery charge EPS advance বাধ্যতামূলক (পুরনো নিয়ম) — advance না দিলে order process শুরু হবে না।
- EPS flow: payment সফল হলেই order তৈরি (পুরনোটা) — POST /payments/order-checkout।
- Coin-এর দাম: 20 coin = 1 টাকা (COIN_VALUE_POISA=5)। Browsing ঘণ্টায় ~4.8 টাকা, দিনে সর্বোচ্চ ~25 টাকা।
