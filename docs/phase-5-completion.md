# Phase 5 — Chat, Call, Notification, Socket (31 Dec 2026)

## যা বানানো হলো
- **Socket.IO auth:** handshake-এ JWT বাধ্যতামূলক (পুরনো code-এ ছিল না); identity token থেকে; conversation room-এ join-এর আগে membership যাচাই; typing শুধু room member; presence connection-count সহ (এক device disconnect হলে offline নয়), lastSeen save।
- **Chat:** direct conversation (জুটি অনুযায়ী একটাই, directKey unique), group conversation, message পাঠানো/তালিকা (cursor), edit/delete শুধু sender, read receipt, unread count, block থাকলে message বন্ধ। Sender সবসময় token থেকে — অন্যের নামে পাঠানো অসম্ভব।
- **Notification:** একটাই shape; DB + socket + BullMQ push queue; নিজের notification শুধু নিজে পড়তে/mark করতে পারে (IDOR বন্ধ)।
- **Push (OneSignal):** worker queue দিয়ে REST API-তে পাঠায়, user-কে external_id দিয়ে target করে (app-এ OneSignal.login(userId))। Call-এর জন্য high priority + আলাদা Android channel। .env-এ ONESIGNAL_APP_ID/API_KEY না থাকলে push skip, server চলবে।
- **Call:** session (RINGING→ACCEPTED/REJECTED/MISSED/ENDED), 45 সেকেন্ড ring timeout, busy check, block check, Agora RTC token (.env-এ AGORA_APP_ID/CERTIFICATE থাকলে), incoming call socket + push, duration হিসাব, history। Caller/callee token থেকে — ভুয়া history অসম্ভব।
- **Email OTP:** OTP_DELIVERY=email দিলে queue দিয়ে SMTP email (SMTP_* env লাগবে)।

## যাচাই
- Typecheck পরিষ্কার, test 20/20।
- Live run (Muse-এর machine, আসল Postgres+Redis): দুই user register/login, token ছাড়া socket reject, token সহ connect, direct conversation, message, unread, read, notification, call start→accept→end (duration 1s), socket event message:new/notification:new/call:incoming পৌঁছেছে। Agora token null (credential নেই বলে — প্রত্যাশিত)।

## Mac-এ চালাও
```bash
cd ~/project/flybook-backend-v2
npm install
npm run db:migrate -- chat_call_notification
npm run typecheck
npm test
npm run dev
```
Postman collection আবার import করে Phase 5 folder চালাও (আগে People চালালে otherUserId save হবে; দ্বিতীয় user লাগবে)।

## বাকি/সীমাবদ্ধতা
- আসল call-এর জন্য app-এ Agora + CallKeep/VoIP push wiring লাগবে (আগের feasibility doc অনুযায়ী) আর .env-এ Agora credential।
- OneSignal-এর জন্য dashboard থেকে App ID + REST API key .env-এ বসাতে হবে; app-এ OneSignal SDK + login(userId)। iOS VoIP push-এর জন্য APNs key rotate করে নতুন বসাতে হবে।
- Message encryption নেই (plaintext DB) — FlyConnect-এর E2E দাবি বাদ দেওয়ার সিদ্ধান্ত অনুযায়ী সৎ অবস্থান।
- একাধিক server instance হলে Socket.IO Redis adapter লাগবে (deploy phase-এ)।
