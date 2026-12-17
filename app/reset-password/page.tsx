import Link from "next/link";
import type { Metadata } from "next";
import { resetPassword } from "@/app/account-actions";
import { Brand } from "@/components/brand";
import { accountTokenHash } from "@/lib/account-tokens";

export const metadata: Metadata = { robots: { index: false, follow: false }, referrer: "no-referrer" };

export default async function ResetPassword({ searchParams }: { searchParams: Promise<{ token?: string; message?: string }> }) {
  const { token, message } = await searchParams;
  const valid = typeof token === "string" && accountTokenHash(token);
  return <main className="auth-page"><header className="auth-header"><Brand /></header><section className="auth-card account-recovery">
    <h1>Choose a new password</h1><p>Reset links expire after 30 minutes and can be used once.</p>
    {message && <div className="notice" role="status">{message.slice(0, 350)}</div>}
    {valid ? <form action={resetPassword} className="form-stack">
      <input type="hidden" name="token" value={token} />
      <label>New password<input type="password" name="password" required minLength={12} maxLength={128} autoComplete="new-password" /></label>
      <label>Repeat new password<input type="password" name="confirmation" required minLength={12} maxLength={128} autoComplete="new-password" /></label>
      <button className="button primary">Reset password</button>
    </form> : <p>This reset link is invalid. Request a new one.</p>}
    <div className="auth-switch"><Link href="/forgot-password">Request another link</Link></div>
  </section></main>;
}
