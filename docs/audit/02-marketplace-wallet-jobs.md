# FlyBook Backend Audit 02 — Marketplace, Wallet, Payment, Jobs/Freelance, Upload

> Scope: `fly-book-server` commit `4406827`-এর `index.js` ও `modules/epsPayment/` read-only audit। Existing repo-তে কোনো code change করা হয়নি। Secret-এর value কোথাও লেখা হয়নি, শুধু env var-এর নাম।
> মোট **21টা feature, প্রায় 117টা endpoint** (duplicate `PUT /seller/profile` সহ; checkout-সংক্রান্ত address endpoint ধরা হয়েছে)।
> যেখানে code থেকে নিশ্চিত হওয়া যায়নি, সেখানে "অনুমান/অজানা" বলে label করা হয়েছে।

## 0. Collection ও মূল ধারণা

| Collection | কাজ |
|---|---|
| `usersCollections` | User + দুই balance: `wallet` (cash, টাকা) ও `flyWallet` (coin/point), embedded `walletTransactions[]`, referral field |
| `productsCollection` | Marketplace product (seller + admin দুটোই) |
| `productsCategories` | Marketplace category (`name`) |
| `homeCategoryCollection` | Home screen category — marketplace category থেকে আলাদা system |
| `cartsCollection` | User প্রতি এক cart, embedded `items[]` (product snapshot) |
| `ordersCollection` | Order, embedded `items[]`, `shippingInfo`, payment/order status |
| `addressesCollection` | Delivery address |
| `sellerCollections` | Seller request/profile (status: pending/approved/rejected/suspended) |
| `withdrawsCollection` | Seller withdraw request |
| `pointWithdrawCollection` | সাধারণ user-এর cash withdraw request |
| `bannersCollection` | Seller banner request (pending/approved/rejected) |
| `coinTransferCollections` | User-to-user transfer log |
| `epsTransactionsCollection` | EPS pending/completed transaction + পুরো `orderData` snapshot |
| `shopsCollection` / `shopProductsCollection` / `shopPostsCollection` | "Wallet shop" directory — marketplace থেকে আলাদা catalog |
| `employersCollection` / `jobsCollection` / `jobApplicationsCollection` | Employer verification, job, application |
| `projectsCollection` / `proposalsCollection` | Freelance project ও proposal |
| `pdfCollections` | PDF book metadata (`POST /upload`) |

**মূল business সংখ্যা (code-এ যেমন আছে):**

- `COIN_TO_TAKA_RATE = 1` — **1 coin = 1 টাকা** (`index.js:1541`, `epsRoutes.js:5`)। অর্থাৎ coin কার্যত টাকার সমান মূল্যের।
- Browsing reward: **1 minute = 1.6 coin** (`index.js:6339` আশেপাশে, `minutes * 1.6`)।
- Order-এ coin ব্যবহার: product-এর `coinUsagePercentage`, না থাকলে default **30%**; coin অবশ্যই **100-এর multiple**।
- Coin ব্যবহার করলে plain COD নিষেধ — delivery charge EPS দিয়ে advance দিতে হয়।
- EPS online amount কমপক্ষে **1 BDT**।
- Seller ও user withdraw minimum **10 BDT**।
- Seller earning = delivered item-এর `price × quantity` যোগফল; **commission/delivery charge কাটার কোনো code নেই**।
- Referral-এ coin/cash bonus দেওয়ার কোনো code পাওয়া যায়নি — শুধু সম্পর্ক (`referrerId`) আর notification।

---

## 1. Product discovery, search ও category

**Business purpose:** Marketplace-এর public catalog browse/search।

| Endpoint | Auth | বিবরণ |
|---|---|---|
| `GET /get-market-product` (13033) | নেই | সব product, pagination নেই |
| `GET /get-product/:productId` (13046) | নেই | এক product |
| `GET /get-product-categories` (13067) | নেই | সব marketplace category |
| `GET /get-category/:categoryId` (13080) | নেই | এক category (না থাকলে `category: null` সহ 200) |
| `GET /get-product-category?category=` (13096) | নেই | Category নাম ধরে product |
| `GET /search-products?q=` (13111) | নেই | title/description/category regex search, limit 50 |
| `GET /products/latest` (15201) | নেই | createdAt desc, limit 10 |
| `GET /products/most-popular-category` (15216) | নেই | সবচেয়ে বেশি product-ওয়ালা category-র 20টা |
| `GET /products/top-rated` (15255) | নেই | `rating >= 4.5`, limit 10 |
| `GET /products/featured` (15270) | নেই | `isFeatured: true`, limit নেই |
| `GET /products/high-discounts` (16149) | নেই | `(price-discountPrice)/price` হিসেবে top 5 |
| `GET /home-category` (11323) | নেই | Home category list |

**Bug/security:**

- Product document যেমন আছে তেমনই return হয় — ভেতরে `vendorId`সহ seller-এর দেওয়া যেকোনো field থাকলে public। Suspended seller-এর product বা stock-শেষ product filter করা হয় না।
- Search-এ user input সরাসরি `$regex`-এ যায় (`index.js:13111`) — regex injection/ReDoS সম্ভব, escape করা হয় না।
- বেশিরভাগ list-এ pagination নেই — catalog বড় হলে response ভারী হবে।

## 2. Admin product ও category management

