import QRCode from "qrcode";
import { randomInt } from "node:crypto";
import { prisma } from "../../infra/db/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { AuthUser } from "../../shared/auth/auth-middleware";
import { isAdminRole } from "../../shared/auth/permissions";
import { stripUndefined } from "../../shared/utils/strip-undefined";
import { emitToUser } from "../../infra/socket/socket";
import { notify } from "../notification/notification.service";
import type { z } from "zod";
import type {
  appointmentSchema, complaintSchema, doctorSchema, hospitalSchema, organizationSchema,
  orgEventSchema, orgSectionSchema, prescriptionSchema, professionalSchema, ticketSchema, vaultAlarmSchema,
} from "./hospital.schemas";

const publicUser = { id: true, name: true, username: true, avatarUrl: true } as const;

async function isHospitalDesk(me: AuthUser): Promise<boolean> {
  if (isAdminRole(me.role)) return true;
  const user = await prisma.user.findUnique({ where: { id: me.id }, select: { adminPermissions: true } });
  return user?.adminPermissions.includes("hospital.manage") ?? false;
}

// ---------- Organization / Event ----------
export async function createOrganization(me: AuthUser, input: z.infer<typeof organizationSchema>) {
  return { organization: await prisma.organization.create({ data: stripUndefined({ ownerId: me.id, ...input }) as never }) };
}
export async function listOrganizations() {
  return {
    organizations: await prisma.organization.findMany({
      where: { status: "APPROVED" },
      include: { sections: { orderBy: { sortOrder: "asc" } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  };
}
export async function reviewOrganization(id: string, status: "APPROVED" | "REJECTED" | "SUSPENDED") {
  return { organization: await prisma.organization.update({ where: { id }, data: { status } }) };
}
async function assertOrgOwner(me: AuthUser, orgId: string) {
  const org = await prisma.organization.findUnique({ where: { id: orgId } });
  if (!org) throw AppError.notFound("Organization not found");
  if (org.ownerId !== me.id && !isAdminRole(me.role)) throw AppError.forbidden("Not your organization");
  return org;
}
export async function addOrgSection(me: AuthUser, orgId: string, input: z.infer<typeof orgSectionSchema>) {
  await assertOrgOwner(me, orgId);
  return { section: await prisma.orgSection.create({ data: stripUndefined({ organizationId: orgId, ...input }) as never }) };
}
export async function createOrgEvent(me: AuthUser, orgId: string, input: z.infer<typeof orgEventSchema>) {
  await assertOrgOwner(me, orgId);
  return { event: await prisma.orgEvent.create({ data: stripUndefined({ organizationId: orgId, ...input }) as never }) };
}
export async function listEvents() {
  return {
    events: await prisma.orgEvent.findMany({
      where: { organization: { status: "APPROVED" } },
      include: { organization: { select: { id: true, name: true } } },
      orderBy: { startsAt: "asc" },
      take: 100,
    }),
  };
}

// ---------- Social response ----------
export async function applyProfessional(me: AuthUser, input: z.infer<typeof professionalSchema>) {
  const existing = await prisma.professionalProfile.findUnique({ where: { userId: me.id } });
  if (existing && existing.status !== "REJECTED") throw AppError.conflict("Professional profile already exists");
  const profile = existing
    ? await prisma.professionalProfile.update({ where: { userId: me.id }, data: { ...stripUndefined(input), status: "PENDING" } })
    : await prisma.professionalProfile.create({ data: stripUndefined({ userId: me.id, ...input }) as never });
  return { professionalProfile: profile };
}
export async function listProfessionals(type?: string) {
  return {
    professionals: await prisma.professionalProfile.findMany({
      where: { status: "APPROVED", ...(type ? { type } : {}) },
      include: { user: { select: publicUser } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  };
}
export async function reviewProfessional(id: string, status: "APPROVED" | "REJECTED" | "SUSPENDED") {
  return { professionalProfile: await prisma.professionalProfile.update({ where: { id }, data: { status } }) };
}
export async function bookAppointment(me: AuthUser, input: z.infer<typeof appointmentSchema>) {
  const professional = await prisma.professionalProfile.findUnique({ where: { id: input.professionalId } });
  if (!professional || professional.status !== "APPROVED") throw AppError.notFound("Professional not found");
  const activeCount = await prisma.appointment.count({
    where: { userId: me.id, status: { in: ["PENDING", "APPROVED"] } },
  });
  if (activeCount >= 3) throw AppError.conflict("সর্বোচ্চ 3টা active appointment রাখা যাবে");
  const dayCount = await prisma.appointment.count({
    where: { professionalId: input.professionalId, date: input.date, status: { in: ["PENDING", "APPROVED"] } },
  });
  if (dayCount >= professional.dailyLimit) throw AppError.conflict("ওই দিনের limit শেষ");
  try {
    const appointment = await prisma.appointment.create({
      data: stripUndefined({ userId: me.id, ...input }) as never,
    });
    await notify({
      userId: professional.userId, actorId: me.id, type: "SYSTEM",
      title: "New appointment", body: `${input.date} ${input.time}-এ appointment request`,
    }).catch(() => undefined);
    return { appointment };
  } catch {
    throw AppError.conflict("ওই সময়ের slot আগেই book করা");
  }
}
export async function myAppointments(me: AuthUser) {
  return {
    appointments: await prisma.appointment.findMany({
      where: { userId: me.id },
      include: { professional: { include: { user: { select: publicUser } } } },
      orderBy: { createdAt: "desc" },
    }),
  };
}
export async function updateAppointmentStatus(me: AuthUser, id: string, status: string) {
  const appointment = await prisma.appointment.findUnique({ where: { id }, include: { professional: true } });
  if (!appointment) throw AppError.notFound("Appointment not found");
  const isProfessional = appointment.professional.userId === me.id;
  const isPatient = appointment.userId === me.id;
  if (!isProfessional && !isPatient && !isAdminRole(me.role)) throw AppError.forbidden("Not your appointment");
  if (isPatient && !isProfessional && status !== "CANCELLED") throw AppError.forbidden("Patient শুধু cancel করতে পারে");
  const updated = await prisma.appointment.update({ where: { id }, data: { status: status as never } });
  await notify({
    userId: isProfessional ? appointment.userId : appointment.professional.userId,
    actorId: me.id, type: "SYSTEM",
    title: "Appointment update", body: `Appointment ${status.toLowerCase()} হয়েছে`,
  }).catch(() => undefined);
  return { appointment: updated };
}
export async function createComplaint(me: AuthUser, input: z.infer<typeof complaintSchema>) {
  return { complaint: await prisma.complaint.create({ data: stripUndefined({ userId: me.id, ...input }) as never }) };
}
export async function listComplaints() {
  return { complaints: await prisma.complaint.findMany({ orderBy: { createdAt: "desc" }, take: 100 }) };
}

// ---------- Prescription / alarm ----------
export async function listPrescriptions(me: AuthUser) {
  return { prescriptions: await prisma.prescription.findMany({ where: { userId: me.id }, orderBy: { createdAt: "desc" } }) };
}
export async function addPrescription(me: AuthUser, input: z.infer<typeof prescriptionSchema>) {
  return { prescription: await prisma.prescription.create({ data: stripUndefined({ userId: me.id, ...input }) as never }) };
}
export async function deletePrescription(me: AuthUser, id: string) {
  const result = await prisma.prescription.deleteMany({ where: { id, userId: me.id } });
  if (result.count === 0) throw AppError.notFound("Prescription not found");
  return { deleted: true };
}
export async function listAlarms(me: AuthUser) {
  return { alarms: await prisma.vaultAlarm.findMany({ where: { userId: me.id }, orderBy: { createdAt: "desc" } }) };
}
export async function addAlarm(me: AuthUser, input: z.infer<typeof vaultAlarmSchema>) {
  return { alarm: await prisma.vaultAlarm.create({ data: stripUndefined({ userId: me.id, ...input }) as never }) };
}
export async function toggleAlarm(me: AuthUser, id: string) {
  const alarm = await prisma.vaultAlarm.findFirst({ where: { id, userId: me.id } });
  if (!alarm) throw AppError.notFound("Alarm not found");
  return { alarm: await prisma.vaultAlarm.update({ where: { id }, data: { active: !alarm.active } }) };
}
export async function deleteAlarm(me: AuthUser, id: string) {
  const result = await prisma.vaultAlarm.deleteMany({ where: { id, userId: me.id } });
  if (result.count === 0) throw AppError.notFound("Alarm not found");
  return { deleted: true };
}

// ---------- Hospital ----------
export async function registerHospital(me: AuthUser, input: z.infer<typeof hospitalSchema>) {
  const existing = await prisma.hospital.findUnique({ where: { ownerId: me.id } });
  if (existing && existing.status !== "REJECTED") throw AppError.conflict("Hospital profile already exists");
  const hospital = existing
    ? await prisma.hospital.update({ where: { ownerId: me.id }, data: { ...stripUndefined(input), status: "PENDING" } })
    : await prisma.hospital.create({ data: stripUndefined({ ownerId: me.id, ...input }) as never });
  return { hospital };
}
export async function listHospitals() {
  return {
    hospitals: await prisma.hospital.findMany({
      where: { status: "APPROVED" },
      include: { doctors: { where: { available: true } } },
      orderBy: { createdAt: "desc" },
      take: 100,
    }),
  };
}
export async function reviewHospital(id: string, status: "APPROVED" | "REJECTED" | "SUSPENDED") {
  return { hospital: await prisma.hospital.update({ where: { id }, data: { status } }) };
}
async function assertHospitalOwner(me: AuthUser) {
  const hospital = await prisma.hospital.findUnique({ where: { ownerId: me.id } });
  if (!hospital) throw AppError.notFound("Hospital profile not found");
  if (hospital.status !== "APPROVED" && !isAdminRole(me.role)) throw AppError.forbidden("Hospital approved নয়");
  return hospital;
}
export async function addDoctor(me: AuthUser, input: z.infer<typeof doctorSchema>) {
  const hospital = await assertHospitalOwner(me);
  return { doctor: await prisma.hospitalDoctor.create({ data: stripUndefined({ hospitalId: hospital.id, ...input }) as never }) };
}
export async function myHospital(me: AuthUser) {
  return {
    hospital: await prisma.hospital.findUnique({
      where: { ownerId: me.id },
      include: { doctors: true, tickets: { orderBy: { createdAt: "desc" }, take: 50 } },
    }),
  };
}

// ---------- Hospital desk chat + ticket ----------
export async function startHospitalConversation(me: AuthUser, initialMessage: string, problemCategory?: string, locationPreference?: string) {
  const existing = await prisma.hospitalConversation.findFirst({
    where: { patientId: me.id, status: { in: ["WAITING", "ACTIVE", "SUGGESTED", "TICKET_GENERATED"] } },
  });
  if (existing) return { conversation: existing };
  const conversation = await prisma.$transaction(async (tx) => {
    const created = await tx.hospitalConversation.create({
      data: stripUndefined({ patientId: me.id, problemCategory, locationPreference }) as never,
    });
    await tx.hospitalMessage.create({
      data: { conversationId: created.id, senderId: me.id, senderRole: "PATIENT", text: initialMessage },
    });
    return created;
  });
  return { conversation };
}
async function assertConversationAccess(me: AuthUser, conversationId: string) {
  const conversation = await prisma.hospitalConversation.findUnique({ where: { id: conversationId } });
  if (!conversation) throw AppError.notFound("Conversation not found");
  const isDesk = await isHospitalDesk(me);
  if (conversation.patientId !== me.id && !isDesk) throw AppError.notFound("Conversation not found");
  return { conversation, isDesk };
}
export async function hospitalMessages(me: AuthUser, conversationId: string) {
  await assertConversationAccess(me, conversationId);
  return {
    messages: await prisma.hospitalMessage.findMany({
      where: { conversationId },
      orderBy: { createdAt: "asc" },
      take: 200,
    }),
  };
}
export async function sendHospitalMessage(me: AuthUser, conversationId: string, text: string) {
  const { isDesk } = await assertConversationAccess(me, conversationId);
  const message = await prisma.hospitalMessage.create({
    data: { conversationId, senderId: me.id, senderRole: isDesk ? "ADMIN" : "PATIENT", text },
  });
  if (isDesk) {
    await prisma.hospitalConversation.updateMany({
      where: { id: conversationId, status: "WAITING" },
      data: { status: "ACTIVE" },
    });
  }
  const { conversation } = await assertConversationAccess(me, conversationId);
  emitToUser(conversation.patientId, "hospital:new_message", { conversationId, message });
  return { message };
}
export async function deskQueue() {
  return {
    conversations: await prisma.hospitalConversation.findMany({
      where: { status: { in: ["WAITING", "ACTIVE", "SUGGESTED", "TICKET_GENERATED"] } },
      include: { patient: { select: publicUser } },
      orderBy: { createdAt: "asc" },
      take: 100,
    }),
  };
}
export async function generateTicket(input: z.infer<typeof ticketSchema>) {
  const discountPoisa = Math.floor((input.feePoisa * input.discountPercent) / 100);
  const ticket = await prisma.hospitalTicket.create({
    data: {
      ticketNumber: `FB-HOSP-${new Date().getFullYear()}-${randomInt(100000, 999999)}`,
      patientId: input.patientId,
      ...(input.hospitalId ? { hospitalId: input.hospitalId } : {}),
      hospitalName: input.hospitalName,
      doctorName: input.doctorName,
      appointmentDate: input.appointmentDate,
      feePoisa: input.feePoisa,
      discountPercent: input.discountPercent,
      discountPoisa,
      payablePoisa: input.feePoisa - discountPoisa,
    },
  });
  await notify({
    userId: input.patientId, type: "SYSTEM",
    title: "Hospital ticket", body: `${input.hospitalName}-এর ticket তৈরি: ${ticket.ticketNumber}`,
  }).catch(() => undefined);
  return { ticket: { ...ticket, qrPayload: ticket.ticketNumber } };
}
export async function myTickets(me: AuthUser) {
  return { tickets: await prisma.hospitalTicket.findMany({ where: { patientId: me.id }, orderBy: { createdAt: "desc" } }) };
}
export async function getTicket(me: AuthUser, id: string) {
  const ticket = await prisma.hospitalTicket.findUnique({ where: { id }, include: { hospital: { select: { ownerId: true } } } });
  if (!ticket) throw AppError.notFound("Ticket not found");
  const allowed = ticket.patientId === me.id || (await isHospitalDesk(me)) || ticket.hospital?.ownerId === me.id;
  if (!allowed) throw AppError.notFound("Ticket not found");
  return { ticket };
}
export async function updateTicketStatus(me: AuthUser, id: string, status: string) {
  const ticket = await prisma.hospitalTicket.findUnique({ where: { id }, include: { hospital: { select: { ownerId: true } } } });
  if (!ticket) throw AppError.notFound("Ticket not found");
  const allowed = (await isHospitalDesk(me)) || ticket.hospital?.ownerId === me.id;
  if (!allowed) throw AppError.forbidden("Ticket status বদলানো যাবে না");
  return { ticket: await prisma.hospitalTicket.update({ where: { id }, data: { status: status as never } }) };
}

// ---------- Phase 19 gap fix ----------
export async function listPendingOrganizations() {
  return { organizations: await prisma.organization.findMany({ where: { status: "PENDING" }, include: { owner: { select: publicUser } }, orderBy: { createdAt: "desc" } }) };
}
export async function listPendingProfessionals() {
  return { professionals: await prisma.professionalProfile.findMany({ where: { status: "PENDING" }, include: { user: { select: publicUser } }, orderBy: { createdAt: "desc" } }) };
}
export async function listPendingHospitals() {
  return { hospitals: await prisma.hospital.findMany({ where: { status: "PENDING" }, include: { owner: { select: publicUser } }, orderBy: { createdAt: "desc" } }) };
}
export async function myOrganizations(me: AuthUser) {
  return { organizations: await prisma.organization.findMany({ where: { ownerId: me.id }, include: { sections: true, events: true }, orderBy: { createdAt: "desc" } }) };
}
export async function updateOrganization(me: AuthUser, id: string, input: Partial<z.infer<typeof organizationSchema>>) {
  await assertOrgOwner(me, id);
  return { organization: await prisma.organization.update({ where: { id }, data: stripUndefined(input) }) };
}
export async function deleteOrganization(me: AuthUser, id: string) {
  const org = await assertOrgOwner(me, id);
  await prisma.organization.delete({ where: { id: org.id } });
  return { deleted: true };
}
export async function updateOrgSection(me: AuthUser, orgId: string, sectionId: string, input: Partial<z.infer<typeof orgSectionSchema>>) {
  await assertOrgOwner(me, orgId);
  const result = await prisma.orgSection.updateMany({ where: { id: sectionId, organizationId: orgId }, data: stripUndefined(input) });
  if (result.count === 0) throw AppError.notFound("Section not found");
  return { section: await prisma.orgSection.findUnique({ where: { id: sectionId } }) };
}
export async function deleteOrgSection(me: AuthUser, orgId: string, sectionId: string) {
  await assertOrgOwner(me, orgId);
  const result = await prisma.orgSection.deleteMany({ where: { id: sectionId, organizationId: orgId } });
  if (result.count === 0) throw AppError.notFound("Section not found");
  return { deleted: true };
}
export async function updateOrgEvent(me: AuthUser, orgId: string, eventId: string, input: Partial<z.infer<typeof orgEventSchema>>) {
  await assertOrgOwner(me, orgId);
  const result = await prisma.orgEvent.updateMany({ where: { id: eventId, organizationId: orgId }, data: stripUndefined(input) as never });
  if (result.count === 0) throw AppError.notFound("Event not found");
  return { event: await prisma.orgEvent.findUnique({ where: { id: eventId } }) };
}
export async function deleteOrgEvent(me: AuthUser, orgId: string, eventId: string) {
  await assertOrgOwner(me, orgId);
  const result = await prisma.orgEvent.deleteMany({ where: { id: eventId, organizationId: orgId } });
  if (result.count === 0) throw AppError.notFound("Event not found");
  return { deleted: true };
}
export async function myProfessionalStatus(me: AuthUser) {
  const profile = await prisma.professionalProfile.findUnique({ where: { userId: me.id } });
  if (!profile) return { professionalProfile: null, stats: null };
  const [pending, approved, finished] = await Promise.all([
    prisma.appointment.count({ where: { professionalId: profile.id, status: "PENDING" } }),
    prisma.appointment.count({ where: { professionalId: profile.id, status: "APPROVED" } }),
    prisma.appointment.count({ where: { professionalId: profile.id, status: "FINISHED" } }),
  ]);
  return { professionalProfile: profile, stats: { pending, approved, finished } };
}
export async function updateComplaintStatus(id: string, status: string) {
  return { complaint: await prisma.complaint.update({ where: { id }, data: { status } }) };
}
export async function closeHospitalConversation(me: AuthUser, conversationId: string) {
  await assertConversationAccess(me, conversationId);
  return { conversation: await prisma.hospitalConversation.update({ where: { id: conversationId }, data: { status: "CLOSED" } }) };
}
export async function suggestDoctor(me: AuthUser, conversationId: string, text: string) {
  const { isDesk, conversation } = await assertConversationAccess(me, conversationId);
  if (!isDesk) throw AppError.forbidden("শুধু desk doctor suggest করতে পারে");
  const message = await prisma.hospitalMessage.create({
    data: { conversationId, senderId: me.id, senderRole: "ADMIN", text },
  });
  await prisma.hospitalConversation.update({ where: { id: conversationId }, data: { status: "SUGGESTED" } });
  emitToUser(conversation.patientId, "hospital:suggest_doctor", { conversationId, message });
  return { message };
}
export async function verifyTicket(me: AuthUser, ticketNumber: string) {
  const ticket = await prisma.hospitalTicket.findUnique({ where: { ticketNumber }, include: { hospital: { select: { ownerId: true } }, patient: { select: publicUser } } });
  if (!ticket) throw AppError.notFound("Ticket not found");
  const allowed = (await isHospitalDesk(me)) || ticket.hospital?.ownerId === me.id;
  if (!allowed) throw AppError.forbidden("Ticket verify করা যাবে না");
  return { ticket, valid: ticket.status === "ISSUED" || ticket.status === "ARRIVED" };
}
export async function hospitalStats(me: AuthUser) {
  const hospital = await assertHospitalOwner(me);
  const tickets = await prisma.hospitalTicket.findMany({ where: { hospitalId: hospital.id } });
  return {
    totalTickets: tickets.length,
    totalDiscountPoisa: tickets.reduce((sum, t) => sum + t.discountPoisa, 0),
    totalPayablePoisa: tickets.reduce((sum, t) => sum + t.payablePoisa, 0),
    byStatus: tickets.reduce<Record<string, number>>((acc, t) => { acc[t.status] = (acc[t.status] ?? 0) + 1; return acc; }, {}),
  };
}
export async function updateDoctor(me: AuthUser, doctorId: string, input: Partial<z.infer<typeof doctorSchema>>) {
  const hospital = await assertHospitalOwner(me);
  const result = await prisma.hospitalDoctor.updateMany({ where: { id: doctorId, hospitalId: hospital.id }, data: stripUndefined(input) });
  if (result.count === 0) throw AppError.notFound("Doctor not found");
  return { doctor: await prisma.hospitalDoctor.findUnique({ where: { id: doctorId } }) };
}
export async function deleteDoctor(me: AuthUser, doctorId: string) {
  const hospital = await assertHospitalOwner(me);
  const result = await prisma.hospitalDoctor.deleteMany({ where: { id: doctorId, hospitalId: hospital.id } });
  if (result.count === 0) throw AppError.notFound("Doctor not found");
  return { deleted: true };
}
export async function updateHospitalProfile(me: AuthUser, input: Partial<z.infer<typeof hospitalSchema>>) {
  const hospital = await prisma.hospital.findUnique({ where: { ownerId: me.id } });
  if (!hospital) throw AppError.notFound("Hospital profile not found");
  return { hospital: await prisma.hospital.update({ where: { id: hospital.id }, data: stripUndefined(input) }) };
}

// Vault sharing — patient-এর consent ছাড়া কেউ prescription দেখতে পারবে না
export async function shareVault(me: AuthUser, hospitalId: string, hours = 24) {
  const hospital = await prisma.hospital.findUnique({ where: { id: hospitalId } });
  if (!hospital || hospital.status !== "APPROVED") throw AppError.notFound("Hospital not found");
  const share = await prisma.vaultShare.create({
    data: { patientId: me.id, hospitalId, expiresAt: new Date(Date.now() + hours * 60 * 60 * 1000) },
  });
  await notify({
    userId: hospital.ownerId, actorId: me.id, type: "SYSTEM",
    title: "Vault shared", body: `Patient ${hours} ঘণ্টার জন্য prescription vault share করেছে`,
  }).catch(() => undefined);
  return { share };
}
export async function revokeVaultShare(me: AuthUser, shareId: string) {
  const result = await prisma.vaultShare.updateMany({
    where: { id: shareId, patientId: me.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (result.count === 0) throw AppError.notFound("Share not found");
  return { revoked: true };
}
export async function patientVaultForHospital(me: AuthUser, patientId: string) {
  const hospital = await assertHospitalOwner(me);
  const share = await prisma.vaultShare.findFirst({
    where: { patientId, hospitalId: hospital.id, revokedAt: null, expiresAt: { gt: new Date() } },
  });
  if (!share) throw AppError.forbidden("Patient vault share করেনি বা মেয়াদ শেষ");
  return {
    prescriptions: await prisma.prescription.findMany({ where: { userId: patientId }, orderBy: { createdAt: "desc" } }),
    shareExpiresAt: share.expiresAt,
  };
}
export async function sendVaultReport(me: AuthUser, input: { patientId: string; title: string; description?: string; fileUrl: string; fileType?: string }) {
  const hospital = await assertHospitalOwner(me);
  const report = await prisma.vaultReport.create({
    data: stripUndefined({ hospitalId: hospital.id, ...input }) as never,
  });
  await notify({
    userId: input.patientId, actorId: me.id, type: "SYSTEM",
    title: "New report", body: `${hospital.name} থেকে report এসেছে — approve করলে vault-এ যোগ হবে`,
  }).catch(() => undefined);
  return { report };
}
export async function incomingVaultReports(me: AuthUser) {
  return { reports: await prisma.vaultReport.findMany({ where: { patientId: me.id }, orderBy: { createdAt: "desc" } }) };
}
export async function respondVaultReport(me: AuthUser, reportId: string, accept: boolean) {
  const report = await prisma.vaultReport.findUnique({ where: { id: reportId } });
  if (!report || report.patientId !== me.id) throw AppError.notFound("Report not found");
  if (report.status !== "PENDING") throw AppError.conflict("আগেই সিদ্ধান্ত হয়েছে");
  const updated = await prisma.vaultReport.update({
    where: { id: reportId },
    data: { status: accept ? "ACCEPTED" : "REJECTED" },
  });
  if (accept) {
    await prisma.prescription.create({
      data: {
        userId: me.id,
        title: report.title,
        ...(report.description ? { description: report.description } : {}),
        fileUrl: report.fileUrl,
        ...(report.fileType ? { fileType: report.fileType } : {}),
      },
    });
  }
  return { report: updated };
}

export async function doctorPatientPrescriptions(me: AuthUser, patientId: string) {
  const profile = await prisma.professionalProfile.findUnique({ where: { userId: me.id } });
  if (!profile || profile.status !== "APPROVED") throw AppError.forbidden("Approved professional account required");
  const appointment = await prisma.appointment.findFirst({
    where: { professionalId: profile.id, userId: patientId, status: "APPROVED" },
  });
  if (!appointment) throw AppError.forbidden("Patient-এর approved appointment নেই");
  return {
    prescriptions: await prisma.prescription.findMany({
      where: { userId: patientId },
      orderBy: { createdAt: "desc" },
    }),
  };
}

export async function ticketPrintable(me: AuthUser, id: string) {
  const { ticket } = await getTicket(me, id);
  const taka = (poisa: number) => (poisa / 100).toFixed(2);
  const esc = (value: unknown) => String(value ?? "")
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const qrImage = await QRCode.toDataURL(ticket.ticketNumber, { width: 220, margin: 1 });
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>FlyBook Hospital Ticket</title>
<style>body{font-family:sans-serif;max-width:480px;margin:40px auto;padding:24px;border:2px solid #1450B4;border-radius:12px}h1{color:#1450B4;font-size:22px}.row{display:flex;justify-content:space-between;margin:8px 0}.qr{font-size:28px;letter-spacing:2px;text-align:center;margin:16px 0;font-weight:bold}</style></head>
<body><h1>FlyBook Hospital Ticket</h1>
<div style="text-align:center"><img src="${qrImage}" alt="QR" width="220" height="220"></div><div class="qr">${esc(ticket.ticketNumber)}</div>
<div class="row"><span>Hospital</span><b>${esc(ticket.hospitalName)}</b></div>
<div class="row"><span>Doctor</span><b>${esc(ticket.doctorName)}</b></div>
<div class="row"><span>Date</span><b>${esc(ticket.appointmentDate)}</b></div>
<div class="row"><span>Fee</span><b>${taka(ticket.feePoisa)} BDT</b></div>
<div class="row"><span>Discount (${ticket.discountPercent}%)</span><b>-${taka(ticket.discountPoisa)} BDT</b></div>
<div class="row"><span>Payable</span><b>${taka(ticket.payablePoisa)} BDT</b></div>
<div class="row"><span>Status</span><b>${esc(ticket.status)}</b></div>
<p style="text-align:center;color:#555">Hospital-এ এই ticket number/QR দেখাও</p>
</body></html>`;
  return { html, ticketNumber: ticket.ticketNumber };
}

export async function requestEventTransfer(me: AuthUser, orgId: string, eventId: string, toOrgId: string) {
  await assertOrgOwner(me, orgId);
  const event = await prisma.orgEvent.findFirst({ where: { id: eventId, organizationId: orgId } });
  if (!event) throw AppError.notFound("Event not found");
  const target = await prisma.organization.findUnique({ where: { id: toOrgId } });
  if (!target) throw AppError.notFound("Target organization not found");
  const transfer = await prisma.eventTransfer.create({
    data: { eventId, fromOrgId: orgId, toOrgId, requestedById: me.id },
  });
  return { transfer };
}
export async function listEventTransfers() {
  return { transfers: await prisma.eventTransfer.findMany({ where: { status: "PENDING" }, orderBy: { createdAt: "desc" } }) };
}
export async function reviewEventTransfer(transferId: string, approve: boolean) {
  const transfer = await prisma.eventTransfer.findUnique({ where: { id: transferId } });
  if (!transfer || transfer.status !== "PENDING") throw AppError.notFound("Transfer request not found");
  if (approve) {
    await prisma.$transaction([
      prisma.orgEvent.update({ where: { id: transfer.eventId }, data: { organizationId: transfer.toOrgId } }),
      prisma.eventTransfer.update({ where: { id: transferId }, data: { status: "APPROVED" } }),
    ]);
  } else {
    await prisma.eventTransfer.update({ where: { id: transferId }, data: { status: "REJECTED" } });
  }
  return { transfer: await prisma.eventTransfer.findUnique({ where: { id: transferId } }) };
}

export async function getOrganization(id: string) {
  const organization = await prisma.organization.findFirst({
    where: { id, status: "APPROVED" },
    include: { sections: true, events: { orderBy: { startsAt: "asc" } }, owner: { select: publicUser } },
  });
  if (!organization) throw AppError.notFound("Organization not found");
  return { organization };
}
export async function getOrgEvent(id: string) {
  const event = await prisma.orgEvent.findUnique({
    where: { id },
    include: { organization: { select: { id: true, name: true, status: true } } },
  });
  if (!event || event.organization.status !== "APPROVED") throw AppError.notFound("Event not found");
  return { event };
}
export async function updateProfessionalProfile(me: AuthUser, input: { title?: string; description?: string; dailyLimit?: number }) {
  const profile = await prisma.professionalProfile.findUnique({ where: { userId: me.id } });
  if (!profile) throw AppError.notFound("Professional profile not found");
  return {
    professionalProfile: await prisma.professionalProfile.update({
      where: { id: profile.id },
      data: stripUndefined(input),
    }),
  };
}

export async function adminHospitalDetail(id: string) {
  const hospital = await prisma.hospital.findUnique({
    where: { id },
    include: { doctors: true, owner: { select: { id: true, name: true, username: true } } },
  });
  if (!hospital) throw AppError.notFound("Hospital not found");
  return { hospital };
}

export async function adminUpdateHospital(id: string, input: Record<string, unknown>) {
  const hospital = await prisma.hospital.update({ where: { id }, data: stripUndefined(input) as never });
  return { hospital };
}

export async function adminDeleteHospital(id: string) {
  await prisma.hospital.delete({ where: { id } });
  return { deleted: true };
}

export async function searchTickets(me: AuthUser, query: { search?: string; status?: string }) {
  const desk = await isHospitalDesk(me);
  const tickets = await prisma.hospitalTicket.findMany({
    where: {
      ...(desk ? {} : { patientId: me.id }),
      ...(query.status ? { status: query.status as never } : {}),
      ...(query.search ? { OR: [
        { ticketNumber: { contains: query.search, mode: "insensitive" } },
        { hospitalName: { contains: query.search, mode: "insensitive" } },
        { doctorName: { contains: query.search, mode: "insensitive" } },
      ] } : {}),
    },
    orderBy: { createdAt: "desc" },
    take: 100,
  });
  return { tickets };
}

export async function hospitalPatientSummary(me: AuthUser, patientId: string) {
  if (!(await isHospitalDesk(me))) throw AppError.forbidden("Hospital desk only");
  const [user, tickets, appointments] = await Promise.all([
    prisma.user.findUnique({ where: { id: patientId }, select: { id: true, name: true, username: true, avatarUrl: true } }),
    prisma.hospitalTicket.findMany({ where: { patientId }, orderBy: { createdAt: "desc" }, take: 20 }),
    prisma.appointment.findMany({ where: { userId: patientId }, orderBy: { createdAt: "desc" }, take: 20 }),
  ]);
  if (!user) throw AppError.notFound("Patient not found");
  return { patient: user, tickets, appointments };
}
