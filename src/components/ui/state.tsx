"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

export function PageSkeleton() {
  return (
    <div className="animate-fade space-y-4" aria-busy="true" aria-label="Loading">
      <div className="h-8 w-56 animate-pulse rounded-lg bg-ink-800" />
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 4 }).map((_, i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl bg-ink-800" />
        ))}
      </div>
      <div className="h-64 animate-pulse rounded-2xl bg-ink-800" />
    </div>
  );
}

export function ErrorBox({ message, retry }: { message: string; retry?: () => void }) {
  return (
    <div className="card mx-auto max-w-md p-8 text-center">
      <AlertTriangle className="mx-auto h-8 w-8 text-warning" />
      <h2 className="h2 mt-3">Something went wrong</h2>
      <p className="mt-1 text-sm text-muted">{message}</p>
      {retry ? <Button className="mt-5" onClick={retry}>Try again</Button> : null}
    </div>
  );
}