| Endpoint | Auth | Body | বিবরণ |
|---|---|---|---|
| `GET /get-admin-products` (14518) | manual JWT + `role==="admin"` | — | সব product |
| `DELETE /delete-admin-product/:id` (14546) | manual JWT + admin | — | যেকোনো product delete |
| `PUT /update-admin-product/:id` (14585) | **নেই** | পুরো body `$set` | ⚠️ Login ছাড়াই যেকোনো product-এর price/stock/field বদলানো যায় |
| `POST /add-admin-category` (14609) | manual JWT + admin | `name` | Duplicate নাম check আছে |
| `PUT /update-admin-category/:id` (14654) | manual JWT + admin | `name` | Rename (product-এর category string update হয় না) |
| `DELETE /delete-admin-category/:id` (14697) | manual JWT + admin | — | Delete |
| `POST /admin/category-add` (11286) | manual JWT + admin | `category` object | Home category যোগ |
| `PUT /admin/category-update/:categoryId` (11193) | manual JWT + admin | `category` | Home category update |
| `DELETE /admin/category-delete/:categoryId` (11155) | manual JWT + admin | — | Home category delete |

**Finding:** দুইটা আলাদা category system (`productsCategories` বনাম `homeCategoryCollection`) — v2-তে এক করা উচিত কিনা product decision দরকার। Category rename/delete-এ product-এর `category` string orphan হয়ে যায়। Admin check প্রায় সব জায়গায় handler-এর ভেতরে copy-paste manual JWT — একটা বাদ পড়লেই hole, যেমন `update-admin-product`-এ পড়েছে।

## 3. Seller onboarding ও profile

| Endpoint | Auth | Body | Rule |
|---|---|---|---|
| `POST /market-seller-request` (12995) | manual JWT | `sellerData` (মুক্ত object) | `status:"pending"` বসিয়ে insert; duplicate request check নেই |
| `GET /seller-requests` (13781) | JWT + admin | — | সব request |
| `PATCH /seller-requests/:id` (13805) | JWT + admin | `status` | যেকোনো status string বসানো যায়, enum validation নেই |
| `GET /sellers` (13836) | JWT + admin | — | শুধু approved |
| `PATCH /sellers/:id/suspend` (13867) | JWT + admin | — | `status:"suspended"` |
| `GET /sellers/:id` (13907) | **নেই** | — | ⚠️ পুরো seller document public — profile-এ bank account/mobile payment number থাকলে সেটাও |
| `GET /sellers/check/:userId` (13922) | নেই | — | Approved seller কিনা + পুরো document |
| `GET /seller-request/:userId` (13945) | নেই | — | অন্যের request status/document IDOR |
| `PUT /seller/profile` (14369 ও 14407) | `verifyToken` middleware | businessName/Type/Address, mobilePaymentProvider/Number, bankName/AccountNumber | **একই route হুবহু দুইবার** — দ্বিতীয়টা dead code |

**Finding:** `sellerData` spread করে insert হয় — validation নেই, client ইচ্ছামতো field ঢোকাতে পারে (`status`/`userId` পরে overwrite হয় বলে ওই দুটো নিরাপদ)। এক user একাধিক seller request পাঠাতে পারে; পরে `findOne({userId})` কোনটা ধরবে অনিশ্চিত। Suspended seller-এর product/order flow বন্ধ করার কোনো check অন্য route-এ নেই।

## 4. Seller product CRUD

| Endpoint | Auth | বিবরণ |
|---|---|---|
| `POST /add-seller-product` (13963) | ⚠️ শুধু token **আছে কিনা**, verify করা হয় না | পুরো `req.body` product হিসেবে insert — যেকোনো ভুয়া token দিয়েই হয় |
| `GET /get-seller-products` (13979) | manual JWT | `vendorId === user._id.toString()` ধরে নিজের product |
| `DELETE /delete-product/:id` (14007) | manual JWT + ownership | নিজের product-ই শুধু delete হয় — এই scope-এর ভালো উদাহরণ |
| `PUT /update-product/:id` (14048) | **নেই** | ⚠️ Login ছাড়া যেকোনো product-এর যেকোনো field (`price`, `stock`, `rating`, `isFeatured`, `coinUsagePercentage`, `vendorId`) বদলানো যায় |

**Finding:** Product schema বলে কিছু নেই — price/stock/rating/featured সব client-নিয়ন্ত্রিত। Approved seller কিনা product যোগের সময় check হয় না। এটা সরাসরি টাকার ঝুঁকি: দাম বদলে order, rating/featured বদলে discovery manipulation।

## 5. Cart

| Endpoint | Auth | Body |
|---|---|---|
| `GET /cart/:userId` (13144) | **নেই** | — |
| `POST /cart/add` (13168) | **নেই** | `userId, product{...}, quantity` |
| `PATCH /cart/update` (13223) | **নেই** | `userId, productId, quantity` |
| `DELETE /cart/remove/:productId?userId=` (13265) | **নেই** | — |

**Rule:** একই product + `selectedSize` + `selectedColor` হলে quantity বাড়ে, নাহলে নতুন item push। Cart item হলো client পাঠানো product-এর পুরো snapshot (price সহ)।

**Finding:** পুরো cart unauthenticated IDOR — অন্যের `userId` জানলেই তার cart দেখা/বদলানো/মোছা যায়। Quantity negative/zero validation নেই (`cart/add`-এ negative quantity দিলে quantity কমে যাবে)। Variant update-এ Mongo positional `$` প্রথম match-টাই বদলায় — একই product-এর অন্য variant ভুল করে বদলে যেতে পারে।

