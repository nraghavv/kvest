import Link from "next/link";
import type { Metadata } from "next";
import { signInAction } from "@/actions/auth";
import { AuthForm } from "@/components/auth-form";
import { Field, Input } from "@/components/ui/form";

export const metadata: Metadata = { title: "Log in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <>
      <h1 className="text-2xl font-semibold tracking-tight">Welcome back</h1>
      <p className="mb-6 mt-1 text-sm text-muted">Log in to continue your preparation.</p>
      {error === "link" ? (
        <p className="mb-4 rounded-lg bg-danger-soft px-3 py-2 text-sm text-danger">That link is invalid or has expired.</p>
      ) : null}
      <AuthForm action={signInAction} submitLabel="Log in" pendingLabel="Logging in…">
        <input type="hidden" name="next" value={next ?? "/dashboard"} />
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
      </AuthForm>
      <p className="mt-6 text-center text-sm text-muted">
        New to Kvest? <Link href="/signup" className="font-medium text-fg hover:underline">Create an account</Link>
      </p>
    </>
  );
}
