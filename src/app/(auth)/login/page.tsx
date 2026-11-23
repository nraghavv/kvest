"use client";

import Link from "next/link";
import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { SubmitForm } from "@/components/submit-form";
import { Field, Input } from "@/components/ui/form";
import { safeNext, signIn } from "@/lib/auth-actions";
import { useAuth } from "@/lib/auth-context";

function LoginInner() {
  const router = useRouter();
  const params = useSearchParams();
  const next = safeNext(params.get("next"));
  const { ready, session } = useAuth();
  useEffect(() => {
    if (ready && session) router.replace(next);
  }, [ready, session, next, router]);
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Log in to continue your preparation.</p>
      {params.get("error") === "link" ? (
        <p className="mb-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">That link is invalid or has expired.</p>
      ) : null}
      <SubmitForm
        onSubmit={async (fd) => {
          await signIn(fd);
          router.replace(next);
        }}
        submitLabel="Log in"
        pendingLabel="Logging in…"
        size="lg"
        buttonClassName="mt-4 w-full"
      >
        <div className="space-y-4">
          <Field label="Email" htmlFor="email">
            <Input id="email" name="email" type="email" autoComplete="email" required placeholder="you@example.com" />
          </Field>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label htmlFor="password" className="text-[13px] font-medium">Password</label>
              <Link href="/forgot-password" className="text-xs text-primary hover:underline dark:text-accent">Forgot password?</Link>
            </div>
            <Input id="password" name="password" type="password" autoComplete="current-password" required minLength={8} />
          </div>
        </div>
      </SubmitForm>
      <p className="mt-6 text-center text-sm text-muted">
        New to Kvest? <Link href="/signup" className="font-medium text-fg hover:underline">Create an account</Link>
      </p>
    </>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginInner />
    </Suspense>
  );
}
