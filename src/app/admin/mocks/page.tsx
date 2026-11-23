"use client";

import { useState } from "react";
import { Rocket } from "lucide-react";
import { SyllabusSelect } from "@/components/practice/syllabus-select";
import { SubmitForm } from "@/components/submit-form";
import { Card, CardContent } from "@/components/ui/card";
import { Field, Input, Select, Textarea } from "@/components/ui/form";
import { Badge, PageHeader } from "@/components/ui/misc";
import { PageSkeleton } from "@/components/ui/state";
import { rpc } from "@/lib/api";
import { adminSyllabus, requestRebuild } from "@/lib/admin";
import { examLabel } from "@/lib/exams";
import { sb } from "@/lib/supabase";
import { useAsync } from "@/lib/use-async";

function PublishToggle({ id, published }: { id: string; published: boolean }) {
  const [on, setOn] = useState(published);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true); setErr(null);
          const { data, error } = await sb().from("mock_tests").update({ is_published: !on }).eq("id", id).select("id");
          setBusy(false);
          if (error) setErr(error.message);
          else if (!data?.length) setErr("Not saved: your account is not an admin (check ADMIN_EMAILS, then log out and in).");
          else setOn(!on);
        }}
        className={`rounded-lg px-2.5 py-1 text-xs ${on ? "bg-success-soft text-success" : "bg-surface-2 text-muted"}`}
      >
        {busy ? "Saving…" : on ? "Published" : "Unpublished"}
      </button>
      {err ? <span className="max-w-56 text-right text-xs text-danger">{err}</span> : null}
    </span>
  );
}

export default function AdminMocksPage() {
  const { data, reload } = useAsync(async () => {
    const [t, m, s, syllabus] = await Promise.all([
      sb().from("exam_templates").select("*").order("exam"),
      sb().from("mock_tests").select("id, title, exam, kind, duration_minutes, is_published, question_count").is("owner_id", null).neq("kind", "daily").order("created_at", { ascending: false }).limit(50),
      sb().from("app_settings").select("key, value").in("key", ["deploy_hook_url", "last_rebuild_request"]),
      adminSyllabus(),
    ]);
    const settings = Object.fromEntries((s.data ?? []).map((r) => [r.key, r.value]));
    return { templates: t.data ?? [], mocks: m.data ?? [], settings, syllabus };
  }, []);
  if (!data) return <PageSkeleton />;
  return (
    <>
      <PageHeader title="Mocks & publishing" description="Templates define section patterns, duration and marking. Official patterns change — edit them here rather than in code." />

      <Card className="mb-6">
        <CardContent className="grid gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div>
            <p className="flex items-center gap-2 font-semibold"><Rocket className="h-4 w-4 text-primary dark:text-accent" /> Publish to students</p>
            <p className="mt-1 text-sm text-muted">Students read questions from a static copy regenerated on every build. After adding or publishing questions, rebuild the site.</p>
            {data.settings.last_rebuild_request ? <p className="mt-2 text-xs text-subtle">Last requested {new Date(data.settings.last_rebuild_request).toLocaleString("en-IN")}</p> : null}
            <SubmitForm submitLabel="Publish to students" pendingLabel="Requesting…" buttonClassName="mt-3" onSubmit={async () => requestRebuild()} />
          </div>
          <SubmitForm
            submitLabel="Save deploy hook"
            variant="secondary"
            size="sm"
            buttonClassName="mt-3"
            onSubmit={async (fd) => {
              const url = String(fd.get("hook") ?? "").trim();
              if (url && !/^https:\/\//.test(url)) throw new Error("Paste the full https:// deploy hook URL");
              const { error } = await sb().from("app_settings").upsert({ key: "deploy_hook_url", value: url });
              if (error) throw new Error(error.message);
              return "Saved.";
            }}
          >
            <Field label="Deploy hook URL" htmlFor="hook" hint="Vercel → Project → Settings → Git → Deploy Hooks (or Cloudflare Pages → Settings → Builds → Deploy hooks). Stored privately in the database.">
              <Input id="hook" name="hook" type="url" placeholder="https://api.vercel.com/v1/integrations/deploy/…" defaultValue={data.settings.deploy_hook_url ? "••••••• (saved)" : ""} onFocus={(e) => { if (e.currentTarget.value.startsWith("•")) e.currentTarget.value = ""; }} />
            </Field>
          </SubmitForm>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="space-y-4">
          <h2 className="text-sm font-semibold">Official mock tests</h2>
          <ul className="divide-y divide-line rounded-2xl border border-line bg-surface">
            {data.mocks.map((m) => (
              <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{m.title}</p>
                  <p className="text-xs text-muted">{examLabel(m.exam)} · {m.kind} · {m.question_count} Q · {m.duration_minutes} min</p>
                </div>
                <PublishToggle id={m.id} published={m.is_published} />
              </li>
            ))}
            {!data.mocks.length ? <li className="p-4 text-sm text-muted">No official mocks yet.</li> : null}
          </ul>
          <Card><CardContent>
            <p className="mb-3 font-semibold">Create an official mock</p>
            <SubmitForm
              submitLabel="Create (unpublished)"
              pendingLabel="Building…"
              buttonClassName="mt-4"
              onSubmit={async (fd) => {
                const v = (k: string) => (fd.get(k) ? String(fd.get(k)) : null);
                const title = v("title");
                if (!title || title.length < 3) throw new Error("Give the mock a title");
                await rpc("admin_create_official_mock", {
                  p_title: title, p_template: v("templateId"), p_kind: v("kind"), p_subject: v("subjectId"), p_chapter: v("chapterId"),
                  p_count: Number(v("count") ?? 30), p_duration: v("duration") ? Number(v("duration")) : null, p_description: v("description"),
                });
                await reload();
                return `Created “${title}” (unpublished).`;
              }}
            >
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label="Title" htmlFor="title"><Input id="title" name="title" required /></Field>
                <Field label="Template" htmlFor="templateId"><Select id="templateId" name="templateId">{data.templates.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</Select></Field>
                <Field label="Type" htmlFor="kind"><Select id="kind" name="kind"><option value="full">Full length (template pattern)</option><option value="subject">Subject-wise</option><option value="chapter">Chapter-wise</option><option value="custom">Custom</option></Select></Field>
                <Field label="Questions (non-full)" htmlFor="count"><Input id="count" name="count" type="number" min={1} max={300} defaultValue={30} /></Field>
                <SyllabusSelect syllabus={data.syllabus} showTopic={false} allLabel="Any" />
                <Field label="Duration override (min)" htmlFor="duration"><Input id="duration" name="duration" type="number" min={5} max={600} placeholder="Template default" /></Field>
                <div className="sm:col-span-2"><Field label="Description" htmlFor="description"><Input id="description" name="description" maxLength={500} /></Field></div>
              </div>
            </SubmitForm>
          </CardContent></Card>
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
