"use client";

import { useState } from "react";
import { Button, type ButtonSize, type ButtonVariant } from "@/components/ui/button";
import { FormError, FormSuccess } from "@/components/ui/form";

/**
 * Client form wrapper: runs `onSubmit(formData)`, shows pending state and errors.
 * Return a string to show it as a success message.
 */
export function SubmitForm({
  onSubmit,
  children,
  submitLabel,
  pendingLabel = "Working…",
  className,
  variant = "primary",
  size = "md",
  buttonClassName,
  disabled,
}: {
  onSubmit: (fd: FormData) => Promise<string | void>;
  children?: React.ReactNode;
  submitLabel: React.ReactNode;
  pendingLabel?: string;
  className?: string;
  variant?: ButtonVariant;
  size?: ButtonSize;
  buttonClassName?: string;
  disabled?: boolean;
}) {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  return (
    <form
      className={className}
      onSubmit={async (e) => {
        e.preventDefault();
        setPending(true);
        setError(null);
        setMessage(null);
        try {
          const m = await onSubmit(new FormData(e.currentTarget));
          if (m) setMessage(m);
        } catch (err) {
          setError(err instanceof Error ? err.message : String(err));
        } finally {
          setPending(false);
        }
      }}
    >
      {children}
      {error ? <div className="mt-3"><FormError message={error} /></div> : null}
      {message ? <div className="mt-3"><FormSuccess message={message} /></div> : null}
      <Button type="submit" variant={variant} size={size} disabled={pending || disabled} className={buttonClassName}>
        {pending ? pendingLabel : submitLabel}
      </Button>
    </form>
  );
}
