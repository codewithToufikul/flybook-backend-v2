# Phase 11 — Jobs + Freelance Escrow (31 Dec 2026)

## সিদ্ধান্ত (তোমার)
Submit-এর 7 দিনে client সাড়া না দিলে auto-release; dispute-এ admin সিদ্ধান্ত।

## যা বানানো হলো
- Employer apply → admin approve/reject (reject হলে আবার apply করা যায়); approved ছাড়া job নয়।
- Jobs: public list (deadline পেরোনো বাদ), salary range যাচাই, apply (deadline/duplicate check), application status shortlist/reject/hire (আগে ছিলই না)।
- Freelance: project, proposal, **accept মানেই escrow hold** (client-এর cash wallet থেকে; টাকা না থাকলে accept নয়), submit, client approve → release, dispute → admin release/refund, 7 দিনে auto-release (project দেখলেই check + admin endpoint; নিয়মিত cron Phase 14-এ)।
- Client/freelancer-এর email public response-এ নেই।

## যাচাই
Typecheck পরিষ্কার, test 34/34। Live: project→proposal→accept (client 1000→500 cash + 500 held)→submit→approve→freelancer wallet 500।

## Mac-এ চালাও
```bash
cd ~/project/flybook-backend-v2
npm run db:migrate -- jobs_freelance
npm run typecheck
npm test
npm run dev
```
