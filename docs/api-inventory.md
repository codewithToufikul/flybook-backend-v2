# FlyBook API Endpoint Inventory (auto-extracted, code থেকে)

মোট route: **392** | Source commit: 4406827 (29 Dec 2026) | Auth column code pattern থেকে অনুমান — handler পড়ে যাচাই করা feature audit ফাইলগুলোই চূড়ান্ত।


## index.js (357 route)

| Method | Path | Line | Auth | Role check | Collections | Body fields |
|---|---|---|---|---|---|---|
| GET | `/ping` | 156 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/health` | 556 | নেই/পাওয়া যায়নি | না |  |  |
| PUT | `/posts/:postId` | 627 | middleware | হ্যাঁ | communityPostsCollection |  |
| DELETE | `/posts/:postId` | 681 | middleware | হ্যাঁ | communityCertificatesCollection, communityChaptersCollection, communityCoursesCollection, communityEnrollmentsCollection, communityExamAttemptsCollection, communityExamsCollection, communityLessonsCollection, communityPostLikesCollection |  |
| POST | `/upload/presigned-url` | 743 | নেই/পাওয়া যায়নি | না |  | fileName, fileType, folder |
| POST | `/upload/s3-direct` | 790 | নেই/পাওয়া যায়নি | না |  | fileType, folder |
| POST | `/upload/audio` | 833 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/courses/:courseId/attempts` | 861 | middleware | হ্যাঁ | communityCoursesCollection, communityExamsCollection, communityPostsCollection, usersCollections |  |
| GET | `/my-communities` | 1170 | handler-এর ভেতরে manual | না | usersCollections |  |
| GET | `/communities/:id/permissions` | 1213 | middleware | না |  |  |
| POST | `/communities/:id/roles/add` | 1241 | middleware | হ্যাঁ | communityCollection, notifyCollections, usersCollections | role, userId |
| PUT | `/api/update-fcm-token` | 1506 | middleware | না | bookCollections, usersCollections | fcmToken |
| POST | `/books/test-reminders` | 1697 | নেই/পাওয়া যায়নি | না | adminPostCollections, bookCollections, communityPostsCollection, coursesCollection, jobsCollection, messagesCollections, notifyCollections, onindoBookCollections |  |
| GET | `/` | 1786 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/health` | 1791 | নেই/পাওয়া যায়নি | না | testCollection |  |
| GET | `/diagnostics` | 1817 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/api/stream/token` | 1917 | middleware | না |  |  |
| POST | `/api/stream/ensure-users` | 1956 | middleware | না |  | userIds |
| POST | `/api/call-history` | 2000 | middleware | হ্যাঁ | communityCollection, messagesCollections, usersCollections | callType, calleeId, callerId, duration, status |
| POST | `/communities/:id/posts` | 2103 | middleware | হ্যাঁ | communityChaptersCollection, communityCoursesCollection, communityExamsCollection, communityLessonsCollection, communityPostsCollection | accessCode, chapters, content, description, title, type, visibility |
| PATCH | `/communities/:id` | 2223 | middleware | না | communityCollection |  |
| GET | `/communities/:id/posts` | 2270 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/posts/:postId/course` | 2317 | নেই/পাওয়া যায়নি | না | communityCoursesCollection |  |
| POST | `/posts/:postId/pin` | 2345 | middleware | হ্যাঁ | communityPostsCollection | pin |
| POST | `/posts/:postId/like` | 2393 | middleware | না | communityPostLikesCollection, communityPostsCollection |  |
| GET | `/posts/:postId/liked` | 2459 | middleware | না | communityPostLikesCollection |  |
| POST | `/courses/:courseId/enroll` | 2486 | middleware | হ্যাঁ | communityCoursesCollection, communityEnrollmentsCollection | userId |
| GET | `/courses/:courseId/enrolled` | 2598 | middleware | না | communityEnrollmentsCollection |  |
| GET | `/courses/:courseId/outline` | 2622 | middleware | না | communityCoursesCollection |  |
| GET | `/courses/:courseId/progress` | 2700 | middleware | না | communityProgressCollection |  |
| GET | `/exams/:examId` | 2732 | middleware | না | communityExamsCollection, communityProgressCollection |  |
| POST | `/exams/:examId/attempt` | 2808 | middleware | না | communityExamAttemptsCollection, communityExamsCollection | answers, audioUrl, identityNumber, proctoring, startedAt, videoUrl |
| GET | `/exams/attempts/:attemptId/answer-sheet` | 2956 | middleware | না | communityExamAttemptsCollection, communityExamsCollection, usersCollections |  |
| GET | `/courses/:courseId/result-sheet` | 3124 | middleware | হ্যাঁ | communityCoursesCollection, communityExamAttemptsCollection, communityExamsCollection, communityPostsCollection, usersCollections |  |
| GET | `/exams/attempts/:attemptId` | 3276 | middleware | হ্যাঁ | communityCoursesCollection, communityExamAttemptsCollection, communityExamsCollection, communityPostsCollection, usersCollections | feedback, score |
| GET | `/exams/attempts/ungraded` | 3414 | middleware | না | communityCertificatesCollection, communityCoursesCollection, communityExamsCollection, communityProgressCollection, usersCollections |  |
| POST | `/community-create` | 3735 | handler-এর ভেতরে manual | না | communityCollection, usersCollections | communityData |
| GET | `/communities` | 3786 | handler-এর ভেতরে manual | না | usersCollections |  |
| POST | `/communities/:id/follow` | 3835 | handler-এর ভেতরে manual | না | communityCollection, communityFollowsCollection, usersCollections |  |
| GET | `/communities/:id/follow-status` | 3892 | handler-এর ভেতরে manual | না | communityFollowsCollection, usersCollections |  |
| GET | `/communities/:id` | 3926 | handler-এর ভেতরে manual | না | communityCollection, usersCollections |  |
| POST | `/api/translate` | 3977 | নেই/পাওয়া যায়নি | না |  | targetLang, text |
| GET | `/search` | 4043 | handler-এর ভেতরে manual | না | usersCollections |  |
| POST | `/users/send-otp` | 4238 | নেই/পাওয়া যায়নি | না | otpCollections, usersCollections | email |
| POST | `/users/verify-otp` | 4338 | নেই/পাওয়া যায়নি | না | otpCollections | email, otp |
| POST | `/api/otp/send-sms` | 4409 | নেই/পাওয়া যায়নি | না | otpCollections | phone |
| POST | `/api/otp/verify-sms` | 4490 | নেই/পাওয়া যায়নি | না | otpCollections | code, phone |
| POST | `/users/register` | 4563 | handler-এর ভেতরে manual | না | notifyCollections, otpCollections, usersCollections |  |
| POST | `/users/login` | 4853 | নেই/পাওয়া যায়নি | না | usersCollections | email, number, password |
| GET | `/profile` | 4952 | handler-এর ভেতরে manual | না | usersCollections |  |
| POST | `/upload` | 5054 | নেই/পাওয়া যায়নি | না | pdfCollections | bookName, category, coverUrl, description, fileSize, pageCount, pdfUrl, uploadMethod, writerName |
| GET | `/pdf-books` | 5120 | নেই/পাওয়া যায়নি | না | pdfCollections |  |
| PUT | `/profile/update` | 5130 | handler-এর ভেতরে manual | না | usersCollections | profileImageUrl |
| PUT | `/profile/cover/update` | 5159 | handler-এর ভেতরে manual | না | usersCollections | coverImageUrl |
| PUT | `/profile/verification` | 5189 | handler-এর ভেতরে manual | না | usersCollections | verificationStatus |
| PUT | `/profile/updateDetails` | 5218 | handler-এর ভেতরে manual | না | usersCollections | currentCity, email, hometown, studies, work |
| PUT | `/api/user/update-name` | 5248 | handler-এর ভেতরে manual | না | usersCollections | firstName, lastName |
| PUT | `/api/user/update-email` | 5295 | handler-এর ভেতরে manual | না | otpCollections, usersCollections | email |
| PUT | `/api/user/update-phone` | 5342 | handler-এর ভেতরে manual | না | usersCollections | number |
| GET | `/api/user-profile/:userId` | 5381 | handler-এর ভেতরে manual | না | bookCollections, usersCollections |  |
| POST | `/api/report-profile` | 5462 | handler-এর ভেতরে manual | না | reportCollections, usersCollections | description, reason, reportedUserId |
| PUT | `/api/user/update-status` | 5600 | handler-এর ভেতরে manual | না | usersCollections | status |
| PUT | `/api/user/change-password` | 5630 | handler-এর ভেতরে manual | না | usersCollections | newPassword, oldPassword |
| GET | `/api/user/find-by-phone` | 5665 | নেই/পাওয়া যায়নি | না | usersCollections |  |
| GET | `/api/user/find-by-email` | 5730 | নেই/পাওয়া যায়নি | না | usersCollections |  |
| POST | `/api/user/forgot-password-otp` | 5774 | নেই/পাওয়া যায়নি | না | otpCollections, usersCollections | email |
| POST | `/api/user/reset-password-otp` | 5835 | নেই/পাওয়া যায়নি | না | otpCollections, usersCollections | email, newPassword, otp |
| POST | `/api/user/reset-password-firebase` | 5885 | নেই/পাওয়া যায়নি | না | usersCollections | firebaseToken, newPassword |
| POST | `/api/user/reset-password-sms` | 5946 | handler-এর ভেতরে manual | না | usersCollections | newPassword, smsVerificationToken |
| POST | `/api/user/reset-password-email` | 6010 | handler-এর ভেতরে manual | না | usersCollections | emailVerificationToken, newPassword |
| POST | `/api/transfer-coins` | 6065 | handler-এর ভেতরে manual | না | coinTransferCollections, usersCollections | amount, receiverUsername, walletType |
| GET | `io` | 6142 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/api/transfer-history` | 6191 | handler-এর ভেতরে manual | না | usersCollections |  |
| GET | `/api/admin/all-coin-transfers` | 6223 | handler-এর ভেতরে manual | না | usersCollections |  |
| GET | `/users/nearby` | 6255 | নেই/পাওয়া যায়নি | না |  |  |
| POST | `/wallet/add-coins` | 6298 | handler-এর ভেতরে manual | না | usersCollections | minutes |
| PUT | `/wallet/update` | 6397 | handler-এর ভেতরে manual | না | usersCollections | flyWallet, wallet |
| PUT | `/admin/wallet/update-user` | 6468 | handler-এর ভেতরে manual | না | usersCollections | flyWallet, userId, wallet |
| GET | `/users/check-username` | 6532 | নেই/পাওয়া যায়নি | না | usersCollections |  |
| GET | `/users/referred` | 6559 | handler-এর ভেতরে manual | না | usersCollections |  |
| GET | `/admin/referrals/history` | 6622 | handler-এর ভেতরে manual | না | usersCollections |  |
| PUT | `/profile/updateDetails/location` | 6827 | handler-এর ভেতরে manual | না | usersCollections | userLocation |
| POST | `/forgot-password` | 6867 | নেই/পাওয়া যায়নি | না | usersCollections | email |
| POST | `/reset-password/:id/:token` | 6896 | নেই/পাওয়া যায়নি | না | usersCollections | password |
| POST | `/api/user/block` | 6926 | handler-এর ভেতরে manual | না | usersCollections | userId |
| POST | `/api/user/unblock` | 6985 | handler-এর ভেতরে manual | না | usersCollections | userId |
| GET | `/api/user/blocked-list` | 7012 | handler-এর ভেতরে manual | না | usersCollections |  |
| GET | `/peoples` | 7042 | handler-এর ভেতরে manual | না | usersCollections |  |
| GET | `/thesis` | 7109 | নেই/পাওয়া যায়নি | না | adminThesisCollections |  |
| POST | `/friend-request/send` | 7120 | handler-এর ভেতরে manual | না | usersCollections | recipientId |
| GET | `/friend-request/received` | 7181 | handler-এর ভেতরে manual | না | usersCollections |  |
| POST | `/friend-request/accept` | 7241 | handler-এর ভেতরে manual | না | usersCollections | acceptId |
| POST | `/friend-request/reject` | 7322 | handler-এর ভেতরে manual | না | usersCollections | senderId |
| POST | `/friend-request/cancel` | 7352 | handler-এর ভেতরে manual | না | usersCollections | recipientId |
| GET | `/friend-request/sended` | 7383 | handler-এর ভেতরে manual | না | usersCollections |  |
| GET | `/all-friends` | 7443 | handler-এর ভেতরে manual | না | usersCollections |  |
| GET | `/api/user-friends/:userId` | 7506 | handler-এর ভেতরে manual | না | usersCollections |  |
| POST | `/friend-request/unfriend` | 7580 | handler-এর ভেতরে manual | না | usersCollections | friendId |
| POST | `/opinion/post` | 7626 | handler-এর ভেতরে manual | না | opinionCollections, usersCollections | postData |
| GET | `/opinion/posts` | 7693 | handler-এর ভেতরে manual | না | usersCollections |  |
| GET | `/api/opinion/fast-posts` | 7751 | handler-এর ভেতরে manual | না | usersCollections |  |
| GET | `/opinion/posts/:id` | 7857 | handler-এর ভেতরে manual | না | opinionCollections |  |
| POST | `/opinion/like` | 7886 | handler-এর ভেতরে manual | না | opinionCollections, usersCollections | postId |
| POST | `/opinion/unlike` | 7946 | handler-এর ভেতরে manual | না | opinionCollections, usersCollections | postId |
| POST | `/opinion/comment` | 7990 | handler-এর ভেতরে manual | না | opinionCollections, usersCollections | comment, postId |
| POST | `/opinion/share` | 8049 | middleware | না | adminPostCollections, opinionCollections, usersCollections | personalMessage, postId, postType |
| POST | `/books/add` | 8147 | handler-এর ভেতরে manual | না | bookCollections, usersCollections | bookAllData |
| GET | `/all-books` | 8184 | handler-এর ভেতরে manual | না | bookCollections |  |
| DELETE | `/books/delete/:bookId` | 8203 | handler-এর ভেতরে manual | না | bookCollections, usersCollections |  |
| POST | `/books/request` | 8277 | handler-এর ভেতরে manual | না | bookCollections, onindoBookCollections, usersCollections | bookId, requestFaceUrl |
| POST | `/books/request/cancel` | 8350 | handler-এর ভেতরে manual | না | bookCollections, onindoBookCollections, usersCollections | bookId |
| POST | `/books/request/accept` | 8418 | handler-এর ভেতরে manual | না | bookCollections, onindoBookCollections, usersCollections | bookId, requestBy |
| POST | `/onindo/books/request/owner-details` | 8486 | middleware | না | onindoBookCollections | bookId, ownerLiveLocation, ownerNote |
| POST | `/books/request/trans` | 8534 | handler-এর ভেতরে manual | না | bookCollections, onindoBookCollections, usersCollections | bookId, date, requestBy, requestName, time |
| POST | `/books/request/confirm` | 8637 | handler-এর ভেতরে manual | না | bookCollections, bookTransCollections, onindoBookCollections, usersCollections | bookId, conditionPhotos, location |
| GET | `/books/trans` | 8797 | handler-এর ভেতরে manual | না | bookTransCollections |  |
| POST | `/books/return` | 8814 | handler-এর ভেতরে manual | না | bookCollections, bookTransCollections, usersCollections | bookId, date, ownerId, requestBy, requestName, time |
| POST | `/onindo/books/request/owner-details` | 8899 | middleware | না | onindoBookCollections | bookId, ownerLiveLocation, ownerNote |
| POST | `/books/return/request` | 8950 | handler-এর ভেতরে manual | না | bookCollections | bookId, ownerId, requestBy, requestName |
| POST | `/books/return/accept` | 8984 | handler-এর ভেতরে manual | না | bookCollections, bookTransCollections | bookId |
| POST | `/books/return/reject` | 9047 | handler-এর ভেতরে manual | না | bookCollections | bookId |
| GET | `/books/journey/:bookId` | 9081 | handler-এর ভেতরে manual | না | bookCollections, usersCollections |  |
| GET | `/books/defaulters` | 9214 | নেই/পাওয়া যায়নি | না | usersCollections |  |
| POST | `/books/onindo/add` | 9320 | handler-এর ভেতরে manual | না | onindoBookCollections, usersCollections | bookAllData |
| GET | `/all-onindo-books` | 9355 | handler-এর ভেতরে manual | না | onindoBookCollections |  |
| DELETE | `/onindo/delete/:bookId` | 9374 | handler-এর ভেতরে manual | না | onindoBookCollections, usersCollections |  |
| POST | `/onindo/books/request` | 9450 | handler-এর ভেতরে manual | না | onindoBookCollections, usersCollections | bookId, requestFaceUrl |
| POST | `/onindo/books/request/cancel` | 9520 | handler-এর ভেতরে manual | না | onindoBookCollections, usersCollections | bookId |
| POST | `/onindo/books/request/trans` | 9585 | handler-এর ভেতরে manual | না | bookTransCollections, onindoBookCollections, usersCollections | bookId, date, requestBy, requestName, time |
| POST | `/onindo/books/request/owner-details` | 9668 | middleware | না | onindoBookCollections | bookId, ownerLiveLocation, ownerNote |
| GET | `/books/onindo/user/:userId` | 9716 | handler-এর ভেতরে manual | না | onindoBookCollections |  |
| DELETE | `/user/delete/:userId` | 9740 | handler-এর ভেতরে manual | না | usersCollections |  |
| DELETE | `/post/delete/:postId` | 9790 | handler-এর ভেতরে manual | না | opinionCollections, usersCollections |  |
| DELETE | `/opinion/delete/:postId` | 9839 | handler-এর ভেতরে manual | না | opinionCollections, usersCollections |  |
| PUT | `/opinion/edit/:postId` | 9889 | handler-এর ভেতরে manual | না | opinionCollections, usersCollections | description |
| POST | `/admin/post` | 9939 | handler-এর ভেতরে manual | না | adminPostCollections, usersCollections | postData |
| POST | `/admin/thesis` | 9971 | handler-এর ভেতরে manual | না | adminThesisCollections, usersCollections | postData |
| POST | `/admin/post-ai` | 10003 | handler-এর ভেতরে manual | না | adminAiPostCollections, usersCollections | postData |
| GET | `/admin/post-ai` | 10035 | নেই/পাওয়া যায়নি | না | adminAiPostCollections |  |
| GET | `/admin/post-ai/:postId` | 10046 | নেই/পাওয়া যায়নি | না | adminAiPostCollections |  |
| DELETE | `/admin/post-ai/:id` | 10058 | handler-এর ভেতরে manual | না | adminAiPostCollections, usersCollections |  |
| PUT | `/admin/post-ai/:id` | 10097 | handler-এর ভেতরে manual | না | adminAiPostCollections, usersCollections | postData |
| GET | `/all-home-books` | 10139 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/api/home/fast-posts` | 10237 | handler-এর ভেতরে manual | না | usersCollections |  |
| GET | `/all-home-post/:id` | 10355 | নেই/পাওয়া যায়নি | না | adminPostCollections |  |
| POST | `/admin-post/like` | 10367 | handler-এর ভেতরে manual | না | adminPostCollections, opinionCollections, usersCollections | postId |
| POST | `/admin-post/comment` | 10417 | handler-এর ভেতরে manual | না | adminPostCollections, usersCollections | comment, postId |
| POST | `/admin-post/unlike` | 10481 | handler-এর ভেতরে manual | না | adminPostCollections, usersCollections | postId |
| POST | `/api/send-message` | 10524 | handler-এর ভেতরে manual | না | messagesCollections, usersCollections | messageText, receoientId, senderId |
| DELETE | `/api/delete-message/:messageId` | 10569 | handler-এর ভেতরে manual | না | messagesCollections, usersCollections |  |
| PUT | `/api/messages/update/:messageId` | 10612 | handler-এর ভেতরে manual | না | messagesCollections, usersCollections | messageText, roomId |
| DELETE | `/api/delete-conversation/:messageId` | 10650 | handler-এর ভেতরে manual | না | messagesCollections, usersCollections |  |
| GET | `/api/chat-users` | 10692 | handler-এর ভেতরে manual | না | messagesCollections, usersCollections |  |
| GET | `/api/messages/unread-count` | 10827 | handler-এর ভেতরে manual | না | messagesCollections, usersCollections |  |
| GET | `/api/messages/:userId` | 10857 | handler-এর ভেতরে manual | না | usersCollections |  |
| GET | `/api/notifications/:userId` | 10911 | handler-এর ভেতরে manual | না | usersCollections |  |
| GET | `/api/notifications/:userId/unread-count` | 10943 | handler-এর ভেতরে manual | না | notifyCollections, usersCollections |  |
| PUT | `/api/notifications/mark-read` | 10975 | handler-এর ভেতরে manual | না | notifyCollections, usersCollections | notificationIds, userId |
| GET | `/api/messages/:userId/unread-count` | 11022 | handler-এর ভেতরে manual | না | messagesCollections, usersCollections |  |
| PUT | `/api/messages/mark-read` | 11054 | handler-এর ভেতরে manual | না | messagesCollections, usersCollections | roomId, senderId, userId |
| DELETE | `/admin-post-delete/:postId` | 11111 | handler-এর ভেতরে manual | না | adminPostCollections, usersCollections |  |
| DELETE | `/admin/category-delete/:categoryId` | 11155 | handler-এর ভেতরে manual | না | homeCategoryCollection, usersCollections |  |
| PUT | `/admin/category-update/:categoryId` | 11193 | handler-এর ভেতরে manual | না | homeCategoryCollection, usersCollections | category |
| PUT | `/admin-post-edit/:postId` | 11238 | handler-এর ভেতরে manual | না | adminPostCollections, usersCollections | message, title |
| POST | `/admin/category-add` | 11286 | handler-এর ভেতরে manual | না | homeCategoryCollection, usersCollections | category |
| GET | `/home-category` | 11323 | নেই/পাওয়া যায়নি | না |  |  |
| PUT | `/pdf-books/:id` | 11346 | handler-এর ভেতরে manual | না | pdfCollections, usersCollections |  |
| DELETE | `/pdf-books/:id` | 11407 | handler-এর ভেতরে manual | না | pdfCollections, usersCollections |  |
| POST | `/notes/add` | 11447 | handler-এর ভেতরে manual | না | noteCollections, usersCollections | content |
| GET | `/notes` | 11495 | handler-এর ভেতরে manual | না | usersCollections |  |
| DELETE | `/notes/:noteId` | 11530 | handler-এর ভেতরে manual | না | noteCollections, usersCollections |  |
| POST | `/add-organizations` | 11575 | middleware | না | organizationCollections | address, description, email, orgName, phone, profileImage, website |
| GET | `/api/v1/organizations` | 11650 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/api/v1/organizations/aprooved` | 11670 | নেই/পাওয়া যায়নি | না |  |  |
| PATCH | `/api/v1/organizations/:id/approve` | 11693 | handler-এর ভেতরে manual | না | organizationCollections, usersCollections | orgType |
| GET | `/api/v1/organizations/:id` | 11742 | নেই/পাওয়া যায়নি | না | organizationCollections |  |
| GET | `/api/v1/organizations/user/:userId` | 11771 | নেই/পাওয়া যায়নি | না |  |  |
| POST | `/organizations/:orgId/sections` | 11795 | handler-এর ভেতরে manual | না | organizationCollections, usersCollections | details, image, title, video |
| DELETE | `/organizations/:orgId/sections/:sectionIndex` | 11859 | handler-এর ভেতরে manual | না | organizationCollections, usersCollections |  |
| PUT | `/organizations/:orgId/sections/:sectionIndex` | 11914 | handler-এর ভেতরে manual | না | organizationCollections, usersCollections | details, image, title, video |
| POST | `/api/v1/activities` | 11980 | handler-এর ভেতরে manual | না | organizationCollections, usersCollections | date, details, image, organizationId, place, title |
| PUT | `/api/v1/events/:activityId` | 12055 | নেই/পাওয়া যায়নি | না | organizationCollections | organizationId |
| GET | `/api/v1/activity/:id` | 12102 | নেই/পাওয়া যায়নি | না | organizationCollections |  |
| GET | `/organizations/activities` | 12119 | নেই/পাওয়া যায়নি | না | communityCollection |  |
| PATCH | `/api/v1/activities/:activityId/transfer-request` | 12194 | middleware | না | organizationCollections | orgId |
| GET | `/api/v1/admin/pending-event-transfers` | 12221 | middleware | না |  |  |
| PATCH | `/api/v1/admin/approve-event-transfer/:activityId` | 12259 | middleware | না | organizationCollections |  |
| PATCH | `/api/v1/admin/reject-event-transfer/:activityId` | 12287 | middleware | না | organizationCollections |  |
| DELETE | `/api/v1/activities/:activityId/:orgId` | 12314 | নেই/পাওয়া যায়নি | না | organizationCollections |  |
| PUT | `/api/v1/activities/:activityId/:orgId` | 12338 | নেই/পাওয়া যায়নি | না | organizationCollections | date, details, image, place, title |
| GET | `/social-organization` | 12372 | নেই/পাওয়া যায়নি | না |  |  |
| POST | `/api/channels` | 12392 | নেই/পাওয়া যায়নি | না | channelsCollection |  |
| GET | `/api/channels` | 12415 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/api/channels/admin` | 12428 | নেই/পাওয়া যায়নি | না |  |  |
| POST | `/api/admin/channels` | 12442 | middleware | না | channelsCollection | avatar, description, isPinned, name, sortOrder |
| PATCH | `/api/admin/channels/:channelId` | 12472 | middleware | না | channelsCollection | avatar, description, isOfficial, isPinned, name, sortOrder, status |
| DELETE | `/api/admin/channels/:channelId` | 12497 | middleware | না | channelsCollection |  |
| PATCH | `/api/channels/:channelId/status` | 12511 | নেই/পাওয়া যায়নি | না | channelsCollection | status |
| GET | `/api/channels/:channelId` | 12534 | নেই/পাওয়া যায়নি | না | channelsCollection |  |
| POST | `/api/channels/:channelId/join` | 12554 | নেই/পাওয়া যায়নি | না | channelsCollection | userId |
| POST | `/api/channels/:channelId/leave` | 12576 | নেই/পাওয়া যায়নি | না | channelsCollection | userId |
| POST | `/api/channels/:channelId/messages` | 12598 | নেই/পাওয়া যায়নি | না | channelMessagesCollection, channelsCollection, opinionCollections | broadcastToFeed, fileName, fileType, fileUrl, senderId, senderName, senderProfileImage, text, timestamp |
| GET | `/api/channels/:channelId/messages` | 12702 | নেই/পাওয়া যায়নি | না |  |  |
| PUT | `/api/channels/:channelId/messages/:messageId` | 12720 | নেই/পাওয়া যায়নি | না | channelMessagesCollection | text |
| GET | `/api/channels/:channelId/messages/:messageId` | 12758 | নেই/পাওয়া যায়নি | না | channelMessagesCollection |  |
| DELETE | `/api/channels/:channelId/messages/:messageId` | 12782 | নেই/পাওয়া যায়নি | না | channelMessagesCollection |  |
| GET | `/books/nearby` | 12806 | নেই/পাওয়া যায়নি | না |  |  |
| POST | `/api/courses` | 12869 | নেই/পাওয়া যায়নি | না | coursesCollection |  |
| GET | `/api/courses` | 12876 | নেই/পাওয়া যায়নি | না | coursesCollection |  |
| POST | `/api/courses/:id/videos` | 12886 | নেই/পাওয়া যায়নি | না | coursesCollection |  |
| DELETE | `/api/courses/:id/videos/:videoIndex` | 12919 | নেই/পাওয়া যায়নি | না | coursesCollection |  |
| DELETE | `/api/courses/:id` | 12957 | নেই/পাওয়া যায়নি | না | coursesCollection |  |
| GET | `/api/courses/:id` | 12976 | নেই/পাওয়া যায়নি | না | coursesCollection |  |
| POST | `/market-seller-request` | 12995 | handler-এর ভেতরে manual | না | sellerCollections, usersCollections | sellerData |
| GET | `/get-market-product` | 13033 | নেই/পাওয়া যায়নি | না | productsCollection |  |
| GET | `/get-product/:productId` | 13046 | নেই/পাওয়া যায়নি | না | productsCollection |  |
| GET | `/get-product-categories` | 13067 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/get-category/:categoryId` | 13080 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/get-product-category` | 13096 | নেই/পাওয়া যায়নি | না | productsCollection |  |
| GET | `/search-products` | 13111 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/cart/:userId` | 13144 | নেই/পাওয়া যায়নি | না | cartsCollection |  |
| POST | `/cart/add` | 13168 | নেই/পাওয়া যায়নি | না | cartsCollection | product, quantity, userId |
| PATCH | `/cart/update` | 13223 | নেই/পাওয়া যায়নি | না | cartsCollection | productId, quantity, userId |
| DELETE | `/cart/remove/:productId` | 13265 | নেই/পাওয়া যায়নি | না | cartsCollection |  |
| POST | `/orders/create` | 13302 | handler-এর ভেতরে manual | না | cartsCollection, ordersCollection, productsCollection, usersCollections |  |
| PATCH | `/payments/:orderId/confirm` | 13548 | নেই/পাওয়া যায়নি | না | ordersCollection |  |
| GET | `/payments/pending/:userId` | 13569 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/payments/confirmed/:userId` | 13590 | নেই/পাওয়া যায়নি | না |  |  |
| PATCH | `/payments/confirm/:orderId` | 13612 | নেই/পাওয়া যায়নি | না | ordersCollection |  |
| POST | `/addresses` | 13627 | নেই/পাওয়া যায়নি | না | addressesCollection | addressData |
| PUT | `/addresses/:id` | 13671 | নেই/পাওয়া যায়নি | না | addressesCollection | addressData |
| GET | `/addresses/:userId` | 13727 | নেই/পাওয়া যায়নি | না |  |  |
| DELETE | `/addresses/:id` | 13752 | নেই/পাওয়া যায়নি | না | addressesCollection |  |
| GET | `/seller-requests` | 13781 | handler-এর ভেতরে manual | না | usersCollections |  |
| PATCH | `/seller-requests/:id` | 13805 | handler-এর ভেতরে manual | না | sellerCollections, usersCollections | status |
| GET | `/sellers` | 13836 | handler-এর ভেতরে manual | না | usersCollections |  |
| PATCH | `/sellers/:id/suspend` | 13867 | handler-এর ভেতরে manual | না | sellerCollections, usersCollections |  |
| GET | `/sellers/:id` | 13907 | নেই/পাওয়া যায়নি | না | sellerCollections |  |
| GET | `/sellers/check/:userId` | 13922 | নেই/পাওয়া যায়নি | না | sellerCollections |  |
| GET | `/seller-request/:userId` | 13945 | নেই/পাওয়া যায়নি | না | sellerCollections |  |
| POST | `/add-seller-product` | 13963 | handler-এর ভেতরে manual | না | productsCollection |  |
| GET | `/get-seller-products` | 13979 | handler-এর ভেতরে manual | না | usersCollections |  |
| DELETE | `/delete-product/:id` | 14007 | handler-এর ভেতরে manual | না | productsCollection, usersCollections |  |
| PUT | `/update-product/:id` | 14048 | নেই/পাওয়া যায়নি | না | ordersCollection, productsCollection, usersCollections |  |
| GET | `/seller/orders/:vendorId` | 14112 | নেই/পাওয়া যায়নি | না |  |  |
| PUT | `/seller/orders/:orderId/item/:itemId` | 14132 | নেই/পাওয়া যায়নি | না | ordersCollection | status |
| GET | `/seller-payments` | 14217 | handler-এর ভেতরে manual | না | usersCollections |  |
| POST | `/seller-withdraw` | 14264 | handler-এর ভেতরে manual | না | sellerCollections, usersCollections, withdrawsCollection | amount, method, methodDetails |
| GET | `/seller-withdraw-history` | 14346 | handler-এর ভেতরে manual | না | sellerCollections, usersCollections |  |
| PUT | `/seller/profile` | 14369 | middleware | না | sellerCollections | bankAccountNumber, bankName, businessAddress, businessName, businessType, mobilePaymentNumber, mobilePaymentProvider |
| PUT | `/seller/profile` | 14407 | middleware | না | sellerCollections | bankAccountNumber, bankName, businessAddress, businessName, businessType, mobilePaymentNumber, mobilePaymentProvider |
| POST | `/user-withdraw` | 14445 | handler-এর ভেতরে manual | না | pointWithdrawCollection, usersCollections | amount, method, methodDetails |
| GET | `/user-withdraw-history` | 14499 | handler-এর ভেতরে manual | না | usersCollections |  |
| GET | `/get-admin-products` | 14518 | handler-এর ভেতরে manual | না | usersCollections |  |
| DELETE | `/delete-admin-product/:id` | 14546 | handler-এর ভেতরে manual | না | productsCollection, usersCollections |  |
| PUT | `/update-admin-product/:id` | 14585 | নেই/পাওয়া যায়নি | না | productsCollection |  |
| POST | `/add-admin-category` | 14609 | handler-এর ভেতরে manual | না | usersCollections | name |
| PUT | `/update-admin-category/:id` | 14654 | handler-এর ভেতরে manual | না | usersCollections | name |
| DELETE | `/delete-admin-category/:id` | 14697 | handler-এর ভেতরে manual | না | usersCollections |  |
| GET | `/admin-products/orders` | 14735 | handler-এর ভেতরে manual | না | usersCollections |  |
| PATCH | `/admin-products/orders/:orderId/status` | 14760 | handler-এর ভেতরে manual | না | ordersCollection, usersCollections | status |
| PATCH | `/admin-products/orders/:orderId/payment` | 14797 | handler-এর ভেতরে manual | না | ordersCollection, usersCollections | adminNote, advanceDeliveryAmount, coinsUsed, deliveryCharges, dueAtDelivery, paymentMethod, status, subtotal, totalAmount |
| GET | `/admin-wallate-withdrawData` | 14859 | handler-এর ভেতরে manual | না | usersCollections |  |
| GET | `/admin-withdrawData` | 14882 | handler-এর ভেতরে manual | না | usersCollections |  |
| PATCH | `/admin-withdraw/:withdrawId/status` | 14904 | handler-এর ভেতরে manual | না | currentCollection, pointWithdrawCollection, usersCollections, withdrawsCollection | status |
| GET | `io` | 14967 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/seller/banner-requests/:sellerId` | 14980 | handler-এর ভেতরে manual | না | usersCollections |  |
| POST | `/seller/banner-request` | 15003 | handler-এর ভেতরে manual | না | bannersCollection, usersCollections |  |
| PATCH | `/seller/banner-request/:bannerId` | 15038 | handler-এর ভেতরে manual | না | bannersCollection, usersCollections | ctaLink, ctaText, description, image, title |
| DELETE | `/seller/banner-request/:bannerId` | 15082 | handler-এর ভেতরে manual | না | bannersCollection, usersCollections |  |
| GET | `/admin/banner-requests` | 15111 | handler-এর ভেতরে manual | না | usersCollections |  |
| PATCH | `/admin/banner-request/:id/status` | 15134 | handler-এর ভেতরে manual | না | bannersCollection, usersCollections | status |
| GET | `/user-all/orders/:userId` | 15169 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/home-banners` | 15187 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/products/latest` | 15201 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/products/most-popular-category` | 15216 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/products/top-rated` | 15255 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/products/featured` | 15270 | নেই/পাওয়া যায়নি | না |  |  |
| POST | `/employers/apply` | 15286 | middleware | না | employersCollection |  |
| GET | `/employers/status` | 15329 | middleware | হ্যাঁ | employersCollection |  |
| GET | `/admin/employers/requests` | 15349 | middleware | না | employersCollection |  |
| PATCH | `/admin/employers/:id/reject` | 15399 | middleware | না | employersCollection | reason |
| POST | `/jobs` | 15439 | middleware | না | employersCollection, jobsCollection | category, deadline, description, experienceLevel, jobType, location, salaryMax, salaryMin, skills, title |
| GET | `/jobs` | 15499 | নেই/পাওয়া যায়নি | না | jobsCollection |  |
| GET | `/jobs/:id` | 15545 | নেই/পাওয়া যায়নি | না | jobsCollection |  |
| PATCH | `/jobs/:id` | 15568 | middleware | না | jobsCollection |  |
| POST | `/jobs/:id/apply` | 15613 | middleware | না | jobApplicationsCollection, jobsCollection | coverLetter, cvUrl |
| GET | `/my-applications` | 15657 | middleware | না |  |  |
| GET | `/employer/jobs` | 15684 | middleware | না | employersCollection, jobsCollection |  |
| POST | `/projects` | 15757 | middleware | না | projectsCollection | budget, budgetType, category, deadline, description, skills, title |
| GET | `/projects` | 15801 | নেই/পাওয়া যায়নি | না | projectsCollection |  |
| GET | `/projects/:id` | 15882 | নেই/পাওয়া যায়নি | না | projectsCollection, usersCollections |  |
| POST | `/projects/:id/proposals` | 15929 | middleware | না | projectsCollection, proposalsCollection | coverLetter, deliveryTime, hourlyRate, proposedPrice |
| GET | `/projects/:id/proposals` | 15997 | middleware | না | projectsCollection |  |
| PATCH | `/proposals/:id/status` | 16040 | middleware | না | projectsCollection, proposalsCollection | status |
| GET | `/client/projects` | 16106 | middleware | না |  |  |
| GET | `/freelancer/proposals` | 16122 | middleware | না |  |  |
| GET | `/products/high-discounts` | 16149 | নেই/পাওয়া যায়নি | না |  |  |
| POST | `/upload/video` | 16186 | নেই/পাওয়া যায়নি | না |  |  |
| DELETE | `/upload/video/:publicId` | 16215 | নেই/পাওয়া যায়নি | না | testCollection |  |
| POST | `/api/social-response/complaint` | 16267 | নেই/পাওয়া যায়নি | না | socialComplaintsCollection | email, location, message, name, phone, priority |
| POST | `/api/social-response/apply` | 16314 | middleware | না | socialProfessionalsCollection | type |
| GET | `/api/social-response/professionals` | 16344 | নেই/পাওয়া যায়নি | না |  |  |
| POST | `/api/social-response/book` | 16424 | middleware | না | conversationsCollection, socialAppointmentsCollection, socialProfessionalsCollection, usersCollections | date, professionalId, reason, time |
| GET | `/api/prescriptions/incoming` | 16764 | middleware | না |  |  |
| POST | `/api/prescriptions/incoming/:id/respond` | 16784 | middleware | না | hospitalVaultTransfersCol, prescriptionsCollection | action |
| GET | `/api/prescriptions` | 16855 | middleware | না |  |  |
| POST | `/api/prescriptions` | 16869 | middleware | না | prescriptionsCollection | date, description, doctorHospitalName, fileType, fileUrl, title |
| DELETE | `/api/prescriptions/:id` | 16894 | middleware | না | prescriptionsCollection |  |
| GET | `/api/vault-alarms` | 16914 | middleware | না |  |  |
| POST | `/api/vault-alarms` | 16927 | middleware | না | vaultAlarmsCollection | imageUrl, medicineName, message, slots, title |
| PATCH | `/api/vault-alarms/:id/toggle` | 16968 | middleware | না | vaultAlarmsCollection |  |
| DELETE | `/api/vault-alarms/:id` | 16987 | middleware | না | notifyCollections, vaultAlarmsCollection |  |
| GET | `/api/prescriptions/patient/:patientId` | 17066 | middleware | না | messagesCollections, notifyCollections, socialAppointmentsCollection, socialProfessionalsCollection, usersCollections | limit |
| GET | `/admin/communities` | 17543 | middleware | না | communityCoursesCollection, communityFollowsCollection, communityPostsCollection, usersCollections |  |
| GET | `/admin/communities/:id/details` | 17596 | middleware | না | communityChaptersCollection, communityCollection, communityCoursesCollection, communityEnrollmentsCollection, communityLessonsCollection, communityPostLikesCollection, usersCollections |  |
| DELETE | `/admin/communities/:id` | 17706 | middleware | না | communityCertificatesCollection, communityChaptersCollection, communityCollection, communityCoursesCollection, communityEnrollmentsCollection, communityExamAttemptsCollection, communityExamsCollection, communityFollowsCollection |  |
| PATCH | `/admin/communities/:id/verify` | 17786 | middleware | না | communityCollection |  |
| DELETE | `/admin/posts/:postId` | 17828 | middleware | না | communityCertificatesCollection, communityChaptersCollection, communityCoursesCollection, communityEnrollmentsCollection, communityExamAttemptsCollection, communityExamsCollection, communityLessonsCollection, communityPostLikesCollection |  |
| GET | `/admin/communities/stats` | 17885 | middleware | না | communityCollection, communityCoursesCollection, communityEnrollmentsCollection, communityFollowsCollection, communityPostsCollection |  |
| POST | `/api/locations` | 17935 | middleware | না | locationsCollection | area, coordinates, district, division, googleMapsUrl, thana, union |
| GET | `/api/locations` | 18024 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/api/locations/hierarchy` | 18041 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/api/locations/:id` | 18100 | নেই/পাওয়া যায়নি | না | locationsCollection |  |
| PUT | `/api/locations/:id` | 18129 | middleware | না | locationsCollection | area, coordinates, district, division, googleMapsUrl, status, thana, union |
| DELETE | `/api/locations/:id` | 18209 | middleware | না | locationsCollection |  |
| POST | `/api/shops` | 18252 | middleware | না | shopsCollection | contactNumber, mapLocation, paymentPercentage, shopCategory, shopImage, shopLocationId, shopName, shopOwnerName |
| POST | `/api/shops/user-add` | 18310 | middleware | না | shopsCollection | contactNumber, mapLocation, paymentPercentage, shopCategory, shopImage, shopLocationId, shopName, shopOwnerName |
| GET | `/api/shops` | 18363 | নেই/পাওয়া যায়নি | না |  |  |
| PUT | `/api/shops/:id` | 18405 | middleware | হ্যাঁ | shopsCollection | contactNumber, mapLocation, paymentPercentage, shopCategory, shopImage, shopLocationId, shopName, shopOwnerName, status |
| POST | `/api/shops/:id/products` | 18486 | middleware | না | shopProductsCollection, shopsCollection |  |
| GET | `/api/shops/:id/products` | 18540 | নেই/পাওয়া যায়নি | না |  |  |
| DELETE | `/api/shops/products/:productId` | 18558 | middleware | না | shopProductsCollection, shopsCollection |  |
| DELETE | `/api/shops/:id` | 18590 | middleware | হ্যাঁ | shopsCollection |  |
| POST | `/api/shops/:id/posts` | 18627 | middleware | হ্যাঁ | shopPostsCollection, shopsCollection | content, images |
| GET | `/api/shops/posts/feed` | 18683 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/api/shops/:id/posts` | 18751 | নেই/পাওয়া যায়নি | না |  |  |
| DELETE | `/api/shops/posts/:postId` | 18769 | middleware | হ্যাঁ | shopPostsCollection, shopsCollection |  |
| GET | `/api/news-articles` | 18815 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/api/admin/news-articles` | 18834 | middleware | না |  |  |
| POST | `/api/admin/news-articles` | 18846 | middleware | না | newsArticlesCollection | authorName, category, content, image, isFeatured, status, summary, title |
| PUT | `/api/admin/news-articles/:id` | 18874 | middleware | না | newsArticlesCollection | authorName, category, content, image, isFeatured, status, summary, title |
| DELETE | `/api/admin/news-articles/:id` | 18901 | middleware | না | newsArticlesCollection |  |
| POST | `/api/ai-assistant` | 18917 | নেই/পাওয়া যায়নি | হ্যাঁ |  | history, message |
| GET | `/api/v1/auth/verify-sso-token` | 19010 | handler-এর ভেতরে manual | হ্যাঁ | usersCollections |  |
| GET | `/admin/access-users` | 19057 | middleware | হ্যাঁ |  |  |
| GET | `/admin/search-users` | 19081 | middleware | হ্যাঁ |  |  |
| POST | `/admin/access-users` | 19118 | middleware | হ্যাঁ | usersCollections | adminPermissions, email, name, number, password, role, userId |
| PUT | `/admin/access-users/:id` | 19211 | middleware | হ্যাঁ | usersCollections | adminPermissions, role |
| DELETE | `/admin/access-users/:id` | 19261 | middleware | হ্যাঁ | usersCollections |  |
| GET | `/api/news-portals` | 19301 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/api/admin/news-portals` | 19314 | middleware | না |  |  |
| POST | `/api/admin/news-portals` | 19327 | middleware | না | newsPortalsCollection | accentColor, banglaName, category, isPinned, logo, name, sortOrder, tagline, url |
| POST | `/api/admin/news-portals/seed` | 19377 | middleware | না | newsPortalsCollection | portals |
| PUT | `/api/admin/news-portals-reorder` | 19403 | middleware | না | newsPortalsCollection | orderedIds |
| PUT | `/api/admin/news-portals/:id` | 19427 | middleware | না | newsPortalsCollection | accentColor, banglaName, category, isActive, isPinned, logo, name, sortOrder, tagline, url |
| DELETE | `/api/admin/news-portals/:id` | 19466 | middleware | না | newsPortalsCollection |  |

