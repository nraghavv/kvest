"use client";

import { useState } from "react";
import Link from "next/link";
import { Pencil, Plus, Rocket, Trash2, BarChart3 } from "lucide-react";
import { SubmitForm } from "@/components/submit-form";
import { Button, LinkButton } from "@/components/ui/button";
import { Input } from "@/components/ui/form";
import { Badge, PageHeader } from "@/components/ui/misc";
import { PageSkeleton } from "@/components/ui/state";
import { requestRebuild } from "@/lib/admin";
import { all, attemptedMocks, deleteMock, liveIds, loadOfficialMocks, setMockPublished, type OfficialMock } from "@/lib/mock-builder-data";
import { examLabel } from "@/lib/exams";
import { sb } from "@/lib/supabase";
import { useAsync } from "@/lib/use-async";

function MockRow({ m, attempted, health, hasHook, onChange }: {
  m: OfficialMock; attempted: boolean; health: { draft: number; notLive: number }; hasHook: boolean; onChange: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true); setErr(null);
    try { await fn(); onChange(); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
  };
  const blocked = health.draft > 0 || health.notLive > 0;
  return (
    <li className="px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="min-w-0 flex-1">
          <Link href={`/admin/mocks/build/?id=${m.id}`} className="block truncate text-sm font-medium hover:underline">{m.title}</Link>
          <p className="text-xs text-muted">{examLabel(m.exam)} · {m.kind} · {m.question_count} Q · {m.duration_minutes} min{attempted ? " · attempted" : ""}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {m.is_published ? <Badge tone="success">Live for students</Badge> : <Badge>Draft</Badge>}
            {health.draft ? <Badge tone="warning">{health.draft} unpublished question(s)</Badge> : null}
            {health.notLive ? <Badge tone="warning">{health.notLive} waiting for site rebuild</Badge> : null}
          </div>
        </div>
        <div className="flex items-center gap-1">
          {m.is_published ? (
            <Button size="sm" variant="secondary" disabled={busy} onClick={() => run(() => setMockPublished(m.id, false))}>Unpublish</Button>
          ) : (
            <Button size="sm" disabled={busy || blocked} title={blocked ? "Fix the warnings first" : undefined} onClick={() => run(() => setMockPublished(m.id, true))}>Publish</Button>
          )}
          <LinkButton href={`/admin/mock-results/?id=${m.id}`} size="sm" variant="ghost" aria-label="Results"><BarChart3 className="h-4 w-4" /> Results</LinkButton>
          <LinkButton href={`/admin/mocks/build/?id=${m.id}`} size="sm" variant="ghost" aria-label="Edit"><Pencil className="h-4 w-4" /></LinkButton>
          {!attempted ? (
            <Button size="sm" variant="ghost" aria-label="Delete" disabled={busy} onClick={() => { if (confirm(`Delete “${m.title}”?`)) run(() => deleteMock(m.id)); }}><Trash2 className="h-4 w-4" /></Button>
          ) : null}
        </div>
      </div>
      {health.notLive && !m.is_published ? (
        <p className="mt-1 text-xs text-muted">{hasHook ? "Click “Rebuild site now” above, wait ~3 minutes, then reload this page and publish." : "Set up the deploy hook above, rebuild the site, then publish."}</p>
      ) : null}
      {health.draft ? <p className="mt-1 text-xs text-muted">Publish those questions in Questions (or remove them from the mock) first.</p> : null}
      {err ? <p className="mt-1 text-xs text-danger">{err}</p> : null}
    </li>
  );
}

