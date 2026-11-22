"use client";

import { useActionState } from "react";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { FormError } from "@/components/ui/form";

type State = { error?: string; message?: string } | undefined;

/** A form bound to a server action that returns {error} or redirects. */
export function ActionForm({
  action,
  children,
  submitLabel,
  pendingLabel = "Working…",
  className,
  variant = "primary",
  size = "md",
  buttonClassName,
}: {
  action: (s: State, f: FormData) => Promise<State>;
  children?: React.ReactNode;
  submitLabel: React.ReactNode;
  pendingLabel?: string;
  className?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  buttonClassName?: string;
}) {
  const [state, formAction, pending] = useActionState(action, undefined);
  return (
    <form action={formAction} className={className}>
      {children}
      {state?.error ? <div className="mt-3"><FormError message={state.error} /></div> : null}
      {state?.message ? <p className="mt-3 text-sm text-success">{state.message}</p> : null}
      <Button type="submit" variant={variant} size={size} disabled={pending} className={buttonClassName}>
        {pending ? pendingLabel : submitLabel}
      </Button>
    </form>
  );
}
