# FlyBook App-এ Chat + Audio/Video Call — Feasibility Research

তারিখ: 31 Dec 2026 · প্রশ্ন: FlyConnect বাদ দিয়ে FlyBook app-এর (React Native 0.83.1) ভেতরেই WhatsApp-এর মতো incoming call (screen off/locked/killed অবস্থায়ও), CallKeep/CallKit, iOS PushKit, realtime push — আদৌ possible কিনা?

## Verdict

**হ্যাঁ, possible।** বরং FlyBook-এর RN 0.83 FlyConnect-এর 0.76-এর চেয়ে ভালো অবস্থায় আছে। আগেরবার যে সমস্যায় আটকেছিলে, সেটা সম্ভবত library-র পুরনো version + New Architecture-এর সংঘাত — এখন সেই library গুলোর নতুন release এসেছে। তবে "perfectly WhatsApp-এর মতো" JS code দিয়ে হবে না: native wiring (Swift/Kotlin), store declaration, আর আসল device-এ test — এই তিনটা ঠিকমতো করলেই হবে। নিচে প্রমাণসহ বিশ্লেষণ।

## FlyBook app-এর বর্তমান অবস্থা (code যাচাই করা)

- React Native **0.83.1**, React 19.2, New Architecture + Hermes চালু, minSdk 26, target/compile SDK 36, NDK 27, Kotlin 2.1.20
- ইতিমধ্যে আছে: `@notifee/react-native` 9.1.8, Firebase messaging 23.8.6, socket.io-client 4.8.3 — FlyConnect-এর সঙ্গে প্রায় একই version
- AndroidManifest-এ আগেই আছে: `USE_FULL_SCREEN_INTENT`, `FOREGROUND_SERVICE_PHONE_CALL`, `CAMERA`, `RECORD_AUDIO`, `MODIFY_AUDIO_SETTINGS`, `BLUETOOTH_CONNECT`, `WAKE_LOCK` — কেউ আগে calling-এর প্রস্তুতি নিয়েছিল
- `index.js`-এ FCM background handler আছে, কিন্তু ভেতরটা খালি (stub) — call handling ওখানেই বসবে
- নেই: Agora, CallKeep, VoIP push, in-call audio manager; Android-এ `MANAGE_OWN_CALLS` + telecom service ঘোষণা নেই; iOS-এ `voip` + `audio` background mode নেই, AppDelegate Swift-এ PushKit code নেই, entitlements-এ `aps-environment: development` (production-এ বদলাতে হবে)

## Library compatibility (31 Dec 2026 যাচাই)

| Library | FlyConnect-এ ছিল | এখনকার অবস্থা | FlyBook 0.83-এ |
|---|---|---|---|
| react-native-agora | 4.6.2 | 4.6.4, সক্রিয়ভাবে maintained; 4.5.2+ থেকে Android 16KB page-size aligned native lib | ✅ minSdk 24 দরকার, FlyBook-এ 26 আছে |
| react-native-callkeep | 4.3.16 (2024-এর, New Arch-এ Android crash-এর report ছিল) | **4.6.1** নতুন release এসেছে, RN 0.87 + New Architecture-এ tested বলে repo জানাচ্ছে | ✅ তবে spike-এ নিজে build করে যাচাই বাধ্যতামূলক |
| react-native-voip-push-notification | 3.3.3 | একই line চলছে; PushKit→CallKit native report-ই মূল নিয়ম | ✅ AppDelegate-এ native code লাগবে |
| @notifee/react-native | 9.1.8 | FlyBook-এও 9.1.8 | ✅ ইতিমধ্যে আছে |
| Firebase messaging | 23.8.8 | FlyBook-এ 23.8.6 | ✅ ইতিমধ্যে আছে |
| react-native-incall-manager | 4.2.1 | পুরনো; Agora/CallKit audio routing দিয়ে অনেকটা সামলানো যায় | ⚠️ spike-এ যাচাই, দরকার হলে বিকল্প |

মূল শিক্ষা: RN 0.82 থেকে New Architecture বাধ্যতামূলক; পুরনো callkeep 4.3.16 ওই যুগের আগের। এখনকার 4.6.x line সেই যুগের জন্যই তৈরি। অর্থাৎ আগের বাধাটা version-এর ছিল, FlyBook-এর গঠনের না।

