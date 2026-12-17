import { Suspense } from "react";
import { currentMember } from "@/lib/auth";
import { Auth } from "@/components/auth";
import { Directory, Feed, NetworkPage } from "@/components/community";
import { CommunitySpaces } from "@/components/community-spaces";
import { Landing } from "@/components/landing";
import { ConfidenceCenter, Inbox } from "@/components/confidence";
import { Matching } from "@/components/matching";
import { Opportunities, SavedOpportunities, Subscription } from "@/components/opportunities";
import { Passport } from "@/components/passport";
import { MemberProfile, Profile } from "@/components/profiles";
import { Projects } from "@/components/projects";
import { AccountSafety, Moderation } from "@/components/safety";
import { navigation, Shell } from "@/components/shell";
import Loading from "./loading";

type Params = Promise<Record<string, string | string[] | undefined>>;

async function Content({ searchParams }: { searchParams: Params }) {
  const raw = await searchParams;
  const value = (key: string) => typeof raw[key] === "string" ? raw[key] : undefined;
  const requestedView = value("view");
  const message = value("message")?.slice(0, 350);
  const member = await currentMember();
  if (!member) return requestedView ? <Auth signup={requestedView === "signup"} message={message} /> : <Landing />;
  const view = requestedView && (["member", "subscription"].includes(requestedView) || navigation.some((item) => item.view === requestedView)) ? requestedView : "feed";
  const parsedPage = Number(value("page"));
  const page = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? parsedPage : 1;
  const query = (value("q") || "").slice(0, 100);
  const views = {
    feed: <Feed member={member} />,
    directory: <Directory member={member} query={query} page={page} />,
    network: <NetworkPage member={member} />,
    community: <CommunitySpaces member={member} groupId={value("id")} />,
    opportunities: <Opportunities member={member} page={page} query={query} type={value("type") || ""} workMode={value("workMode") || ""} location={value("location") || ""} compensation={value("compensation") || ""} experience={value("experience") || ""} />,
    saved: <SavedOpportunities member={member} page={page} />,
    subscription: <Subscription />,
    member: <MemberProfile viewer={member} memberId={value("id")} />,
    profile: <Profile member={member} />,
    passport: <Passport member={member} />,
    projects: <Projects member={member} id={value("id")} query={query} page={page} />,
    matching: <Matching member={member} />,
    confidence: <ConfidenceCenter member={member} />,
    notifications: <Inbox member={member} />,
    safety: <AccountSafety member={member} />,
    moderation: <Moderation member={member} page={page} />,
  };
  return <Shell member={member} view={view}>{message && <div className="notice" role="status">{message}</div>}{views[view as keyof typeof views]}</Shell>;
}

export default function Home({ searchParams }: { searchParams: Params }) {
  return <Suspense fallback={<Loading />}><Content searchParams={searchParams} /></Suspense>;
}
