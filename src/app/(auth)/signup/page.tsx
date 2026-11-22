import Link from "next/link";
import type { Metadata } from "next";
import { signUpAction } from "@/actions/auth";
import { AuthForm } from "@/components/auth-form";
import { Field, Input } from "@/components/ui/form";

export const metadata: Metadata = { title: "Create account" };

export default function SignupPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Start your quest</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Free for every student. No card, no catch.</p>
      <AuthForm action={signUpAction} submitLabel="Create account" pendingLabel="Creating account…">
        <Field label="What should we call you?" htmlFor="displayName">
          <Input id="displayName" name="displayName" autoComplete="nickname" required maxLength={60} placeholder="Your name" />
        </Field>
        <Field label="Email" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" required placeholder="you@example.com" />
        </Field>
        <Field label="Password" htmlFor="password" hint="At least 8 characters.">
          <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
        </Field>
      </AuthForm>
      <p className="mt-6 text-center text-sm text-muted">
        Already have an account? <Link href="/login" className="font-medium text-fg hover:underline">Log in</Link>
      </p>
    </>
  );
}
