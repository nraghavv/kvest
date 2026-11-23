"use client";

import { useRouter } from "next/navigation";
import { SubmitForm } from "@/components/submit-form";
import { Field, Input } from "@/components/ui/form";
import { updatePassword } from "@/lib/auth-actions";

export default function ResetPasswordPage() {
  const router = useRouter();
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Choose a new password</h1>
      <p className="mb-6 mt-1 text-sm text-muted">You&apos;ll stay signed in after updating it.</p>
      <SubmitForm
        onSubmit={async (fd) => {
          await updatePassword(fd);
          router.replace("/dashboard/?passwordUpdated=1");
        }}
        submitLabel="Update password"
        pendingLabel="Updating…"
        size="lg"
        buttonClassName="mt-4 w-full"
      >
        <div className="space-y-4">
          <Field label="New password" htmlFor="password">
            <Input id="password" name="password" type="password" autoComplete="new-password" required minLength={8} />
          </Field>
          <Field label="Confirm password" htmlFor="confirm">
            <Input id="confirm" name="confirm" type="password" autoComplete="new-password" required minLength={8} />
          </Field>
        </div>
      </SubmitForm>
    </>
  );
}
