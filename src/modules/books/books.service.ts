import { prisma } from "../../infra/db/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { AuthUser } from "../../shared/auth/auth-middleware";
import { isAdminRole } from "../../shared/auth/permissions";
import { stripUndefined } from "../../shared/utils/strip-undefined";
import { notify } from "../notification/notification.service";
import { distanceMeters, requiresReturn } from "./books.logic";
import type { z } from "zod";
import type { bookSchema, pdfBookSchema } from "./books.schemas";

const ownerPublic = { id: true, name: true, username: true, avatarUrl: true } as const;

export async function listBooks(query: { type?: string; search?: string; limit: number }) {
  return {
    books: await prisma.book.findMany({
      where: {
        deletedAt: null,
        ...(query.type ? { type: query.type as never } : {}),
        ...(query.search
          ? { OR: [
              { title: { contains: query.search, mode: "insensitive" } },
              { writer: { contains: query.search, mode: "insensitive" } },
            ] }
          : {}),
      },
      include: { owner: { select: ownerPublic } },
      orderBy: { createdAt: "desc" },
      take: Math.min(Math.max(query.limit, 1), 100),
    }),
  };
}

export async function nearbyBooks(latitude: number, longitude: number, maxDistanceMeters: number) {
  const books = await prisma.book.findMany({
    where: { deletedAt: null, status: "AVAILABLE", latitude: { not: null }, longitude: { not: null } },
    include: { owner: { select: ownerPublic } },
    take: 500,
  });
  return {
    books: books
      .map((book) => ({ ...book, distanceMeters: distanceMeters(latitude, longitude, book.latitude!, book.longitude!) }))
      .filter((book) => book.distanceMeters <= maxDistanceMeters)
      .sort((a, b) => a.distanceMeters - b.distanceMeters)
      .slice(0, 100),
  };
}

export async function addBook(me: AuthUser, input: z.infer<typeof bookSchema>) {
  return { book: await prisma.book.create({ data: stripUndefined({ ownerId: me.id, ...input }) as never }) };
}

export async function myBooks(me: AuthUser) {
  return { books: await prisma.book.findMany({ where: { ownerId: me.id, deletedAt: null }, orderBy: { createdAt: "desc" } }) };
}

export async function deleteBook(me: AuthUser, id: string) {
  const book = await prisma.book.findFirst({ where: { id, deletedAt: null } });
  if (!book) throw AppError.notFound("Book not found");
  if (book.ownerId !== me.id && !isAdminRole(me.role)) throw AppError.forbidden("Not your book");
  if (book.status === "LENT") throw AppError.conflict("ধার দেওয়া বই মোছা যাবে না");
  await prisma.book.update({ where: { id }, data: { deletedAt: new Date() } });
  return { deleted: true };
}

export async function requestBook(me: AuthUser, bookId: string, facePhotoUrl?: string) {
  const book = await prisma.book.findFirst({ where: { id: bookId, deletedAt: null } });
  if (!book) throw AppError.notFound("Book not found");
  if (book.ownerId === me.id) throw AppError.badRequest("নিজের বই নিজে request করা যাবে না");
  if (book.status !== "AVAILABLE") throw AppError.conflict("বইটি এখন available নেই");
  const existing = await prisma.bookRequest.findFirst({ where: { bookId, requesterId: me.id, status: "PENDING" } });
  if (existing) throw AppError.conflict("তোমার request আগেই পাঠানো আছে");
  const request = await prisma.bookRequest.create({
    data: { bookId, requesterId: me.id, ...(facePhotoUrl ? { facePhotoUrl } : {}) },
  });
  await notify({
    userId: book.ownerId, actorId: me.id, type: "SYSTEM",
    title: "Book request", body: `"${book.title}" বইটির জন্য request এসেছে`, data: { bookId },
  }).catch(() => undefined);
  return { request };
}

