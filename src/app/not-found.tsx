import { LinkButton } from "@/components/ui/button";
import { Logo } from "@/components/logo";

export default function NotFound() {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-5 text-center">
      <Logo />
      <p className="font-mono text-sm text-subtle">404</p>
      <h1 className="text-2xl font-semibold tracking-tight">This path leads nowhere.</h1>
      <LinkButton href="/dashboard">Back to dashboard</LinkButton>
    </main>
  );
}