## 6. Order তৈরি (COD + coin hybrid) ও address

`POST /orders/create` (13302), manual JWT। Body: `items[], shippingInfo, totalAmount, subtotal, deliveryCharges, totalProducts, deliveryChargePerProduct, paymentMethod, orderSource, coinsUsed`।

**Business rule (code অনুযায়ী):**

1. `coinsUsed > 0` আর `paymentMethod === "COD"` হলে reject — coin নিলে delivery charge EPS advance বাধ্যতামূলক।
2. সর্বোচ্চ coin: প্রতি item-এ `item.price × quantity × coinUsagePercentage%` (default 30%), `COIN_TO_TAKA_RATE=1`।
3. Coin 100-এর multiple, balance যথেষ্ট হতে হবে।
4. Mongo transaction-এর ভেতরে: coin deduct (`flyWallet >= coinsUsed` guard সহ) + `walletTransactions` debit entry + order insert + প্রতি item-এ `stock -= quantity` + cart খালি। এই scope-এ এটাই সবচেয়ে ঠিকঠাক atomic flow।
5. পুরো টাকা coin-এ গেলে `paymentMethod:"FlyWallet", paymentStatus:"paid"`; নাহলে `paymentStatus:"pending"`, `orderStatus:"pending"`। Breakdown: FullCoins/Hybrid/CashOnly।

**Finding:**

- ⚠️ **দাম client-এর কথা বিশ্বাস করে:** `totalAmount`, `subtotal`, `deliveryCharges`, item-এর `price` — কোনোটাই DB product-এর দামের সঙ্গে মেলানো হয় না। Coin limit-ও client-এর `item.price` দিয়ে হিসাব হয়। কম দাম পাঠিয়ে কম টাকায় order করা যায় (অনুমান নয়, code-এ server-side price recalculation নেই)।
- Stock check নেই — stock-এর চেয়ে বেশি order হলে stock negative হয়ে যায়; একই product দুইবার থাকলে double deduct।
- `item.productId` না থাকলে stock update-এ `new ObjectId(undefined)` throw করে পুরো transaction fail হতে পারে (coin limit অংশে `_id || productId` ব্যবহার হলেও stock অংশে শুধু `productId`)।
- `paymentMethod` যেকোনো string; COD ছাড়া অন্য কিছু দিলেও order `pending` হয়েই তৈরি হয়, আসল payment যাচাই নেই।
- টাকার হিসাব float-এ (`parseFloat`, ভগ্নাংশ coin) — rounding error জমতে পারে।
- Delivery charge-এর কোনো server-side rule নেই — পুরোটাই client পাঠায়। আসল delivery charge কত হওয়ার কথা, code থেকে জানা যায় না (**অজানা**)।

**Address (checkout-সংক্রান্ত):** `POST /addresses` (13627), `PUT /addresses/:id` (13671), `GET /addresses/:userId` (13727), `DELETE /addresses/:id` (13752) — **চারটাতেই auth নেই**। Body `addressData{type, fullAddress, phone, district, isDefault, userId}`। অন্যের address দেখা/বদলানো/মোছা যায় (PII: phone + ঠিকানা)।

## 7. Order status flow (seller + admin) ও coin refund

| Endpoint | Auth | বিবরণ |
|---|---|---|
| `GET /seller/orders/:vendorId` (14112) | **নেই** | Vendor-এর সব order, shippingInfo সহ — IDOR/PII |
| `PUT /seller/orders/:orderId/item/:itemId` (14132) | **নেই** | Item status বদলায়; সব item এক status হলে order status-ও তাই, mixed হলে `processing` |
| `GET /user-all/orders/:userId` (15169) | **নেই** | যেকারো সব order |
| `GET /admin-products/orders` (14735) | JWT + admin | সব order |
| `PATCH /admin-products/orders/:orderId/status` (14760) | JWT + admin | `orderStatus` সরাসরি বসায়; `cancelled` হলে refund trigger |
| `PATCH /admin-products/orders/:orderId/payment` (14797) | JWT + admin | paymentStatus/totalAmount/subtotal/deliveryCharges/coinsUsed/dueAtDelivery/adminNote ইত্যাদি হাতে বদলানো যায় |

**Status flow:** item/order status: `pending → processing → ready-to-ship → shipped → delivered`, অথবা `cancelled`। কিন্তু কোনো transition validation নেই — `delivered` থেকে আবার `pending`-ও করা যায়, seller route-এ auth-ই নেই বলে যেকেউ যেকোনো order delivered/cancelled করতে পারে।

**Refund (`handleOrderRefund`, 14071):** Order `cancelled` + `coinsUsed > 0` + আগে refund না হলে `shippingInfo.number` ধরে user খুঁজে `flyWallet`-এ coin ফেরত, `pointsRefunded:true`। সমস্যা: (ক) user খোঁজা হয় shipping phone দিয়ে, order-এর `userId` দিয়ে নয় — অন্য নম্বর দিলে ভুল লোক coin পাবে; (খ) balance read-modify-write, atomic `$inc` নয় — race-এ coin হারাতে/বাড়তে পারে; (গ) EPS advance delivery charge বা cash refund-এর কোনো ব্যবস্থা নেই; (ঘ) stock ফেরত দেওয়া হয় না।

