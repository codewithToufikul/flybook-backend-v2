# FlyBook Backend Audit 01 — Auth, Social ও Realtime

> Scope: Auth/User/Profile, OTP, password reset, friend/block, Opinion/Post/Comment/Reaction, Community/Channel, Chat/Message/Notification, FCM/push, Stream/call-history, Socket.IO events, admin access-users/news।
> Source: existing repo `fly-book-server`, commit `4406827`, শুধু `index.js` (19,478 line) — এই scope-এর সব route ওখানেই। Read-only analysis; কোনো code বদলানো হয়নি।
> Secret-এর value কোথাও লেখা হয়নি, শুধু env var-এর নাম। অনুমান হলে "অনুমান" বলে label করা আছে।
> এই scope-এ প্রায় **140টা endpoint** আর নিচে **22টা feature group** পাওয়া গেছে।

## 0. ভিত্তি: auth ব্যবস্থা আসলে যেমন

- দুটো প্রায় হুবহু একই middleware: `verifyTokenEarly` (index.js:2070) আর `verifyToken` (index.js:3955)। দুটোই `Authorization: Bearer <JWT>` নিয়ে `JWT_SECRET` env দিয়ে verify করে, তারপর token-এর `number` দিয়ে `usersCollections`-এ user খুঁজে `req.user`-এ পুরো user document বসায়।
- কিন্তু বেশিরভাগ পুরনো route middleware ব্যবহার করে না — handler-এর ভেতরে নিজে নিজে token পড়ে `jwt.verify` করে। একই logic প্রায় প্রতিটা handler-এ copy করা (duplicate logic-এর সবচেয়ে বড় উৎস)। কোনো কোনো জায়গায় secret হিসেবে `ACCESS_TOKEN_SECRET` env, কোথাও `JWT_SECRET` env, কোথাও একটা না থাকলে অন্যটা — অর্থাৎ **দুটো আলাদা secret নাম** ঘুরছে; env-এ দুটো আলাদা value থাকলে কিছু route-এর token অন্য route-এ fail করবে (অনুমান: production-এ দুটোই একই value বা একটা unset)।
- Access token-এর মেয়াদ **30 দিন** (register index.js:4808, login index.js:4920)। Refresh token, logout, token revocation, session/device tracking — **কিছুই নেই**। Password বদলালেও পুরনো token 30 দিন চলবে।
- Token payload: `{ id, email, number }`। Role token-এ নেই, প্রতিবার DB থেকে আসে — এটা ভালো দিক।
- `accountStatus` (deactivated/deleted) login বা middleware কোথাও check হয় না — deactivated user-ও login করে সব করতে পারবে (index.js:5600-তে status set হয়, কিন্তু কোথাও enforce হয় না)।
- Rate limiting, helmet, validation library — এই scope-এ কোথাও নেই। Login/OTP endpoint-এ brute-force ঠেকানোর কিছু নেই।

### Collection মানচিত্র (এই scope)

| Variable | আসল collection নাম | কাজ |
|---|---|---|
| `usersCollections` | `usersCollections` | user, profile, friend, block, role, wallet field, fcmToken, location — সব এক document-এ |
| `otpCollections` | `otpCollections` | email/phone OTP (plaintext) |
| `opinionCollections` | `opinionCollections` | opinion post, embedded comments, likes counter + likedBy |
| `adminPostCollections` | `adminPostCollections` | admin/home post |
| `adminAiPostCollections` | `adminAiPostCollections` | AI post |
| `adminThesisCollections` | `adminThesisCollections` | thesis post |
| `messagesCollections` | `messagesCollections` | 1-1 chat + call-history message |
| `notifyCollections` | `notifyCollections` | notification |
| `reportCollections` | `reportCollections` | profile report |
| `communityCollection` | `communityCollection` | community, mainAdmin/admins/editors array |
| `communityFollowsCollection` | `communityFollowsCollection` | follow সম্পর্ক |
| `communityPostsCollection` | `communityPostsCollection` | community post/course post |
| `communityPostLikesCollection` | `communityPostLikesCollection` | community post like (আলাদা collection — opinion-এর চেয়ে ভালো design) |
| `channelsCollection` | `Channels` | channel |
| `channelMessagesCollection` | `channelMessages` | channel message |
| `newsArticlesCollection` / `newsPortalsCollection` | (নাম code-এ পরে define) | news article / portal |

