import type { Metadata } from "next";
import { updatePasswordAction } from "@/actions/auth";
import { AuthForm } from "@/components/auth-form";
import { Field, Input } from "@/components/ui/form";

export const metadata: Metadata = { title: "Choose a new password" };

export default function ResetPasswordPage() {
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Choose a new password</h1>
      <p className="mb-6 mt-1 text-sm text-muted">You&apos;ll stay signed in after updating it.</p>
      <AuthForm action={updatePasswordAction} submitLabel="Update password" pendingLabel="Updating…">
        <Field label="New password" htmlFor="password">
          <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
        </Field>
        <Field label="Confirm password" htmlFor="confirm">
          <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={8} />
        </Field>
      </AuthForm>
    </>
  );
}
