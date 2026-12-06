"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { examLabel } from "@/lib/exams";
import { useAuth } from "@/lib/auth-context";

export function UserFooter() {
  const { profile, signOut } = useAuth();
  const router = useRouter();
  if (!profile) return null;
  const initial = (profile.display_name || profile.email || "?").trim().charAt(0).toUpperCase();
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-ink-600/70 bg-ink-800/60 p-3">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-navy text-xs font-semibold text-white ring-1 ring-navy-400/40">{initial}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm text-white">{profile.display_name}</p>
        <p className="truncate text-[11px] text-muted">{examLabel(profile.target_exam)}</p>
      </div>
      <button
        type="button"
        onClick={async () => {
          await signOut();
          router.replace("/");
        }}
        aria-label="Log out"
        title="Log out"
        className="grid size-8 place-items-center rounded-full text-mute transition-colors hover:bg-inf hover:text-white"
      >
        <LogOut size={15} />
      </button>
    </div>
  );
}