User document-এ embedded array: `friends[]`, `friendRequestsReceived[]`, `friendRequestsSent[]`, `blockedUsers[]` — সব ObjectId/string মিশ্র type-এ থাকতে পারে, তাই অনেক জায়গায় দুই format-ই check করা হয়।

---

## 1. Email OTP (registration verification)

**Purpose:** Register-এর আগে email যাচাই।

| Endpoint | Auth | Body | Collection |
|---|---|---|---|
| `POST /users/send-otp` (4238) | নেই (public) | `email` | `otpCollections`, `usersCollections` |
| `POST /users/verify-otp` (4338) | নেই | `email, otp` | `otpCollections` |

- Rule: email আগে থেকে থাকলে OTP পাঠায় না। 6-digit OTP, মেয়াদ 10 মিনিট, email অনুযায়ী upsert (আগের OTP overwrite)।
- External: `sendEmail` helper (SendGrid/Resend — env `SENDGRID_API_KEY` / `RESEND_API_KEY`)।
- Verify সফল হলে 15 মিনিটের `emailVerificationToken` (JWT, `ACCESS_TOKEN_SECRET` env) ফেরত দেয়।
- **Bug/security:** OTP plaintext DB-তে; `Math.random()` দিয়ে তৈরি (cryptographic না); attempt limit নেই — 6-digit OTP brute-force করা যায়; resend rate limit নেই (email bombing); OTP server console-এ log হয় (index.js:4315, 4318); email fail হলেও success response যায় ("check email or server console")।

## 2. SMS OTP (MimSMS)

| Endpoint | Auth | Body | Collection |
|---|---|---|---|
| `POST /api/otp/send-sms` (4409) | নেই | `phone` | `otpCollections` |
| `POST /api/otp/verify-sms` (4490) | নেই | `phone, code` | `otpCollections` |

- Rule: phone `880...` format-এ normalize, 6-digit OTP, মেয়াদ 5 মিনিট। External: MimSMS API (env `MIMSMS_USERNAME`, `MIMSMS_API_KEY`, `MIMSMS_SENDER_NAME`)।
- Verify হলে 15 মিনিটের `smsVerificationToken`।
- **Bug/security:** উপরের সব সমস্যা এখানেও; বাড়তি — SMS পাঠানোর খরচ আছে, rate limit না থাকায় **SMS bombing = সরাসরি টাকার ক্ষতি**; OTP console-এ log (4456, 4510); একই `otpCollections`-এ email আর phone OTP মিশে থাকে (আলাদা field দিয়ে)।

## 3. Registration

`POST /users/register` (4563), public। Body: `name, email, number, password, userLocation{latitude,longitude}, referrerUsername, firebaseToken?, smsVerificationToken?, emailVerificationToken?`

- Verification token থাকলে যাচাই হয়: email token-এর email মিলতে হবে; SMS/Firebase token-এর phone মিলতে হবে (Firebase Admin `admin.auth().verifyIdToken`)।
- **সবচেয়ে বড় ফাঁক: কোনো token না পাঠালেও register হয়ে যায়** (4563-4720) — verification পুরোপুরি optional, client চাইলে skip করতে পারে। Comment-এ enforce করার code commented-out অবস্থায় আছে।
- Phone duplicate check তিন format-এ (`01...`, `880...`, `+880...`); email duplicate check আছে। কিন্তু DB-তে unique index শুধু `number`-এর ওপর (আগের analysis অনুযায়ী) — race condition-এ duplicate email সম্ভব (অনুমান)।
- Username name থেকে auto-generate, collision হলে random suffix।
- Referral: `referrerUsername` মিললে `referrerId/referrerName/referredBy` বসে, referrer-কে `notifyCollections`-এ referral notification যায়। **Coin bonus-এর কোনো code এখানে নেই** — referral-এ টাকা/coin দেওয়া হয় কিনা এই scope-এ পাওয়া যায়নি।
- নতুন user: `role: "user"`, `verificationStatus: false`, `flyWallet: 0`, `wallet: 0`, default profile image, GeoJSON `userLocation`।
- Password bcrypt hash (cost 10)। সফল হলে 30 দিনের JWT দিয়ে auto-login।
- **Bug:** `userLocation` না পাঠালে crash (`.longitude` পড়তে গিয়ে); name/password-এর কোনো validation নেই (ছোট password চলবে); email lowercase করে save হয় না কিন্তু duplicate check lowercase দিয়ে — case বদলে duplicate সম্ভব।

## 4. Login ও SSO verify

| Endpoint | Auth | Body/Query |
|---|---|---|
| `POST /users/login` (4853) | public | `number` বা `email`, `password` |
| `GET /api/v1/auth/verify-sso-token` (19010) | Bearer token | — |

