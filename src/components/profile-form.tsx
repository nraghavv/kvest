"use client";

import { useState } from "react";
import { Atom, FlaskConical, Stethoscope } from "lucide-react";
import { SubmitForm } from "@/components/submit-form";
import { Field, Input } from "@/components/ui/form";
import { cn } from "@/lib/utils";
import { sb } from "@/lib/supabase";
import type { Profile } from "@/lib/types";

const OPTIONS = [
  { value: "jee_main", label: "JEE Main", desc: "Physics · Chemistry · Maths", icon: Atom },
  { value: "jee_advanced", label: "JEE Advanced", desc: "Adds multi-correct & tougher problems", icon: FlaskConical },
  { value: "neet", label: "NEET UG", desc: "Physics · Chemistry · Biology", icon: Stethoscope },
];

export function ProfileForm({ profile, submitLabel, onSaved, markOnboarded }: { profile: Profile; submitLabel: string; onSaved: () => Promise<void> | void; markOnboarded?: boolean }) {
  const [exam, setExam] = useState<string>(profile.target_exam ?? "");
  return (
    <SubmitForm
      submitLabel={submitLabel}
      pendingLabel="Saving…"
      size="lg"
      buttonClassName="mt-6"
      disabled={!exam}
      onSubmit={async (fd) => {
        const name = String(fd.get("displayName") ?? "").trim().slice(0, 60);
        if (!name) throw new Error("Display name is required");
        if (!exam) throw new Error("Choose your target exam");
        const date = (k: string) => {
          const v = String(fd.get(k) ?? "");
          return /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null;
        };
        const { error } = await sb()
          .from("profiles")
          .update({
            display_name: name,
            target_exam: exam,
            prep_start_date: date("prepStart") ?? new Date().toISOString().slice(0, 10),
            target_exam_date: date("examDate"),
            ...(markOnboarded ? { onboarded: true } : {}),
          })
          .eq("id", profile.id);
        if (error) throw new Error(error.message);
        await onSaved();
        return markOnboarded ? undefined : "Preferences saved.";
      }}
    >
      <div className="space-y-6">
        <Field label="Display name" htmlFor="displayName">
          <Input id="displayName" name="displayName" required maxLength={60} defaultValue={profile.display_name ?? ""} />
        </Field>
        <fieldset>
          <legend className="mb-2 text-[13px] font-medium">Target examination</legend>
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
            <Input id="prepStart" name="prepStart" type="date" defaultValue={profile.prep_start_date ?? new Date().toISOString().slice(0, 10)} />
          </Field>
          <Field label="Target exam date (optional)" htmlFor="examDate">
            <Input id="examDate" name="examDate" type="date" defaultValue={profile.target_exam_date ?? ""} />
          </Field>
        </div>
      </div>
    </SubmitForm>
  );
}