export async function cancelBookRequest(me: AuthUser, requestId: string) {
  const result = await prisma.bookRequest.updateMany({
    where: { id: requestId, requesterId: me.id, status: "PENDING" },
    data: { status: "CANCELLED" },
  });
  if (result.count === 0) throw AppError.notFound("Request not found");
  return { cancelled: true };
}

export async function bookRequests(me: AuthUser, bookId: string) {
  const book = await prisma.book.findFirst({ where: { id: bookId, deletedAt: null } });
  if (!book) throw AppError.notFound("Book not found");
  if (book.ownerId !== me.id && !isAdminRole(me.role)) throw AppError.forbidden("Not your book");
  return {
    requests: await prisma.bookRequest.findMany({
      where: { bookId },
      include: { requester: { select: ownerPublic } },
      orderBy: { createdAt: "desc" },
    }),
  };
}

/** Owner accept করলে বই হস্তান্তর হয়; Library হলে due date বসে, Onindo হলে return নেই। */
export async function acceptBookRequest(me: AuthUser, requestId: string) {
  const result = await prisma.$transaction(async (tx) => {
    const request = await tx.bookRequest.findUnique({ where: { id: requestId }, include: { book: true } });
    if (!request) throw AppError.notFound("Request not found");
    if (request.book.ownerId !== me.id) throw AppError.forbidden("Not your book");
    if (request.status !== "PENDING") throw AppError.conflict("Request আর pending নেই");
    const claimed = await tx.book.updateMany({
      where: { id: request.bookId, status: "AVAILABLE" },
      data: { status: "LENT", currentHolderId: request.requesterId },
    });
    if (claimed.count === 0) throw AppError.conflict("বইটি আর available নেই");
    await tx.bookRequest.update({ where: { id: requestId }, data: { status: "ACCEPTED" } });
    await tx.bookRequest.updateMany({
      where: { bookId: request.bookId, status: "PENDING", id: { not: requestId } },
      data: { status: "REJECTED" },
    });
    const dueAt = requiresReturn(request.book.type)
      ? new Date(Date.now() + request.book.returnDays * 24 * 60 * 60 * 1000)
      : null;
    const transfer = await tx.bookTransfer.create({
      data: {
        bookId: request.bookId,
        fromUserId: me.id,
        toUserId: request.requesterId,
        ...(dueAt ? { dueAt } : {}),
      },
    });
    return { request, transfer };
  });
  await notify({
    userId: result.request.requesterId, actorId: me.id, type: "SYSTEM",
    title: "Book request accepted", body: `"${result.request.book.title}" বইটি তুমি পাচ্ছো`,
    data: { bookId: result.request.bookId },
  }).catch(() => undefined);
  return { transfer: result.transfer };
}

export async function rejectBookRequest(me: AuthUser, requestId: string) {
  const request = await prisma.bookRequest.findUnique({ where: { id: requestId }, include: { book: true } });
  if (!request) throw AppError.notFound("Request not found");
  if (request.book.ownerId !== me.id) throw AppError.forbidden("Not your book");
  if (request.status !== "PENDING") throw AppError.conflict("Request আর pending নেই");
  return { request: await prisma.bookRequest.update({ where: { id: requestId }, data: { status: "REJECTED" } }) };
}

/** Holder return করতে চায় — শুধু Library বইয়ে। */
export async function requestReturn(me: AuthUser, bookId: string) {
  const book = await prisma.book.findFirst({ where: { id: bookId, deletedAt: null } });
  if (!book) throw AppError.notFound("Book not found");
  if (!requiresReturn(book.type)) throw AppError.badRequest("Onindo বই return দিতে হয় না");
  if (book.currentHolderId !== me.id) throw AppError.forbidden("বইটি তোমার কাছে নেই");
  const updated = await prisma.bookRequest.updateMany({
    where: { bookId, requesterId: me.id, status: "ACCEPTED" },
    data: { status: "RETURN_REQUESTED" },
  });
  if (updated.count === 0) throw AppError.conflict("Return request করা যাচ্ছে না");
  await notify({
    userId: book.ownerId, actorId: me.id, type: "SYSTEM",
    title: "Book return", body: `"${book.title}" বইটি ফেরত দিতে চাইছে`, data: { bookId },
  }).catch(() => undefined);
  return { returnRequested: true };
}