- Login: number/email দিয়ে user খুঁজে bcrypt compare, 30 দিনের JWT। User না থাকা আর password ভুল — আলাদা message কিনা code-এ 401 দুটোতেই (ভালো)।
- **Bug/security:** rate limit/lockout নেই; `accountStatus` check নেই; login attempt log/audit নেই।
- SSO verify: token verify করে user info ফেরত দেয় (FlyConnect-এর জন্য, অনুমান)। একই JWT secret — অর্থাৎ FlyBook token দিয়েই অন্য app-এ ঢোকা যায়, scope/audience আলাদা করা নেই।

## 5. Profile দেখা ও update

সবগুলোতে manual JWT auth (token-এর `number` দিয়ে নিজের document):

| Endpoint | Body | নোট |
|---|---|---|
| `GET /profile` (4952) | — | নিজের profile; userName না থাকলে auto-generate করে save করে |
| `PUT /profile/update` (5130) | `profileImageUrl` | |
| `PUT /profile/cover/update` (5159) | `coverImageUrl` | |
| `PUT /profile/verification` (5189) | `verificationStatus` | **নিজেই নিজেকে verified বানানো যায়** — admin approval নেই |
| `PUT /profile/updateDetails` (5218) | `work, studies, currentCity, hometown, email` | email বদলাতে OTP লাগে না — অথচ আলাদা `/api/user/update-email`-এ OTP লাগে; এই পথে bypass |
| `PUT /profile/updateDetails/location` (6827) | `userLocation` | |
| `PUT /api/user/update-name` (5248) | `firstName, lastName` | 15 দিনের restriction-এর logic আছে (comment অনুযায়ী) |
| `PUT /api/user/update-email` (5295) | `email` | আগে OTP verified থাকতে হবে (`otpCollections`-এ `verified:true`), duplicate check আছে |
| `PUT /api/user/update-phone` (5342) | `number` | **OTP ছাড়াই phone বদলানো যায়**; duplicate check আছে; নতুন JWT ফেরত দেয় |
| `PUT /api/user/update-status` (5600) | `status` | `active/deactivated/deleted` — কিন্তু কোথাও enforce হয় না |
| `GET /api/user-profile/:userId` (5381) | — | অন্যের profile; block দুই দিকেই check হয়; projection-এ `email, dateOfBirth, friends` পর্যন্ত যায় (বেশি PII) |
| `POST /api/report-profile` (5462) | `reportedUserId, reason, description` | `reportCollections`-এ save + email পাঠায় (`getTransporter`) |
| `GET /users/check-username?userName=` (6532) | public | username আছে কিনা — enumeration সম্ভব, তবে এটা সাধারণত acceptable |
| `GET /users/nearby?latitude&longitude&maxDistance` (6255) | **public, auth নেই** | `$geoNear` দিয়ে কাছের user-এর নাম/ছবি — location privacy ঝুঁকি; `maxDistance` client যা চায় |
| `GET /peoples` (7042) | JWT | friend/block বাদে সব user, projection শুধু `password: 0` — **email, number, location, wallet সব ফাঁস**, pagination নেই |
| `GET /search?q=` (4043) | optional token | user (email+number সহ), opinion, book, PDF search + Hugging Face AI answer (env `HUGGING_FACE_API_KEY`); regex সরাসরি user input থেকে — ReDoS/invalid regex ঝুঁকি; pagination নেই |

## 6. Password change ও reset (মোট 7টা পথ!)

| Endpoint | Auth | যাচাই |
|---|---|---|
| `PUT /api/user/change-password` (5630) | JWT | পুরনো password bcrypt compare — ঠিক আছে |
| `POST /api/user/forgot-password-otp` (5774) | public | email-এ OTP পাঠায় |
| `POST /api/user/reset-password-otp` (5835) | public | `email, otp, newPassword` — OTP মিলিয়ে reset, OTP delete হয় |
| `POST /api/user/reset-password-firebase` (5885) | public | Firebase phone token যাচাই করে reset |
| `POST /api/user/reset-password-sms` (5946) | public | `smsVerificationToken` যাচাই |
| `POST /api/user/reset-password-email` (6010) | public | `emailVerificationToken` যাচাই |
| `POST /forgot-password` (6867) + `POST /reset-password/:id/:token` (6896) | public | **token verify-ই হয় না** — শুধু user id জানলেই password বদলানো যায়। এটা P0 account takeover |
| `GET /api/user/find-by-phone?phone=` (5665) | public | নাম, email, **fullPhone** ফেরত দেয় (masked-এর পাশাপাশি আসল নম্বরও!) |
| `GET /api/user/find-by-email?email=` (5730) | public | নাম, email, masked phone — account enumeration |