## WhatsApp-এর মতো incoming call আসলে যেভাবে কাজ করে

**iOS:** Server APNs VoIP push (PushKit) পাঠায় → app killed থাকলেও iOS app জাগায় → **JS চালু হওয়ার আগেই native Swift code CallKit-এ `reportNewIncomingCall` করে** → lock screen-এ native call UI। Apple-এর কঠোর নিয়ম: VoIP push পেয়ে CallKit-এ report না করলে iOS app terminate করে, বারবার হলে VoIP push বন্ধই করে দেয়। তাই এই অংশ JS-এ করা যাবে না, AppDelegate-এ native লিখতেই হবে।

**Android:** Server high-priority data-only FCM পাঠায় → background handler জাগে → CallKeep (Telecom ConnectionService) / full-screen intent দিয়ে lock screen-এর ওপর incoming call UI। Android 14+ থেকে `USE_FULL_SCREEN_INTENT` default-এ শুধু calling/alarm app-কে দেওয়া হয় — Play Console-এ calling functionality declaration দিতে হবে; অনুমতি না পেলে heads-up notification-এ degrade + user-কে settings-এ পাঠানোর পথ রাখতে হবে।

**Media:** Answer-এর পর দুই পক্ষ Agora channel-এ join করে; audio/video Agora cloud দিয়ে যায়, নিজের server শুধু token + signaling + push।

**সৎ সীমাবদ্ধতা:** Xiaomi/Oppo/Vivo-র মতো aggressive battery management-ওয়ালা ফোনে app force-stop থাকলে কোনো app-ই (WhatsApp-ও না) 100% guarantee দিতে পারে না। WhatsApp-এর সুবিধা হলো OEM whitelist আর বছরের পর বছর tuning। আমাদের লক্ষ্য হবে: সাধারণ অবস্থায় (screen off, locked, background, killed) নির্ভরযোগ্যভাবে ring করা + force-stop হলে missed-call notification।

## ঝুঁকি ও mitigation

1. **CallKeep নতুন version-এর অজানা bug** → আগে ছোট spike branch-এ build + আসল device test, তারপর মূল app-এ merge।
2. **iOS PushKit/CallKit ভুল wiring** → native Swift-এ report, JS শুধু পরে sync; TestFlight-এ আসল iPhone-এ killed-state test বাধ্যতামূলক (simulator-এ CallKit নেই)।
3. **Play Store declaration** (full-screen intent + foreground service type) → calling feature-এর video/demo সহ declaration; FlyBook social app হলেও calling core feature হিসেবে দেখাতে হবে।
4. **APNs key** repo-তে থাকা পুরনো .p8 rotate করে নতুন key, শুধু server-এর secret store-এ।
5. **16KB page size** → Agora 4.5.2+ aligned; বাকি native lib release build-এ ELF alignment check।
6. **Vision Camera-র সঙ্গে camera দখল** → call চলাকালে অন্য camera feature বন্ধ রাখার নিয়ম।
7. **Agora খরচ** → minute হিসেবে বিল; token server থেকে, call duration limit/rate config-এ।

## প্রস্তাবিত proof-of-concept spike (commit করার আগে)

আলাদা branch-এ, মূল app না ছুঁয়ে:
1. Agora 4.6.x + CallKeep 4.6.x + VoIP push বসিয়ে Android + iOS build হয় কিনা
2. দুই আসল device-এ audio + video call (foreground)
3. Screen off / locked / app killed — তিন অবস্থায় incoming call ring করে কিনা (Android + iPhone দুটোতেই)
4. Answer/decline/end, speaker/Bluetooth route, PiP, missed call notification
5. Release build-এ 16KB alignment + Play declaration-এর খসড়া

এই spike পাস করলেই নিশ্চিতভাবে বলা যাবে "হ্যাঁ, FlyBook-এর ভেতরেই হবে" — তার আগে এটা শক্তিশালী সম্ভাবনা, গ্যারান্টি না। Spike-এর জন্য তোমার Mac + আসল Android/iPhone লাগবে; code আমি লিখে দেবো, build/test তোমার device-এ।
