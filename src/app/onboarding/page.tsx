import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Logo } from "@/components/logo";
import { ProfileForm } from "@/components/profile-form";
import { completeOnboardingAction } from "@/actions/profile";
import { getProfile, requireUser } from "@/lib/auth";

export const metadata: Metadata = { title: "Welcome" };
export const dynamic = "force-dynamic";

export default async function OnboardingPage() {
  await requireUser();
  const profile = await getProfile();
  if (profile?.onboarded && profile.target_exam) redirect("/dashboard");
  return (
    <main className="relative min-h-dvh">
      <div className="bg-grid pointer-events-none absolute inset-0 [mask-image:radial-gradient(ellipse_60%_50%_at_50%_20%,black,transparent)]" />
      <div className="relative mx-auto max-w-xl px-5 py-12 animate-rise">
        <Logo />
        <p className="mt-10 font-mono text-[11px] uppercase tracking-[0.14em] text-primary dark:text-accent">Step 1 of 1</p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight">Set up your preparation</h1>
        <p className="mb-8 mt-2 text-muted">Just the essentials. You can change these any time in Settings.</p>
        <ProfileForm profile={profile} action={completeOnboardingAction} submitLabel="Start preparing" />
      </div>
    </main>
  );
}