- Reset-এর পর পুরনো JWT বাতিল হয় না (30 দিন চলবে)।
- একই কাজের 5টা reset পথ — কোনটা client আসলে ব্যবহার করে code থেকে বোঝা যায় না (অনুমান: app একটা, web আরেকটা)।

## 7. Friend system

সব manual JWT; সম্পর্ক user document-এর array-তে (`friends`, `friendRequestsReceived`, `friendRequestsSent`), আলাদা collection নেই।

| Endpoint | Body |
|---|---|
| `POST /friend-request/send` (7120) | `recipientId` — duplicate check আছে, push যায় |
| `GET /friend-request/received` (7181) | projection সহ list |
| `POST /friend-request/accept` (7241) | `acceptId` — request আছে কিনা যাচাই হয়, দুই দিকেই friends-এ যোগ, push |
| `POST /friend-request/reject` (7322) | `senderId` |
| `POST /friend-request/cancel` (7352) | `recipientId` |
| `GET /friend-request/sended` (7383) | |
| `GET /all-friends` (7443) | |
| `GET /api/user-friends/:userId` (7506) | অন্যের friend list; block filter আছে |
| `POST /friend-request/unfriend` (7580) | `friendId` |

- **Bug:** নিজেকে friend request পাঠানো আটকানো হয়নি (code-এ check পাইনি); blocked user-কে request পাঠানো আটকায় না; দুই দিকের update transaction ছাড়া — মাঝখানে fail হলে একদিকে friend, অন্যদিকে না; `$push` ব্যবহারে duplicate friend সম্ভব (accept দুইবার হলে, যদিও request check আছে); pagination নেই।

## 8. Block system

| Endpoint | Body |
|---|---|
| `POST /api/user/block` (6926) | `userId` — `blockedUsers`-এ যোগ + friend/request সম্পর্ক ছিন্ন করে (একাধিক update) |
| `POST /api/user/unblock` (6985) | `userId` |
| `GET /api/user/blocked-list` (7012) | |

- Block filter প্রয়োগ হয়: profile দেখা, peoples, search, opinion feed, user-friends-এ। **প্রয়োগ হয় না:** chat message পাঠানো, friend request, channel — blocked user message পাঠাতে পারবে (code-এ check পাইনি)।

## 9. Referral

| Endpoint | Auth |
|---|---|
| `GET /users/referred` (6559) | JWT — নিজের referred user list |
| `GET /admin/referrals/history` (6622) | JWT + `role === "admin"` — search, pagination, top referrer, recent — এই scope-এর সবচেয়ে সম্পূর্ণ admin endpoint; তবে প্রতি user-এর জন্য আলাদা query (N+1) |

## 10. Opinion post / comment / reaction / share

Collection: `opinionCollections`। Comment embedded array (`comments[]`, নতুনটা সামনে `$position: 0`), like = counter `likes` + `likedBy[]` array। **Reaction type (Loved/Bookish ইত্যাদি) server-এ নেই** — শুধু like/unlike।

| Endpoint | Auth | Body/Query | নোট |
|---|---|---|---|
| `POST /opinion/post` (7626) | manual JWT | `postData` বা সরাসরি: `description, image, images, pdf, video, privacy, date, time` | description বা media একটা লাগবে; author info server থেকে বসে (ভালো) |
| `GET /opinion/posts` (7693) | manual JWT | — | block filter; pagination আছে কিনা অস্পষ্ট, sort `createdAt` desc |
| `GET /api/opinion/fast-posts` (7751) | manual JWT | `page, limit, userId?` | projection + pagination + block filter — feed-এর ভালো version |
| `GET /opinion/posts/:id` (7857) | manual JWT | — | **privacy/block check নেই** — private post-ও id জানলে দেখা যাবে |
| `POST /opinion/like` (7886) | manual JWT | `postId` | **duplicate like check নেই** — বারবার like করে counter বাড়ানো যায়; owner-কে push |
| `POST /opinion/unlike` (7946) | manual JWT | `postId` | like না করেও unlike করে counter negative করা যায় |
| `POST /opinion/comment` (7990) | manual JWT | `postId, comment` | comment-এর আলাদা id নেই (edit/delete অসম্ভব); owner-কে push |
| `POST /opinion/share` (8049) | middleware | `postId, postType, personalMessage` | opinion/admin post share করে নতুন opinion তৈরি, মূল post-এর `shares` বাড়ে |
| `PUT /opinion/edit/:postId` (9889) | manual JWT | `description` | owner check আছে |
| `DELETE /opinion/delete/:postId` (9839) | manual JWT | — | owner/admin check আছে |
| `DELETE /post/delete/:postId` (9790) | manual JWT + admin | — | admin-এর opinion মোছা — উপরেরটার duplicate পথ |
| `GET /api/home/fast-posts` (10237) | optional token | `page, limit, category` | home feed (admin post), block filter |
| `GET /all-home-post/:id` (10355) | public | — | |

