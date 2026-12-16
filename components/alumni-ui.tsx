import Link from "next/link";
import { ArrowRight, Flag } from "lucide-react";
import { submitReport } from "@/app/safety-actions";
import { labelStatus, reportReasons, webLink, type ReportKind } from "@/lib/alumni-policy";
import { SubmitButton } from "./submit-button";

export function DateStamp({ date }: { date: Date }) {
  return <time dateTime={date.toISOString()}>{date.toLocaleDateString("en", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" })}</time>;
}

export function Status({ value, tone }: { value: string; tone?: string }) {
  return <span className={`feature-badge ${tone ? `tone-${tone}` : ""}`}>{labelStatus(value)}</span>;
}

export function TagList({ items }: { items: string[] }) {
  return items.length ? <ul aria-label="Topics" className="feature-tags">{items.map((item) => <li key={item}>{item}</li>)}</ul> : null;
}

export function EmptyState({ icon: Icon, title, children }: { icon: typeof Flag; title: string; children: React.ReactNode }) {
  return <div className="card empty feature-empty"><Icon size={26} aria-hidden="true" /><h3>{title}</h3><div>{children}</div></div>;
}

export function FeatureLink({ href, children }: { href: string; children: React.ReactNode }) {
  return <Link className="text-link feature-link" href={href}>{children} <ArrowRight size={15} aria-hidden="true" /></Link>;
}

export function ExternalLink({ href, children }: { href?: string | null; children: React.ReactNode }) {
  const safe = href && webLink(href);
  return safe ? <a className="feature-external" href={safe} target="_blank" rel="noopener noreferrer">{children} ↗</a> : null;
}

export function ReportForm({ kind, target, proof, from }: { kind: ReportKind; target: string; proof?: string; from?: "confidence" }) {
  return <details className="report-disclosure">
    <summary><Flag size={14} aria-hidden="true" /> Report {kind === "member" ? "profile" : kind}</summary>
    <form action={submitReport} className="feature-form">
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="target" value={target} />
      {proof && <input type="hidden" name="proof" value={proof} />}
      {from && <input type="hidden" name="from" value={from} />}
      <label>Reason<select name="reason" defaultValue="" required><option value="" disabled>Choose a reason</option>{reportReasons.map((reason) => <option key={reason}>{reason}</option>)}</select></label>
      <label>What happened? <span>(optional)</span><textarea name="details" maxLength={2000} placeholder="Include useful context, but not passwords or sensitive documents." /></label>
      <p className="muted">Only moderators can see your report.</p>
      <SubmitButton className="button outline small" pending="Sending…">Send private report</SubmitButton>
    </form>
  </details>;
}
