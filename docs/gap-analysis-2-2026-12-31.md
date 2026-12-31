# A-to-Z Re-verification (Phase 15-19-এর পর, 31 Dec 2026)
তিন ভাগে পুরনো audit vs নতুন code যাচাই।
- Auth/Social/Realtime: ~13 group DONE, ~6 PARTIAL, 14 item missing
- Marketplace/Wallet/Jobs: ~78 DONE, ~24 PARTIAL, ~18 missing, ~20 removed
- Learning/Hospital/Admin: ~82 DONE, ~24 PARTIAL, ~31 missing, ~26 removed

## Critical / broken
1. Route shadowing: /users/nearby, /products/top-rated, /products/high-discounts, /categories/popular, /shops/posts/feed — :id route আগে থাকায় 404 (আমার ভুল, সহজ fix)
2. Job filter (type/location/experience) service-এ আছে, route-এ wire হয়নি; search-এ deadline OR overwrite bug
3. Community post → course link নেই
4. Email বদলানোর endpoint নেই; referral notification যায় না
5. Translate API নেই; AI assistant নেই
6. Doctor prescription view (appointment সহ) নেই; ticket PDF নেই; result/answer sheet নেই
7. Event transfer flow নেই; admin communities management নেই
8. EPS-paid order cancel-এ EPS টাকা refund হয় না; seller delivery-তেই টাকা পায় (COD collection-এর আগে)
9. Suspended seller-এর product এখনো দেখা যায়; pending shop detail ID জানলে দেখা যায়
10. সিদ্ধান্ত বাকি: coin+COD, EPS order flow, coin economics

## Medium/minor
Admin নতুন admin তৈরি, home category/feed filter, channel broadcastToFeed, socket-send message, mentionedPost, news bulk seed, report email, book transfer two-step, Onindo owner note, exam proctoring/time-limit enforce, org detail, professional self-edit, upload delete, project filter, admin order correction, shop/banner বাড়তি field, withdraw Rocket/Upay, cron dedupe, certificate verify, course search ইত্যাদি।