## 8. Payment confirm (COD/manual) — duplicate ও unauthenticated

| Endpoint | Auth | বিবরণ |
|---|---|---|
| `PATCH /payments/:orderId/confirm` (13548) | **নেই** | `paymentStatus:"confirmed"` + `confirmedAt` |
| `PATCH /payments/confirm/:orderId` (13612) | **নেই** | একই কাজের duplicate, `confirmedAt` ছাড়া |
| `GET /payments/pending/:userId` (13569) | নেই | User-এর pending order |
| `GET /payments/confirmed/:userId` (13590) | নেই | `confirmed/paid/advance_paid` order |

⚠️ **Login ছাড়াই যেকোনো order-কে paid/confirmed ঘোষণা করা যায়** — আর seller earning-এর শর্তই হলো `paymentStatus:"confirmed"` + item delivered (দুটোই unauthenticated route দিয়ে বানানো যায়, §7)। অর্থাৎ ভুয়া order → delivered → confirmed → withdraw, পুরো chain-টাই খোলা। এটা এই audit-এর সবচেয়ে গুরুতর money hole গুলোর একটা।

## 9. EPS payment module (`modules/epsPayment/`)

Mount: `/api/payment/eps` (`index.js` module init)। Env: `EPS_STORE_ID`, `EPS_USER_NAME`, `EPS_PASSWORD`, `EPS_HASH_KEY`, `EPS_IS_SANDBOX`, `PUBLIC_CALLBACK_BASE_URL`।

**`epsService.js`:** EPS API client — `GetToken` (token cache, expiry-র 5 minute আগে refresh, না জানলে 55 minute), `InitializeEPS`, `CheckMerchantTransactionStatus`; প্রতিটা request-এ HMAC-SHA512 `x-hash` header; timeout 15–20s; 401/302 হলে fresh token দিয়ে একবার retry। ⚠️ চারটা credential-এরই code-এ hardcoded fallback আছে (`epsService.js:11-16`) — repo public বলে rotate বাধ্যতামূলক। Sandbox: `sandboxpgapi.eps.com.bd`, live: `pgapi.eps.com.bd`।

| Endpoint | Auth | Flow |
|---|---|---|
| `POST /initiate` (epsRoutes:25) | `verifyTokenEarly` | Body `orderData{items, shippingInfo, subtotal, deliveryCharges, totalAmount, coinsUsed}`, `paymentType`: `ADVANCE_DELIVERY` (শুধু delivery charge online) বা `FULL_ONLINE` (total − coin)। Coin 100-multiple + balance check। `merchantTransactionId = FB<timestamp><4-digit random>`। Pending transaction `epsTransactionsCollection`-এ রেখে EPS redirect URL return |
| `GET /callback` (epsRoutes:188) | public (EPS redirect) | `failed/cancelled` query থাকলে সেই status; নাহলে EPS API দিয়ে verify — verified না হলে `UNCONFIRMED`, order হয় না। Verified হলে coin deduct, order তৈরি (`advance_paid`/`paid`), stock কমানো, cart খালি, transaction `COMPLETED`, socket emit, HTML success page + `flybook://payment-result` deep link |
| `GET /status/:merchantTransactionId` (epsRoutes:418) | **নেই** | Transaction status/orderId/amount public |
| `POST /complete-from-client` (epsRoutes:443) | **নেই** | App WebView থেকে ডাকে; callback-এর প্রায় হুবহু duplicate logic |

**Finding:**

- 🔴 **`complete-from-client`-এ verification fail হলেও order তৈরি হয়** (`epsRoutes.js:491-493`): `isVerified` false হলে শুধু `console.warn`, তারপর paid/advance_paid order, coin deduct, stock deduct সবই হয়। Auth-ও নেই — শুধু `merchantTransactionId` জানলেই (নিজের initiate করা হলেও) টাকা না দিয়েই order সম্পূর্ণ করা যায়। Callback route-টা ঠিকভাবে verify করে, এই duplicate পথটাই bypass।
- Callback-এ `?failed=true`/`?cancelled=true` যেকেউ পাঠিয়ে অন্যের pending transaction নষ্ট করতে পারে (status overwrite, এমনকি COMPLETED-এর পরেও cancelled বসে — completed check-এর আগেই failed/cancelled handle হয়)।
- Verified amount EPS response-এর সঙ্গে মেলানো হয় না — কত টাকা আসলে paid হয়েছে তা check নেই; `amountToPay` আসে client-এর `deliveryCharges`/`totalAmount` থেকে, server-side দাম যাচাই নেই। EPS initiate-এ coin-এর 30% cap-ও check হয় না (শুধু balance)।
- Coin deduct-এ balance guard নেই (`$inc: -coinsUsed` সরাসরি) — initiate-এর পর balance কমে গেলে negative হতে পারে। কোনো Mongo transaction নেই; callback আর complete-from-client একসঙ্গে চললে **double order + double coin deduct** সম্ভব (idempotency check আছে, কিন্তু atomic নয় — দুটো request-ই `COMPLETED` হওয়ার আগে পেরিয়ে যেতে পারে)।
- Order তৈরির logic তিন জায়গায় duplicate: `/orders/create`, EPS callback, EPS complete-from-client — একটা fix করলে বাকি দুটো থেকে যায়, যেটা হয়েছেও।

## 10. Wallet balance: browsing reward, সরাসরি update, admin update

