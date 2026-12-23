import { z } from "zod";
import {
  CALL_OUTCOMES,
  CALL_TYPES,
  EMPLOYEE_STATUSES,
  FOLLOW_UP_STATUSES,
  LEAD_STAGES,
  MEETING_STATUSES,
  MEETING_TYPES,
  ONBOARDING_STATUSES,
  PAYMENT_STATUSES,
  PROPOSAL_STATUSES,
} from "./constants";

export const loginSchema = z.object({
  username: z.string().trim().min(1, "Username is required"),
  password: z.string().min(1, "Password is required"),
});

export const changePasswordSchema = z.object({
  currentPassword: z.string().min(1, "Current password is required"),
  newPassword: z.string().min(8, "New password must be at least 8 characters"),
});

export const employeeSchema = z.object({
  name: z.string().trim().min(2, "Name is required"),
  employeeId: z.string().trim().min(2, "Employee ID is required"),
  phone: z.string().trim().min(6, "Phone number is required"),
  email: z.string().trim().email("Valid email is required"),
  designation: z.string().trim().min(2, "Designation is required"),
  joiningDate: z.string().min(1, "Joining date is required"),
  status: z.enum(EMPLOYEE_STATUSES).default("Active"),
  monthlyTarget: z.coerce.number().min(0).optional().default(0),
  notes: z.string().optional().default(""),
});

export const leadSchema = z.object({
  companyName: z.string().trim().min(2, "Customer/company name is required"),
  contactPerson: z.string().trim().min(2, "Contact person is required"),
  phone: z.string().trim().min(6, "Phone number is required"),
  email: z.string().trim().email("Invalid email").or(z.literal("")).optional().default(""),
  location: z.string().trim().optional().default(""),
  businessType: z.string().trim().optional().default(""),
  requiredService: z.string().trim().min(2, "Required service is required"),
  source: z.string().trim().min(1, "Lead source is required").default("Website"),
  assignedEmployee: z.string().optional().nullable().default(null),
  stage: z.enum(LEAD_STAGES).optional().default("New Lead"),
  expectedValue: z.coerce.number().min(0).optional().default(0),
  notes: z.string().optional().default(""),
  nextFollowUpDate: z.string().optional().nullable().default(null),
});

export const callActivitySchema = z.object({
  employee: z.string().min(1, "Employee is required"),
  lead: z.string().min(1, "Lead/customer is required"),
  callDate: z.string().min(1, "Call date is required"),
  callTime: z.string().min(1, "Call time is required"),
  callType: z.enum(CALL_TYPES),
  outcome: z.enum(CALL_OUTCOMES),
  discussionNotes: z.string().optional().default(""),
  nextAction: z.string().optional().default(""),
  nextFollowUpDate: z.string().optional().nullable().default(null),
});

export const followUpSchema = z.object({
  lead: z.string().min(1, "Customer/lead is required"),
  employee: z.string().min(1, "Assigned employee is required"),
  followUpDate: z.string().min(1, "Follow-up date is required"),
  followUpTime: z.string().min(1, "Follow-up time is required"),
  reason: z.string().trim().min(2, "Follow-up reason is required"),
  previousDiscussion: z.string().optional().default(""),
  nextAction: z.string().optional().default(""),
  status: z.enum(FOLLOW_UP_STATUSES).optional().default("Pending"),
});

export const meetingSchema = z.object({
  lead: z.string().min(1, "Customer/company is required"),
  employee: z.string().min(1, "Assigned employee is required"),
  meetingDate: z.string().min(1, "Meeting date is required"),
  meetingTime: z.string().min(1, "Meeting time is required"),
  meetingType: z.enum(MEETING_TYPES).default("Online (Video)"),
  locationOrLink: z.string().optional().default(""),
  agenda: z.string().trim().min(2, "Meeting agenda is required"),
  discussionNotes: z.string().optional().default(""),
  result: z.string().optional().default(""),
  nextAction: z.string().optional().default(""),
  status: z.enum(MEETING_STATUSES).optional().default("Scheduled"),
});

export const proposalSchema = z.object({
  proposalNumber: z.string().trim().min(2, "Proposal number is required"),
  lead: z.string().min(1, "Customer/lead is required"),
  employee: z.string().optional().nullable().default(null),
  serviceName: z.string().trim().min(2, "Service name is required"),
  amount: z.coerce.number().min(0, "Amount must be 0 or greater"),
  sentDate: z.string().optional().nullable().default(null),
  validUntil: z.string().optional().nullable().default(null),
  status: z.enum(PROPOSAL_STATUSES).optional().default("Draft"),
  notes: z.string().optional().default(""),
  driveUrl: z.string().optional().default(""),
  driveFolderId: z.string().optional().default(""),
  driveFileId: z.string().optional().default(""),
  driveFileName: z.string().optional().default(""),
  driveSharing: z.enum(["private", "view", "comment", "edit"]).optional().default("view"),
  driveSyncStatus: z.enum(["not_linked", "linked", "synced", "pending"]).optional().default("not_linked"),
});

export const clientSchema = z.object({
  lead: z.string().optional().nullable().default(null),
  clientName: z.string().trim().min(2, "Client name is required"),
  contactPerson: z.string().trim().min(2, "Contact person is required"),
  phone: z.string().trim().min(6, "Phone is required"),
  email: z.string().trim().email("Invalid email").or(z.literal("")).optional().default(""),
  companyLocation: z.string().optional().default(""),
  businessType: z.string().optional().default(""),
  servicePurchased: z.string().trim().min(2, "Service purchased is required"),
  projectValue: z.coerce.number().min(0),
  amountPaid: z.coerce.number().min(0).optional().default(0),
  assignedEmployee: z.string().optional().nullable().default(null),
  conversionDate: z.string().optional(),
  paymentStatus: z.enum(PAYMENT_STATUSES).optional().default("Pending"),
  onboardingStatus: z.enum(ONBOARDING_STATUSES).optional().default("Not Started"),
  onboardingChecklist: z
    .array(
      z.object({
        label: z.string().min(1),
        completed: z.boolean(),
        completedAt: z.string().nullable().optional(),
      })
    )
    .optional(),
  notes: z.string().optional().default(""),
  driveUrl: z.string().optional().default(""),
  driveFolderId: z.string().optional().default(""),
  driveFileId: z.string().optional().default(""),
  driveFileName: z.string().optional().default(""),
  driveSharing: z.enum(["private", "view", "comment", "edit"]).optional().default("view"),
  driveSyncStatus: z.enum(["not_linked", "linked", "synced", "pending"]).optional().default("not_linked"),
});

export const salesTargetSchema = z.object({
  employee: z.string().optional().nullable().default(null),
  period: z.string().regex(/^\d{4}-\d{2}$/, "Period must be YYYY-MM"),
  revenueTarget: z.coerce.number().min(0).default(0),
  leadsTarget: z.coerce.number().min(0).default(0),
  callsTarget: z.coerce.number().min(0).default(0),
  meetingsTarget: z.coerce.number().min(0).default(0),
  dealsTarget: z.coerce.number().min(0).default(0),
});
