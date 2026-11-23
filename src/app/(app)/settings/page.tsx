import type { Metadata } from "next";
import Link from "next/link";
import { KeyRound, LogOut, ShieldCheck } from "lucide-react";
import { signOutAction } from "@/actions/auth";
import { updateProfileAction } from "@/actions/profile";
import { ProfileForm } from "@/components/profile-form";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { PageHeader } from "@/components/ui/misc";
import { requireStudent } from "@/lib/auth";
import { formatDate } from "@/lib/utils";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Profile & Settings" };

export default async function SettingsPage() {
  const { user, profile } = await requireStudent();
  const supabase = await createClient();
  const { data: full } = await supabase.auth.getUser();
  return (
    <>
      <PageHeader eyebrow="Settings" title="Profile & preferences" />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader><div><CardTitle>Preparation profile</CardTitle><CardDescription>Your target exam sets the default for practice, the question bank and mocks.</CardDescription></div></CardHeader>
          <CardContent><ProfileForm profile={profile} action={updateProfileAction} submitLabel="Save changes" /></CardContent>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Account</CardTitle></CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between gap-2"><span className="text-muted">Email</span><span className="truncate">{user.email}</span></div>
              <div className="flex justify-between gap-2"><span className="text-muted">Member since</span><span>{formatDate(full.user?.created_at)}</span></div>
              <div className="flex flex-wrap gap-2 pt-2">
                <Link href="/forgot-password" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-line px-3 text-[13px] hover:bg-surface-2"><KeyRound className="h-4 w-4" /> Change password</Link>
                <form action={signOutAction}><Button type="submit" variant="ghost" size="sm"><LogOut className="h-4 w-4" /> Log out</Button></form>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex gap-3 text-sm text-muted">
              <ShieldCheck className="h-5 w-5 shrink-0 text-success" />
              <p>Your attempts, mistakes and analytics are private. Kvest has no teacher, institution or admin view of student performance; content moderators only manage questions.</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
