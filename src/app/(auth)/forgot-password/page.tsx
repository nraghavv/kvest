"use client";

import Link from "next/link";
import { SubmitForm } from "@/components/submit-form";
import { Field, Input } from "@/components/ui/form";
import { requestReset } from "@/lib/auth-actions";

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
      <p className="mb-6 mt-1 text-sm text-muted">We&apos;ll email you a link to choose a new password.</p>
      <SubmitForm onSubmit={requestReset} submitLabel="Send reset link" pendingLabel="Sending…" size="lg" buttonClassName="mt-4 w-full">
        <Field label="Email" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </Field>
      </SubmitForm>
      <p className="mt-6 text-center text-sm text-muted">
        <Link href="/login" className="hover:underline">Back to log in</Link>
      </p>
    </>
  );
}
