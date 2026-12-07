"use client";

import { useState } from "react";
import Link from "next/link";
import { Pencil, Plus, Rocket, Trash2, BarChart3 } from "lucide-react";
import { SubmitForm } from "@/components/submit-form";
import { Button, LinkButton } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, Textarea } from "@/components/ui/form";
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
    const [t, mocks, s, live] = await Promise.all([
      sb().from("exam_templates").select("*").order("exam"),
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
    return { templates: t.data ?? [], mocks, settings, attempted, health };
  }, []);
  if (!data) return <PageSkeleton />;
  return (
    <>
      <PageHeader title="Mocks & publishing" description="Build official mocks from your question bank, publish them, and keep exam patterns up to date." />

      <Card className="mb-6">
        <CardContent className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <p className="flex items-center gap-2 font-semibold"><Rocket className="h-4 w-4 text-inf-300" /> Publish questions to students</p>
            <p className="mt-1 text-sm text-muted">
              Students load question text from a fast static copy of the site. New or edited questions reach students after a rebuild (about 2–3 minutes).
              Publishing a <em>mock</em> is instant once its questions are on the site.
            </p>
            {data.settings.last_rebuild_request ? <p className="mt-2 text-xs text-subtle">Last rebuild requested {new Date(data.settings.last_rebuild_request).toLocaleString("en-IN")}</p> : null}
            {data.settings.deploy_hook_url ? (
              <SubmitForm submitLabel="Rebuild site now" pendingLabel="Requesting…" buttonClassName="mt-3" onSubmit={async () => {
                const r = await requestRebuild();
                if (!/requested/i.test(r)) throw new Error(r);
                await reload();
                return r;
              }} />
            ) : (
              <div className="mt-3 rounded-lg bg-warning-soft p-3 text-sm text-warning">
                <p className="font-medium">One-time setup needed</p>
                <ol className="mt-1 list-decimal space-y-0.5 pl-5">
                  <li>Vercel → <strong>kvest</strong> → Settings → Git → <strong>Deploy Hooks</strong>.</li>
                  <li>Name it <code>kvest</code>, branch <code>main</code>, click <strong>Create Hook</strong>, copy the URL.</li>
                  <li>Paste it on the right and click <strong>Save deploy hook</strong>.</li>
                </ol>
              </div>
            )}
          </div>
          <SubmitForm
            submitLabel="Save deploy hook"
            variant="secondary"
            size="sm"
            buttonClassName="mt-3"
            onSubmit={async (fd) => {
              const url = String(fd.get("hook") ?? "").trim();
              if (url.startsWith("•")) return "Already saved. Paste a new URL to replace it.";
              const urls = url.split(/[\s,]+/).filter(Boolean);
              if (urls.some((u) => !/^https:\/\//.test(u))) throw new Error("Paste full https:// deploy hook URLs, separated by commas");
              const { error } = await sb().from("app_settings").upsert({ key: "deploy_hook_url", value: url });
              if (error) throw new Error(error.message);
              await reload();
              return url ? "Saved. Use “Rebuild site now” whenever you add questions." : "Removed.";
            }}
          >
            <Field label="Deploy hook URLs" htmlFor="hook" hint="One per host (Vercel, Cloudflare Pages), separated by commas. Stored privately; only admins can read it.">
              <Input id="hook" name="hook" type="text" placeholder="https://api.vercel.com/v1/integrations/deploy/…, https://api.cloudflare.com/client/v4/pages/webhooks/deploy_hooks/…" defaultValue={data.settings.deploy_hook_url ? "••••••• (saved)" : ""} onFocus={(e) => { if (e.currentTarget.value.startsWith("•")) e.currentTarget.value = ""; }} />
            </Field>
          </SubmitForm>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Official mock tests</h2>
            <LinkButton href="/admin/mocks/build/" size="sm"><Plus className="h-4 w-4" />New mock</LinkButton>
          </div>
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
            {data.mocks.map((m) => (
              <MockRow key={m.id} m={m} attempted={data.attempted.has(m.id)} health={data.health.get(m.id) ?? { draft: 0, notLive: 0 }} hasHook={!!data.settings.deploy_hook_url} onChange={reload} />
            ))}
            {!data.mocks.length ? <li className="p-4 text-sm text-muted">No official mocks yet. Click <strong>New mock</strong> to build one from PYQs.</li> : null}
          </ul>
        </div>

        <div className="space-y-4">
          <h2 className="text-sm font-semibold">Exam templates</h2>
          {data.templates.map((t) => (
            <Card key={t.id}><CardContent>
              <div className="mb-3 flex items-center gap-2"><p className="font-medium">{t.name}</p><Badge>{examLabel(t.exam)}</Badge></div>
              <SubmitForm
                submitLabel="Save template" variant="secondary" size="sm" buttonClassName="mt-3"
                onSubmit={async (fd) => {
                  const duration = Number(fd.get("duration"));
                  if (!Number.isInteger(duration) || duration < 1 || duration > 600) throw new Error("Duration must be 1–600 minutes");
                  let sections, marking;
                  try {
                    sections = JSON.parse(String(fd.get("sections")));
                    marking = JSON.parse(String(fd.get("marking")));
                  } catch {
                    throw new Error("Sections and marking must be valid JSON");
                  }
                  const { error } = await sb().from("exam_templates").update({ duration_minutes: duration, sections, marking, instructions: String(fd.get("instructions") ?? "").slice(0, 2000) || null }).eq("id", t.id);
                  if (error) throw new Error(error.message);
                  return "Template saved. New mocks use it; existing mocks keep their marking.";
                }}
              >
                <div className="space-y-3">
                  <Field label="Duration (minutes)" htmlFor={`d-${t.id}`}><Input id={`d-${t.id}`} name="duration" type="number" defaultValue={t.duration_minutes} /></Field>
                  <Field label="Sections (JSON)" htmlFor={`s-${t.id}`}><Textarea id={`s-${t.id}`} name="sections" rows={4} className="font-mono text-xs" defaultValue={JSON.stringify(t.sections, null, 1)} /></Field>
                  <Field label="Marking (JSON)" htmlFor={`m-${t.id}`}><Textarea id={`m-${t.id}`} name="marking" rows={4} className="font-mono text-xs" defaultValue={JSON.stringify(t.marking, null, 1)} /></Field>
                  <Field label="Instructions" htmlFor={`i-${t.id}`}><Textarea id={`i-${t.id}`} name="instructions" rows={3} defaultValue={t.instructions ?? ""} /></Field>
                </div>
              </SubmitForm>
            </CardContent></Card>
          ))}
        </div>
      </div>
    </>
  );
}
