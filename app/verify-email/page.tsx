import Link from "next/link";
import type { Metadata } from "next";
import { verifyEmail } from "@/app/account-actions";
import { Brand } from "@/components/brand";
import { accountTokenHash } from "@/lib/account-tokens";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function VerifyEmail({ searchParams }: { searchParams: Promise<{ token?: string; message?: string }> }) {
  const { token, message } = await searchParams;
  const valid = typeof token === "string" && accountTokenHash(token);
  return <main className="auth-page"><header className="auth-header"><Brand /></header><section className="auth-card account-recovery">
    <h1>Verify your email</h1><p>Confirm this request to verify your email address. Links expire after 24 hours.</p>
    {message && <div className="notice" role="status">{message.slice(0, 350)}</div>}
    {valid ? <form action={verifyEmail}><input type="hidden" name="token" value={token} /><button className="button primary">Verify email</button></form>
      : <p>This verification link is invalid. Sign in and request another from account safety.</p>}
    <div className="auth-switch"><Link href="/?view=login">Sign in</Link></div>
  </section></main>;
}
