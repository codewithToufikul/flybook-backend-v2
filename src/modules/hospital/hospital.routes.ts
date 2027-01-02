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
  router.patch("/admin/hospitals/:id", manage, validate({ body: z.object({
    status: z.enum(["APPROVED", "REJECTED", "SUSPENDED"]).optional(),
    name: z.string().max(200).optional(), address: z.string().max(500).optional(),
    phone: z.string().max(30).optional(), defaultDiscountPercent: z.number().int().min(0).max(100).optional(),
  }) }), async (req, res, next) => {
    try {
      const { status, ...fields } = req.body;
      if (status) await svc.reviewHospital(getRequiredParam(req, "id"), status);
      if (Object.keys(fields).length > 0) {
        sendSuccess(res, await svc.adminUpdateHospital(getRequiredParam(req, "id"), fields));
      } else {
        sendSuccess(res, await svc.adminHospitalDetail(getRequiredParam(req, "id")));
      }
    } catch (e) { next(e); }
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
  router.get("/hospital-tickets/search", validate({ query: z.object({
    search: z.string().max(100).optional(), status: z.string().max(30).optional(),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.searchTickets(getAuthUser(req), {
      ...(typeof req.query.search === "string" ? { search: req.query.search } : {}),
      ...(typeof req.query.status === "string" ? { status: req.query.status } : {}),
    })); } catch (e) { next(e); }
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

  router.get("/admin/organizations/pending", manage, async (_req, res, next) => {
    try { sendSuccess(res, await svc.listPendingOrganizations()); } catch (e) { next(e); }
  });
  router.get("/admin/professionals/pending", manage, async (_req, res, next) => {
    try { sendSuccess(res, await svc.listPendingProfessionals()); } catch (e) { next(e); }
  });
  router.get("/admin/hospitals/pending", manage, async (_req, res, next) => {
    try { sendSuccess(res, await svc.listPendingHospitals()); } catch (e) { next(e); }
  });
  router.get("/organizations/mine", async (req, res, next) => {
    try { sendSuccess(res, await svc.myOrganizations(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.patch("/organizations/:id", validate({ body: organizationSchema.partial() }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateOrganization(getAuthUser(req), getRequiredParam(req, "id"), req.body)); } catch (e) { next(e); }
  });
  router.delete("/organizations/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteOrganization(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.patch("/organizations/:id/sections/:sectionId", validate({ body: orgSectionSchema.partial() }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateOrgSection(getAuthUser(req), getRequiredParam(req, "id"), getRequiredParam(req, "sectionId"), req.body)); } catch (e) { next(e); }
  });
  router.delete("/organizations/:id/sections/:sectionId", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteOrgSection(getAuthUser(req), getRequiredParam(req, "id"), getRequiredParam(req, "sectionId"))); } catch (e) { next(e); }
  });
  router.patch("/organizations/:id/events/:eventId", validate({ body: orgEventSchema.partial() }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateOrgEvent(getAuthUser(req), getRequiredParam(req, "id"), getRequiredParam(req, "eventId"), req.body)); } catch (e) { next(e); }
  });
  router.delete("/organizations/:id/events/:eventId", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteOrgEvent(getAuthUser(req), getRequiredParam(req, "id"), getRequiredParam(req, "eventId"))); } catch (e) { next(e); }
  });
  router.get("/professionals/me", async (req, res, next) => {
    try { sendSuccess(res, await svc.myProfessionalStatus(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.patch("/admin/complaints/:id", manage, validate({ body: z.object({ status: z.enum(["PENDING", "RESOLVED", "CLOSED"]) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateComplaintStatus(getRequiredParam(req, "id"), req.body.status)); } catch (e) { next(e); }
  });
  router.post("/hospital-desk/conversations/:id/close", async (req, res, next) => {
    try { sendSuccess(res, await svc.closeHospitalConversation(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.post("/hospital-desk/conversations/:id/suggest-doctor", validate({ body: z.object({ text: z.string().min(1).max(5000) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.suggestDoctor(getAuthUser(req), getRequiredParam(req, "id"), req.body.text), 201); } catch (e) { next(e); }
  });
  router.get("/hospital-tickets/verify/:ticketNumber", async (req, res, next) => {
    try { sendSuccess(res, await svc.verifyTicket(getAuthUser(req), getRequiredParam(req, "ticketNumber"))); } catch (e) { next(e); }
  });
  router.get("/hospitals/mine/stats", async (req, res, next) => {
    try { sendSuccess(res, await svc.hospitalStats(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.patch("/hospitals/mine", validate({ body: hospitalSchema.partial() }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateHospitalProfile(getAuthUser(req), req.body)); } catch (e) { next(e); }
  });
  router.patch("/hospitals/mine/doctors/:doctorId", validate({ body: doctorSchema.partial() }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateDoctor(getAuthUser(req), getRequiredParam(req, "doctorId"), req.body)); } catch (e) { next(e); }
  });
  router.delete("/hospitals/mine/doctors/:doctorId", async (req, res, next) => {
    try { sendSuccess(res, await svc.deleteDoctor(getAuthUser(req), getRequiredParam(req, "doctorId"))); } catch (e) { next(e); }
  });
  router.post("/vault/share", validate({ body: z.object({ hospitalId: z.string().min(1), hours: z.number().int().min(1).max(168).default(24) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.shareVault(getAuthUser(req), req.body.hospitalId, req.body.hours), 201); } catch (e) { next(e); }
  });
  router.delete("/vault/share/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.revokeVaultShare(getAuthUser(req), getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/vault/patient/:patientId", async (req, res, next) => {
    try { sendSuccess(res, await svc.patientVaultForHospital(getAuthUser(req), getRequiredParam(req, "patientId"))); } catch (e) { next(e); }
  });
  router.post("/vault/send-report", validate({ body: z.object({
    patientId: z.string().min(1),
    title: z.string().min(1).max(200),
    description: z.string().max(3000).optional(),
    fileUrl: z.string().url().max(500),
    fileType: z.string().max(60).optional(),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.sendVaultReport(getAuthUser(req), req.body), 201); } catch (e) { next(e); }
  });
  router.get("/vault/reports/incoming", async (req, res, next) => {
    try { sendSuccess(res, await svc.incomingVaultReports(getAuthUser(req))); } catch (e) { next(e); }
  });
  router.post("/vault/reports/:id/respond", validate({ body: z.object({ accept: z.boolean() }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.respondVaultReport(getAuthUser(req), getRequiredParam(req, "id"), req.body.accept)); } catch (e) { next(e); }
  });
  router.get("/prescriptions/patient/:patientId", async (req, res, next) => {
    try { sendSuccess(res, await svc.doctorPatientPrescriptions(getAuthUser(req), getRequiredParam(req, "patientId"))); } catch (e) { next(e); }
  });
  router.get("/hospital-tickets/:id/print", async (req, res, next) => {
    try {
      const { html } = await svc.ticketPrintable(getAuthUser(req), getRequiredParam(req, "id"));
      res.setHeader("Content-Type", "text/html; charset=utf-8");
      res.send(html);
    } catch (e) { next(e); }
  });
  router.post("/organizations/:id/events/:eventId/transfer", validate({ body: z.object({ toOrgId: z.string().min(1) }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.requestEventTransfer(getAuthUser(req), getRequiredParam(req, "id"), getRequiredParam(req, "eventId"), req.body.toOrgId), 201); } catch (e) { next(e); }
  });
  router.get("/admin/event-transfers", manage, async (_req, res, next) => {
    try { sendSuccess(res, await svc.listEventTransfers()); } catch (e) { next(e); }
  });
  router.patch("/admin/event-transfers/:id", manage, validate({ body: z.object({ approve: z.boolean() }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.reviewEventTransfer(getRequiredParam(req, "id"), req.body.approve)); } catch (e) { next(e); }
  });
  router.get("/organizations/:id/detail", async (req, res, next) => {
    try { sendSuccess(res, await svc.getOrganization(getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/events/:id", async (req, res, next) => {
    try { sendSuccess(res, await svc.getOrgEvent(getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.patch("/professionals/me", validate({ body: z.object({
    title: z.string().max(120).optional(),
    description: z.string().max(3000).optional(),
    dailyLimit: z.number().int().min(1).max(100).optional(),
  }) }), async (req, res, next) => {
    try { sendSuccess(res, await svc.updateProfessionalProfile(getAuthUser(req), req.body)); } catch (e) { next(e); }
  });
  router.get("/admin/hospitals/:id/detail", manage, async (req, res, next) => {
    try { sendSuccess(res, await svc.adminHospitalDetail(getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.delete("/admin/hospitals/:id", manage, async (req, res, next) => {
    try { sendSuccess(res, await svc.adminDeleteHospital(getRequiredParam(req, "id"))); } catch (e) { next(e); }
  });
  router.get("/hospital-desk/patients/:patientId/summary", async (req, res, next) => {
    try { sendSuccess(res, await svc.hospitalPatientSummary(getAuthUser(req), getRequiredParam(req, "patientId"))); } catch (e) { next(e); }
  });
  return router;
}
