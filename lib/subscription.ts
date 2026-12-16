export type SandboxSubscription = { startedAt: Date; endsAt?: Date };

export function sandboxBillingEnabled() {
  return process.env.ALUMNI_SANDBOX_BILLING === "true" && process.env.NODE_ENV !== "production";
}

function monthAfter(start: Date, months: number): Date {
  const first = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + months, 1, start.getUTCHours(), start.getUTCMinutes(), start.getUTCSeconds(), start.getUTCMilliseconds()));
  const days = new Date(Date.UTC(first.getUTCFullYear(), first.getUTCMonth() + 1, 0)).getUTCDate();
  first.setUTCDate(Math.min(start.getUTCDate(), days));
  return first;
}

export function subscriptionStatus(subscription: SandboxSubscription | undefined, enabled: boolean, now = new Date()) {
  if (!enabled || !subscription || !Number.isFinite(subscription.startedAt.getTime()) || subscription.startedAt > now) {
    return { active: false, renewsAt: null, endsAt: null };
  }
  if (subscription.endsAt) {
    return { active: subscription.endsAt > now, renewsAt: null, endsAt: subscription.endsAt };
  }
  const start = subscription.startedAt;
  const months = (now.getUTCFullYear() - start.getUTCFullYear()) * 12 + now.getUTCMonth() - start.getUTCMonth();
  let renewsAt = monthAfter(start, months);
  if (renewsAt <= now) renewsAt = monthAfter(start, months + 1);
  return { active: true, renewsAt, endsAt: null };
}
