"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";

/** Run an async action that returns a URL to navigate to; tracks pending + error state. */
export function useStart() {
  const router = useRouter();
  const [pending, setPending] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function start(key: string, fn: () => Promise<string>) {
    setPending(key);
    setError(null);
    try {
      router.push(await fn());
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setPending(null);
    }
  }
  return { pending, error, start, setError };
}
