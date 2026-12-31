import { Router } from "express";
import { z } from "zod";
import { validate } from "../../shared/middleware/validate";
import { requireAuth, getAuthUser } from "../../shared/auth/auth-middleware";
import { requirePermission } from "../../shared/auth/permissions";
import { sendSuccess } from "../../shared/utils/response";
import { getRequiredParam } from "../../shared/utils/params";
import {
  appointmentSchema, complaintSchema, doctorSchema, hospitalSchema, organizationSchema,
  orgEventSchema, orgSectionSchema, prescriptionSchema, professionalSchema, ticketSchema, vaultAlarmSchema,
} from "./hospital.schemas";
import * as svc from "./hospital.service";

export function createHospitalRouter(): Router {
  const router = Router();
  const manage = requirePermission("hospital.manage");

  router.get("/organizations", async (_req, res, next) => {
    try { sendSuccess(res, await svc.listOrganizations()); } catch (e) { next(e); }
  });
  router.get("/events", async (_req, res, next) => {
    try { sendSuccess(res, await svc.listEvents()); } catch (e) { next(e); }
  });
  router.get("/professionals", validate({ query: z.object({ type: z.enum(["DOCTOR", "LAWYER"]).optional() }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.listProfessionals(typeof req.query.type === "string" ? req.query.type : undefined)); } catch (e) { next(e); }
  });
  router.get("/hospitals", async (_req, res, next) => {
    try { sendSuccess(res, await svc.listHospitals()); } catch (e) { next(e); }
  });

  router.use(requireAuth);

  router.post("/organizations", validate({ body: organizationSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createOrganization(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.patch("/admin/organizations/:id", manage, validate({ body: z.object({ status: z.enum(["APPROVED", "REJECTED", "SUSPENDED"]) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.reviewOrganization(getRequiredParam(req, "id"), req.body.status)); } catch (e) { next(e); }
  });
  router.post("/organizations/:id/sections", validate({ body: orgSectionSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.addOrgSection(getAuthUser(req), getRequiredParam(req, "id"), req.body), 201); } catch (e) { next(e); }
  });
  router.post("/organizations/:id/events", validate({ body: orgEventSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createOrgEvent(getAuthUser(req), getRequiredParam(req, "id"), req.body), 201); } catch (e) { next(e); }
  });

  router.post("/professionals/apply", validate({ body: professionalSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.applyProfessional(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.patch("/admin/professionals/:id", manage, validate({ body: z.object({ status: z.enum(["APPROVED", "REJECTED", "SUSPENDED"]) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.reviewProfessional(getRequiredParam(req, "id"), req.body.status)); } catch (e) { next(e); }
  });
  router.post("/appointments", validate({ body: appointmentSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.bookAppointment(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.get("/my-appointments", async (req, res, next) => {
    try { sendSuccess(res, await svc.myAppointments(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.patch("/appointments/:id", validate({ body: z.object({ status: z.enum(["APPROVED", "REJECTED", "CANCELLED", "FINISHED"]) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateAppointmentStatus(getAuthUser(req), getRequiredParam(req, "id"), req.body.status)); } catch (e) { next(e); }
  });
  router.post("/complaints", validate({ body: complaintSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.createComplaint(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.get("/admin/complaints", manage, async (_req, res, next) => {
    try { sendSuccess(res, await svc.listComplaints()); } catch (e) { next(e); }
  });

  router.get("/prescriptions", async (req, res, next) => {
    try { sendSuccess(res, await svc.listPrescriptions(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.post("/prescriptions", validate({ body: prescriptionSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.addPrescription(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.delete("/prescriptions/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.deletePrescription(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/vault-alarms", async (req, res, next) => {
    try { sendSuccess(res, await svc.listAlarms(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.post("/vault-alarms", validate({ body: vaultAlarmSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.addAlarm(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.patch("/vault-alarms/:id/toggle", async (req, res, next) => {
    try { sendSuccess(res, await svc.toggleAlarm(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.delete("/vault-alarms/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteAlarm(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });

  router.post("/hospitals/register", validate({ body: hospitalSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.registerHospital(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.get("/hospitals/mine", async (req, res, next) => {
    try { sendSuccess(res, await svc.myHospital(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.patch("/admin/hospitals/:id", manage, validate({ body: z.object({ status: z.enum(["APPROVED", "REJECTED", "SUSPENDED"]) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.reviewHospital(getRequiredParam(req, "id"), req.body.status)); } catch (e) { next(e); }
  });
  router.post("/hospitals/mine/doctors", validate({ body: doctorSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.addDoctor(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });

  router.post("/hospital-desk/conversations", validate({ body: z.object({
    initialMessage: z.string().min(1).max(5000),
    problemCategory: z.string().max(100).optional(),
    locationPreference: z.string().max(100).optional(),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.startHospitalConversation(getAuthUser(req), req.body.initialMessage, req.body.problemCategory, req.body.locationPreference), 201); } catch (e) { next(e); }
  });
  router.get("/hospital-desk/conversations/:id/messages", async (req, res, next) => {
    try { sendSuccess(res, await svc.hospitalMessages(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/hospital-desk/conversations/:id/messages", validate({ body: z.object({ text: z.string().min(1).max(5000) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.sendHospitalMessage(getAuthUser(req), getRequiredParam(req, "id"), req.body.text), 201); } catch (e) { next(e); }
  });
  router.get("/admin/hospital-desk/queue", manage, async (_req, res, next) => {
    try { sendSuccess(res, await svc.deskQueue()); } catch (e) { next(e); }
  });
  router.post("/admin/hospital-tickets", manage, validate({ body: ticketSchema }), async (req, res, next) => {
    try { sendSuccess(res, await svc.generateTicket(req.body), 201); } catch (e) { next(e); }
  });
  router.get("/hospital-tickets/mine", async (req, res, next) => {
    try { sendSuccess(res, await svc.myTickets(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.get("/hospital-tickets/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.getTicket(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.patch("/hospital-tickets/:id", validate({ body: z.object({ status: z.enum(["ARRIVED", "COMPLETED", "CANCELLED"]) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateTicketStatus(getAuthUser(req), getRequiredParam(req, "id"), req.body.status)); } catch (e) { next(e); }
  });

  return router;
}
