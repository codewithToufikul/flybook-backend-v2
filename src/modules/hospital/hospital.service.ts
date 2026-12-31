import { randomInt } from "node:crypto";
import { prisma } from "../../infra/db/prisma";
import { AppError } from "../../shared/errors/AppError";
import type { AuthUser } from "../../shared/auth/auth-middleware";
import { isAdminRole } from "../../shared/auth/permissions";
import { stripUndefined } from "../../shared/utils/strip-undefined";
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
  return { appointment: await prisma.appointment.update({ where: { id }, data: { status: status as never } }) };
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
  return { ticket };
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