দুই balance: `wallet` = cash টাকা, `flyWallet` = coin (1 coin = 1 টাকা)।

| Endpoint | Auth | Body | Rule/finding |
|---|---|---|---|
| `POST /wallet/add-coins` (6298) | manual JWT | `minutes` | `coin = minutes × 1.6`; ⚠️ minutes client পাঠায়, cap/rate-limit/server-side সময় যাচাই নেই — এক request-এ যত খুশি coin mint। Balance read-modify-write (`$set`), race-এ হারাতে পারে। কোনো ledger entry হয় না |
| `PUT /wallet/update` (6397) | manual JWT | `flyWallet`/`wallet` | 🔴 Logged-in user **নিজের দুই balance-ই যেকোনো সংখ্যা বসাতে পারে**, negative-ও। কোনো ledger/audit নেই |
| `PUT /admin/wallet/update-user` (6468) | manual JWT, **role check নেই** | `userId, flyWallet, wallet` | 🔴 যেকোনো logged-in user **অন্য যেকারো** balance বদলাতে পারে |

এই তিনটে মিলে wallet-এর কোনো integrity নেই — coin/cash দুটোই client-নিয়ন্ত্রিত, আর coin দিয়ে order-এ 30% পর্যন্ত ছাড় + cash withdraw দুটোই হয় বলে এটা সরাসরি টাকায় রূপ নেয়।

## 11. Coin/cash transfer ও history

| Endpoint | Auth | Body | বিবরণ |
|---|---|---|---|
| `POST /api/transfer-coins` (6065) | manual JWT | `receiverUsername, amount, walletType` (`flyWallet` নাহলে default `wallet` cash) | Sender থেকে conditional deduct (`balance >= amount` guard), receiver-কে `$inc`, `coinTransferCollections`-এ log, দুজনকে push notification, socket `walletUpdated` |
| `GET /api/transfer-history` (6191) | manual JWT | — | নিজের পাঠানো/পাওয়া সব transfer, pagination নেই |
| `GET /api/admin/all-coin-transfers` (6223) | manual JWT, **role check নেই** | — | ⚠️ যেকোনো logged-in user সবার transfer history দেখতে পায় (code-এ admin check-এর comment আছে, check-টা নেই) |

**Finding:** Deduct আর credit দুটো আলাদা update, transaction নেই — মাঝখানে fail হলে টাকা উধাও। Idempotency নেই (double submit = double transfer)। Amount float, minimum/দৈনিক limit/KYC কিছু নেই। Socket event `io.emit` দিয়ে **সব connected user**-কে broadcast হয়, নির্দিষ্ট room-এ নয়। Response-এর `newBalance` সবসময় cash `wallet` দিয়ে হিসাব হয়, coin transfer-এও — ভুল সংখ্যা ফেরত যায়। Transfer log-এ `walletType` সংরক্ষণ হয় না, পরে বোঝা যায় না coin ছিল না cash।

## 12. Referral

| Endpoint | Auth | বিবরণ |
|---|---|---|
| Register-এর সময় `referrerUsername` (4566, 4743) | — | Username মিললে `referrerId/referrerName/referredBy` বসে, referrer-কে notification (field নামে typo: `receoientId`, 4798 — notification আসলে পৌঁছায় কিনা এই scope-এ verify হয়নি) |
| `GET /users/referred` (6559) | manual JWT | নিজের refer করা user list |
| `GET /admin/referrals/history` (6622) | JWT + admin | Search/page/limit (default 50), প্রতি user-এর referral count + top referrer aggregate; N+1 query (প্রতি user-এ 3টা করে query) |

**Finding:** Referral bonus/commission-এর কোনো code নেই — শুধু tracking। নিজেকে refer করা বা ভুয়া account দিয়ে referral বাড়ানো ঠেকানোর ব্যবস্থা নেই (bonus না থাকায় এখন ঝুঁকি কম, v2-তে bonus যোগ হলে লাগবে)।

## 13. Seller earning ও withdraw

| Endpoint | Auth | বিবরণ |
|---|---|---|
| `GET /seller-payments` (14217) | manual JWT | নিজের vendor item আছে এমন সব order-এর item list (shippingInfo সহ) |
| `POST /seller-withdraw` (14264) | manual JWT | Body `amount, method, methodDetails`; minimum 10 BDT |
| `GET /seller-withdraw-history` (14346) | manual JWT | নিজের withdraw list |

**Earning rule:** `paymentStatus:"confirmed"` order-এর `itemOrderStatus:"delivered"` item গুলোর `price × quantity` যোগফল, বিয়োগ আগের সব withdraw-এর যোগফল = withdrawable। Commission, delivery charge, coin-ছাড়ের অংশ — কিছুই কাটা হয় না; অর্থাৎ buyer coin দিয়ে ছাড় পেলেও seller পুরো দাম পায় (পার্থক্যটা platform-এর ঘাড়ে, code-এ এ নিয়ে কোনো হিসাব নেই)।

**Finding:**

