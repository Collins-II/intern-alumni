import type { ObjectId } from "mongodb";
import type { EvidenceLevel, ProjectStatus, ReportKind } from "./alumni-policy";

export type Evidence = {
  _id: ObjectId; memberId: ObjectId; title: string; category: string; description: string; link?: string;
  visibility: "private" | "community"; createdAt: Date;
  attestation?: { level: Exclude<EvidenceLevel, "self-declared">; issuer: string; reference: string; confirmedAt: Date };
};

export type MicroProject = {
  _id: ObjectId; hostId: ObjectId; title: string; summary: string; deliverable: string; topics: string[];
  mode: string; location: string; effort: string; terms: string; open: boolean; createdAt: Date;
  hiddenByReport?: ObjectId;
};

export type ProjectParticipation = {
  _id: ObjectId; projectId: ObjectId; memberId: ObjectId; hostId: ObjectId; projectTitle: string;
  status: ProjectStatus; note: string; updatedAt: Date;
  history: { status: ProjectStatus; at: Date; note?: string; link?: string }[];
};

export type MentoringProfile = {
  _id: ObjectId; memberId: ObjectId; goals: string[]; format: string; offering: boolean;
  topics: string[]; offerFormat: string; intro: string; availability?: string; contact?: string;
};

export type MentorRequest = {
  _id: ObjectId; requesterId: ObjectId; mentorId: ObjectId; note: string; response?: string;
  status: "pending" | "accepted" | "declined" | "cancelled"; createdAt: Date; updatedAt: Date;
};

export type BridgeApplication = {
  id: number; opportunityId: number; status: string; createdAt: string; title: string; company: string;
};

export type TrackedApplication = {
  _id: ObjectId; memberId: ObjectId; applicationId: number; opportunityId: number; title: string; company: string;
  appliedAt: Date; checkedAt: Date; status: string;
  history: { status: string; at: Date; notify: boolean; readAt?: Date }[];
};

export type Notification = {
  _id: ObjectId; memberId: ObjectId; title: string; detail: string; href: string; createdAt: Date; readAt?: Date;
  kind?: "mentorship-request" | "job-alert";
};

export type SafetyReport = {
  _id: ObjectId; reporterId: ObjectId; kind: ReportKind; target: string; targetLabel: string;
  targetMemberId?: ObjectId; reason: string; details: string; createdAt: Date;
  state: "open" | "reviewing" | "resolved"; decision?: "dismiss" | "restrict";
  reviewedBy?: ObjectId; moderatorNote?: string; reviewStartedAt?: Date; resolvedAt?: Date;
  restoredAt?: Date; restoredBy?: ObjectId;
  bridgeReportId?: string; forwardedAt?: Date; forwardedBy?: ObjectId;
};

export type OpportunityRestriction = { _id: number; reportId: ObjectId };
export type MemberBlock = { _id: ObjectId; by: ObjectId; target: ObjectId; createdAt: Date };