## 11. Admin post / AI post / thesis

| Endpoint | Auth |
|---|---|
| `POST /admin/post` (9939), `POST /admin/thesis` (9971), `POST /admin/post-ai` (10003) | manual JWT + `role === "admin"`; body `postData` **হুবহু insert** (mass assignment — যেকোনো field বসানো যায়) |
| `GET /admin/post-ai` (10035), `GET /admin/post-ai/:postId` (10046), `GET /thesis` (7109) | public |
| `PUT /admin/post-ai/:id` (10097), `DELETE /admin/post-ai/:id` (10058) | admin; `postData` হুবহু `$set` |
| `POST /admin-post/like` (10367), `POST /admin-post/unlike` (10481), `POST /admin-post/comment` (10417) | manual JWT; opinion like/comment-এরই copy logic, একই duplicate-like সমস্যা |
| `PUT /admin-post-edit/:postId` (11238), `DELETE /admin-post-delete/:postId` (11111) | admin |
| `POST /admin/category-add` (11286), `PUT /admin/category-update/:categoryId` (11193), `DELETE /admin/category-delete/:categoryId` (11155) | admin (home category) |
| `DELETE /user/delete/:userId` (9740) | admin; user hard-delete, সম্পর্কিত data cleanup নেই (orphan post/message থেকে যাবে) |

## 12. Community

Role ব্যবস্থা: community document-এ `mainAdmin`, `admins[]`, `editors[]`; helper `getCommunityRole` (index.js:2088)।

| Endpoint | Auth/Authorization | Body |
|---|---|---|
| `POST /community-create` (3735) | manual JWT | `communityData{name, description, category, logo, coverImage, privacy}` — creator-ই mainAdmin, `isVerified:false` |
| `GET /communities` (3786) | optional token | followed আগে, বাকি পরে; pagination নেই |
| `GET /my-communities` (1170) | manual JWT | নিজের তৈরি করা community |
| `GET /communities/:id` (3926) | **public** | private community-ও পুরো document ফেরত |
| `PATCH /communities/:id` (2223) | middleware + mainAdmin only | name/description/logo/cover |
| `POST /communities/:id/follow` (3835) | manual JWT | toggle; `membersCount` inc/dec (transaction ছাড়া, drift সম্ভব) |
| `GET /communities/:id/follow-status` (3892) | optional | |
| `GET /communities/:id/permissions` (1213) | middleware | নিজের role |
| `POST /communities/:id/roles/add` (1241) | middleware + mainAdmin | `userId, role(admin/editor)` |
| `POST /communities/:id/roles/remove` (1300) | middleware + mainAdmin | `userId, role` |
| `POST /communities/:id/posts` (2103) | middleware + mainAdmin/admin/editor | `type, title, description, content, visibility, accessCode, chapters...` — text/video/course post; course হলে chapter/lesson/exam-ও তৈরি হয় (course অংশ অন্য audit-এর scope) |
| `GET /communities/:id/posts` (2270) | **public** | `?accessCode=` — private post accessCode মিললে দেখা যায়; **accessCode response-এ ফেরত যায় কিনা যাচাই করা দরকার** (post document হুবহু ফেরত গেলে code ফাঁস) |
| `PUT /posts/:postId` (627) | middleware + author/admin/editor | whitelist field update (ভালো) |
| `DELETE /posts/:postId` (681) | middleware + author/admin/editor | like + course cascade delete |
| `POST /posts/:postId/pin` (2345) | middleware + admin/editor | `pin` |
| `POST /posts/:postId/like` (2393) | middleware | toggle like, আলাদা collection — **ঠিকঠাক design**, owner-কে push |
| `GET /posts/:postId/liked` (2459) | middleware | |
| `GET /posts/:postId/course` (2317) | public | |

## 13. Channel

