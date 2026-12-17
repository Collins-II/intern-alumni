import Link from "next/link";
import { ArrowRight, BriefcaseBusiness, Sparkles, Users } from "lucide-react";
import { login, register } from "@/app/actions";
import { Brand } from "./brand";

export function Auth({ signup, message }: { signup: boolean; message?: string }) {
  return <div className="auth-page">
    <header className="auth-header"><Brand /><span>Part of the InternBridge ecosystem <span className="header-dot">●</span></span></header>
    <main className="auth-layout">
      <section className="auth-intro">
        <div className="eyebrow"><span className="eyebrow-dot" /> YOUR NEXT CHAPTER STARTS HERE</div>
        <h1>Where your<br />journey <em>continues.</em></h1>
        <p>Graduation is just the beginning. Find your people, share your story, and discover what&apos;s next together.</p>
        <div className="intro-features"><span><Users size={18} /> A network that knows your journey</span><span><BriefcaseBusiness size={18} /> Opportunities through InternBridge</span><span><Sparkles size={18} /> A community built for what&apos;s next</span></div>
        <div className="intro-note"><div className="stack"><span>A</span><span>B</span><span>C</span></div><p><strong>Better together, always.</strong><br />Your alumni community awaits.</p></div>
      </section>
      <section className="auth-card">
        <div className="card-kicker">{signup ? "JOIN THE COMMUNITY" : "WELCOME BACK"}</div>
        <h2>{signup ? "Make yourself at home." : "Good to see you again."}</h2>
        <p>{signup ? "Create your account and start building your network." : "Sign in to pick up where you left off."}</p>
        {message && <div className="notice" role="status">{message}</div>}
        <form action={signup ? register : login} className="form-stack">
          {signup && <label>Full name<input name="name" required maxLength={120} placeholder="Your full name" autoComplete="name" /></label>}
          <label>Email address<input name="email" type="email" required maxLength={200} placeholder="you@example.com" autoComplete="email" /></label>
          <label>Password<input name="password" type="password" required minLength={signup ? 12 : undefined} maxLength={128} placeholder={signup ? "At least 12 characters" : "Enter your password"} autoComplete={signup ? "new-password" : "current-password"} /></label>
          <button className="button primary wide" type="submit">{signup ? "Create my account" : "Sign in"} <ArrowRight size={17} /></button>
        </form>
        {!signup && <div className="auth-switch"><Link href="/forgot-password">Forgot your password?</Link></div>}
        <div className="auth-switch">{signup ? "Already part of the community?" : "New to InternAlumni?"} <Link href={signup ? "/?view=login" : "/?view=signup"}>{signup ? "Sign in" : "Create an account"}</Link></div>
      </section>
    </main>
    <footer className="auth-footer"><span>© InternAlumni</span><span>Built for every chapter after graduation.</span></footer>
  </div>;
}
