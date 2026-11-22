"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto max-w-md rounded-2xl border border-line bg-surface p-8 text-center">
      <AlertTriangle className="mx-auto h-8 w-8 text-warning" />
      <h2 className="mt-3 font-semibold">Something went wrong</h2>
      <p className="mt-1 text-sm text-muted">{error.message || "Please try again."}</p>
      <Button className="mt-5" onClick={reset}>Try again</Button>
    </div>
  );
}
