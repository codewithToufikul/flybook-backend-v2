# Phase 19 — Gap fix: Hospital/Organization + SMS OTP (31 Dec 2026)
- Admin pending তালিকা (org/professional/hospital) — approval flow এখন চলবে।
- Vault sharing consent সহ: patient 24h share করে, hospital তখনই prescription দেখে; hospital report পাঠায়, patient approve করলে vault-এ যোগ হয়।
- Ticket QR payload + verify endpoint; hospital stats; doctor/hospital profile edit-delete।
- Desk conversation close, suggest-doctor, live message socket।
- Org/section/event edit-delete, my-organizations; professional dashboard; complaint status; appointment status notification।
- SMS OTP (MimSMS): .env-এ MIMSMS_API_KEY + MIMSMS_SENDER_ID + OTP_DELIVERY=sms দিলে চালু; phone verify endpoint।
