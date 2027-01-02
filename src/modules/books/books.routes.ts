import { Router } from "express";
import { z } from "zod";
import { validate } from "../../shared/middleware/validate";
import { requireAuth, getAuthUser, requireRole } from "../../shared/auth/auth-middleware";
import { sendSuccess } from "../../shared/utils/response";
import { getRequiredParam } from "../../shared/utils/params";
import { bookSchema, pdfBookSchema } from "./books.schemas";
import * as svc from "./books.service";

export function createBooksRouter(): Router {
  const router = Router();

  router.get("/pdf-books", async (_req, res, next) => {
    try { sendSuccess(res, await svc.listPdfBooks()); } catch (e) { next(e); }
  });

  router.use(requireAuth);

  router.get("/books", validate({ query: z.object({
    type: z.enum(["LIBRARY", "ONINDO"]).optional(),
    search: z.string().max(100).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
  }) }), async (req, res, next) => {
    try {
      sendSuccess(res, await svc.listBooks({
        limit: Number(req.query.limit ?? 50),
        ...(typeof req.query.type === "string" ? { type: req.query.type } : {}),
        ...(typeof req.query.search === "string" ? { search: req.query.search } : {}),
      }));
    } catch (e) { next(e); }
  });
  router.get("/books/nearby", validate({ query: z.object({
    latitude: z.coerce.number().min(-90).max(90),
    longitude: z.coerce.number().min(-180).max(180),
    maxDistanceMeters: z.coerce.number().int().min(100).max(100000).default(4000),
  }) }), async (req, res, next) => {
    try {
      sendSuccess(res, await svc.nearbyBooks(
        Number(req.query.latitude), Number(req.query.longitude), Number(req.query.maxDistanceMeters ?? 4000),
      ));
    } catch (e) { next(e); }
  });
  router.post("/books", validate({ body: bookSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.addBook(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.get("/books/mine", async (req, res, next) => {
    try { sendSuccess(res, await svc.myBooks(getAuthUser(req))); } catch (e) { next(e); }
  });
 router.get("/books/transfers/history", async (req, res, next) => {
    try { sendSuccess(res, await svc.globalTransferHistory(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.delete("/books/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteBook(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/books/:id/request", validate({ body: z.object({
    facePhotoUrl: z.string().url().max(500).optional(),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.requestBook(getAuthUser(req), getRequiredParam(req, "id"), req.body.facePhotoUrl), 201); } catch (e) { next(e); }
  });
  router.get("/books/:id/requests", async (req, res, next) => {
    try { sendSuccess(res, await svc.bookRequests(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/book-requests/:id/cancel", async (req, res, next) => {
    try { sendSuccess(res, await svc.cancelBookRequest(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/book-requests/:id/accept", async (req, res, next) => {
    try { sendSuccess(res, await svc.acceptBookRequest(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/book-requests/:id/reject", async (req, res, next) => {
    try { sendSuccess(res, await svc.rejectBookRequest(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/books/:id/return-request", async (req, res, next) => {
    try { sendSuccess(res, await svc.requestReturn(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/books/:id/return-accept", async (req, res, next) => {
    try { sendSuccess(res, await svc.acceptReturn(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/books/:id/journey", async (req, res, next) => {
    try { sendSuccess(res, await svc.bookJourney(getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });

  const admin = requireRole("ADMIN", "SUPER_ADMIN");
  router.post("/admin/pdf-books", admin, validate({ body: pdfBookSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createPdfBook(req.body), 201); } catch (e) { next(e); }
  });
  router.patch("/admin/pdf-books/:id", admin, validate({ body: pdfBookSchema.partial() }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updatePdfBook(getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.delete("/admin/pdf-books/:id", admin, async (req, res, next) => {
    try { sendSuccess(res, await svc.deletePdfBook(getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });

  router.post("/books/:id/return-reject", async (req, res, next) => {
    try { sendSuccess(res, await svc.rejectReturn(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/books/my-requests", async (req, res, next) => {
    try { sendSuccess(res, await svc.myBookRequests(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.get("/books/borrowed", async (req, res, next) => {
    try { sendSuccess(res, await svc.borrowedBooks(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.get("/books/defaulters", async (req, res, next) => {
    try { sendSuccess(res, await svc.defaulters(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.patch("/books/:id", validate({ body: bookSchema.partial() }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateBook(getAuthUser(req), getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.post("/books/:id/transfer-confirm", validate({ body: z.object({
    conditionPhotos: z.array(z.string().url()).max(10).optional(),
    meetLocation: z.string().max(200).optional(),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.confirmBookTransfer(getAuthUser(req), getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.get("/books/by-owner/:ownerId", async (req, res, next) => {
    try { sendSuccess(res, await svc.booksByOwner(getRequiredParam(req, "ownerId"))); } catch (e) { next(e); }
  });
  router.patch("/books/:id/owner-note", validate({ body: z.object({ ownerNote: z.string().max(1000) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.setOwnerNote(getAuthUser(req), getRequiredParam(req, "id"), req.body.ownerNote)); } catch (e) { next(e); }
  });
  router.post("/books/:id/transfer-schedule", validate({ body: z.object({ scheduledAt: z.string().datetime(), meetLocation: z.string().max(300).optional() }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.scheduleTransfer(getAuthUser(req), getRequiredParam(req, "id"), req.body.scheduledAt, req.body.meetLocation)); } catch (e) { next(e); }
  });
  return router;
}  
