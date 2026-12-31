# A-to-Z Gap Analysis — পুরনো server বনাম v2 (31 Dec 2026)

তিন ভাগে পুরো audit (392 route) নতুন code-এর সঙ্গে grep/read করে মেলানো। সারসংক্ষেপ:

## Critical miss (feature চলবে না)
1. Social notification trigger নেই (friend request/accept, post like/comment-এ notify হয় না)
2. Phone login + SMS OTP নেই
3. Profile field কম (cover, work, studies, city, DOB, location, badge) + email/phone/password বদলানোর পথ নেই
4. Global search নেই; channel realtime নেই; community course-post link নেই
5. Proposal reject endpoint নেই
6. Coin+COD নিয়ম বদলেছে (confirm হয়নি); EPS order flow উল্টো (আগে order, পরে payment)
7. Admin pending list নেই (org/professional/hospital approve করার তালিকাই দেখা যায় না)
8. Hospital vault sharing পুরোটা নেই; ticket PDF/QR নেই; hospital realtime নেই
9. Written/audio exam উত্তর জমা দেওয়ার জায়গা নেই

## Medium miss (~45টা)
Product special list (top-rated/high-discount), admin product list, suspended seller product দেখা যায়, seller earning report, banner নিজের list/edit, shop approval flow + field, employer নিজের job list, job filter, hourly freelance, admin referral/transfer history, upload delete, nearby users, check-username, account delete, অন্যের friend list, user post list, reaction list, community delete/invite, chat group member/mute, call history chat-এ, home category, book return-reject/transfer-confirm/defaulters/my-requests/edit, enroll-user, student list/dashboard/result sheet, chapter/lesson edit, org/event edit/transfer, professional dashboard, appointment chat+notify, complaint status, desk close/suggest-doctor, portal stats/ticket verify, doctor/hospital edit, admin community list/delete, translate API, AI assistant।

## Minor (~25টা)
Category single, review list, seller public check, ledger pagination, withdraw method (Rocket/Upay), PDF field, application count, presence list, course search, ping ইত্যাদি।

## ইচ্ছা করে বাদ (security hole, ফিরবে না)
Balance বসানো, unlimited coin mint, unauthenticated সবকিছু, IDOR, fake payment confirm, PII leak, demo credential/seed data, public ticket PDF, diagnostics।
