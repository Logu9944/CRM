export const LEAD_STAGES = [
  "New Lead",
  "Contacted",
  "Interested",
  "Follow-up Required",
  "Meeting Scheduled",
  "Meeting Completed",
  "Proposal Sent",
  "Negotiation",
  "Won",
  "Client Onboarding",
  "Lost",
] as const;

export type LeadStage = (typeof LEAD_STAGES)[number];

export const CALL_TYPES = ["First Call", "Follow-up Call"] as const;
export type CallType = (typeof CALL_TYPES)[number];

export const CALL_OUTCOMES = [
  "Interested",
  "Not Interested",
  "No Answer",
  "Busy",
  "Call Back",
  "Meeting Required",
] as const;
export type CallOutcome = (typeof CALL_OUTCOMES)[number];

export const FOLLOW_UP_STATUSES = [
  "Pending",
  "Completed",
  "Overdue",
  "Rescheduled",
] as const;
export type FollowUpStatus = (typeof FOLLOW_UP_STATUSES)[number];

export const MEETING_TYPES = ["In-Person", "Online (Video)", "Phone Conference"] as const;
export type MeetingType = (typeof MEETING_TYPES)[number];

export const MEETING_STATUSES = ["Scheduled", "Completed", "Missed", "Cancelled", "Rescheduled"] as const;
export type MeetingStatus = (typeof MEETING_STATUSES)[number];

export const PROPOSAL_STATUSES = [
  "Draft",
  "Sent",
  "Viewed",
  "Negotiation",
  "Accepted",
  "Rejected",
] as const;
export type ProposalStatus = (typeof PROPOSAL_STATUSES)[number];

export const PAYMENT_STATUSES = ["Unpaid", "Pending", "Partial", "Paid", "Overdue"] as const;
export type PaymentStatus = (typeof PAYMENT_STATUSES)[number];

export const ONBOARDING_STATUSES = ["Not Started", "In Progress", "Completed", "On Hold"] as const;
export type OnboardingStatus = (typeof ONBOARDING_STATUSES)[number];

export const EMPLOYEE_STATUSES = ["Active", "Inactive"] as const;
export type EmployeeStatus = (typeof EMPLOYEE_STATUSES)[number];

export const DEFAULT_ONBOARDING_CHECKLIST = [
  "Welcome call & kickoff email sent",
  "Service agreement / contract signed",
  "Advance payment / invoice confirmed",
  "Requirements & project brief collected",
  "Access credentials / assets received",
  "Internal delivery team assigned",
  "Kickoff meeting completed",
] as const;

export const LEAD_SOURCES = [
  "Website",
  "Referral",
  "Cold Call",
  "LinkedIn",
  "Social Media",
  "Google Ads",
  "Exhibition / Event",
  "Email Campaign",
  "Walk-in",
  "Other",
] as const;

export const STAGE_COLORS: Record<string, string> = {
  "New Lead": "bg-sky-50 text-sky-700 border-sky-200",
  Contacted: "bg-indigo-50 text-indigo-700 border-indigo-200",
  Interested: "bg-blue-50 text-blue-700 border-blue-200",
  "Follow-up Required": "bg-amber-50 text-amber-700 border-amber-200",
  "Meeting Scheduled": "bg-violet-50 text-violet-700 border-violet-200",
  "Meeting Completed": "bg-purple-50 text-purple-700 border-purple-200",
  "Proposal Sent": "bg-cyan-50 text-cyan-700 border-cyan-200",
  Negotiation: "bg-orange-50 text-orange-700 border-orange-200",
  Won: "bg-emerald-50 text-emerald-700 border-emerald-200",
  "Client Onboarding": "bg-teal-50 text-teal-700 border-teal-200",
  Lost: "bg-rose-50 text-rose-700 border-rose-200",
};
