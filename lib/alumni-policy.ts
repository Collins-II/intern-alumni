export const evidenceLevels = ["self-declared", "institution-verified", "employer-confirmed"] as const;
export type EvidenceLevel = typeof evidenceLevels[number];
export const evidenceLabels: Record<EvidenceLevel, string> = {
  "self-declared": "Self-declared",
  "institution-verified": "Institution-verified",
  "employer-confirmed": "Employer-confirmed",
};

export function evidenceLevel(attestation?: { level?: unknown; issuer?: unknown; reference?: unknown; confirmedAt?: unknown }): EvidenceLevel {
  if (!attestation || typeof attestation.issuer !== "string" || !attestation.issuer.trim() || typeof attestation.reference !== "string" || !attestation.reference.trim()
    || !(attestation.confirmedAt instanceof Date) || !Number.isFinite(attestation.confirmedAt.getTime()) || attestation.confirmedAt.getTime() > Date.now()) return "self-declared";
  return attestation.level === "institution-verified" || attestation.level === "employer-confirmed" ? attestation.level : "self-declared";
}

export const projectStatuses = ["applied", "accepted", "declined", "submitted", "changes-requested", "completed", "withdrawn"] as const;
export type ProjectStatus = typeof projectStatuses[number];
export type ProjectCommand = "accept" | "decline" | "submit" | "request-changes" | "complete" | "withdraw";
const projectTransitions: Record<ProjectCommand, { actor: "host" | "participant"; from: ProjectStatus[]; to: ProjectStatus }> = {
  accept: { actor: "host", from: ["applied"], to: "accepted" },
  decline: { actor: "host", from: ["applied"], to: "declined" },
  submit: { actor: "participant", from: ["accepted", "changes-requested"], to: "submitted" },
  "request-changes": { actor: "host", from: ["submitted"], to: "changes-requested" },
  complete: { actor: "host", from: ["submitted"], to: "completed" },
  withdraw: { actor: "participant", from: ["applied", "accepted", "changes-requested"], to: "withdrawn" },
};

export function projectTransition(command: string, actor: "host" | "participant", status: ProjectStatus) {
  if (!Object.hasOwn(projectTransitions, command)) return null;
  const rule = projectTransitions[command as ProjectCommand];
  return rule.actor === actor && rule.from.includes(status) ? rule.to : null;
}

export function tags(value: string) {
  return [...new Set(value.split(/[,;\n]/).map(normalizeTag).filter(Boolean))].slice(0, 12);
}

export function normalizeTag(value: string) {
  return value.normalize("NFKC").trim().toLowerCase().replace(/\s+/g, " ").slice(0, 40);
}

export const mentoringFormats = ["Career conversation", "Portfolio review", "Interview practice", "Working session"] as const;
export const projectModes = ["Remote", "Hybrid", "In person"] as const;

export function matchReasons(wanted: string[], offered: string[], wantedFormat = "", offeredFormat = "") {
  const available = new Set(offered.map(normalizeTag));
  const shared = [...new Set(wanted.map(normalizeTag))].filter((item) => item && available.has(item)).sort();
  const compatibleFormat = Boolean(wantedFormat && normalizeTag(wantedFormat) === normalizeTag(offeredFormat));
  return {
    score: shared.length * 2 + Number(compatibleFormat),
    reasons: [
      ...(shared.length ? [`Shared topics: ${shared.join(", ")}`] : []),
      ...(compatibleFormat ? [`Preferred format: ${offeredFormat}`] : []),
    ],
  };
}

export function rankMatches<T>(items: T[], wanted: string[], wantedFormat: string, signals: (item: T) => {
  key: string; topics: string[]; format?: string;
}) {
  return items.map((item) => {
    const { key, topics, format } = signals(item);
    return { item, key, ...matchReasons(wanted, topics, wantedFormat, format) };
  }).sort((a, b) => b.score - a.score || a.key.localeCompare(b.key));
}

export function webLink(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password && url.hostname ? url.href : null;
  } catch {
    return null;
  }
}

export function opportunityId(value: string) {
  const id = Number(value);
  return /^\d{1,16}$/.test(value) && Number.isSafeInteger(id) && id > 0 ? id : null;
}

export function statusObservation(current: { status: string; checkedAt: Date } | null, status: string, checkedAt: Date) {
  if (current && current.checkedAt >= checkedAt) return "stale";
  if (!current) return "first";
  return current.status === status ? "unchanged" : "changed";
}

export const reportKinds = ["opportunity", "project", "post", "comment", "member"] as const;
export type ReportKind = typeof reportKinds[number];
export const reportReasons = ["Misleading or fraudulent", "Harassment or discrimination", "Unsafe or inappropriate", "Spam", "Other"] as const;
export type ReportReason = typeof reportReasons[number];

const bridgeReportReasons: Record<ReportReason, "misleading" | "scam" | "inappropriate" | "outdated" | "other"> = {
  "Misleading or fraudulent": "misleading",
  "Harassment or discrimination": "inappropriate",
  "Unsafe or inappropriate": "inappropriate",
  Spam: "other",
  Other: "other",
};

export function bridgeReportReason(reason: string) {
  return reportReasons.some((value) => value === reason) ? bridgeReportReasons[reason as ReportReason] : "other";
}

export function labelStatus(value: string) {
  const label = value.replace(/[-_]+/g, " ");
  return label.charAt(0).toUpperCase() + label.slice(1);
}