export default function AdminMocksPage() {
  const { data, reload } = useAsync(async () => {
    const [mocks, s, live] = await Promise.all([
      loadOfficialMocks(),
      sb().from("app_settings").select("key, value").in("key", ["deploy_hook_url", "last_rebuild_request"]),
      liveIds(),
    ]);
    const ids = mocks.map((m) => m.id);
    const [attempted, rows, statuses] = await Promise.all([
      attemptedMocks(ids),
      ids.length ? all<{ mock_test_id: string; question_id: string }>((a, b) => sb().from("mock_test_questions").select("mock_test_id, question_id").in("mock_test_id", ids).order("mock_test_id").range(a, b)) : Promise.resolve([]),
      all<{ id: string; status: string }>((a, b) => sb().from("questions").select("id, status").order("id").range(a, b)),
    ]);
    const status = new Map(statuses.map((q) => [q.id, q.status]));
    const health = new Map<string, { draft: number; notLive: number }>();
    for (const r of rows) {
      const h = health.get(r.mock_test_id) ?? { draft: 0, notLive: 0 };
      if (status.get(r.question_id) !== "published") h.draft++;
      else if (!live.has(r.question_id)) h.notLive++;
      health.set(r.mock_test_id, h);
    }
    const settings = Object.fromEntries((s.data ?? []).map((r) => [r.key, r.value]));
    return { mocks, settings, attempted, health };
  }, []);
  if (!data) return <PageSkeleton />;
  const hook = !!data.settings.deploy_hook_url;
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Admin"
        title="Mocks"
        description="Your official mocks. Students see the ones marked live."
        actions={<LinkButton href="/admin/mocks/build/"><Plus className="h-4 w-4" />New mock</LinkButton>}
      />

      {/* Update site: needed only after adding or editing questions */}
      {hook ? (
      <div className="card-hi flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
        <Rocket className="h-5 w-5 shrink-0 text-inf-300" />
        <div className="min-w-0 flex-1 text-sm">
          <p className="font-semibold text-white">Added or edited questions?</p>
          <p className="text-muted">
            Press Update site so students see them (takes 2–3 minutes).
            {data.settings.last_rebuild_request ? ` Last update ${new Date(data.settings.last_rebuild_request).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}.` : ""}
          </p>
        </div>
        {hook ? (
          <SubmitForm submitLabel="Update site" pendingLabel="Updating…" size="sm" onSubmit={async () => {
            const r = await requestRebuild();
            if (!/requested/i.test(r)) throw new Error(r);
            await reload();
            return "Updating. New questions will be live in 2–3 minutes.";
          }} />
        ) : null}
      </div>
      ) : null}
      {!hook ? (
        <details className="rounded-2xl bg-ink-850 px-4 py-3 text-sm">
          <summary className="cursor-pointer font-semibold text-amber-300">Turn on the Update site button (one-time, 1 minute)</summary>
          <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
            <li>Vercel → kvest → Settings → Git → Deploy Hooks. Name it <code>kvest</code>, branch <code>main</code>, click Create Hook and copy the URL.</li>
            <li>Paste it here and save.</li>
          </ol>
          <SubmitForm submitLabel="Save" variant="secondary" size="sm" buttonClassName="mt-2" onSubmit={async (fd) => {
            const url = String(fd.get("hook") ?? "").trim();
            const urls = url.split(/[\s,]+/).filter(Boolean);
            if (!urls.length || urls.some((u) => !/^https:\/\//.test(u))) throw new Error("Paste the full https:// hook URL");
            const { error } = await sb().from("app_settings").upsert({ key: "deploy_hook_url", value: url });
            if (error) throw new Error(error.message);
            await reload();
            return "Saved.";
          }}>
            <div className="mt-3"><Input name="hook" aria-label="Deploy hook URL" placeholder="https://api.vercel.com/v1/integrations/deploy/…" /></div>
          </SubmitForm>
        </details>
      ) : null}

      <ul className="card divide-y divide-ink-700/60 overflow-hidden">
        {data.mocks.map((m) => (
          <MockRow key={m.id} m={m} attempted={data.attempted.has(m.id)} health={data.health.get(m.id) ?? { draft: 0, notLive: 0 }} hasHook={hook} onChange={reload} />
        ))}
        {!data.mocks.length ? <li className="p-6 text-sm text-muted">No mocks yet. Click <strong>New mock</strong> to build one.</li> : null}
      </ul>
    </div>
  );
}
