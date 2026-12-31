# Audit 03 — Learning, Hospital, Admin, Cron ও Integration

> Scope: Books/Onindo/PDF/Audio, Courses/Exams/Notes/Thesis, Events/Organizations/Social Response, Hospital module পুরোটা, Admin-এর বাকি অংশ, Cron job, সব external integration।
> Source: `fly-book-server` commit `4406827` (read-only audit; কোনো code change করা হয়নি)। Line number ওই commit অনুযায়ী।
> Auth কলামে "manual JWT" মানে middleware নেই, handler-এর ভেতরে `jwt.verify` করে user খোঁজা হয়। "নেই" মানে code-এ কোনো token/role check পাওয়া যায়নি।
> Secret-এর value কোথাও লেখা হয়নি — শুধু env var-এর নাম।

## সারসংক্ষেপ

এই scope-এ মোট **18টা feature group** পাওয়া গেছে, প্রায় **130টা endpoint** (hospital-এর 31টা সহ)। সবচেয়ে বড় pattern: একই feature-এর দুইটা করে implementation (community course vs simple `/api/courses`; normal book vs Onindo book প্রায় পুরো duplicate), auth তিন রকমভাবে করা (middleware / manual JWT / একদম নেই), আর sensitive medical data (prescription, hospital chat, ticket PDF) public বা IDOR-যোগ্য অবস্থায় আছে।

---

## 1. Books (physical book lending / Near Books)

**Business purpose:** user নিজের বই list করে, কাছের user request করে, owner accept করে, হস্তান্তর (transfer) confirm হয়, তারপর return flow — একটা peer-to-peer বই ধার দেওয়ার system।

| Endpoint | Auth | মূল field / note |
|---|---|---|
| `POST /books/add` (index.js:8147) | manual JWT | `bookAllData{userId,bookName,writer,details,imageUrl,currentDate,currentTime,returnTime,location}`; owner নাম token user থেকে |
| `GET /all-books` (8184) | manual JWT | পুরো collection, pagination নেই |
| `DELETE /books/delete/:bookId` (8203) | manual JWT + original owner check | transferred বই current holder মুছতে পারে না — ভালো rule |
| `POST /books/request` (8277) | manual JWT | `bookId, requestFaceUrl` (face photo দিয়ে request — অনুমান: identity যাচাই) |
| `POST /books/request/cancel` (8350) | manual JWT | `bookId` |
| `POST /books/request/accept` (8418) | manual JWT | `bookId, requestBy` |
| `POST /books/request/trans` (8534) | manual JWT | `bookId, requestBy, requestName, date, time`; socket `newNotification` |
| `POST /books/request/confirm` (8637) | manual JWT | `bookId, conditionPhotos, location`; `bookTransCollections`-এ transfer record |
| `GET /books/trans` (8797) | manual JWT | transfer history |
| `POST /books/return` (8814), `/books/return/request` (8950), `/books/return/accept` (8984), `/books/return/reject` (9047) | manual JWT | return flow-এর ধাপগুলো |
| `GET /books/journey/:bookId` (9081) | manual JWT | বইটা কার কার হাতে ঘুরেছে তার history |
| `GET /books/defaulters` (9214) | **নেই** | দেরি করে ফেরত দেওয়া user-দের তালিকা — public |
| `GET /books/nearby?longitude&latitude&maxDistance=4000` (12806) | **নেই** | `$geoNear` দিয়ে normal + Onindo দুটোই, distance অনুযায়ী sort |
| `POST /books/test-reminders` (1697) | **নেই** | cron reminder manually trigger — public endpoint |

**Collection:** `bookCollections`, `bookTransCollections`, `usersCollections`, `notifyCollections`।
**Socket:** `newNotification` (transfer/confirm-এ)।
**External:** FCM push (reminder cron থেকে), Cloudinary (ছবি — অনুমান, URL client পাঠায়)।

**Bug / security:**
- `bookAllData.userId` client পাঠায়, token user-এর সঙ্গে মিলিয়ে দেখা হয় না (8147) — অন্যের নামে বই যোগ করা যায় (uploaderId অবশ্য token থেকে)।
- `/books/defaulters` আর `/books/nearby` public — user-এর location-সহ বইয়ের data login ছাড়াই পাওয়া যায়।
- `/books/test-reminders` public — যে কেউ বারবার call করে সবাইকে push পাঠাতে পারে (spam/DoS)।
- Request/accept/transfer-এ race condition ঠেকানোর transaction/lock নেই — একই বই দুজনকে accept করা সম্ভব (code পড়ে অনুমান, state check আছে কিনা সব ধাপে যাচাই করা যায়নি)।

## 2. Onindo Books (library-style বই)

**Business purpose:** Books-এরই প্রায় হুবহু copy, আলাদা collection-এ — অনুমান: "অনিন্দ্য লাইব্রেরি" নামে আলাদা উদ্যোগের বই।

