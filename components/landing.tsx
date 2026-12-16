import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowRight, BriefcaseBusiness, GraduationCap, Users } from "lucide-react";
import { Brand } from "./brand";

const features = [
  { number: "01", title: "Find your people", description: "Reconnect with familiar faces and meet alumni making their way across industries." },
  { number: "02", title: "Share your story", description: "Start conversations, celebrate milestones, and stay part of the community." },
  { number: "03", title: "Explore opportunities", description: "Discover opportunities shared by companies on InternBridge." },
  { number: "04", title: "Track your journey", description: "Build your career timeline and keep academic documents in one place." },
];

export function LandingHeader() {
  return <>
    <div className="landing-strip"><span>BEYOND CAMPUS. TOGETHER.</span><span className="landing-strip-center">A community for every next chapter <span>✳</span> Part of the InternBridge ecosystem</span><Link href="/?view=login">MEMBER SIGN IN ↗</Link></div>
    <header className="landing-header landing-shell">
      <div className="landing-header-left"><Brand /><nav aria-label="Main navigation"><a href="#community">The community</a><a href="#how">How it works</a><a href="#opportunities">Opportunities</a></nav></div>
      <div className="landing-header-actions"><Link href="/?view=login">Sign in</Link><Link href="/?view=signup" className="landing-button landing-button-dark">Join the community <ArrowRight size={16} /></Link></div>
    </header>
  </>;
}

export function LandingHero({ eyebrow, title, description, primaryHref, primaryLabel, secondaryHref, secondaryLabel, bottomLabel, scrollHref, imageUrl }: {
  eyebrow: string;
  title: ReactNode;
  description: string;
  primaryHref: string;
  primaryLabel: string;
  secondaryHref: string;
  secondaryLabel: string;
  bottomLabel: string;
  scrollHref: string;
  imageUrl?: string;
}) {
  return <section className="landing-hero landing-shell" aria-label="Introduction">
    <div className="landing-hero-image" style={imageUrl ? { backgroundImage: `url("${imageUrl}")` } : undefined} />
    <div className="landing-hero-overlay" />
    <div className="landing-hero-content"><p className="landing-kicker landing-kicker-light"><span /> {eyebrow}</p><h1>{title}</h1><p>{description}</p><div className="landing-hero-actions"><Link href={primaryHref} className="landing-button landing-button-light">{primaryLabel} <ArrowRight size={16} /></Link><a href={secondaryHref} className="landing-button landing-button-ghost">{secondaryLabel}</a></div></div>
    <div className="landing-hero-bottom"><span>{bottomLabel}</span><a href={scrollHref}>SCROLL TO EXPLORE ↓</a></div>
  </section>;
}

export function LandingIntro() {
  return <section id="community" className="landing-shell landing-intro"><div><p className="landing-kicker"><span /> A COMMUNITY THAT GOES FURTHER</p><h2>Good things grow here<span>.</span></h2></div><p>Graduation isn&apos;t the end of the story. It&apos;s the start of everything you&apos;ll build together.</p></section>;
}

export function LandingFeatures() {
  return <section id="how" className="landing-shell landing-features"><div className="landing-section-label"><span>YOUR ALUMNI COMMUNITY</span><span>01 — HOW IT WORKS</span></div><div className="landing-feature-grid">{features.map((feature) => <article key={feature.number}><div><h3>{feature.title}</h3><span>{feature.number}</span></div><p>{feature.description}</p></article>)}</div></section>;
}

export function LandingFeatureCard({ label, icon, title, description, href, linkLabel, highlighted = false }: {
  label: string;
  icon: ReactNode;
  title: string;
  description: string;
  href: string;
  linkLabel: string;
  highlighted?: boolean;
}) {
  return <article className={`landing-feature-card${highlighted ? " highlighted" : ""}`}><div className="landing-card-top"><span>{label}</span>{icon}</div><div className="landing-card-body"><h3>{title}</h3><p>{description}</p><Link href={href}>{linkLabel} <ArrowRight size={16} /></Link></div></article>;
}

export function LandingDiscover() {
  return <section id="opportunities" className="landing-shell landing-discover"><div className="landing-discover-heading"><div><p className="landing-kicker"><span /> MADE FOR YOUR NEXT CHAPTER</p><h2>There&apos;s more ahead.</h2><p>All the ways to stay connected, keep growing, and find what&apos;s next.</p></div><Link href="/?view=signup" className="landing-link">Get started <ArrowRight size={16} /></Link></div>
    <div className="landing-card-grid">
      <LandingFeatureCard label="THE COMMUNITY" icon={<Users size={28} />} title="Your people, in one place." description="Explore the alumni directory, make connections, and share updates with your community." href="/?view=signup" linkLabel="Find your community" />
      <LandingFeatureCard label="YOUR NEXT MOVE" icon={<BriefcaseBusiness size={28} />} title="Opportunities to grow." description="Explore roles shared through InternBridge and keep track of the career experiences that shape your journey." href="/?view=signup" linkLabel="Explore opportunities" highlighted />
      <LandingFeatureCard label="YOUR STORY" icon={<GraduationCap size={28} />} title="Every chapter matters." description="Make your profile your own, manage your career timeline, and keep academic PDFs private." href="/?view=signup" linkLabel="Create your profile" />
    </div>
  </section>;
}

export function LandingValues() {
  return <section className="landing-shell landing-values"><div><span>✳</span><p><strong>Stay connected.</strong>Build relationships that last beyond campus.</p></div><div><span>✳</span><p><strong>Keep growing.</strong>Share the experiences that shape your path.</p></div><div><span>✳</span><p><strong>Share on your terms.</strong>Choose the visibility of each career entry.</p></div></section>;
}

export function LandingInvitation() {
  return <section className="landing-shell landing-invitation"><div className="landing-invitation-image" role="img" aria-label="Colleagues collaborating around a laptop" /><div className="landing-invitation-copy"><p className="landing-kicker"><span /> BETTER TOGETHER</p><h2>Come on in.<br /><em>Your community awaits.</em></h2><p>Wherever your journey takes you, there&apos;s a place for you here.</p><Link href="/?view=signup" className="landing-button landing-button-dark">Join InternAlumni <ArrowRight size={16} /></Link></div></section>;
}

export function LandingFooter() {
  return <footer className="landing-footer"><div className="landing-shell"><div className="landing-footer-grid"><div><Brand /><p>For every chapter after graduation.</p></div><div><strong>EXPLORE</strong><a href="#community">The community</a><a href="#how">How it works</a></div><div><strong>GET STARTED</strong><Link href="/?view=signup">Join the community</Link><Link href="/?view=login">Sign in</Link></div><p className="landing-footer-message">Made for<br /><em>what&apos;s next.</em></p></div><div className="landing-footer-bottom"><span>© INTERNALUMNI. ALL RIGHTS RESERVED.</span><span>BEYOND CAMPUS ↗</span></div></div></footer>;
}

export function Landing() {
  return <div className="landing">
    <LandingHeader />
    <main>
      <LandingHero eyebrow="THE ALUMNI EDIT" title={<>Your journey<br /><em>continues</em> here.</>} description="Stay connected to the people, stories, and opportunities that move you forward." primaryHref="/?view=signup" primaryLabel="Join InternAlumni" secondaryHref="#how" secondaryLabel="Explore the community" bottomLabel="FROM CAMPUS TO WHAT'S NEXT" scrollHref="#community" />
      <LandingIntro />
      <LandingFeatures />
      <LandingDiscover />
      <LandingValues />
      <LandingInvitation />
    </main>
    <LandingFooter />
  </div>;
}
