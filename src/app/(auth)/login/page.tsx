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
      <h1 className="h1">Welcome back</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Log in to continue your preparation.</p>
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
          <Field label="Email or username" htmlFor="username">
            <Input id="username" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required placeholder="you@gmail.com or your_username" />
          </Field>
          <div>
            <label htmlFor="password" className="label mb-2 block">Password</label>
            <Input id="password" name="password" type="password" autoComplete="current-password" required minLength={8} />
            <p className="mt-1.5 text-xs text-muted">Forgot it? Ask the Kvest admin to reset it for you.</p>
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