## modules/epsPayment/epsRoutes.js (4 route)

| Method | Path | Line | Auth | Role check | Collections | Body fields |
|---|---|---|---|---|---|---|
| POST | `/initiate` | 25 | middleware | না | epsTransactionsCollection, usersCollection | orderData, paymentType |
| GET | `/callback` | 188 | নেই/পাওয়া যায়নি | না | cartsCollection, epsTransactionsCollection, ordersCollection, productsCollection, usersCollection |  |
| GET | `/status/:merchantTransactionId` | 418 | নেই/পাওয়া যায়নি | না | epsTransactionsCollection |  |
| POST | `/complete-from-client` | 443 | নেই/পাওয়া যায়নি | না | cartsCollection, epsTransactionsCollection, ordersCollection, productsCollection, usersCollection | merchantTransactionId |

## modules/myHospital/hospitalPortalRoutes.js (20 route)

| Method | Path | Line | Auth | Role check | Collections | Body fields |
|---|---|---|---|---|---|---|
| POST | `/register` | 40 | নেই/পাওয়া যায়নি | না | hospitalsCol |  |
| POST | `/login` | 152 | নেই/পাওয়া যায়নি | না | hospitalsCol | email, password |
| GET | `/me` | 278 | middleware | না | hospitalsCol |  |
| GET | `/stats` | 298 | middleware | না | hospitalDoctorsCol |  |
| GET | `/tickets` | 367 | middleware | না |  |  |
| GET | `/tickets/verify/:identifier` | 426 | middleware | না | hospitalTicketsCol |  |
| PATCH | `/tickets/:id/status` | 468 | middleware | না | hospitalTicketsCol | remarks, status |
| GET | `/doctors` | 523 | middleware | না |  |  |
| POST | `/doctors` | 537 | middleware | না | hospitalDoctorsCol, hospitalsCol |  |
| PUT | `/doctors/:id` | 605 | middleware | না | hospitalDoctorsCol |  |
| DELETE | `/doctors/:id` | 642 | middleware | না | hospitalDoctorsCol |  |
| PATCH | `/profile` | 662 | middleware | না | hospitalsCol |  |
| GET | `/admin/hospitals` | 713 | নেই/পাওয়া যায়নি | না |  |  |
| GET | `/admin/hospitals/:id` | 770 | নেই/পাওয়া যায়নি | না | hospitalDoctorsCol, hospitalTicketsCol, hospitalsCol |  |
| PUT | `/admin/hospitals/:id` | 794 | নেই/পাওয়া যায়নি | না | hospitalsCol |  |
| DELETE | `/admin/hospitals/:id` | 861 | নেই/পাওয়া যায়নি | না | hospitalDoctorsCol, hospitalsCol |  |
| PATCH | `/admin/hospitals/:id/status` | 884 | নেই/পাওয়া যায়নি | না | hospitalsCol, usersCol | remarks, status |
| GET | `/vault/search` | 1012 | middleware | না |  |  |
| GET | `/vault/patient/:username` | 1091 | middleware | না |  |  |
| POST | `/vault/send-report` | 1146 | middleware | না | hospitalMessagesCol, hospitalVaultTransfersCol, hospitalsCol | date, description, fileType, fileUrl, title, username |

