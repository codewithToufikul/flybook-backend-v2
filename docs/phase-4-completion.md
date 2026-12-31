# Phase 4 — Community, Channel, News, Admin content (31 Dec 2026)

## যা বানানো হলো
- **Community:** create/list/get/update, follow/unfollow, members, role (MAIN_ADMIN/ADMIN/EDITOR/MEMBER — শুধু main admin বদলাতে পারে), post (শুধু team), members-only post + access code (hash করে রাখা, response-এ কখনো যায় না), pin, like toggle। Private community non-member-এর কাছে 404।
- **Channel:** পুরনো unauthenticated ব্যবস্থার পূর্ণ rebuild — সব endpoint-এ auth, identity token থেকে (body-র userId নয়), সাধারণ user-এর channel PENDING থাকে, platform admin approve করে, official channel-এ শুধু owner/admin post, message edit শুধু sender, delete sender/owner/admin।
- **News:** portal + article; public শুধু active portal ও published article; admin অংশে `news.manage` permission বাধ্যতামূলক (আগে যেকোনো logged-in user পারত)।
- **Admin:** sub-admin permission তালিকা (`news.manage`, `channels.manage`, `communities.moderate`, `reports.review`, `users.moderate`) — এবার সত্যিই enforce হয়; access-users শুধু SUPER_ADMIN, নিজের access বদলানো যায় না, প্রতিটা পরিবর্তন audit log-এ। Report review queue।

## যাচাই (Muse-এর machine-এ, Mac-এ পাঠানোর আগে)
- Prisma schema valid, client generate ✅
- Typecheck পরিষ্কার ✅
- Test 18/18 ✅ (community permission logic 4টা নতুন)

## Mac-এ চালাও
```bash
cd ~/project/flybook-backend-v2
npm run db:migrate -- --name community_channel_news_admin
npm run typecheck
npm test
npm run dev
```
তারপর Postman collection আবার import করে Phase 4 folder পরপর চালাও। Admin endpoint গুলো সাধারণ user-এ 403 দেবে — সেটাই ঠিক আচরণ; admin test করতে DB-তে নিজের user-এর role SUPER_ADMIN করতে হবে।

## বাকি/সীমাবদ্ধতা
- Community course post Phase 10 (Learning)-এ; channel message-এর realtime socket Phase 5-এ।
- Community invite (private-এ যোগ দেওয়ার পথ) এখনো নেই — main admin role দিলে member হতে হয়, invite flow পরে।
