# Phase 3 — Social Core: Completion Report

তারিখ: 31 Dec 2026 · Status: **তৈরি, Toufikul-এর Mac-এ যাচাই বাকি**
(Phase 2: migration/typecheck/test 9/9 Mac-এ পাস; Postman flow পরে যাচাই হবে)

## যা তৈরি হলো
- Table: `friendships`, `blocks`, `posts`, `post_reactions`, `post_comments`, `reports`; user-এ `referred_by_id`
- Friend: request পাঠানো/accept/reject/cancel, friend list, unfriend — নিজেকে request ও blocked-কে request বন্ধ
- Block: transaction-এ block + friendship ছিন্ন; block দুই দিকেই feed/people/post-এ প্রয়োগ হয়
- People/search: cursor pagination, শুধু public field (email/phone/location কখনো নয়), isFriend flag
- Post (opinion/admin/thesis/AI kind; admin kind শুধু admin): privacy PUBLIC/FRIENDS/ONLY_ME, media list, soft delete
- Feed: public + নিজের + friend-দের friends-post, blocked author বাদ, cursor pagination, reaction/comment/share count + myReaction একসাথে (N+1 ছাড়া)
- Reaction: LIKE/LOVE/HAHA/WOW/SAD/ANGRY, এক user এক post-এ একটাই (unique), একই reaction আবার দিলে toggle off
- Comment: আলাদা table/id, delete অধিকার author/post-author/admin
- Share: শুধু public post, মূল post-এর দিকে link
- Report: user/post/comment report, status সহ
- Referral: register-এ referrerUsername, নিজের referred list
- Postman-এ Phase 3 folder (13 request)

## পুরনো hole যা বন্ধ হলো
Private post id জানলেই দেখা, duplicate like counter বাড়ানো, unlike-এ negative, comment edit/delete অসম্ভব, peoples-এ email/phone/wallet ফাঁস, নিজেকে friend request, block chat/feed-এ প্রয়োগ না হওয়া (feed/people/post-এ এখন হয়; chat Phase 5-এ)।

## Test
- Privacy logic test 5/5 পাস (public/friends/only-me/blocked/admin/deleted)
- আগের auth/env test সহ মোট 11 পাস এই machine-এ (health suite এখানে Prisma client generate না হওয়ায় import-এ আটকায়, Mac-এ চলে)

## তোমার Mac-এ যাচাই
```bash
cd ~/project/flybook-backend-v2
npx prisma migrate dev --name social
npx prisma generate
npm run typecheck
npm test
npm run dev
```
Postman: Login → Create post → Feed → React → Comment → People।
প্রত্যাশিত: migration সফল, typecheck পরিষ্কার, test 14/14, feed-এ নিজের post reaction count সহ।

## জানা সীমাবদ্ধতা
- Notification/push এখনো নেই (Phase 5-এ chat/notification-এর সঙ্গে)
- Media upload নেই — post-এ media URL দেওয়া যায়, upload Phase 9-এ
- Story নেই (পুরনোতেও server-এ ছিল না); দরকার হলে পরে যোগ হবে
