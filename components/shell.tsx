import Link from "next/link";
import { Bell, Bookmark, BriefcaseBusiness, CalendarDays, ClipboardCheck, Compass, Fingerprint, Handshake, Layers, LogOut, Network, Shield, ShieldCheck, UserRound, Users } from "lucide-react";
import { logout } from "@/app/actions";
import { isModerator } from "@/lib/alumni-server";
import { store, type Member } from "@/lib/db";
import { Brand } from "./brand";
import { Avatar, avatarUrl } from "./member-ui";
import { MobileMoreMenu } from "./mobile-more-menu";

export const navigation = [
  { view: "feed", label: "Community feed", icon: Compass, group: "Community", mobile: "Feed" },
  { view: "directory", label: "Alumni directory", icon: Users, group: "Community", mobile: "People" },
  { view: "network", label: "My network", icon: Network, group: "Community" },
  { view: "community", label: "Groups & events", icon: CalendarDays, group: "Community" },
  { view: "opportunities", label: "Opportunities", icon: BriefcaseBusiness, group: "Career", mobile: "Jobs" },
  { view: "saved", label: "Saved opportunities", icon: Bookmark, group: "Career" },
  { view: "projects", label: "Micro-projects", icon: Layers, group: "Career", mobile: "Projects" },
  { view: "matching", label: "Mentorship & matching", icon: Handshake, group: "Career" },
  { view: "confidence", label: "Application confidence", icon: ClipboardCheck, group: "Career" },
  { view: "passport", label: "Talent Passport", icon: Fingerprint, group: "Your account" },
  { view: "profile", label: "My profile", icon: UserRound, group: "Your account" },
  { view: "notifications", label: "Notifications", icon: Bell, group: "Your account" },
  { view: "safety", label: "Account safety", icon: Shield, group: "Your account" },
  { view: "moderation", label: "Moderation desk", icon: ShieldCheck, group: "Your account" },
];

export async function Shell({ member, view, children }: { member: Member; view: string; children: React.ReactNode }) {
  const links = navigation.filter((item) => item.view !== "moderation" || isModerator(member._id));
  const db = await store();
  const [notification, statusChange] = await Promise.all([
    db.notifications.findOne({ memberId: member._id, readAt: { $exists: false } }, { projection: { _id: 1 } }),
    db.trackedApplications.findOne({ memberId: member._id, history: { $elemMatch: { notify: true, readAt: { $exists: false } } } }, { projection: { _id: 1 } }),
  ]);
  const unread = Boolean(notification || statusChange);
  const navLink = ({ view: item, label, icon: Icon }: typeof navigation[number]) => <Link key={item} href={`/?view=${item}`} aria-current={view === item ? "page" : undefined} className={view === item ? "active" : ""}>
    <Icon size={18} aria-hidden="true" /><span>{label}</span>{(view === item || (item === "notifications" && unread)) && <span className="active-dot" aria-hidden="true" />}
  </Link>;
  return <div className="app-shell">
    <aside className="sidebar">
      <Brand />
      <nav className="navigation workspace-nav" aria-label="Main navigation">{["Community", "Career", "Your account"].map((group) => <div className="nav-section" key={group}><div className="sidebar-label">{group}</div>{links.filter((item) => item.group === group).map(navLink)}</div>)}</nav>
      <div className="sidebar-bottom">
        <div className="side-account"><Avatar name={member.name} photo={avatarUrl(member)} /><span><strong>{member.name}</strong><small>Alumni member</small></span></div>
      </div>
    </aside>
    <div className="main-wrap">
      <header className="topbar"><div className="mobile-brand"><Brand /></div><div className="topbar-title"><span className="topbar-greeting">THE ALUMNI COMMUNITY</span><strong>{links.find((n) => n.view === view)?.label || (view === "subscription" ? "Subscription" : "Alumni profile")}</strong></div><div className="topbar-right"><span className="ecosystem"><span /> PART OF INTERNBRIDGE</span>
        <Link href="/?view=notifications" className="icon-button inbox-button" aria-label={unread ? "Notifications – unread updates" : "Notifications"} title="Notifications"><Bell size={19} aria-hidden="true" />{unread && <span aria-hidden="true" />}</Link>
        <Link href="/?view=profile" className="top-profile" aria-label="My profile"><Avatar name={member.name} photo={avatarUrl(member)} /><span>{member.name.split(" ")[0]}</span></Link><form action={logout}><button className="icon-button" title="Sign out" aria-label="Sign out"><LogOut size={18} /></button></form></div></header>
      <main className="content">
        {!member.emailVerifiedAt && <div className="notice" role="status">
          Verify your email before posting, connecting, requesting mentorship, applying, or sharing profile data with employers. <Link href="/?view=safety">Verify email in Account safety</Link>.
        </div>}
        {children}
      </main>
      <footer className="app-footer"><span>© InternAlumni</span><span>Made for the journey ahead <span>✦</span></span></footer>
    </div>
    <nav className="mobile-nav" aria-label="Mobile navigation">{links.filter((item) => item.mobile).map(({ view: item, label, icon: Icon, mobile }) => <Link key={item} href={`/?view=${item}`} aria-current={view === item ? "page" : undefined} className={view === item ? "active" : ""} aria-label={label}><Icon size={20} aria-hidden="true" /><span>{mobile}</span></Link>)}
    <MobileMoreMenu items={links.filter((item) => !item.mobile).map(({ view: itemView, label }) => ({ view: itemView, label }))} activeView={view} />
    </nav>
  </div>;
}
