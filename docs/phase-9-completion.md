# Phase 9 — Books + Upload (31 Dec 2026)

## যা বানানো হলো
- একটাই books system, `type` LIBRARY/ONINDO — **Library বই return দিতে হয় (due date), Onindo বইয়ে return নেই** (তোমার সিদ্ধান্ত, code-এ enforce করা)।
- Add/list/search/nearby (login লাগে, location public নয়)/my books/delete (ধার দেওয়া বই মোছা যায় না)।
- Request → owner accept (এক transaction-এ বাকি request reject, বই LENT, transfer record) → return request → owner accept return। Journey history।
- PDF books: public list, admin CRUD।
- Upload: auth ছাড়া নয়; S3 presigned PUT (SigV4, 15 minute), folder/content-type/size allowlist, key server বানায় (`folder/userId/uuid.ext`), content-length signed। Credential env-only, না থাকলে 503। পুরনো unauthenticated s3-direct/presigned বন্ধ।

## যাচাই
Typecheck পরিষ্কার, test 32/32। Live: Library accept-এ dueAt, return flow সম্পূর্ণ, Onindo dueAt null + return চাইলে 400, nearby 200, upload not-configured 503।

## Mac-এ চালাও
```bash
cd ~/project/flybook-backend-v2
npm run db:migrate -- books_upload
npm run typecheck
npm test
npm run dev
```
Upload চালু করতে `.env`-এ: AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_REGION, AWS_S3_BUCKET_NAME (পুরনো key rotate করে)।
