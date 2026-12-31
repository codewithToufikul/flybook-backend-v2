import { z } from "zod";

export const organizationSchema = z.object({
  name: z.string().min(1).max(200),
  email: z.string().email().max(200).optional(),
  phone: z.string().max(30).optional(),
  website: z.string().url().max(300).optional(),
  address: z.string().max(300).optional(),
  description: z.string().max(3000).optional(),
  imageUrl: z.string().url().max(500).optional(),
});
export const orgSectionSchema = z.object({
  title: z.string().min(1).max(200),
  details: z.string().max(5000).optional(),
  imageUrl: z.string().url().max(500).optional(),
  videoUrl: z.string().url().max(500).optional(),
  sortOrder: z.number().int().min(0).default(0),
});
export const orgEventSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(5000).optional(),
  place: z.string().max(200).optional(),
  imageUrl: z.string().url().max(500).optional(),
  startsAt: z.string().datetime(),
});
export const professionalSchema = z.object({
  type: z.enum(["DOCTOR", "LAWYER"]),
  title: z.string().max(200).optional(),
  description: z.string().max(3000).optional(),
  dailyLimit: z.number().int().min(1).max(100).default(10),
});
export const appointmentSchema = z.object({
  professionalId: z.string().min(1),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  reason: z.string().max(1000).optional(),
});
export const complaintSchema = z.object({
  name: z.string().min(1).max(120),
  phone: z.string().min(6).max(30),
  email: z.string().email().max(200).optional(),
  location: z.string().max(200).optional(),
  message: z.string().min(1).max(5000),
  priority: z.enum(["low", "normal", "high"]).default("normal"),
});
export const prescriptionSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().max(3000).optional(),
  doctorHospitalName: z.string().max(200).optional(),
  fileUrl: z.string().url().max(500),
  fileType: z.string().max(60).optional(),
  date: z.string().max(30).optional(),
});
export const vaultAlarmSchema = z.object({
  title: z.string().min(1).max(200),
  medicineName: z.string().min(1).max(200),
  message: z.string().max(1000).optional(),
  imageUrl: z.string().url().max(500).optional(),
  slots: z.array(z.object({ time: z.string().regex(/^\d{2}:\d{2}$/), label: z.string().max(80).optional() })).min(1).max(10),
});
export const hospitalSchema = z.object({
  name: z.string().min(1).max(200),
  code: z.string().max(60).optional(),
  email: z.string().email().max(200).optional(),
  phone: z.string().max(30).optional(),
  city: z.string().max(100).optional(),
  address: z.string().max(300).optional(),
  departments: z.array(z.string().max(80)).max(30).default([]),
  defaultDiscountPercent: z.number().int().min(0).max(100).default(20),
  licenseNumber: z.string().max(100).optional(),
});
export const doctorSchema = z.object({
  name: z.string().min(1).max(200),
  specialty: z.string().max(120).optional(),
  feePoisa: z.number().int().min(0).default(0),
  available: z.boolean().default(true),
});
export const ticketSchema = z.object({
  patientId: z.string().min(1),
  hospitalId: z.string().min(1).optional(),
  hospitalName: z.string().min(1).max(200),
  doctorName: z.string().min(1).max(200),
  appointmentDate: z.string().max(30),
  feePoisa: z.number().int().min(0),
  discountPercent: z.number().int().min(0).max(100).default(20),
});