| Endpoint | Auth | Note |
|---|---|---|
| `POST /books/onindo/add` (9320) | manual JWT | `bookAllData` |
| `GET /all-onindo-books` (9355) | manual JWT | pagination নেই |
| `DELETE /onindo/delete/:bookId` (9374) | manual JWT | |
| `POST /onindo/books/request` (9450), `/cancel` (9520), `/trans` (9585) | manual JWT | Books flow-এর copy |
| `POST /onindo/books/request/owner-details` (8486, 8899, 9668) | `verifyToken` | `bookId, ownerNote, ownerLiveLocation` — **একই route 3 বার define করা**, শুধু প্রথমটা চলে, বাকি 2টা dead code |
| `GET /books/onindo/user/:userId` (9716) | manual JWT | |

**Collection:** `onindoBookCollections`, `bookTransCollections` (shared)।
**Duplicate logic:** Books আর Onindo-র request/cancel/trans/return প্রায় line-by-line copy। নতুন backend-এ একটা `books` table-এ `source/type` column দিলেই দুটো মিলে যায়।
**Bug:** owner-এর live location (`ownerLiveLocation`) সংরক্ষণ হয় — privacy দিক থেকে sensitive, কে দেখতে পারে তা code-এ স্পষ্ট না।

## 3. PDF Books ও Audio Upload

| Endpoint | Auth | Note |
|---|---|---|
| `POST /upload` (5054) | **নেই** | PDF book metadata যোগ: `bookName, writerName, category, uploadMethod, description, pdfUrl, coverUrl, pageCount, fileSize` — login ছাড়াই যে কেউ বই যোগ করতে পারে |
| `GET /pdf-books` (5120) | নেই (public read, ঠিক আছে) | পুরো তালিকা |
| `PUT /pdf-books/:id` (11346) | manual JWT + `role==="admin"` | |
| `DELETE /pdf-books/:id` (11407) | manual JWT + admin | |
| `POST /upload/audio` (833) | **নেই** | multer + Cloudinary-তে audio upload (exam listening/speaking-এর জন্য), file type filter আছে |

**Collection:** `pdfCollections`। **External:** Cloudinary, `pdf-parse` (PDF page count বের করতে `getPdfPageCount`, index.js:546 — URL থেকে download করে parse; SSRF ঝুঁকি: client-এর দেওয়া যেকোনো URL server fetch করে)।
**Bug:** create-এ auth নেই কিন্তু edit/delete-এ admin — উল্টো logic। Audio upload-ও unauthenticated — storage abuse সম্ভব।

## 4. Community Courses (course → chapter → lesson → exam)

**Business purpose:** community-র ভেতরে course চালানো — enrollment, lesson progress, exam, grading, certificate। এটা learning অংশের সবচেয়ে পরিণত অংশ।

| Endpoint | Auth | Note |
|---|---|---|
| `POST /courses/:courseId/enroll` (2486) | `verifyTokenEarly` | নিজে enroll, role `student` |
| `POST /courses/:courseId/enroll-user` (2528) | middleware + community admin/editor check | admin অন্য user-কে enroll করে |
| `GET /courses/:courseId/enrolled` (2598), `/outline` (2622), `/progress` (2700) | middleware | outline = chapter+lesson+exam সাজানো |
| `GET /posts/:postId/course` (2317) | **নেই** | post থেকে course |
| `POST /courses/:courseId/lessons/:lessonId/complete` (2769) | middleware | `$addToSet` দিয়ে progress |
| `GET /courses/:courseId/attempts?graded=` (861) | middleware + owner/community admin | grading dashboard |
| `GET /courses/:courseId/student-dashboard` (943) | middleware + owner/admin | per-student stats |
| `GET /courses/:courseId/result-sheet` (3124) | middleware + owner/admin | PDF result sheet → `public/pdfs/`-এ লিখে public URL দেয় |
| `POST /courses/:courseId/certificate` (3446) | middleware | সব lesson complete + সব exam-এর last attempt passed হলেই certificate |

**Collection:** `communityCoursesCollection`, `communityChaptersCollection`, `communityLessonsCollection`, `communityEnrollmentsCollection`, `communityProgressCollection`, `communityExamsCollection`, `communityExamAttemptsCollection`, `communityCertificatesCollection`।
**Bug:** lesson complete করতে enrollment check নেই — login থাকলেই যেকোনো course-এর progress বানানো যায় (2769)। Result sheet PDF public folder-এ — URL জানলেই সবার result দেখা যায়।

## 5. Exams (quiz / written / listening-speaking)

