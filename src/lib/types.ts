export interface AdminUserDoc extends Record<string, unknown> {
  _id: string;
  username: string;
  name: string;
  passwordHash: string;
  role: "admin";
  lastLoginAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface EmployeeDoc extends Record<string, unknown> {
  _id: string;
  name: string;
  employeeId: string;
  phone: string;
  email: string;
  designation: string;
  joiningDate: string;
  status: "Active" | "Inactive";
  monthlyTarget: number;
  notes: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface LeadDoc extends Record<string, unknown> {
  _id: string;
  companyName: string;
  contactPerson: string;
  phone: string;
  email: string;
  location: string;
  businessType: string;
  requiredService: string;
  source: string;
  assignedEmployee: string | null;
  stage: string;
  expectedValue: number;
  notes: string;
  lastActivityAt: string;
  nextFollowUpDate: string | null;
  convertedClientId: string | null;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CallActivityDoc extends Record<string, unknown> {
  _id: string;
  employee: string;
  lead: string;
  callDate: string;
  callTime: string;
  callType: string;
  outcome: string;
  discussionNotes: string;
  nextAction: string;
  nextFollowUpDate: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface FollowUpDoc extends Record<string, unknown> {
  _id: string;
  lead: string;
  employee: string;
  followUpDate: string;
  followUpTime: string;
  reason: string;
  previousDiscussion: string;
  nextAction: string;
  status: string;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MeetingDoc extends Record<string, unknown> {
  _id: string;
  lead: string;
  employee: string;
  meetingDate: string;
  meetingTime: string;
  meetingType: string;
  locationOrLink: string;
  agenda: string;
  discussionNotes: string;
  result: string;
  nextAction: string;
  status: string;
  createdAt: string;
  updatedAt: string;
}

export interface ProposalDoc extends Record<string, unknown> {
  _id: string;
  proposalNumber: string;
  lead: string;
  employee: string | null;
  serviceName: string;
  amount: number;
  sentDate: string | null;
  validUntil: string | null;
  status: string;
  notes: string;
  driveUrl?: string;
  driveFolderId?: string;
  driveFileId?: string;
  driveFileName?: string;
  driveSharing?: "private" | "view" | "comment" | "edit";
  driveSyncStatus?: "not_linked" | "linked" | "synced" | "pending";
  attachmentType?: "drive" | "local" | "";
  localFileName?: string;
  localFileSize?: number;
  localMimeType?: string;
  localStorageUrl?: string;
  localUploadedAt?: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OnboardingItem {
  label: string;
  completed: boolean;
  completedAt?: string | null;
}

export interface PaymentEntry {
  id: string;
  amount: number;
  date: string;
  note: string;
  recordedBy?: string;
}

export interface ClientDoc extends Record<string, unknown> {
  _id: string;
  lead: string | null;
  proposalNumber?: string;
  clientName: string;
  contactPerson: string;
  phone: string;
  email: string;
  companyLocation: string;
  businessType: string;
  servicePurchased: string;
  projectValue: number;
  amountPaid: number;
  remainingBalance?: number;
  paymentHistory?: PaymentEntry[];
  assignedEmployee: string | null;
  conversionDate: string;
  paymentStatus: string;
  onboardingStatus: string;
  onboardingChecklist: OnboardingItem[];
  notes: string;
  driveUrl?: string;
  driveFolderId?: string;
  driveFileId?: string;
  driveFileName?: string;
  driveSharing?: "private" | "view" | "comment" | "edit";
  driveSyncStatus?: "not_linked" | "linked" | "synced" | "pending";
  attachmentType?: "drive" | "local" | "";
  localFileName?: string;
  localFileSize?: number;
  localMimeType?: string;
  localStorageUrl?: string;
  localUploadedAt?: string;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SalesTargetDoc extends Record<string, unknown> {
  _id: string;
  employee: string | null;
  period: string;
  revenueTarget: number;
  leadsTarget: number;
  callsTarget: number;
  meetingsTarget: number;
  dealsTarget: number;
  createdAt: string;
  updatedAt: string;
}

export interface LeadStageHistoryDoc extends Record<string, unknown> {
  _id: string;
  lead: string;
  fromStage: string | null;
  toStage: string;
  changedBy: string;
  notes: string;
  createdAt: string;
}

export interface NotificationDoc extends Record<string, unknown> {
  _id: string;
  type: string;
  title: string;
  message: string;
  entityType: string;
  entityId: string;
  severity: "info" | "warning" | "critical" | "success";
  isRead: boolean;
  dedupeKey: string;
  createdAt: string;
  updatedAt: string;
}

export interface AuditLogDoc extends Record<string, unknown> {
  _id: string;
  action: string;
  entityType: string;
  entityId: string;
  summary: string;
  performedBy: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}