## modules/myHospital/myHospitalRoutes.js (11 route)

| Method | Path | Line | Auth | Role check | Collections | Body fields |
|---|---|---|---|---|---|---|
| GET | `/hospitals-and-doctors` | 161 | নেই/পাওয়া যায়নি | না | hospitalDoctorsCol, hospitalsCol |  |
| POST | `/conversations/init` | 180 | middleware | না | hospitalConversationsCol, hospitalMessagesCol | initialMessage, locationPreference, problemCategory |
| GET | `/conversations/my-active` | 246 | middleware | না | hospitalConversationsCol |  |
| GET | `/conversations/:id/messages` | 269 | middleware | হ্যাঁ | hospitalConversationsCol, hospitalMessagesCol |  |
| POST | `/conversations/:id/messages` | 312 | middleware | হ্যাঁ | hospitalConversationsCol, hospitalMessagesCol | messageType, metadata, text |
| GET | `/tickets/my-tickets` | 368 | middleware | না |  |  |
| GET | `/tickets/:id` | 385 | middleware | না | hospitalTicketsCol |  |
| GET | `/admin/conversations` | 405 | middleware | না |  |  |
| GET | `/admin/user-summary/:userId` | 439 | middleware | না | usersCol |  |
| POST | `/admin/tickets/generate` | 489 | middleware | না | hospitalConversationsCol, hospitalMessagesCol, hospitalTicketsCol, hospitalsCol, usersCol | hospitalCode, patientUsername, userName |
| PATCH | `/admin/conversations/:id/status` | 709 | middleware | না | hospitalConversationsCol | status |