# Phase 7 — Marketplace (31 Dec 2026)

## সিদ্ধান্ত (তোমার)
Delivery charge সারা দেশে 80 টাকা, seller commission নেই, cash wallet-এ seller-এর বিক্রির টাকা + EPS top-up (Phase 8), shop paymentPercentage বাদ, coin discount সর্বোচ্চ 30% (100-এর multiple)। সব config-এ।

## যা বানানো হলো
- একটাই category system (আগে দুটো ছিল), admin CRUD।
- Seller request → admin approve/reject/suspend; approved ছাড়া product নয়; seller-এর bank/mobile তথ্য public নয়।
- Product CRUD ownership সহ, featured শুধু admin, review/rating aggregate, search parameterised (regex injection নেই), stock-শেষ product list-এ নেই।
- Cart/address শুধু নিজের (IDOR বন্ধ)।
- Order: দাম/stock/delivery সব server-side হিসাব, client-এর দাম বিশ্বাস নয়; stock conditional decrement; coin cap + multiple যাচাই; cash wallet থেকে আংশিক/পুরো payment; এক transaction-এ order+stock+coin+cash+cart।
- Status transition যাচাই (delivered থেকে pending অসম্ভব); seller item status; delivered হলে seller-এর cash wallet-এ earning (commission config অনুযায়ী); cancel-এ coin+cash refund + stock ফেরত, buyer-এর নিজের account-এই।
- Banner request/approve, shop directory + shop product/post।

## যাচাই
Typecheck পরিষ্কার, test 26/26। Live: unapproved seller product 403, approved 201, order 1000+80−200coin=880 due, delivered-এ seller wallet 1000 BDT, buyer coin 500→300, cancel-এ refund, stock-এর বেশি order 400।

## Mac-এ চালাও
```bash
cd ~/project/flybook-backend-v2
npm run db:migrate -- marketplace
npm run typecheck
npm test
npm run dev
```