| Endpoint | Auth | Note |
|---|---|---|
| `GET /exams/:examId` (2732) | middleware | **ভালো:** correct answer বাদ দিয়ে sanitized question পাঠায় |
| `POST /exams/:examId/attempt` (2808) | middleware | `answers[{questionIndex,answer}], audioUrl, videoUrl, proctoring, identityNumber, startedAt`; quiz auto-grade, written/audio manual grade (`graded:false`); `proctoring.blockedSubmission` client পাঠালে block |
| `GET /exams/attempts/:attemptId` (3276) | middleware | attempt detail |
| `POST /exams/attempts/:attemptId/grade` (3309) | middleware + community admin/owner | `score, feedback`; score 0–100 clamp করা |
| `GET /exams/attempts/ungraded` (3414) | middleware, **role check নেই** | platform-এর সব ungraded attempt + student নাম/number + exam question — যেকোনো logged-in user দেখতে পারে |
| `GET /exams/attempts/:attemptId/answer-sheet` (2956) | middleware, **ownership check নেই** | PDF বানিয়ে `public/pdfs/`-এ রাখে; অন্যের answer sheet-ও বানানো যায় |

**Business rule:** passing score অনুযায়ী `passed`; proctoring summary client থেকে আসে (server-side যাচাই নেই — client bypass করলেই proctoring অর্থহীন)।
**Bug/security:** ungraded list আর answer-sheet IDOR; attempt-এ enrollment/time-limit server-side check code-এ দেখা যায়নি; একই exam বারবার attempt ঠেকানোর নিয়ম স্পষ্ট না (certificate-এ last attempt ধরা হয়)।

## 6. Simple Courses (`/api/courses`) — duplicate system

| Endpoint | Auth | Note |
|---|---|---|
| `POST /api/courses` (12869) | **নেই** | `req.body` হুবহু insert — যেকোনো field |
| `GET /api/courses` (12876), `GET /api/courses/:id` (12976) | নেই | |
| `POST /api/courses/:id/videos` (12886) | **নেই** | course-এর `videos[]` array-তে push |
| `DELETE /api/courses/:id/videos/:videoIndex` (12919) | **নেই** | index ধরে splice |
| `DELETE /api/courses/:id` (12957) | **নেই** | যে কেউ course মুছতে পারে |

**Collection:** `coursesCollection` (community course থেকে আলাদা)। অনুমান: এটা পুরনো E-Learning video course, community course নতুন। নতুন backend-এ দুটোকে এক model-এ আনা বা একটা বাদ দেওয়ার সিদ্ধান্ত লাগবে।
**Bug:** পুরো CRUD unauthenticated; `findOneAndUpdate`-এর `.value` ব্যবহার (mongodb driver 4.1-এ ঠিক, নতুন driver-এ ভাঙবে)।

## 7. Notes ও Thesis

| Endpoint | Auth | Note |
|---|---|---|
| `POST /notes/add` (11447) | manual JWT | `content` — personal note |
| `GET /notes` (11495) | manual JWT | নিজের note-ই পায় (userId filter আছে) |
| `DELETE /notes/:noteId` (11530) | manual JWT | ownership check আছে কিনা পুরোপুরি যাচাই হয়নি |
| `GET /thesis` (7109) | নেই (public) | admin-এর দেওয়া thesis তালিকা |
| `POST /admin/thesis` (9971) | manual JWT + admin | `postData` হুবহু insert |

**Collection:** `noteCollections`, `adminThesisCollections`।

## 8. Organizations ও Events/Activities

**Business purpose:** সংগঠন register করে (admin approve করে), organization page-এ section থাকে, event/activity তৈরি হয়, event অন্য organization-এ transfer-এর request/approval flow আছে।

| Endpoint | Auth | Note |
|---|---|---|
| `POST /add-organizations` (11575) | middleware | `orgName, email, phone, website, address, description, profileImage...`; status `pending` |
| `GET /api/v1/organizations` (11650) | নেই | **pending** organization-এর তালিকা public (নামটা বিভ্রান্তিকর) |
| `GET /api/v1/organizations/aprooved` (11670) | নেই | accepted তালিকা (বানান ভুলসহ route — client এই বানানেই call করে, compatibility-তে রাখতে হবে) |
| `PATCH /api/v1/organizations/:id/approve` (11693) | manual JWT + admin | `orgType` সহ approve |
| `GET /api/v1/organizations/:id` (11742), `/user/:userId` (11771) | নেই | |
| `POST/PUT/DELETE /organizations/:orgId/sections[/:sectionIndex]` (11795/11914/11859) | manual JWT, **ownership check নেই** | `title, details, image, video`; যেকোনো logged-in user যেকোনো org-এর section বদলাতে/মুছতে পারে |
| `POST /api/v1/activities` (11980) | manual JWT, ownership check নেই | `title, date, place, details, image, organizationId`; activity org document-এর array-তে embedded |
| `PUT /api/v1/events/:activityId` (12055) | **নেই** | `organizationId` body থেকে |
| `GET /api/v1/activity/:id` (12102), `GET /organizations/activities` (12119), `GET /social-organization` (12372) | নেই | public read |
| `PATCH /api/v1/activities/:activityId/transfer-request` (12194) | middleware | `orgId` — transfer চাওয়া |
| `GET /api/v1/admin/pending-event-transfers` (12221), `PATCH .../approve-event-transfer/:activityId` (12259), `.../reject-...` (12287) | middleware + admin role check | ভালোভাবে করা |
| `DELETE /api/v1/activities/:activityId/:orgId` (12314), `PUT` একই path (12338) | **নেই** | যে কেউ event মুছতে/বদলাতে পারে |