export async function acceptReturn(me: AuthUser, bookId: string) {
  const book = await prisma.book.findFirst({ where: { id: bookId, deletedAt: null } });
  if (!book) throw AppError.notFound("Book not found");
  if (book.ownerId !== me.id) throw AppError.forbidden("Not your book");
  await prisma.$transaction(async (tx) => {
    const updated = await tx.bookRequest.updateMany({
      where: { bookId, status: "RETURN_REQUESTED" },
      data: { status: "RETURNED" },
    });
    if (updated.count === 0) throw AppError.conflict("কোনো return request নেই");
    await tx.book.update({ where: { id: bookId }, data: { status: "AVAILABLE", currentHolderId: null } });
    await tx.bookTransfer.updateMany({
      where: { bookId, returnedAt: null },
      data: { returnedAt: new Date() },
    });
  });
  return { returned: true };
}

export async function bookJourney(bookId: string) {
  const transfers = await prisma.bookTransfer.findMany({
    where: { bookId },
    orderBy: { createdAt: "asc" },
  });
  const userIds = [...new Set(transfers.flatMap((t) => [t.fromUserId, t.toUserId]))];
  const users = await prisma.user.findMany({
    where: { id: { in: userIds } },
    select: { id: true, name: true, username: true, avatarUrl: true },
  });
  const byId = new Map(users.map((u) => [u.id, u]));
  return {
    transfers: transfers.map((t) => ({
      ...t,
      fromUser: byId.get(t.fromUserId) ?? null,
      toUser: byId.get(t.toUserId) ?? null,
    })),
  };
}

export async function rejectReturn(me: AuthUser, bookId: string) {
  const book = await prisma.book.findFirst({ where: { id: bookId, deletedAt: null } });
  if (!book) throw AppError.notFound("Book not found");
  if (book.ownerId !== me.id) throw AppError.forbidden("Not your book");
  const updated = await prisma.bookRequest.updateMany({
    where: { bookId, status: "RETURN_REQUESTED" },
    data: { status: "ACCEPTED" },
  });
  if (updated.count === 0) throw AppError.conflict("কোনো return request নেই");
  return { rejected: true };
}

export async function myBookRequests(me: AuthUser) {
  return {
    requests: await prisma.bookRequest.findMany({
      where: { requesterId: me.id },
      include: { book: { select: { id: true, title: true, type: true, status: true } } },
      orderBy: { createdAt: "desc" },
    }),
  };
}

export async function borrowedBooks(me: AuthUser) {
  return {
    books: await prisma.book.findMany({
      where: { currentHolderId: me.id, deletedAt: null },
      orderBy: { updatedAt: "desc" },
    }),
  };
}

export async function updateBook(me: AuthUser, id: string, input: Partial<z.infer<typeof bookSchema>>) {
  const book = await prisma.book.findFirst({ where: { id, deletedAt: null } });
  if (!book) throw AppError.notFound("Book not found");
  if (book.ownerId !== me.id) throw AppError.forbidden("Not your book");
  return { book: await prisma.book.update({ where: { id }, data: stripUndefined(input) as never }) };
}

export async function defaulters(me: AuthUser) {
  // শুধু নিজের বইয়ের দেরি করা borrower — public তালিকা নয়
  const transfers = await prisma.bookTransfer.findMany({
    where: { returnedAt: null, dueAt: { lt: new Date() }, book: { ownerId: me.id } },
    include: { book: { select: { id: true, title: true } } },
    orderBy: { dueAt: "asc" },
  });
  const users = await prisma.user.findMany({
    where: { id: { in: transfers.map((t) => t.toUserId) } },
    select: { id: true, name: true, username: true, avatarUrl: true },
  });
  const byId = new Map(users.map((u) => [u.id, u]));
  return { defaulters: transfers.map((t) => ({ ...t, borrower: byId.get(t.toUserId) ?? null })) };
}

