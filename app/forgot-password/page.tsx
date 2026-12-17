import Link from "next/link";
import type { Metadata } from "next";
import { requestPasswordReset } from "@/app/account-actions";
import { Brand } from "@/components/brand";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ForgotPassword({ searchParams }: { searchParams: Promise<{ message?: string }> }) {
  const { message } = await searchParams;
  return <main className="auth-page"><header className="auth-header"><Brand /></header><section className="auth-card account-recovery">
    <h1>Reset your password</h1><p>Enter your account email to request a reset link.</p>
    {message && <div className="notice" role="status">{message.slice(0, 350)}</div>}
    <form action={requestPasswordReset} className="form-stack">
      <label>Email address<input name="email" type="email" required maxLength={200} autoComplete="email" /></label>
      <button className="button primary">Request reset link</button>
    </form>
    <div className="auth-switch"><Link href="/?view=login">Back to sign in</Link></div>
  </section></main>;
}