**Collection:** `organizationCollections` (sections + activities embedded array)।
**Bug:** embedded array index ধরে edit/delete — concurrent edit-এ data হারানো সম্ভব; ownership check প্রায় কোথাও নেই।

## 9. Social Response (complaint / professional / appointment)

**Business purpose:** doctor/lawyer জাতীয় professional-দের directory, appointment booking, আর সাধারণ complaint জমা।

| Endpoint | Auth | Note |
|---|---|---|
| `POST /api/social-response/complaint` (16267) | **নেই** (guest complaint) | `name, phone, email, location, message, priority`; status `pending`; rate limit নেই — spam সম্ভব |
| `POST /api/social-response/apply` (16314) | middleware | professional হিসেবে আবেদন, `type` (doctor/lawyer), status `pending` |
| `GET /api/social-response/professionals?type=` (16344) | নেই | approved professional; আজকের appointment `messageLimit`-এ পৌঁছালে তালিকা থেকে লুকানো হয় |
| `POST /api/social-response/book` (16424) | middleware | `professionalId, date, time, reason`; rule: এক user-এর সর্বোচ্চ 3টা active appointment, professional-এর daily limit, একই date+time-এ slot conflict check — **ভালো business rule, কিন্তু transaction নেই বলে race-এ double booking সম্ভব** |
| `GET /api/social-response/my-professional-status` (16509), `/professional-dashboard` (16529) | middleware | dashboard-এ pending/approved/cancelled/finished stats |
| `PATCH /api/social-response/appointments/:id/status` (16577) | middleware + professional/admin check | status `approved` হলে দুজনের conversation তৈরি হয় (`conversations` collection), push যায়; কিন্তু status-এর allowed value validate করা হয় না |
| `GET /api/admin/social-response/professionals` (16658), `PATCH /api/admin/social-response/professionals/:id/status` (16682) | middleware + admin | approve/reject |
| `GET /api/social-response/my-appointments` (16709) | middleware | |
| `PATCH /api/social-response/my-professional` (17118), `/my-message-limit` (17158) | middleware | profile ও daily limit নিজে বদলানো |

**Collection:** `socialComplaints`, `socialProfessionals`, `socialAppointments`, `conversations`।
**External:** FCM push (booking/status)।
**Bug:** complaint পড়ার/admin endpoint এই scope-এ পাওয়া যায়নি — complaint জমা হয়, দেখে কে তা code-এ নেই (অনুমান: admin panel সরাসরি DB দেখে, অথবা feature অসম্পূর্ণ)।

## 10. Prescription Vault ও Medicine Alarm (Social Response-এর সঙ্গে যুক্ত)

| Endpoint | Auth | Note |
|---|---|---|
| `GET /api/prescriptions` (16855), `POST /api/prescriptions` (16869), `DELETE /api/prescriptions/:id` (16894) | middleware | `title, description, doctorHospitalName, fileUrl, fileType, date` — file URL client পাঠায় |
| `GET /api/prescriptions/incoming` (16764), `POST /api/prescriptions/incoming/:id/respond` (16784) | middleware | hospital পাঠানো report approve/reject (`action`) |
| `GET /api/prescriptions/patient/:patientId` (17066) | middleware + doctor + appointment check | **সবচেয়ে ভালো authorization-এর উদাহরণ:** professional হতে হবে, type doctor হতে হবে, ওই patient-এর সঙ্গে approved/finished appointment থাকতে হবে |
| `GET/POST /api/vault-alarms` (16914/16927), `PATCH /:id/toggle` (16968), `DELETE /:id` (16987) | middleware | `title, medicineName, message, imageUrl, slots[{time,label}]` — ওষুধ খাওয়ার reminder |

**Collection:** `prescriptions`, `vaultAlarms`, `hospitalVaultTransfers`।
**Bug:** prescription file public URL-এ থাকে (অনুমান: S3/Cloudinary public link) — link জানলেই medical report দেখা যায়।

## 11. Hospital — User/Admin Desk (`/api/my-hospital`, myHospitalRoutes.js)

**Business purpose:** "Hospital Circle" — user সমস্যা লিখে chat শুরু করে, admin desk থেকে hospital/doctor সাজেস্ট করে, discount ticket (PDF + QR) generate করে দেয়।