// ---------- PDF books ----------
export async function listPdfBooks() {
  return { pdfBooks: await prisma.pdfBook.findMany({ orderBy: { createdAt: "desc" }, take: 200 }) };
}
export async function createPdfBook(input: z.infer<typeof pdfBookSchema>) {
  return { pdfBook: await prisma.pdfBook.create({ data: stripUndefined(input) as never }) };
}
export async function updatePdfBook(id: string, input: Partial<z.infer<typeof pdfBookSchema>>) {
  return { pdfBook: await prisma.pdfBook.update({ where: { id }, data: stripUndefined(input) }) };
}
export async function deletePdfBook(id: string) {
  await prisma.pdfBook.delete({ where: { id } });
  return { deleted: true };
}

export async function confirmBookTransfer(
  me: AuthUser,
  bookId: string,
  input: { conditionPhotos?: string[]; meetLocation?: string },
) {
  const book = await prisma.book.findFirst({ where: { id: bookId, deletedAt: null } });
  if (!book) throw AppError.notFound("Book not found");
  if (book.currentHolderId !== me.id) throw AppError.forbidden("শুধু বই যার কাছে গেছে সে confirm করতে পারে");
  const transfer = await prisma.bookTransfer.findFirst({
    where: { bookId, toUserId: me.id, returnedAt: null, confirmedAt: null },
    orderBy: { createdAt: "desc" },
  });
  if (!transfer) throw AppError.notFound("Confirm করার মতো transfer নেই");
  const updated = await prisma.bookTransfer.update({
    where: { id: transfer.id },
    data: stripUndefined({
      confirmedAt: new Date(),
      conditionPhotos: input.conditionPhotos,
      meetLocation: input.meetLocation,
    }) as never,
  });
  await notify({
    userId: transfer.fromUserId, actorId: me.id, type: "SYSTEM",
    title: "Book received", body: `"${book.title}" পাওয়ার confirm হয়েছে`,
  }).catch(() => undefined);
  return { transfer: updated };
}

export async function booksByOwner(ownerId: string) {
  return {
    books: await prisma.book.findMany({
      where: { ownerId, deletedAt: null },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  };
}

export async function setOwnerNote(me: AuthUser, bookId: string, ownerNote: string) {
  const book = await prisma.book.findFirst({ where: { id: bookId, deletedAt: null } });
  if (!book) throw AppError.notFound("Book not found");
  if (book.ownerId !== me.id && book.currentHolderId !== me.id) throw AppError.forbidden("Owner or holder only");
  return { book: await prisma.book.update({ where: { id: bookId }, data: { ownerNote } }) };
}
export async function scheduleTransfer(me: AuthUser, bookId: string, scheduledAt: string, meetLocation?: string) {
  const book = await prisma.book.findFirst({ where: { id: bookId, deletedAt: null } });
  if (!book) throw AppError.notFound("Book not found");
  if (book.ownerId !== me.id && book.currentHolderId !== me.id) throw AppError.forbidden("Owner or holder only");
  const transfer = await prisma.bookTransfer.findFirst({ where: { bookId }, orderBy: { createdAt: "desc" } });
  if (!transfer) throw AppError.notFound("Transfer not found");
  return { transfer: await prisma.bookTransfer.update({
    where: { id: transfer.id },
    data: { scheduledAt: new Date(scheduledAt), ...(meetLocation ? { meetLocation } : {}) },
  }) };
}
export async function globalTransferHistory(me: AuthUser) {
  return { transfers: await prisma.bookTransfer.findMany({
    where: { OR: [{ fromUserId: me.id }, { toUserId: me.id }] },
    orderBy: { createdAt: "desc" }, take: 100,
    include: { book: { select: { id: true, title: true, type: true } } },
  }) };
}
