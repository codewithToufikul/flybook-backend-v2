/**
 * FlyBook পুরনো MongoDB → v2 PostgreSQL migration।
 *
 * নিরাপত্তা:
 * - Default DRY-RUN: শুধু গুনবে আর report দেবে, কিছু লিখবে না।
 *   আসল migration-এর জন্য `--apply` লাগবে।
 * - MONGO_URI শুধু environment থেকে; code/chat-এ কখনো নয়।
 * - Idempotent: legacy_mongo_id দিয়ে upsert, আবার চালালে duplicate হবে না।
 * - Wallet balance সরাসরি বসে না — opening ADMIN_ADJUST ledger entry দিয়ে আসে।
 * - যেগুলো map করা যায়নি, skip report-এ যাবে, চুপচাপ হারাবে না।
 */
import { MongoClient, type Db, type Document } from "mongodb";
import { PrismaClient } from "@prisma/client";
import { PrismaPg } from "@prisma/adapter-pg";
import { stripUndefined } from "../../src/shared/utils/strip-undefined";

const APPLY = process.argv.includes("--apply");
const mongoUri = process.env.MONGO_URI;
const databaseUrl = process.env.DATABASE_URL;
if (!mongoUri) throw new Error("MONGO_URI environment-এ দাও (chat-এ নয়)");
if (!databaseUrl) throw new Error("DATABASE_URL environment-এ দাও");

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: databaseUrl }) });

interface Report { collection: string; read: number; written: number; skipped: number; notes: string[] }
const reports: Report[] = [];
function report(collection: string): Report {
  const entry: Report = { collection, read: 0, written: 0, skipped: 0, notes: [] };
  reports.push(entry);
  return entry;
}
const str = (v: unknown): string | undefined => (typeof v === "string" && v ? v : undefined);
const num = (v: unknown): number => (typeof v === "number" && Number.isFinite(v) ? v : 0);

async function migrateUsers(db: Db): Promise<Map<string, string>> {
  const r = report("usersCollections");
  const idMap = new Map<string, string>();
  const cursor = db.collection("usersCollections").find({});
  for await (const doc of cursor) {
    r.read += 1;
    const legacyId = String(doc._id);
    const email = str(doc.email)?.toLowerCase();
    const passwordHash = str(doc.password);
    if (!email || !passwordHash) { r.skipped += 1; r.notes.push(`${legacyId}: email/password নেই`); continue; }
    if (!APPLY) { r.written += 1; idMap.set(legacyId, legacyId); continue; }
    const user = await prisma.user.upsert({
      where: { legacyMongoId: legacyId },
      update: {},
      create: stripUndefined({
        legacyMongoId: legacyId,
        name: str(doc.name) ?? str(doc.displayName) ?? "FlyBook User",
        email,
        passwordHash, // bcrypt hash যেমন আছে তেমনই — user-এর পুরনো password চলবে
        username: str(doc.username),
        phone: str(doc.phone) ?? str(doc.number),
        avatarUrl: str(doc.profileImage) ?? str(doc.photoURL),
        emailVerifiedAt: new Date(),
      }) as never,
    });
    idMap.set(legacyId, user.id);
    // Opening balance ledger দিয়ে — সরাসরি balance বসানো নিষেধ
    const coin = Math.floor(num(doc.coin) + num(doc.coins));
    const cashPoisa = Math.floor(num(doc.cashBalance ?? doc.balance) * 100);
    const wallet = await prisma.wallet.upsert({
      where: { userId: user.id }, update: {}, create: { userId: user.id },
    });
    for (const [asset, amount] of [["COIN", coin], ["CASH", cashPoisa]] as const) {
      if (amount <= 0) continue;
      const key = `migration-opening-${legacyId}-${asset}`;
      const exists = await prisma.ledgerEntry.findUnique({ where: { idempotencyKey: key } });
      if (exists) continue;
      await prisma.$transaction(async (tx) => {
        const updated = await tx.wallet.update({
          where: { id: wallet.id },
          data: asset === "COIN" ? { coinBalance: { increment: amount } } : { cashBalancePoisa: { increment: amount } },
        });
        await tx.ledgerEntry.create({
          data: {
            walletId: wallet.id, asset, type: "ADMIN_ADJUST", amount,
            balanceAfter: asset === "COIN" ? updated.coinBalance : updated.cashBalancePoisa,
            referenceType: "migration", referenceId: legacyId, idempotencyKey: key,
            note: "Opening balance from legacy MongoDB",
          },
        });
      });
    }
    r.written += 1;
  }
  return idMap;
}

