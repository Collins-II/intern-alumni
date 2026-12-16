import Image from "next/image";
import type { Member } from "@/lib/db";

export function avatarUrl(member?: Member | null) {
  return member?.photo ? `/api/images/profile/${member._id.toHexString()}` : undefined;
}

export function Avatar({ name, photo, large = false }: { name: string; photo?: string; large?: boolean }) {
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  return <span className={`avatar ${large ? "avatar-large" : ""}`} aria-hidden="true">{photo ? <Image src={photo} alt="" width={70} height={70} unoptimized /> : initials || "A"}</span>;
}

export function PageTitle({ eyebrow, title, description }: { eyebrow: string; title: string; description: string }) {
  return <div className="page-title"><div className="eyebrow"><span className="eyebrow-dot" /> {eyebrow}</div><h1>{title}</h1><p>{description}</p></div>;
}

export function MemberDetails({ member }: { member: Member }) {
  return <><strong>{member.name}</strong><span>{member.headline || "Alumni member"}</span>{(member.university || member.location) && <small>{[member.university, member.location].filter(Boolean).join(" · ")}</small>}</>;
}