| Endpoint | Auth | Note |
|---|---|---|
| `GET /hospitals-and-doctors` (myHospitalRoutes.js:161) | নেই | approved+active hospital ও available doctor; **কিন্তু hospital document পুরোটা ফেরত যায় — `passwordHash` বাদ দেওয়ার projection নেই** |
| `POST /conversations/init` (180) | middleware | `initialMessage, problemCategory, locationPreference`; এক user-এর একটাই active conversation (waiting/active/suggested/ticket_generated) |
| `GET /conversations/my-active` (246) | middleware | |
| `GET /conversations/:id/messages?limit=50` (269) | middleware, **participant check নেই (IDOR)** | যেকোনো logged-in user অন্যের hospital chat পড়তে পারে, read-mark-ও করে দেয় |
| `POST /conversations/:id/messages` (312) | middleware, **participant check নেই** | অন্যের conversation-এ message পাঠানো যায়; admin হলে status `active` |
| `GET /tickets/my-tickets` (368) | middleware | নিজের ticket |
| `GET /tickets/:id` (385) | middleware, **ownership check নেই (IDOR)** | অন্যের ticket (নাম, phone, doctor, discount) দেখা যায় |
| `GET /admin/conversations?status&search` (405) | middleware + `role==="admin"` | desk queue |
| `GET /admin/user-summary/:userId` (439) | middleware + admin | user-এর সারসংক্ষেপ |
| `POST /admin/tickets/generate` (489) | middleware + admin | `userId, hospitalName, doctorName, appointmentDate, consultationFee, discountPercent=20...`; ticket number `FB-HOSP-<year>-<random>`, discount হিসাব server-এ, PDF তৈরি, chat-এ ticket card, portal room-এ emit, FCM push |
| `PATCH /admin/conversations/:id/status` (709) | middleware + admin | completed/closed হলে push |

**Collection:** `hospitalsCollection`, `hospitalDoctorsCollection`, `hospitalConversationsCollection`, `hospitalMessagesCollection`, `hospitalTicketsCollection`, `usersCollections`।
**Socket emit:** `hospital:new_conversation`, `hospital:new_message`, `hospital:desk_message_update`, `hospital:ticket_created`, `hospital:incoming_ticket`, `hospital:status_change`।
**Seed data:** collection খালি থাকলে 4টা আসল hospital ও 4জন doctor-এর নাম/fee/room নম্বরসহ seed হয় (myHospitalRoutes.js:20-140) — এগুলো আসল তথ্য কিনা যাচাই করা হয়নি; production-এ ভুয়া doctor তথ্য দেখানোর ঝুঁকি।
**Bug:** ticket number random — unique index না থাকলে duplicate সম্ভব; discount percent admin body থেকে আসে, hospital-এর নির্ধারিত percent-এর সঙ্গে মেলানো হয় না।

## 12. Hospital Portal (`/api/my-hospital/portal`, hospitalPortalRoutes.js)

**Business purpose:** hospital নিজে account খুলে (admin approval লাগে) doctor, ticket, profile আর patient vault পরিচালনা করে। আলাদা JWT (hospital token, 60 দিন expiry)।