async function migratePosts(db: Db, idMap: Map<string, string>): Promise<void> {
  const r = report("opinionCollections");
  for await (const doc of db.collection("opinionCollections").find({})) {
    r.read += 1;
    const legacyId = String(doc._id);
    const authorId = idMap.get(String(doc.userId ?? doc.authorId ?? ""));
    if (!authorId) { r.skipped += 1; continue; }
    if (!APPLY) { r.written += 1; continue; }
    await prisma.post.upsert({
      where: { legacyMongoId: legacyId },
      update: {},
      create: stripUndefined({
        legacyMongoId: legacyId,
        authorId,
        kind: "OPINION",
        content: str(doc.text) ?? str(doc.content) ?? str(doc.post) ?? "",
        category: str(doc.category),
      }) as never,
    });
    r.written += 1;
  }
}

async function migrateBooks(db: Db, idMap: Map<string, string>, collection: string, type: "LIBRARY" | "ONINDO"): Promise<void> {
  const r = report(collection);
  for await (const doc of db.collection(collection).find({})) {
    r.read += 1;
    const legacyId = String(doc._id);
    const ownerId = idMap.get(String(doc.userId ?? doc.ownerId ?? ""));
    if (!ownerId) { r.skipped += 1; continue; }
    if (!APPLY) { r.written += 1; continue; }
    await prisma.book.upsert({
      where: { legacyMongoId: legacyId },
      update: {},
      create: stripUndefined({
        legacyMongoId: legacyId,
        ownerId,
        type,
        title: str(doc.title) ?? str(doc.bookName) ?? "Untitled",
        writer: str(doc.writer) ?? str(doc.author),
        imageUrl: str(doc.image) ?? str(doc.imageUrl),
      }) as never,
    });
    r.written += 1;
  }
}

async function migrateJobs(db: Db, idMap: Map<string, string>): Promise<void> {
  const r = report("jobsCollection");
  for await (const doc of db.collection("jobsCollection").find({})) {
    r.read += 1;
    const legacyId = String(doc._id);
    const employerId = idMap.get(String(doc.employerId ?? doc.userId ?? ""));
    if (!employerId) { r.skipped += 1; continue; }
    if (!APPLY) { r.written += 1; continue; }
    await prisma.job.upsert({
      where: { legacyMongoId: legacyId },
      update: {},
      create: stripUndefined({
        legacyMongoId: legacyId,
        employerId,
        title: str(doc.title) ?? "Untitled",
        description: str(doc.description) ?? "",
        category: str(doc.category),
        location: str(doc.location),
        status: doc.status === "closed" ? "CLOSED" : "OPEN",
      }) as never,
    });
    r.written += 1;
  }
}

async function main(): Promise<void> {
  console.log(APPLY ? "⚠️  APPLY mode — আসল লেখা হবে" : "DRY-RUN — কিছু লেখা হবে না (--apply দিলে লিখবে)");
  const mongo = new MongoClient(mongoUri as string, { readPreference: "secondaryPreferred" });
  await mongo.connect();
  const db = mongo.db();
  try {
    const idMap = await migrateUsers(db);
    await migratePosts(db, idMap);
    await migrateBooks(db, idMap, "bookCollections", "LIBRARY");
    await migrateBooks(db, idMap, "onindoBookCollections", "ONINDO");
    await migrateJobs(db, idMap);
  } finally {
    await mongo.close();
    await prisma.$disconnect();
  }
  console.log("\n--- Reconciliation report ---");
  for (const r of reports) {
    console.log(`${r.collection}: read=${r.read} written=${r.written} skipped=${r.skipped}`);
    for (const note of r.notes.slice(0, 10)) console.log(`  skip: ${note}`);
  }
  console.log("\nবাকি collection (orders, courses, chat, hospital...) একই pattern-এ যোগ হবে — cutover-এর আগে প্রতিটার mapper লিখে dry-run report মিলিয়ে নিতে হবে।");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
