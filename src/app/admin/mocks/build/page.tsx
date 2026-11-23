"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { MockBuilder } from "@/components/admin/mock-builder";
import { PageHeader } from "@/components/ui/misc";
import { ErrorBox, PageSkeleton } from "@/components/ui/state";
import { adminSyllabus } from "@/lib/admin";
import { attemptedMocks, loadBank, loadMock, loadTemplates } from "@/lib/mock-builder-data";
import { useAsync } from "@/lib/use-async";

function Builder() {
  // Read once: after the first save the builder rewrites the URL to ?id=…, which must not remount it.
  const params = useSearchParams();
  const [id] = useState(() => params.get("id"));
  const { data, error, reload } = useAsync(async () => {
    const [bank, syllabus, templates, existing] = await Promise.all([
      loadBank(id), adminSyllabus(), loadTemplates(), id ? loadMock(id) : Promise.resolve(null),
    ]);
    const attempted = id ? (await attemptedMocks([id])).has(id) : false;
    return { bank, syllabus, templates, initial: existing ? { ...existing, attempted } : undefined };
  }, [id]);
  if (error) return <ErrorBox message={error} retry={reload} />;
  if (!data) return <PageSkeleton />;
  return (
    <>
      <Link href="/admin/mocks/" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-fg"><ArrowLeft className="h-4 w-4" />All mocks</Link>
      <PageHeader
        title={data.initial ? `Edit “${data.initial.mock.title}”` : "New mock test"}
        description="Generate a mix automatically by hotness, or hand-pick questions (PYQs included). Every question can be previewed, swapped or removed before you save."
      />
      <MockBuilder key={id ?? "new"} {...data} />
    </>
  );
}

export default function BuildMockPage() {
  return <Suspense fallback={<PageSkeleton />}><Builder /></Suspense>;
}