**এই scope-এর সবচেয়ে অনিরাপদ অংশ — প্রায় সব endpoint-এ auth-ই নেই।**

| Endpoint | Auth | Body |
|---|---|---|
| `POST /api/channels` (12392) | **নেই** | channel data হুবহু insert (অনুমান: পুরনো পথ) |
| `GET /api/channels` (12415) | public | শুধু `status:"approved"`, pinned/sortOrder অনুযায়ী |
| `GET /api/channels/admin` (12428) | **নেই** | সব channel (pending সহ) যে কেউ দেখতে পারে |
| `POST /api/admin/channels` (12442) | middleware, **role check নেই** | `name, description, avatar, isPinned, sortOrder` — যেকোনো logged-in user official channel বানাতে পারে |
| `PATCH /api/admin/channels/:channelId` (12472) | middleware, role check নেই | `status, isOfficial` পর্যন্ত বদলানো যায় |
| `DELETE /api/admin/channels/:channelId` (12497) | middleware, role check নেই | যেকোনো user channel মুছতে পারে |
| `PATCH /api/channels/:channelId/status` (12511) | **নেই** | `status` — login ছাড়াই approve/reject |
| `GET /api/channels/:channelId` (12534) | public | |
| `POST /api/channels/:channelId/join` (12554) / `leave` (12576) | **নেই** | `userId` body থেকে — অন্যের হয়ে join/leave |
| `POST /api/channels/:channelId/messages` (12598) | **নেই** | `senderId, senderName, senderProfileImage, text, fileUrl...` সব client-এর দেওয়া — **যেকারো নামে message**; `broadcastToFeed` হলে opinion feed-এও post হয়; socket `channel:new_message` emit |
| `GET /api/channels/:channelId/messages` (12702) | public | `limit` (default 100), পুরনো থেকে নতুন |
| `PUT /api/channels/:channelId/messages/:messageId` (12720) | **নেই** | `text` — অন্যের message edit |
| `GET /api/channels/:channelId/messages/:messageId` (12758) | public | |
| `DELETE /api/channels/:channelId/messages/:messageId` (12782) | **নেই** | অন্যের message delete |

## 14. Chat / Message (REST)

Collection `messagesCollections`: `{senderId, receoientId (বানানটাই এমন), messageText, messageType?, mediaUrl?, isRead, timestamp}`।

| Endpoint | Auth | Body/Query | নোট |
|---|---|---|---|
| `POST /api/send-message` (10524) | manual JWT | `senderId, receoientId, messageText` | **senderId body থেকে, token-এর user-এর সঙ্গে মেলানো হয় না — অন্যের নামে message পাঠানো যায়**; push যায় |
| `DELETE /api/delete-message/:messageId` (10569) | manual JWT | `?roomId` | sender/recipient দুজনেই মুছতে পারে (hard delete, দুজনের কাছ থেকেই gone); socket `messageDeleted` |
| `PUT /api/messages/update/:messageId` (10612) | manual JWT | `messageText, roomId` | শুধু sender — ঠিক আছে; socket `messageUpdated` |
| `DELETE /api/delete-conversation/:messageId` (10650) | manual JWT | param আসলে অন্য user-এর id | পুরো conversation hard delete দুজনের জন্যই |
| `GET /api/chat-users` (10692) | manual JWT | — | conversation list + last message + unread; প্রতি user-এ আলাদা query (N+1) |
| `GET /api/messages/:userId` (10857) | manual JWT | `page, limit` | দুজনের message, নতুন আগে |
| `GET /api/messages/unread-count` (10827) | manual JWT | — | |
| `GET /api/messages/:userId/unread-count` (11022) | manual JWT | — | উপরেরটার প্রায় duplicate |
| `PUT /api/messages/mark-read` (11054) | manual JWT | `userId, senderId` | **userId body থেকে — অন্যের message read mark করা যায়**; socket `messagesRead`, `unreadCountUpdate` |

- Block check chat-এ নেই; message length/type validation নেই; encryption নেই (plaintext DB-তে)।

## 15. Notification (REST)

Collection `notifyCollections` — দুই রকম shape মিশে আছে: পুরনো `{senderId, receoientId, senderName, senderProfile, notifyText, type}` আর নতুন `{receoientId, title, body, data, type, senderId, senderName}`।

