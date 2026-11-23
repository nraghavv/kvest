"use client";

import { Suspense, useEffect } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { FullPageSpinner } from "@/lib/auth-context";
import { safeNext } from "@/lib/auth-actions";
import { isConfigured, sb } from "@/lib/supabase";

// Email links (confirmation, password reset) land here. The Supabase client exchanges
// the code in the URL for a session automatically; we then move on.
function Callback() {
  const router = useRouter();
  const params = useSearchParams();
  useEffect(() => {
    if (!isConfigured) return;
    const next = safeNext(params.get("next"));
    const client = sb();
    let done = false;
    const go = (ok: boolean) => {
      if (done) return;
      done = true;
      router.replace(ok ? next : "/login?error=link");
    };
    const { data: sub } = client.auth.onAuthStateChange((event, session) => {
      if (event === "PASSWORD_RECOVERY") router.replace("/reset-password");
      else if (session) go(true);
    });
    client.auth.getSession().then(({ data }) => data.session && go(true));
    const t = setTimeout(() => client.auth.getSession().then(({ data }) => go(Boolean(data.session))), 6000);
    return () => {
      clearTimeout(t);
      sub.subscription.unsubscribe();
    };
  }, [params, router]);
  return <FullPageSpinner />;
}

export default function CallbackPage() {
  return (
    <Suspense fallback={<FullPageSpinner />}>
      <Callback />
    </Suspense>
  );
}