- ⚠️ Earning-এর দুই শর্তই (delivered + confirmed) unauthenticated route দিয়ে বানানো যায় (§7, §8) — ভুয়া earning থেকে আসল withdraw সম্ভব।
- আগের withdraw হিসাবের সময় status দেখা হয় না — **rejected withdraw-ও withdrawable থেকে বাদ যায়**, অর্থাৎ একবার reject হলে সেই টাকা চিরতরে আটকে যায়। Pending request-ও বাদ যায় (double-spend ঠেকায়, কিন্তু reject-এ ফেরত আসে না)।
- Race condition: একসঙ্গে দুটো request দুটোই balance check পেরিয়ে যেতে পারে, lock/transaction নেই।
- Seller approved কিনা check হয় না; `method/methodDetails` validation নেই (bKash/bank যেকোনো string)। Amount string পাঠালে তুলনা/হিসাবে গোলমাল হতে পারে।

## 14. User cash withdraw ও admin approval

| Endpoint | Auth | বিবরণ |
|---|---|---|
| `POST /user-withdraw` (14445) | manual JWT | Body `amount, method, methodDetails`; minimum 10; `wallet` (cash) থেকে **সঙ্গে সঙ্গে deduct**, তারপর `pointWithdrawCollection`-এ pending request |
| `GET /user-withdraw-history` (14499) | manual JWT | নিজের history (`userType:"general"`) |
| `GET /admin-wallate-withdrawData` (14859) | JWT + admin | সব user withdraw (নামে typo: wallate) |
| `GET /admin-withdrawData` (14882) | JWT + admin | সব seller withdraw |
| `PATCH /admin-withdraw/:withdrawId/status` (14904) | JWT + admin | দুই collection-এই খোঁজে, `status` বসায়, push + socket |

**Finding:**

- 🔴 **Admin reject করলে user-এর কাটা টাকা ফেরত দেওয়ার কোনো code নেই** (`14904` শুধু status বদলায়) — reject মানেই user-এর টাকা উধাও। Seller withdraw-এ আবার আগেই কাটা হয় না — দুই flow-এর আচরণ অসঙ্গত।
- User withdraw-এ balance check আর deduct atomic নয় — parallel request-এ balance-এর বেশি তোলা যায়, wallet negative হতে পারে।
- Status transition validation নেই: approved-কে আবার pending/rejected, rejected-কে approved — সবই হয়, প্রতিবার notification যায়। Double approval ঠেকানোর ব্যবস্থা নেই (আসল টাকা পাঠানো system-এর বাইরে manual বলে ধরে নেওয়া হয়েছে — **অনুমান**; payout integration code-এ নেই)।
- Seller withdraw document-এ `userId` নেই (`sellerId` আছে), কিন্তু notification পাঠানো হয় `withdraw.userId`-তে — seller-এর কাছে withdraw status notification পৌঁছাবে না।
- Cash `wallet`-এ টাকা আসে কোথা থেকে, এই scope-এ স্পষ্ট নয়: transfer দিয়ে আসতে পারে, admin update দিয়ে বসানো যায়; বিক্রির টাকা seller-এর wallet-এ জমার code নেই (seller earning আলাদা হিসাব)। **অজানা/অসম্পূর্ণ** বলে ধরে নিতে হবে।

## 15. Seller banner ও home banner

| Endpoint | Auth | বিবরণ |
|---|---|---|
| `GET /seller/banner-requests/:sellerId` (14980) | JWT (শুধু user থাকলেই) | যেকারো seller-এর banner list — ownership check নেই |
| `POST /seller/banner-request` (15003) | JWT (শুধু user থাকলেই) | Body `title, description, ctaText, ctaLink, image, sellerId, sellerName`; status pending। `sellerId` client পাঠায় — অন্যের নামে banner দেওয়া যায় |
| `PATCH /seller/banner-request/:bannerId` (15038) | JWT (শুধু user থাকলেই) | Approved না হলে edit; ownership check নেই — অন্যের banner বদলানো যায় |
| `DELETE /seller/banner-request/:bannerId` (15082) | JWT (শুধু user থাকলেই) | Approved না হলে delete; ownership check নেই |
| `GET /admin/banner-requests` (15111) | JWT + admin | সব banner |
| `PATCH /admin/banner-request/:id/status` (15134) | JWT + admin | pending/approved/rejected enum validation আছে — ভালো |
| `GET /home-banners` (15187) | নেই | ⚠️ **সব** banner ফেরত দেয়, pending/rejected সহ — approval-এর মানেই থাকে না, client filter করে কিনা অজানা |

"Seller only" message থাকলেও আসলে seller কিনা যাচাই হয় না, শুধু user document থাকলেই চলে।

## 16. Shop directory (wallet shop), shop product ও post

Marketplace থেকে আলাদা ব্যবস্থা: এলাকার দোকান তালিকা, দোকানের product ও promotional post।

| Endpoint | Auth | বিবরণ |
|---|---|---|
| `POST /api/shops` (18252) | `verifyToken` + admin | Shop তৈরি, status active |
| `POST /api/shops/user-add` (18310) | `verifyToken` | User shop জমা দেয়, status pending, `submittedBy` বসে |
| `GET /api/shops` (18363) | নেই | Query `status/submittedBy/activeOnly`; location join সহ। ⚠️ `status=pending` দিলে অপ্রকাশিত shop-ও public |
| `PUT /api/shops/:id` (18405) | `verifyToken` + owner/admin | User edit করলে status আবার pending; admin status বসাতে পারে |
| `DELETE /api/shops/:id` (18590) | `verifyToken` + owner/admin | Shop delete (product/post cascade নেই) |
| `POST /api/shops/:id/products` (18486) | `verifyToken` + owner/admin | `productName/Image/Price/Description` |
| `GET /api/shops/:id/products` (18540) | নেই | Shop-এর product list |
| `DELETE /api/shops/products/:productId` (18558) | `verifyToken` + owner/admin | Product delete |
| `POST /api/shops/:id/posts` (18627) | `verifyToken` + owner/admin | `content, images` |
| `GET /api/shops/posts/feed` (18683) | নেই | Active shop-এর post feed, owner তথ্য সহ |
| `GET /api/shops/:id/posts` (18751) | নেই | এক shop-এর post |
| `DELETE /api/shops/posts/:postId` (18769) | `verifyToken` + owner/admin | Post delete |

