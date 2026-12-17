import "server-only";
import { MongoClient, type Binary, type Collection, type ObjectId } from "mongodb";
import type { SandboxSubscription } from "./subscription";
import type {
  Evidence, MemberBlock, MentoringProfile, MentorRequest, MicroProject, Notification,
  OpportunityRestriction, ProjectParticipation, SafetyReport, TrackedApplication,
} from "./alumni-models";

export type ImageAsset = { publicId: string };

export type Member = {
  _id: ObjectId;
  email: string;
  password: string;
  name: string;
  headline: string;
  university: string;
  graduationYear: string;
  location: string;
  bio: string;
  photo?: ImageAsset;
  accountOperations?: string[];
  accountDeletionPending?: boolean;
  emailVerifiedAt?: Date;
  dailyApplicationChecks?: boolean;
  emailUpdates?: boolean;
  emailDigestCursor?: Date;
  jobAlerts?: boolean;
  jobAlertCursor?: Date;
  dailyJobLease?: { token: string; until: Date };
  alumniVerification?: {
    status: "pending" | "verified" | "declined" | "revoked";
    name: string; institution: string; graduationYear: string; reference: string; requestedAt: Date;
    reviewedAt?: Date; reviewedBy?: ObjectId; reviewNote?: string;
  };
  sessionVersion?: string;
  suspendedByReport?: ObjectId;
  sandboxSubscription?: SandboxSubscription;
  createdAt: Date;
};
export type Post = { _id: ObjectId; authorId: ObjectId; content: string; image?: ImageAsset; imageAlt?: string; createdAt: Date; hiddenByReport?: ObjectId; deletingAt?: Date };
export type Comment = { _id: ObjectId; postId: ObjectId; authorId: ObjectId; content: string; createdAt: Date; hiddenByReport?: ObjectId };
export type Connection = { _id: ObjectId; pair: string; from: ObjectId; to: ObjectId; status: "pending" | "accepted"; note?: string; createdAt: Date };
export type CareerEntry = { _id: ObjectId; memberId: ObjectId; title: string; organization: string; start: string; end: string; description: string; visibility: "private" | "community"; createdAt: Date };
export type AcademicDocument = { _id: ObjectId; memberId: ObjectId; name: string; data: Binary; createdAt: Date };
export type ApplicationConsent = { _id: ObjectId; memberId: ObjectId; opportunityId: number; createdAt: Date; status: "pending" | "confirmed" | "not-confirmed"; applicationId?: number };
type Session = { _id: ObjectId; tokenHash: string; memberId: ObjectId; expiresAt: Date; version?: string };
type LoginAttempt = { _id: ObjectId; key: string; count: number; expiresAt: Date };
type AccountToken = { _id: ObjectId; tokenHash: string; memberId: ObjectId; email: string; purpose: "verify" | "reset"; sessionVersion?: string; expiresAt: Date };
type SavedOpportunity = { _id: ObjectId; memberId: ObjectId; opportunityId: number; createdAt: Date };
export type CommunityGroup = { _id: ObjectId; name: string; description: string; active: boolean; createdAt: Date; createdBy?: ObjectId };
export type CommunityEvent = { _id: ObjectId; title: string; description: string; location: string; startsAt: Date; active: boolean; createdAt: Date; createdBy?: ObjectId };
type GroupMembership = { _id: ObjectId; groupId: ObjectId; memberId: ObjectId; createdAt: Date };
type EventRsvp = { _id: ObjectId; eventId: ObjectId; memberId: ObjectId; createdAt: Date };
type DailyJob = { _id: ObjectId; memberId: ObjectId; day: string; observedAt: Date; emailSent?: boolean };
type OpportunitySnapshot = { _id: ObjectId; day: string; opportunityId: number; createdAt: Date; skills: string[]; snapshotAt: Date };

type Store = {
  members: Collection<Member>;
  posts: Collection<Post>;
  comments: Collection<Comment>;
  connections: Collection<Connection>;
  careers: Collection<CareerEntry>;
  documents: Collection<AcademicDocument>;
  applicationConsents: Collection<ApplicationConsent>;
  sessions: Collection<Session>;
  attempts: Collection<LoginAttempt>;
  accountTokens: Collection<AccountToken>;
  savedOpportunities: Collection<SavedOpportunity>;
  communityGroups: Collection<CommunityGroup>;
  communityEvents: Collection<CommunityEvent>;
  groupMemberships: Collection<GroupMembership>;
  eventRsvps: Collection<EventRsvp>;
  dailyJobs: Collection<DailyJob>;
  opportunitySnapshots: Collection<OpportunitySnapshot>;
  evidence: Collection<Evidence>;
  projects: Collection<MicroProject>;
  projectParticipants: Collection<ProjectParticipation>;
  mentoringProfiles: Collection<MentoringProfile>;
  mentorRequests: Collection<MentorRequest>;
  trackedApplications: Collection<TrackedApplication>;
  notifications: Collection<Notification>;
  reports: Collection<SafetyReport>;
  opportunityRestrictions: Collection<OpportunityRestriction>;
  blocks: Collection<MemberBlock>;
};

let storePromise: Promise<Store> | undefined;

