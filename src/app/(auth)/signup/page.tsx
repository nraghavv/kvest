"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { SubmitForm } from "@/components/submit-form";
import { Field, Input } from "@/components/ui/form";
import { signUp } from "@/lib/auth-actions";

export default function SignupPage() {
  const router = useRouter();
  const [sent, setSent] = useState(false);
  if (sent) {
    return (
      <>
        <h1 className="text-2xl font-semibold tracking-tight">Check your inbox</h1>
        <p className="mt-2 text-sm text-muted">We sent a confirmation link. Open it on this device to finish creating your account.</p>
        <p className="mt-6 text-sm"><Link href="/login" className="text-primary hover:underline dark:text-accent">Back to log in</Link></p>
      </>
    );
  }
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Start your quest</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Free for every student. No card, no catch.</p>
      <SubmitForm
        onSubmit={async (fd) => {
          const signedIn = await signUp(fd);
          if (signedIn) router.replace("/onboarding");
          else setSent(true);
        }}
        submitLabel="Create account"
        pendingLabel="Creating account…"
        size="lg"
        buttonClassName="mt-4 w-full"
      >
        <div className="space-y-4">
          <Field label="What should we call you?" htmlFor="displayName">
            <Input id="displayName" name="displayName" autoComplete="nickname" required maxLength={60} placeholder="Your name" />
          </Field>
          <Field label="Email" htmlFor="email">
            <Input id="email" name="email" type="email" autoComplete="email" required placeholder="you@example.com" />
          </Field>
          <Field label="Password" htmlFor="password" hint="At least 8 characters.">
            <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
          </Field>
        </div>
      </SubmitForm>
      <p className="mt-6 text-center text-sm text-muted">
        Already have an account? <Link href="/login" className="font-medium text-fg hover:underline">Log in</Link>
      </p>
    </>
  );
}
