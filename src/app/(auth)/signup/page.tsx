"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { SubmitForm } from "@/components/submit-form";
import { Field, Input } from "@/components/ui/form";
import { signUp } from "@/lib/auth-actions";

export default function SignupPage() {
  const router = useRouter();
  return (
    <>
      <h1 className="h1">Start your quest</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Free for every student. Just a username and password — no email needed.</p>
      <SubmitForm
        onSubmit={async (fd) => {
          await signUp(fd);
          router.replace("/onboarding");
        }}
        submitLabel="Create account"
        pendingLabel="Creating account…"
        size="lg"
        buttonClassName="mt-4 w-full"
      >
        <div className="space-y-4">
          <Field label="Your name" htmlFor="displayName">
            <Input id="displayName" name="displayName" autoComplete="nickname" required maxLength={60} placeholder="What should we call you?" />
          </Field>
          <Field label="Username" htmlFor="username" hint="3–20 characters: letters, numbers and _. You'll log in with this.">
            <Input
              id="username"
              name="username"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              required
              minLength={3}
              maxLength={20}
              pattern="[A-Za-z0-9_]+"
              placeholder="e.g. raghav_27"
            />
          </Field>
          <Field label="Password" htmlFor="password" hint="At least 8 characters. Write it down — there's no email to reset it.">
            <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
          </Field>
          <Field label="Confirm password" htmlFor="confirm">
            <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={8} />
          </Field>
        </div>
      </SubmitForm>
      <p className="mt-6 text-center text-sm text-muted">
        Already have an account? <Link href="/login" className="font-medium text-fg hover:underline">Log in</Link>
      </p>
    </>
  );
}
