export function onboardingProgress(
  profile: { headline?: string; bio?: string },
  goals: readonly string[] | undefined,
  hasConnection: boolean,
) {
  return {
    profile: !!profile.headline?.trim() && !!profile.bio?.trim(),
    interests: !!goals?.some((goal) => goal.trim()),
    connection: hasConnection,
  };
}