export async function store(): Promise<Store> {
  if (!storePromise) {
    storePromise = (async () => {
      const uri = process.env.MONGODB_URI || process.env.MONGODB_URL;
      if (!uri) throw new Error("Set MONGODB_URI or MONGODB_URL to connect InternAlumni.");
      const client = await new MongoClient(uri, { serverSelectionTimeoutMS: 10000 }).connect();
      const db = client.db(process.env.MONGODB_DB || undefined);
      const collections = {
        members: db.collection<Member>("alumni_members"),
        posts: db.collection<Post>("alumni_posts"),
        comments: db.collection<Comment>("alumni_comments"),
        connections: db.collection<Connection>("alumni_connections"),
        careers: db.collection<CareerEntry>("alumni_careers"),
        documents: db.collection<AcademicDocument>("alumni_documents"),
        applicationConsents: db.collection<ApplicationConsent>("alumni_application_consents"),
        sessions: db.collection<Session>("alumni_sessions"),
        attempts: db.collection<LoginAttempt>("alumni_login_attempts"),
        accountTokens: db.collection<AccountToken>("alumni_account_tokens"),
        savedOpportunities: db.collection<SavedOpportunity>("alumni_saved_opportunities"),
        communityGroups: db.collection<CommunityGroup>("alumni_community_groups"),
        communityEvents: db.collection<CommunityEvent>("alumni_community_events"),
        groupMemberships: db.collection<GroupMembership>("alumni_group_memberships"),
        eventRsvps: db.collection<EventRsvp>("alumni_event_rsvps"),
        dailyJobs: db.collection<DailyJob>("alumni_daily_jobs"),
        opportunitySnapshots: db.collection<OpportunitySnapshot>("alumni_opportunity_snapshots"),
        evidence: db.collection<Evidence>("alumni_passport_evidence"),
        projects: db.collection<MicroProject>("alumni_micro_projects"),
        projectParticipants: db.collection<ProjectParticipation>("alumni_project_participants"),
        mentoringProfiles: db.collection<MentoringProfile>("alumni_mentoring_profiles"),
        mentorRequests: db.collection<MentorRequest>("alumni_mentor_requests"),
        trackedApplications: db.collection<TrackedApplication>("alumni_tracked_applications"),
        notifications: db.collection<Notification>("alumni_notifications"),
        reports: db.collection<SafetyReport>("alumni_safety_reports"),
        opportunityRestrictions: db.collection<OpportunityRestriction>("alumni_opportunity_restrictions"),
        blocks: db.collection<MemberBlock>("alumni_member_blocks"),
      };
      await Promise.all([
        collections.members.createIndex({ email: 1 }, { unique: true }),
        collections.sessions.createIndex({ tokenHash: 1 }, { unique: true }),
        collections.sessions.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
        collections.sessions.createIndex({ memberId: 1 }),
        collections.attempts.createIndex({ key: 1 }, { unique: true }),
        collections.attempts.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
        collections.accountTokens.createIndex({ tokenHash: 1 }, { unique: true }),
        collections.accountTokens.createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
        collections.accountTokens.createIndex({ memberId: 1 }),
        collections.savedOpportunities.createIndex({ memberId: 1, opportunityId: 1 }, { unique: true }),
        collections.savedOpportunities.createIndex({ memberId: 1, createdAt: -1, _id: -1 }),
        collections.communityGroups.createIndex({ active: 1, createdAt: -1 }),
        collections.communityEvents.createIndex({ active: 1, startsAt: 1 }),
        collections.groupMemberships.createIndex({ memberId: 1, groupId: 1 }, { unique: true }),
        collections.groupMemberships.createIndex({ groupId: 1, createdAt: 1 }),
        collections.eventRsvps.createIndex({ memberId: 1, eventId: 1 }, { unique: true }),
        collections.dailyJobs.createIndex({ memberId: 1, day: 1 }, { unique: true }),
        collections.dailyJobs.createIndex({ observedAt: 1 }, { expireAfterSeconds: 7776000 }),
        collections.opportunitySnapshots.createIndex({ day: 1, opportunityId: 1 }, { unique: true }),
        collections.opportunitySnapshots.createIndex({ day: 1, skills: 1, createdAt: 1 }),
        collections.opportunitySnapshots.createIndex({ snapshotAt: 1 }, { expireAfterSeconds: 604800 }),
        collections.connections.createIndex({ pair: 1 }, { unique: true }),
        collections.posts.createIndex({ createdAt: -1 }),
        collections.comments.createIndex({ postId: 1, createdAt: 1 }),
        collections.careers.createIndex({ memberId: 1, start: -1 }),
        collections.documents.createIndex({ memberId: 1, createdAt: -1 }),
        collections.applicationConsents.createIndex({ memberId: 1, createdAt: -1 }),
        collections.evidence.createIndex({ memberId: 1, visibility: 1, createdAt: -1 }),
        collections.projects.createIndex({ open: 1, createdAt: -1 }),
        collections.projects.createIndex({ hostId: 1, createdAt: -1 }),
        collections.projectParticipants.createIndex({ projectId: 1, memberId: 1 }, { unique: true }),
        collections.projectParticipants.createIndex({ memberId: 1, updatedAt: -1 }),
        collections.mentoringProfiles.createIndex({ memberId: 1 }, { unique: true }),
        collections.mentoringProfiles.createIndex({ offering: 1 }),
        collections.mentorRequests.createIndex({ requesterId: 1, mentorId: 1 }, { unique: true, partialFilterExpression: { status: { $in: ["pending", "accepted"] } } }),
        collections.mentorRequests.createIndex({ mentorId: 1, updatedAt: -1 }),
        collections.trackedApplications.createIndex({ memberId: 1, applicationId: 1 }, { unique: true }),
        collections.notifications.createIndex({ memberId: 1, createdAt: -1 }),
        collections.reports.createIndex({ state: 1, createdAt: 1 }),
        collections.reports.createIndex({ reporterId: 1, kind: 1, target: 1 }, { unique: true, partialFilterExpression: { state: { $in: ["open", "reviewing"] } } }),
        collections.blocks.createIndex({ by: 1, target: 1 }, { unique: true }),
        collections.blocks.createIndex({ target: 1 }),
      ]);
      return collections;
    })().catch((error: unknown) => {
      storePromise = undefined;
      throw error;
    });
  }
  return storePromise;
}