Body-র মূল field: `shopName, shopImage, shopCategory, shopLocationId, paymentPercentage, shopOwnerName, contactNumber, mapLocation`।

**Finding:** এই অংশের auth/ownership এই scope-এর মধ্যে সবচেয়ে ভালো (middleware + owner/admin check)। কিন্তু `paymentPercentage` দিয়ে আসলে কী হয় — coin/cash payment-এ ছাড়ের হার কিনা — এই scope-এর কোনো code-এ এর ব্যবহার পাওয়া যায়নি (**অজানা**, সম্ভবত client-side display বা ভবিষ্যৎ পরিকল্পনা)। Shop product-এর সঙ্গে order/cart/payment-এর কোনো যোগ নেই — marketplace `productsCollection`-এর পাশাপাশি দ্বিতীয় catalog, v2-তে এক করা যায় কিনা সিদ্ধান্ত দরকার। Shop delete-এ orphan product/post থেকে যায়।

## 17. Employer verification

| Endpoint | Auth | বিবরণ |
|---|---|---|
| `POST /employers/apply` (15286) | `verifyTokenEarly` | `companyName, companyWebsite, companyLocation, description`; আগে থাকলে existing ফেরত; status pending, `approved:false` |
| `GET /employers/status` (15329) | `verifyTokenEarly` | নিজের status |
| `GET /admin/employers/requests` (15349) | middleware + admin | Pending list |
| `PATCH /admin/employers/:id/approve` (15366) | middleware + admin | approved + approvedAt/By |
| `PATCH /admin/employers/:id/reject` (15399) | middleware + admin | rejected + reason |

এই অংশটা তুলনামূলক পরিষ্কার। Reject হওয়ার পর আবার apply করলে পুরনো rejected document-ই ফেরত আসে, নতুন করে apply করার পথ নেই — সম্ভাব্য bug।

## 18. Jobs ও application

| Endpoint | Auth | বিবরণ |
|---|---|---|
| `POST /jobs` (15439) | middleware + approved employer | `title, description, category, jobType, location, salaryMin/Max, experienceLevel, skills, deadline`; status open, views 0 |
| `GET /jobs` (15499) | নেই | শুধু open; filter category/jobType/location/experience/salary/q; pagination default limit 10 |
| `GET /jobs/:id` (15545) | নেই | Detail + views increment (প্রতি GET-এ, bot-ও বাড়াতে পারে) |
| `PATCH /jobs/:id` (15568) | middleware + owner | নির্দিষ্ট field allowlist দিয়ে update/close |
| `POST /jobs/:id/apply` (15613) | middleware | `cvUrl, coverLetter`; job open থাকতে হবে; duplicate application check আছে; application count বাড়ে |
| `GET /my-applications` (15657) | middleware | নিজের application, job join সহ |
| `GET /employer/jobs` (15684) | middleware + approved employer | নিজের job list |
| `GET /employer/jobs/:id/applications` (15709) | middleware + owner | Job-এর application list, applicant join সহ |

**Finding:** Deadline পেরিয়ে গেলেও job open থাকে এবং apply করা যায় (deadline check নেই)। Salary range validation নেই (min > max চলবে)। Application status বদলানোর (shortlist/reject/hire) কোনো endpoint এই scope-এ নেই — application `applied` অবস্থাতেই আটকে থাকে। `cvUrl` যেকোনো URL, upload যাচাই নেই।

## 19. Freelance project ও proposal

| Endpoint | Auth | বিবরণ |
|---|---|---|
| `POST /projects` (15757) | middleware | `title, description, category, skills, budgetType (fixed/hourly), budget, deadline`; status open |
| `GET /projects` (15801) | নেই | শুধু open; filter category/budgetType/budget range/q; pagination; client-এর name/profileImage join |
| `GET /projects/:id` (15882) | নেই | Detail; ⚠️ client ও selected freelancer-এর **email** public response-এ যায় |
| `POST /projects/:id/proposals` (15929) | middleware | `coverLetter, proposedPrice/hourlyRate, deliveryTime`; project open থাকতে হবে; নিজের project-এ proposal ও duplicate proposal check আছে |
| `GET /projects/:id/proposals` (15997) | middleware + project owner | Proposal list, freelancer join সহ |
| `PATCH /proposals/:id/status` (16040) | middleware + project owner | accepted/rejected; accept হলে project `in_progress`, `selectedFreelancer` বসে, বাকি proposal auto-rejected |
| `GET /client/projects` (16106) | middleware | নিজের project |
| `GET /freelancer/proposals` (16122) | middleware | নিজের proposal, project join সহ |

