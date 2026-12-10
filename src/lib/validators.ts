import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().trim().email("Valid email is required"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  role: z.enum(["SUPER_ADMIN", "EVENT_STAFF"]).optional(),
  rememberMe: z.boolean().optional(),
});

export const requestOtpSchema = z.object({
  identifier: z.string().trim().min(5, "Enter registered email or mobile number"),
});

export const verifyOtpSchema = z.object({
  identifier: z.string().trim().min(5, "Enter registered email or mobile number"),
  otp: z.string().trim().regex(/^\d{6}$/, "OTP must be 6 digits"),
});

export const createRegistrationSchema = z.object({
  fullName: z.string().trim().min(2, "Full name is required").max(120),
  email: z.string().trim().email("Valid email address is required").toLowerCase(),
  mobileNumber: z
    .string()
    .trim()
    .regex(/^[+\d][\d\s-]{8,15}$/, "Enter a valid mobile number"),
  photoKey: z.string().trim().min(3, "Profile photograph upload is required"),
  photoUrl: z.string().trim().min(3, "Profile photograph URL is required"),
  gender: z.string().trim().max(30).optional().or(z.literal("")),
  dateOfBirth: z.string().trim().optional().or(z.literal("")),
  address: z.string().trim().max(300).optional().or(z.literal("")),
  collegeName: z.string().trim().min(2, "College name is required").max(150),
  department: z.string().trim().min(2, "Department is required").max(100),
  academicYear: z.string().trim().min(1, "Academic year is required").max(40),
  className: z.string().trim().min(1, "Class is required").max(60),
  division: z.string().trim().max(30).optional().or(z.literal("")),
  rollNumber: z.string().trim().min(1, "Roll number is required").max(40),
  studentIdCode: z.string().trim().max(60).optional().or(z.literal("")),
  categoryId: z.string().trim().min(1, "Registration category is required"),
  termsAccepted: z.literal(true, {
    message: "You must accept the event terms and conditions",
  }),
  consentAccepted: z.literal(true, {
    message: "You must accept the privacy policy and data consent",
  }),
});

export const updateRegistrationSchema = z.object({
  fullName: z.string().trim().min(2).max(120).optional(),
  mobileNumber: z
    .string()
    .trim()
    .regex(/^[+\d][\d\s-]{8,15}$/)
    .optional(),
  photoKey: z.string().trim().min(3).optional(),
  photoUrl: z.string().trim().min(3).optional(),
  gender: z.string().trim().max(30).optional().nullable(),
  dateOfBirth: z.string().trim().optional().nullable(),
  address: z.string().trim().max(300).optional().nullable(),
  collegeName: z.string().trim().min(2).max(150).optional(),
  department: z.string().trim().min(2).max(100).optional(),
  academicYear: z.string().trim().min(1).max(40).optional(),
  className: z.string().trim().min(1).max(60).optional(),
  division: z.string().trim().max(30).optional().nullable(),
  rollNumber: z.string().trim().min(1).max(40).optional(),
  studentIdCode: z.string().trim().max(60).optional().nullable(),
  categoryId: z.string().trim().min(1).optional(),
  profileEditUnlocked: z.boolean().optional(),
});

export const createOrderSchema = z.object({
  registrationId: z.string().trim().min(1, "Registration ID is required"),
});

export const verifyPaymentSchema = z.object({
  registrationId: z.string().trim().min(1),
  razorpayOrderId: z.string().trim().min(1),
  razorpayPaymentId: z.string().trim().min(1),
  razorpaySignature: z.string().trim().min(1),
});

export const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().min(2).max(400),
  feeAmount: z.coerce.number().min(0, "Fee cannot be negative").max(100000),
  capacity: z.coerce.number().int().min(1, "Capacity must be at least 1").max(50000),
  opensAt: z.string().datetime().optional().nullable(),
  closesAt: z.string().datetime().optional().nullable(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().optional(),
});

export const updateCategorySchema = categorySchema.partial();

export const createStaffSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  phone: z.string().trim().max(20).optional().or(z.literal("")),
  password: z.string().min(8, "Staff password must be at least 8 characters"),
  assignedGate: z.string().trim().min(2).max(80),
});

export const updateStaffSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  phone: z.string().trim().max(20).optional().nullable(),
  assignedGate: z.string().trim().min(2).max(80).optional(),
  isActive: z.boolean().optional(),
  password: z.string().min(8).optional(),
});

export const entryVerifySchema = z.object({
  tokenOrUrl: z.string().trim().min(4, "QR token or pass code is required"),
  gateId: z.string().trim().min(1).max(80).optional(),
});

export const entryCheckInSchema = z.object({
  passId: z.string().trim().min(1, "Pass ID is required"),
  gateId: z.string().trim().min(1, "Gate ID is required").max(80),
  decision: z.enum(["APPROVE", "REJECT"]),
  notes: z.string().trim().max(300).optional(),
});
