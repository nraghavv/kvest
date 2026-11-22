import Link from "next/link";
import type { Metadata } from "next";
import { forgotPasswordAction } from "@/actions/auth";
import { AuthForm } from "@/components/auth-form";
import { Field, Input } from "@/components/ui/form";

export const metadata: Metadata = { title: "Reset password" };

export default function ForgotPasswordPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Reset your password</h1>
      <p className="mb-6 mt-1 text-sm text-muted">We&apos;ll email you a link to choose a new password.</p>
      <AuthForm action={forgotPasswordAction} submitLabel="Send reset link" pendingLabel="Sending…">
        <Field label="Email" htmlFor="email">
          <Input id="email" name="email" type="email" autoComplete="email" required />
        </Field>
      </AuthForm>
      <p className="mt-6 text-center text-sm text-muted">
        <Link href="/login" className="hover:underline">Back to log in</Link>
      </p>
    </>
  );
}