| Endpoint | Auth | নোট |
|---|---|---|
| `GET /api/notifications/:userId` (10911) | manual JWT | **param-এর userId token-এর user কিনা check নেই — অন্যের notification পড়া যায় (IDOR)**; pagination নেই |
| `GET /api/notifications/:userId/unread-count` (10943) | manual JWT | একই IDOR |
| `PUT /api/notifications/mark-read` (10975) | manual JWT | `userId, notificationIds?` body থেকে — অন্যেরটা mark করা যায়; socket `notificationsRead` |

## 16. FCM / Push

- Helper `sendPushNotification(userId, title, body, data, skipDb)` (index.js:1410): প্রথমে `notifyCollections`-এ save + socket `newNotification` emit, তারপর Firebase Admin দিয়ে FCM পাঠায় (Android high priority channel)। `skipDb=true` হলে শুধু FCM।
- `PUT /api/update-fcm-token` (1506): middleware auth, body `fcmToken`, user document-এ একটাই token (একাধিক device support নেই; logout-এ token মোছার পথ নেই — অন্য user একই phone-এ login করলে আগের জনের push পেতে পারে, অনুমান)।
- Firebase init ব্যর্থ হলে push চুপচাপ বন্ধ থাকে, error শুধু log।
- Push যায়: friend request/accept, opinion like/comment, admin post comment, message, community post like, referral (শুধু DB notification), book event (socket থেকে)।
- **Bug:** একই ঘটনায় DB notification + socket + FCM — কোনো queue/retry নেই, request-এর ভেতরেই হয়; invalid FCM token cleanup নেই।

## 17. Stream video call ও call-history

External: Stream (env `STREAM_API_KEY`, `STREAM_API_SECRET`)।

| Endpoint | Auth | Body | নোট |
|---|---|---|---|
| `GET /api/stream/token` (1917) | middleware | — | নিজের user upsert করে 24 ঘণ্টার Stream token + apiKey ফেরত |
| `POST /api/stream/ensure-users` (1956) | middleware | `userIds[]` | যেকোনো user-দের Stream-এ upsert (নাম/ছবি যায়) |
| `POST /api/call-history` (2000) | middleware | `callerId, calleeId, callType, status, duration` | **callerId token-এর user কিনা check নেই** — ভুয়া call history বানানো যায়; message হিসেবে `messagesCollections`-এ save, socket `receiveMessage` |

## 18. Socket.IO events (index.js:17270-17542)

**Handshake-এ কোনো auth নেই** (`io.use` নেই)। Client যা userId পাঠায় সেটাই বিশ্বাস করা হয়।

Client → Server:
| Event | Payload | কাজ |
|---|---|---|
| `joinChannel` / `leaveChannel` | `channelId` | `channel_<id>` room-এ join/leave — membership check নেই |
| `joinRoom` | `userId` | ওই userId-র room-এ join, `connected` emit |
| `joinUser` | `userId` | user room join + DB-তে `isOnline:true, lastSeen`, সবার কাছে `userOnline` broadcast |
| `sendRequest` | `senderId, senderName, receoientId, notifyText, senderProfile, roomId, type` | notification save + `receiveNotify` emit; book type হলে FCM push |
| `sendMessage` | `senderId, senderName, receoientId, messageText, roomId, messageType, mediaUrl, mentionedPost` | message save, room-এ `receiveMessage`, FCM push, recipient-কে `newNotification` + `unreadCountUpdate` |
| `typing` | `roomId, senderId` | room-এ relay |
| `disconnect` | — | `isOnline:false`, `userOffline` broadcast |

Server → Client: `connected`, `userOnline`, `userOffline`, `receiveNotify`, `receiveMessage`, `newNotification`, `unreadCountUpdate`, `typing`, আর REST থেকে `messageDeleted`, `messageUpdated`, `messagesRead`, `notificationsRead`, `channel:new_message`, `walletUpdated` (wallet scope-এর বাইরে)।

- **Security:** login ছাড়াই যেকোনো user-এর room-এ ঢুকে তার message/notification শোনা যায়; যেকারো নামে message/notification পাঠানো যায়; online status spoof করা যায়; একাধিক device/tab-এ একটা disconnect হলেই offline দেখায় (connection count নেই)।
- Room নামকরণ অসঙ্গত: কখনো শুধু `userId`, কখনো দুই id sort করে `id1-id2`, কখনো `channel_<id>` — client-কে সব জানতে হয়।

## 19. Admin access-users (sub-admin ব্যবস্থা)

Helper `isSuperAdminUser` (index.js:19050): `role==="admin"` এবং `isSuperAdmin !== false` এবং `adminPermissions` array না থাকলে super admin।

