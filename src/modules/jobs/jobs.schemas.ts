import { z } from "zod";

export const employerSchema = z.object({
  companyName: z.string().min(1).max(200),
  companyWebsite: z.string().url().max(300).optional(),
  companyLocation: z.string().max(200).optional(),
  description: z.string().max(3000).optional(),
});

export const jobBaseSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().min(1).max(10000),
  category: z.string().max(80).optional(),
  jobType: z.string().max(40).optional(),
  location: z.string().max(120).optional(),
  salaryMinPoisa: z.number().int().min(0).optional(),
  salaryMaxPoisa: z.number().int().min(0).optional(),
  experienceLevel: z.string().max(60).optional(),
  skills: z.array(z.string().max(60)).max(30).default([]),
  deadline: z.string().datetime().optional(),
  status: z.enum(["OPEN", "CLOSED"]).optional(),
});

export const jobSchema = jobBaseSchema.refine(
  (v) => v.salaryMinPoisa === undefined || v.salaryMaxPoisa === undefined || v.salaryMinPoisa <= v.salaryMaxPoisa,
  { message: "salaryMin, salaryMax-এর বেশি হতে পারবে না" },
);

export const applySchema = z.object({
  cvUrl: z.string().url().max(500).optional(),
  coverLetter: z.string().max(5000).optional(),
});

export const projectSchema = z.object({
  title: z.string().min(1).max(200),
  description: z.string().min(1).max(10000),
  category: z.string().max(80).optional(),
  skills: z.array(z.string().max(60)).max(30).default([]),
  budgetPoisa: z.number().int().min(100),
  budgetType: z.enum(["FIXED", "HOURLY"]).default("FIXED"),
  deadline: z.string().datetime().optional(),
});

export const proposalSchema = z.object({
  coverLetter: z.string().min(1).max(5000),
  proposedPricePoisa: z.number().int().min(100),
  hourlyRatePoisa: z.number().int().min(100).optional(),
  deliveryDays: z.number().int().min(1).max(365),
});