| Endpoint | Auth | Note |
|---|---|---|
| `POST /register` (40) | নেই | `hospitalName, code, adminName, email, password, phone, city, address, departments, defaultDiscountPercent, licenseNumber`; status `pending`; একই email-এ passwordHash ছাড়া seed hospital থাকলে সেটাই claim করে নেয় |
| `POST /login` (152) | নেই | pending হলে 403; **hardcoded demo credential দিয়ে একটি নির্দিষ্ট hospital account auto-create/claim হয় (172, 196)** — value এখানে লেখা হলো না, কিন্তু code public repo-তে আছে মানে credential ফাঁস |
| `GET /me` (278), `GET /stats` (298) | hospital token | stats: ticket count, মোট discount সাশ্রয় |
| `GET /tickets?status&dateFilter&search` (367) | hospital token | নিজের hospital-এর ticket |
| `GET /tickets/verify/:identifier` (426) | hospital token | ticket number/QR দিয়ে যাচাই |
| `PATCH /tickets/:id/status` (468) | hospital token | status: issued/arrived/completed/cancelled; socket `hospital:ticket_status_updated` |
| `GET/POST /doctors` (523/537), `PUT/DELETE /doctors/:id` (605/642) | hospital token | discounted fee hospital-এর discount percent দিয়ে হিসাব হয় |
| `PATCH /profile` (662) | hospital token | discount percent নিজেই বদলাতে পারে |
| `GET /admin/hospitals` (713), `GET /admin/hospitals/:id` (770), `PUT /admin/hospitals/:id` (794), `DELETE /admin/hospitals/:id` (861), `PATCH /admin/hospitals/:id/status` (884) | **একদম নেই** | FlyBook admin-এর কাজ, কিন্তু কোনো auth ছাড়াই — যে কেউ hospital approve/reject/suspend/**delete** করতে পারে। এটা এই scope-এর সবচেয়ে ভয়ংকর hole |
| `GET /vault/search?q=` (1012) | hospital token | **সব user** search করে নাম/email/phone পাওয়া যায় (ticket থাকুক বা না থাকুক) — PII leak |
| `GET /vault/patient/:username` (1091) | hospital token + 24h ticket check | ticket generate-এর 24 ঘণ্টার মধ্যে ওই hospital patient-এর সব prescription দেখতে পারে |
| `POST /vault/send-report` (1146) | hospital token + 24h check | `username, title, description, fileUrl, fileType, date`; user approve করলে vault-এ স্থায়ী হয়; chat-এ report card + socket `hospital:vault_report_received` |

**Collection:** উপরের hospital collection গুলো + `prescriptions`, `hospitalVaultTransfers`।
**Bug/security:**
- Hospital JWT secret code-এ hardcoded fallback আছে (hospitalPortalRoutes.js:6) — env না থাকলে পরিচিত secret দিয়ে token বানানো যায়।
- Token 60 দিন, revoke/refresh নেই; hospital suspend হলেও পুরনো token চলবে (token verify-তে DB check নেই, শুধু signature)।
- Vault access ticket-এর `createdAt` থেকে 24 ঘণ্টা — patient-এর সম্মতি (consent) নেওয়ার কোনো ধাপ নেই; ticket পেলেই prescription খুলে যায়।
- `register`-এ license যাচাই নেই — যে কেউ hospital সেজে আবেদন করতে পারে, ভরসা শুধু admin approval-এ, অথচ approval endpoint-ই unauthenticated।

## 13. Hospital Socket ও Ticket PDF

**Socket (myHospitalSocket.js):** কোনো handshake auth নেই। Event গুলো:
- `hospital:join_session {conversationId}` (9), `hospital:admin_join_desk` (17), `hospital:admin_join_session` (22), `hospital:join_portal {hospitalId}` (29), `hospital:leave_portal` (37) — **যে কেউ যেকোনো room-এ ঢুকতে পারে**, admin desk room-সহ; সব hospital chat live শোনা যায়।
- `hospital:send_message {conversationId, senderId, senderName, senderRole, text...}` (44) — `senderRole:"admin"` client নিজে দাবি করতে পারে; DB-তে message insert হয়, push যায়। অর্থাৎ admin সেজে patient-কে message পাঠানো সম্ভব।
- `hospital:suggest_doctor {conversationId, adminId, doctor, hospital, customNote}` (136) — একইভাবে unauthenticated, conversation status `suggested` করে দেয়।
- `hospital:typing` / `hospital:stop_typing` (238/245)।
- Emit: `hospital:new_message`, `hospital:desk_message_update`।

**Ticket PDF (pdfTicketGenerator.js, 524 line):** HTML template → headless Chrome (`execFile`, `CHROME_PATH` env) দিয়ে PDF, না পেলে PDFKit fallback (অনুমান: code-এ দুটো পথই আছে); QR code (`qrcode` package) ticket number ধরে; Bangla font KohinoorBangla.ttc bundle করা। PDF লেখা হয় `public/hospital-tickets/`-এ এবং static serve হয় — **patient-এর নাম/phone/doctor-সহ ticket public URL-এ**, repo-তেও কয়েকটা আসল ticket PDF commit করা আছে।
**Bug:** HTML escape করা হয় (`escapeHtml`) — ভালো। কিন্তু file নাম অনুমানযোগ্য pattern-এর (`ticket_FB-HOSP-<year>-<random>`)।

## 14. Admin — Post / Category / Banner / Community

| Endpoint | Auth | Note |
|---|---|---|
| `POST /admin/post` (9939), `POST /admin/thesis` (9971), `POST /admin/post-ai` (10003) | manual JWT + admin | `postData`/`{postData}` হুবহু insert, validation নেই |
| `GET /admin/post-ai` (10035), `GET /admin/post-ai/:postId` (10046) | নেই | AI post public read |
| `PUT /admin/post-ai/:id` (10097), `DELETE /admin/post-ai/:id` (10058) | manual JWT + admin | |
| `GET /all-home-books?category` (10139) | নেই | home feed-এর admin post (নামে books, আসলে post) |
| `POST /admin-post/like` (10367), `/comment` (10417), `/unlike` (10481) | manual JWT | `postId`, `comment` |
| `DELETE /admin-post-delete/:postId` (11111), `PUT /admin-post-edit/:postId` (11238) | manual JWT + admin | `title, message` |
| `POST /admin/category-add` (11286), `PUT /admin/category-update/:categoryId` (11193), `DELETE /admin/category-delete/:categoryId` (11155) | manual JWT + admin | `category` |
| `GET /home-category` (11323) | নেই | home category তালিকা |
| `GET /seller/banner-requests/:sellerId` (14980) | manual JWT + seller check | অন্য seller-এর banner দেখা যায় কিনা — sellerId param-এর সঙ্গে token মেলানো হয় কিনা যাচাই হয়নি |
| `POST /seller/banner-request` (15003), `PATCH /seller/banner-request/:bannerId` (15038), `DELETE /seller/banner-request/:bannerId` (15082) | manual JWT + seller | `title, description, ctaText, ctaLink, image, sellerId, sellerName`; approved হলে edit/delete বন্ধ — ভালো rule; কিন্তু `sellerId` body থেকে আসে |
| `GET /admin/banner-requests` (15111), `PATCH /admin/banner-request/:id/status` (15134) | manual JWT + admin | approve/reject |
| `GET /home-banners` (15187) | নেই | approved banner public |
| `GET /admin/communities` (17543), `GET /admin/communities/:id/details` (17596), `GET /admin/communities/stats` (17885) | `verifyToken` + admin | |
| `DELETE /admin/communities/:id` (17706) | `verifyToken` + admin | cascade delete: post, like, course, chapter, lesson, exam, attempt, enrollment, progress, certificate, follow — **transaction নেই**, মাঝপথে fail হলে আধা-মোছা data |
| `PATCH /admin/communities/:id/verify` (17786) | `verifyToken` + admin | |
| `DELETE /admin/posts/:postId` (17828) | `verifyToken` + admin | post-এর সঙ্গে যুক্ত course থাকলে সেটাও cascade delete |

**Collection:** `adminPostCollections`, `adminAiPostCollections`, `adminThesisCollections`, `homeCategoryCollection`, `bannersCollection`, community collection গুলো।
**Duplicate:** admin post আর opinion/community post আলাদা system — home feed-এ দুটোই আসে (অনুমান)।

## 15. Health / Diagnostics

| Endpoint | Auth | Note |
|---|---|---|
| `GET /ping` (156) | নেই | |
| `GET /` (1786) | নেই | "API is running!" |
| `GET /health` (556) | নেই | **একই route দুইবার** (556 আর 1791); প্রথমটাই চলে, দ্বিতীয়টা (DB ping সহ) dead code |
| `GET /diagnostics` (1817) | **নেই** | DB host, env var আছে কিনা, connection state, এমনকি Atlas whitelist খুলে দেওয়ার পরামর্শসহ internal তথ্য public |

## 16. Cron Job

| Schedule | কাজ | Note |
|---|---|---|
| `0 9 * * *` (index.js:1694) | `sendReturnReminders` (1595): ধার দেওয়া বইয়ের due date হিসাব করে borrower-কে FCM push + notification; due-এর আগে/দিনে/পরে আলাদা message; একদিনে একবারের বেশি পাঠানো ঠেকাতে `lastReminderDate` জাতীয় check আছে | Server timezone অনুযায়ী চলে (VPS UTC হলে বাংলাদেশ সময় বিকেল ৩টা — অনুমান, যাচাই হয়নি); শুধু normal book, Onindo বই reminder পায় না |
| `* * * * *` প্রতি মিনিট (17002) | Vault medicine alarm: Asia/Dhaka সময় (UTC+6 হাতে হিসাব) মিলিয়ে `slots.time` অনুযায়ী push + in-app notification + socket `newNotification`; `lastSentKey` দিয়ে duplicate ঠেকানো | প্রতি মিনিটে পুরো active alarm scan; একাধিক server instance চললে duplicate push সম্ভব (lock নেই) |

দুটোই in-process `node-cron` — server restart হলে missed run পুষিয়ে নেওয়ার ব্যবস্থা নেই, job history/monitoring নেই। নতুন backend-এ BullMQ repeatable job-এ যাবে।

## 17. External Integration (package.json + require + env var ধরে)

### আসলেই ব্যবহৃত

| Integration | কাজ | Env var (নাম মাত্র) |
|---|---|---|
| MongoDB Atlas (native driver 4.1) | মূল DB | `DB_USER`, `DB_PASS`, `MONGO_URI` |
| Firebase Admin | FCM push, Firebase ID token verify (register/reset) | `FIREBASE_CONFIG` + `firebase-service-account.json` file |
| Cloudinary (+ multer-storage-cloudinary) | ছবি/audio/video upload | `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` |
| AWS S3 (+ presigner) | file upload, presigned URL | `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `AWS_S3_BUCKET_NAME` |
| EPS payment gateway | marketplace payment (এই scope-এর বাইরে, module আছে) | `EPS_STORE_ID`, `EPS_USER_NAME`, `EPS_PASSWORD`, `EPS_HASH_KEY`, `EPS_IS_SANDBOX`, `PUBLIC_CALLBACK_BASE_URL` |
| MimSMS | OTP SMS | `MIMSMS_API_KEY`, `MIMSMS_USERNAME`, `MIMSMS_SENDER_NAME` |
| Twilio | phone verification token যাচাই (register-এ) | `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN` |
| Resend → SendGrid → nodemailer | email পাঠানো (fallback chain, index.js:179-240) | `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `SENDGRID_API_KEY` |
| Stream Video (`@stream-io/node-sdk`) | calling token | `STREAM_API_KEY`, `STREAM_API_SECRET` |
| Google Translate (`@vitalets/google-translate-api`) | `POST /api/translate` | — (unofficial API, ভাঙতে পারে) |
| Hugging Face router (axios দিয়ে) | AI chat/assistant (4095, 18973) | `HUGGING_FACE_API_KEY` |
| Gemini | AI feature (env নামে বানান ভুল: `GMINI_API_KEY`, 1711) | `GMINI_API_KEY` |
| Google Custom Search | search feature (অনুমান) | `GOOGLE_CUSTOM_SEARCH_API_KEY`, `GOOGLE_CUSTOM_SEARCH_ENGINE_ID` |
| Headless Chrome | hospital ticket PDF | `CHROME_PATH` |
| PDFKit + qrcode + pdf-parse | ticket/answer-sheet/result-sheet PDF, PDF page count | — |
| Socket.IO | chat, notification, hospital desk | — |
| node-cron | উপরের 2টা job | — |

সাধারণ env: `PORT`, `NODE_ENV`, `JWT_SECRET`, `ACCESS_TOKEN_SECRET` (দুটো আলাদা secret নাম — কোনটা কোথায় ব্যবহৃত হয় তা অসঙ্গত, token verify fail-এর সম্ভাব্য কারণ)।

### Unused / সন্দেহজনক dependency

| Package | অবস্থা |
|---|---|
| `@google/generative-ai` | package.json-এ আছে, `require` নেই — Gemini সম্ভবত সরাসরি HTTP দিয়ে ডাকা হয় (অনুমান) |
| `@huggingface/inference` | require নেই — axios দিয়ে router API ডাকা হয় |
| `deepface` | require নেই — সম্পূর্ণ unused (face request feature-এর জন্য আনা হয়েছিল বলে অনুমান) |
| `express-fileupload` | require নেই — multer ব্যবহৃত হয় |
| `body-parser` | require নেই — Express-এর built-in parser চলে |
| `stream` (npm package) | require আছে কিন্তু Node-এর built-in `stream`-এর সঙ্গে নাম মিলে যাওয়ায় আসলে কোনটা load হয় অস্পষ্ট |
| `nodemon` | production dependency-তে — devDependency হওয়া উচিত |
| `s3Test.js` | repo-তে test script রয়ে গেছে |

## 18. এই Scope-এর Duplicate Logic ও Technical Debt

1. **Books ≈ Onindo** — পুরো lending flow দুইবার।
2. **Community course vs `/api/courses`** — দুটো course system, দুটো collection।
3. **তিন রকম auth** — `verifyTokenEarly`, `verifyToken`, handler-এর ভেতরে manual `jwt.verify`, আর hospital-এর আলাদা token; দুটো secret env নাম (`JWT_SECRET`/`ACCESS_TOKEN_SECRET`)।
4. **একই route একাধিকবার** — `owner-details` 3 বার, `/health` 2 বার।
5. **Embedded array** — organization-এর sections/activities, course-এর videos; index ধরে edit।
6. **Public folder-এ sensitive PDF** — hospital ticket, answer sheet, result sheet।
7. **Pagination প্রায় কোথাও নেই** — `find().toArray()` দিয়ে পুরো collection।
8. **Validation নেই** — `postData`, `req.body` হুবহু insert একাধিক জায়গায় (mass assignment)।
9. **Status value validate হয় না** — appointment/hospital/conversation status client যা পাঠায় তাই বসে (কিছু জায়গায় whitelist আছে, যেমন ticket status)।
10. **Error response অসঙ্গত** — কোথাও `{success,message}`, কোথাও `{error}`, কোথাও সরাসরি array; অনেক জায়গায় `error.message` client-কে পাঠানো হয়।

## নতুন Backend-এর জন্য এই Scope থেকে সিদ্ধান্ত দরকার

- Books + Onindo এক table হবে কিনা, আর face-photo request রাখা হবে কিনা।
- Simple `/api/courses` বাদ যাবে নাকি community course-এ migrate হবে।
- Hospital ticket-এর discount আসলে কে বহন করে (hospital নাকি FlyBook) — business rule code থেকে স্পষ্ট না।
- Vault access-এ patient consent লাগবে কিনা (24h auto-access রাখা হবে কিনা)।
- Complaint কে দেখে/সমাধান করে — workflow code-এ নেই।
- Seed hospital/doctor data আসল কিনা — ভুয়া হলে production থেকে সরাতে হবে।