**Finding:** Proposal accept-এর পরের ধাপ — কাজ জমা, complete, payment/escrow, review — কোনো endpoint নেই; project `in_progress` থেকে `completed` হওয়ার পথ code-এ নেই (comment-এ status গুলোর নাম আছে মাত্র)। অর্থাৎ freelance flow অর্ধেক তৈরি। Budget/price validation দুর্বল (negative/zero চলতে পারে)।

## 20. Upload — S3 (presigned + direct)

Env: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `AWS_S3_BUCKET_NAME` (কয়েক জায়গায় fallback literal আছে — rotate দরকার)।

| Endpoint | Auth | বিবরণ |
|---|---|---|
| `POST /upload/presigned-url` (743) | **নেই** | Body `fileName, fileType, folder`; 15 minute মেয়াদি presigned PUT URL + public URL ফেরত |
| `POST /upload/s3-direct` (790) | **নেই** | Multipart `file`, memory storage, limit 50MB; `folder` client ঠিক করে; public S3 URL ফেরত |

**Finding:** দুটোই unauthenticated — যেকেউ FlyBook-এর S3 bucket-এ যেকোনো type-এর file তুলতে পারে (presigned-এ size limit-ও বাঁধা নেই), folder path-ও নিজের ইচ্ছামতো (`../` জাতীয় key সহ)। Storage/bandwidth খরচ ও abuse-এর সরাসরি ঝুঁকি; public URL বলে তোলা file সবার জন্য খোলা। File type/extension allowlist নেই — HTML/SVG তুলে stored XSS-এর পথও খোলা থাকতে পারে (bucket-এর content-type আচরণের ওপর নির্ভরশীল, **অনুমান**)।

## 21. Upload — Cloudinary (audio/video) ও PDF book metadata

Env: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`।

| Endpoint | Auth | বিবরণ |
|---|---|---|
| `POST /upload/audio` (833) | **নেই** | Multipart `audio`, Cloudinary folder `courseAudio`, limit 50MB, mimetype `audio/*` check |
| `POST /upload/video` (16186) | **নেই** | Multipart `video`, folder `courseVideos`, limit 200MB, mimetype `video/*` check |
| `DELETE /upload/video/:publicId` (16215) | **নেই** | ⚠️ যেকেউ যেকোনো Cloudinary video delete করতে পারে, শুধু publicId জানলেই |
| `POST /upload` (5054) | **নেই** | আসলে file upload নয় — PDF book metadata insert: `bookName, writerName, category, pdfUrl, coverUrl, description, pageCount, fileSize, uploadMethod`; URL যাচাই নেই |

সাধারণ image/pdf-এর জন্য `pdfBooks` folder-এর Cloudinary storage config আছে (`index.js:469`, 50MB), কিন্তু এই scope-এর route গুলোতে তার ব্যবহার পাওয়া যায়নি — অন্য অংশে ব্যবহৃত হতে পারে (**অজানা**)। Mimetype check client-এর পাঠানো header-এর ওপর নির্ভরশীল, আসল file content যাচাই হয় না।

---

## Duplicate / ছড়ানো logic

1. **Order তৈরির logic 3 জায়গায়:** `/orders/create`, EPS callback, EPS complete-from-client — coin/stock/cart/socket সব copy-paste, আচরণও আলাদা (একটায় transaction আছে, বাকি দুটোতে নেই)।
2. **Payment confirm 2টা** হুবহু একই endpoint, দুটোই unauthenticated।
3. **`PUT /seller/profile` 2বার** হুবহু — দ্বিতীয়টা মৃত code।
4. **Manual JWT check** প্রায় প্রতি handler-এ copy-paste (কোথাও `ACCESS_TOKEN_SECRET`, কোথাও `JWT_SECRET` — দুটো আলাদা হলে কিছু route চলবে, কিছু চলবে না); middleware আছে মাত্র jobs/projects/shops/seller-profile অংশে।
5. **দুই product catalog** (`productsCollection` বনাম `shopProductsCollection`), **দুই category system**, **দুই withdraw collection**, **দুই ledger** (embedded `walletTransactions` বনাম `coinTransferCollections`; browsing reward-এর কোনো ledger-ই নেই)।
6. Admin role check প্রতি route-এ আলাদা করে লেখা — যেখানে বাদ পড়েছে সেখানেই hole (`/admin/wallet/update-user`, `/api/admin/all-coin-transfers`, `/update-admin-product`)।

## v2 design-এর জন্য মূল সিদ্ধান্ত (এই audit থেকে)

- Balance কখনোই সরাসরি set করা যাবে না — শুধু ledger entry দিয়ে বদলাবে; coin/cash দুটোই integer minor unit-এ, float নয়।
- দাম, delivery charge, coin cap — সব server-side recalculation; client শুধু product id + quantity পাঠাবে।
- Order/payment/withdraw-এর প্রতিটা state transition enum + guard + audit log; payment confirm শুধু gateway verification বা admin action দিয়ে।
- EPS-এর একটাই completion পথ, atomic idempotency সহ; verification fail হলে order হবেই না।
- Upload-এ auth + type/size allowlist + নিজের folder namespace; delete-এ ownership।
- Seller earning থেকে commission/coin-ছাড় কাটা হবে কিনা, delivery charge-এর আসল rule, `paymentPercentage`-এর অর্থ, cash wallet-এ টাকা আসার উৎস — এই চারটা business সিদ্ধান্ত code থেকে পাওয়া যায়নি, মালিকের কাছ থেকে জানতে হবে।
