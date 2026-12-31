# Phase 10 — Learning (31 Dec 2026)

## যা বানানো হলো
- দুটো course system-ই আছে: COMMUNITY (community admin/editor বানায়) আর SIMPLE (owner নিজে পরিচালনা করে, auth বাধ্যতামূলক — আগে পুরো CRUD unauthenticated ছিল)।
- Chapter/lesson, enrollment, lesson progress (enroll ছাড়া complete নয় — আগে check ছিল না)।
- Exam: quiz auto-grade (marks অনুযায়ী), written manual grade; student-কে question পাঠালে সঠিক উত্তর বাদ; enroll ছাড়া exam/attempt নয়; attempt list শুধু course manager।
- Certificate: সব lesson complete + সব exam-এর শেষ attempt passed হলেই।
- Notes (শুধু নিজের), Thesis (public list, admin CRUD)।

## যাচাই
Typecheck পরিষ্কার, test 34/34। Live: course→chapter→lesson→exam, enroll ছাড়া exam 403, correctIndex leak নেই, attempt 100/passed, certificate 201, notes/thesis ঠিক।

## Mac-এ চালাও
```bash
cd ~/project/flybook-backend-v2
npm run db:migrate -- learning
npm run typecheck
npm test
npm run dev
```
