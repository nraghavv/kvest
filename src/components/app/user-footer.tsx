import { LogOut } from "lucide-react";
import { signOutAction } from "@/actions/auth";
import { examLabel } from "@/lib/exams";
import type { Profile } from "@/lib/types";

export function UserFooter({ profile }: { profile: Profile }) {
  const initial = (profile.display_name || profile.email || "?").trim().charAt(0).toUpperCase();
  return (
    <div className="flex items-center gap-3 rounded-xl border border-line bg-surface p-2.5">
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-sm font-semibold text-primary-fg">{initial}</span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium">{profile.display_name}</p>
        <p className="truncate text-xs text-muted">{examLabel(profile.target_exam)}</p>
      </div>
      <form action={signOutAction}>
        <button type="submit" aria-label="Log out" title="Log out" className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-fg">
          <LogOut className="h-4 w-4" />
        </button>
      </form>
    </div>
  );
}
