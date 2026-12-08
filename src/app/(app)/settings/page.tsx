"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { usernameFromEmail } from "@/lib/auth-actions";
import { KeyRound, LogOut, ShieldCheck } from "lucide-react";
import { ProfileForm } from "@/components/profile-form";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { PageHeader } from "@/components/ui/misc";
import { ThemePicker } from "@/components/theme-picker";
import { useAuth } from "@/lib/auth-context";
import { formatDate } from "@/lib/utils";

export default function SettingsPage() {
  const { profile, session, refreshProfile, signOut } = useAuth();
  const router = useRouter();
  if (!profile || !session) return null;
  return (
    <>
      <PageHeader eyebrow="Settings" title="Profile & preferences" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card className="lg:col-span-2">
          <CardHeader><div><CardTitle>Theme</CardTitle><CardDescription>Saved on this device. Mock tests always open in the NTA exam layout.</CardDescription></div></CardHeader>
          <CardContent><ThemePicker /></CardContent>
        </Card>
        <Card>
          <CardHeader><div><CardTitle>Preparation profile</CardTitle><CardDescription>Your target exam sets the default for practice, the question bank and mocks.</CardDescription></div></CardHeader>
          <CardContent><ProfileForm profile={profile} submitLabel="Save changes" onSaved={refreshProfile} /></CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Account</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              {usernameFromEmail(session.user.email) ?? profile.username ? (
                <div className="flex justify-between gap-2"><span className="text-muted">Username</span><span className="truncate font-semibold text-white">{usernameFromEmail(session.user.email) ?? profile.username}</span></div>
              ) : (
                <div className="flex justify-between gap-2"><span className="text-muted">Email</span><span className="truncate">{session.user.email}</span></div>
              )}
              <div className="flex justify-between gap-2"><span className="text-muted">Member since</span><span>{formatDate(session.user.created_at)}</span></div>
              <div className="flex flex-wrap gap-2 pt-2">
                <Link href="/reset-password/" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] hover:bg-surface-2"><KeyRound className="h-4 w-4" /> Change password</Link>
                <Button variant="ghost" size="sm" onClick={async () => { await signOut(); router.replace("/"); }}><LogOut className="h-4 w-4" /> Log out</Button>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex gap-3 text-sm text-muted">
              <ShieldCheck className="h-5 w-5 shrink-0 text-success" />
              <p>Your answers, mistakes and analytics are never shown to other students. The Kvest admin team can see student progress and mock results to run the platform and help you, and never shares them.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