| Endpoint | Auth |
|---|---|
| `GET /admin/access-users` (19057) | middleware + super admin |
| `GET /admin/search-users?q=` (19081) | middleware + super admin |
| `POST /admin/access-users` (19118) | super admin; `userId` দিলে promote, না হলে `name, email, number, password, role, adminPermissions` দিয়ে নতুন admin/sub-admin তৈরি |
| `PUT /admin/access-users/:id` (19211) | super admin; নিজেকে demote আটকায় |
| `DELETE /admin/access-users/:id` (19261) | super admin; আসলে delete না, role `user`-এ নামিয়ে দেয়; নিজেকে আটকায় |

- এই অংশটা scope-এর মধ্যে সবচেয়ে ঠিকঠাক authorization-ওয়ালা। দুর্বলতা: `adminPermissions` শুধু save হয়, **কোথাও enforce হয় না** (sub-admin আসলে কী করতে পারবে তার check অন্য route-এ নেই — বেশিরভাগ admin route শুধু `role==="admin"` দেখে, sub_admin সেখানে ঢুকতেই পারবে না); permission-এর কোনো নির্দিষ্ট তালিকা/validation নেই; audit log নেই কে কাকে admin বানালো।

## 20. News article ও news portal

| Endpoint | Auth |
|---|---|
| `GET /api/news-articles?category=` (18815) | public; draft বাদে সব |
| `GET /api/admin/news-articles` (18834) | middleware, **role check নেই** — draft সহ সব যেকোনো logged-in user দেখতে পারে |
| `POST /api/admin/news-articles` (18846) | middleware + `role==="admin"`; `title, category, summary, content, image, authorName, isFeatured, status` |
| `PUT /api/admin/news-articles/:id` (18874) | admin |
| `DELETE /api/admin/news-articles/:id` (18901) | admin |
| `GET /api/news-portals` (19301) | public; active গুলো |
| `GET /api/admin/news-portals` (19314) | middleware, role check নেই |
| `POST /api/admin/news-portals` (19327) | middleware, **role check নেই** — যেকোনো user portal যোগ করতে পারে |
| `POST /api/admin/news-portals/seed` (19377) | middleware, role check নেই; `portals[]` bulk |
| `PUT /api/admin/news-portals-reorder` (19403) | middleware, role check নেই; `orderedIds[]` |
| `PUT /api/admin/news-portals/:id` (19427) | middleware, role check নেই |
| `DELETE /api/admin/news-portals/:id` (19466) | middleware, role check নেই |

## 21. Duplicate / ছড়ানো logic-এর তালিকা

1. Auth check: দুটো middleware + প্রায় প্রতি handler-এ manual copy; দুটো secret env নাম (`JWT_SECRET`, `ACCESS_TOKEN_SECRET`)।
2. Password reset-এর 5টা পথ + পুরনো ভাঙা পথ।
3. Like/comment: opinion, admin-post, community post — তিন জায়গায় তিন রকম implementation (community-টাই সঠিক toggle)।
4. Notification shape দুই রকম; notification তৈরির পথ তিনটা (REST helper, socket `sendRequest`, সরাসরি insert)।
5. Unread count-এর দুটো endpoint; opinion delete-এর দুটো endpoint; profile email update-এর দুটো পথ (একটায় OTP, একটায় নেই)।
6. Phone format normalize করার logic register/login/reset/find-এ বারবার copy।
7. Username generate logic register আর profile-এ দুইবার।
8. Block filter logic peoples/search/feed/friends-এ প্রতিবার নতুন করে লেখা।

## 22. v2-এর জন্য এই scope থেকে শিক্ষা (সংক্ষেপ)

- Identity এক জায়গায়: access token ছোট মেয়াদ + refresh rotation + revocation; phone/email একটাই canonical format; verification বাধ্যতামূলক কিনা সিদ্ধান্ত নিয়ে enforce।
- Friend/block/reaction/comment আলাদা table, unique constraint দিয়ে duplicate আটকানো; counter transaction/derived।
- সব "কার হয়ে কাজ" সিদ্ধান্ত token থেকে, body-র id থেকে কখনো না (message, channel, call-history, notification)।
- Socket handshake auth + room membership authorization।
- Admin permission সত্যিকারের RBAC: permission তালিকা define করে প্রতিটা admin route-এ enforce; sub-admin-এর কাজের সীমা স্পষ্ট।
- OTP: hash করে রাখা, attempt/resend limit, rate limit — বিশেষ করে SMS।
- PII কমানো: peoples/search/profile response-এ email/number/location default-এ নয়।
