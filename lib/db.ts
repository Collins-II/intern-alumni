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
  sessionVersion?: string;
  suspendedByReport?: ObjectId;
  sandboxSubscription?: SandboxSubscription;
  createdAt: Date;
};
export type Post = { _id: ObjectId; authorId: ObjectId; content: string; image?: ImageAsset; imageAlt?: string; createdAt: Date; hiddenByReport?: ObjectId };
export type Comment = { _id: ObjectId; postId: ObjectId; authorId: ObjectId; content: string; createdAt: Date; hiddenByReport?: ObjectId };
export type Connection = { _id: ObjectId; pair: string; from: ObjectId; to: ObjectId; status: "pending" | "accepted"; createdAt: Date };
export type CareerEntry = { _id: ObjectId; memberId: ObjectId; title: string; organization: string; start: string; end: string; description: string; visibility: "private" | "community"; createdAt: Date };
export type AcademicDocument = { _id: ObjectId; memberId: ObjectId; name: string; data: Binary; createdAt: Date };
export type ApplicationConsent = { _id: ObjectId; memberId: ObjectId; opportunityId: number; createdAt: Date; status: "pending" | "confirmed" | "not-confirmed"; applicationId?: number };
type Session = { _id: ObjectId; tokenHash: string; memberId: ObjectId; expiresAt: Date; version?: string };
type LoginAttempt = { _id: ObjectId; key: string; count: number; expiresAt: Date };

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
