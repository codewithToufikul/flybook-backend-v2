# Phase 12 — Hospital + Social Response + Organization (31 Dec 2026)

## যা বানানো হলো
- Organization apply/approve, section, event — ownership check সহ (আগে যে কেউ অন্যের org বদলাতে পারত)।
- Professional (doctor/lawyer) apply/approve, appointment (slot unique, সর্বোচ্চ 3 active, daily limit — transaction-এর বদলে DB unique constraint), complaint (login লাগে, admin দেখে)।
- Prescription vault ও medicine alarm শুধু নিজের।
- Hospital: আলাদা JWT/demo account/seed doctor নেই — সাধারণ user account-এর সঙ্গে hospital profile, admin approve করে; doctor list; public list-এ শুধু approved।
- Hospital desk chat: patient নিজে + admin/`hospital.manage` permission — অন্যের chat 404 (আগে IDOR ছিল, socket-এ admin সাজা যেত)।
- Ticket: শুধু admin বানায়, discount server হিসাব করে, ticket শুধু patient/admin/hospital দেখে (আগে public PDF ছিল)।

## যাচাই
Typecheck পরিষ্কার, test 34/34। Live: desk conversation, অন্য user-এর access 404, নিজের 200, সাধারণ user ticket বানাতে গেলে 403, prescription আলাদা।

## Mac-এ চালাও
```bash
cd ~/project/flybook-backend-v2
npm run db:migrate -- hospital_social
npm run typecheck
npm test
npm run dev
```
