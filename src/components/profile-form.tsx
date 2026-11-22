"use client";

import { useActionState, useState } from "react";
import { Atom, FlaskConical, Stethoscope } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Field, FormError, FormSuccess, Input } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import type { ProfileState } from "@/actions/profile";
import type { Profile } from "@/lib/types";

const OPTIONS = [
  { value: "jee_main", label: "JEE Main", desc: "Physics · Chemistry · Maths", icon: Atom },
  { value: "jee_advanced", label: "JEE Advanced", desc: "Adds multi-correct & tougher problems", icon: FlaskConical },
  { value: "neet", label: "NEET UG", desc: "Physics · Chemistry · Biology", icon: Stethoscope },
];

export function ProfileForm({
  profile,
  action,
  submitLabel,
}: {
  profile: Partial<Profile> | null;
  action: (s: ProfileState, f: FormData) => Promise<ProfileState>;
  submitLabel: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const [exam, setExam] = useState<string>(profile?.target_exam ?? "");
  return (
    <form action={formAction} className="space-y-6">
      <Field label="Display name" htmlFor="displayName">
        <Input id="displayName" name="displayName" required maxLength={60} defaultValue={profile?.display_name ?? ""} />
      </Field>
      <fieldset>
        <legend className="mb-2 text-[13px] font-medium">Target examination</legend>
        <input type="hidden" name="targetExam" value={exam} />
        <div className="grid gap-2 sm:grid-cols-3">
          {OPTIONS.map(({ value, label, desc, icon: Icon }) => (
            <button
              type="button"
              key={value}
              onClick={() => setExam(value)}
              aria-pressed={exam === value}
              className={cn(
                "rounded-xl border p-3 text-left transition-all",
                exam === value ? "border-primary bg-primary-soft ring-2 ring-primary/20" : "border-line bg-surface hover:border-line-strong"
              )}
            >
              <Icon className={cn("h-5 w-5", exam === value ? "text-primary dark:text-accent" : "text-muted")} />
              <p className="mt-2 text-sm font-medium">{label}</p>
              <p className="text-xs text-muted">{desc}</p>
            </button>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Preparation start date" htmlFor="prepStart">
          <Input id="prepStart" name="prepStart" type="date" defaultValue={profile?.prep_start_date ?? new Date().toISOString().slice(0, 10)} />
        </Field>
        <Field label="Target exam date (optional)" htmlFor="examDate">
          <Input id="examDate" name="examDate" type="date" defaultValue={profile?.target_exam_date ?? ""} />
        </Field>
      </div>
      <FormError message={state?.error} />
      <FormSuccess message={state?.message} />
      <Button type="submit" size="lg" disabled={pending || !exam}>
        {pending ? "Saving…" : submitLabel}
      </Button>
    </form>
  );
}
