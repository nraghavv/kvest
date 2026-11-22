"use client";

import { useState } from "react";
import { Field, Select } from "@/components/ui/form";

export interface SyllabusOption {
  id: string;
  name: string;
  chapters: { id: string; name: string; topics: { id: string; name: string }[] }[];
}

/** Dependent subject → chapter → topic selects that submit subjectId/chapterId/topicId. */
export function SyllabusSelect({
  syllabus,
  defaults,
  showTopic = true,
  allLabel = "All",
}: {
  syllabus: SyllabusOption[];
  defaults?: { subjectId?: string; chapterId?: string; topicId?: string };
  showTopic?: boolean;
  allLabel?: string;
}) {
  const [subjectId, setSubjectId] = useState(defaults?.subjectId ?? "");
  const [chapterId, setChapterId] = useState(defaults?.chapterId ?? "");
  const [topicId, setTopicId] = useState(defaults?.topicId ?? "");
  const subject = syllabus.find((s) => s.id === subjectId);
  const chapter = subject?.chapters.find((c) => c.id === chapterId);
  return (
    <>
      <Field label="Subject" htmlFor="subjectId">
        <Select id="subjectId" name="subjectId" value={subjectId} onChange={(e) => { setSubjectId(e.target.value); setChapterId(""); setTopicId(""); }}>
          <option value="">{allLabel} subjects</option>
          {syllabus.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
      </Field>
      <Field label="Chapter" htmlFor="chapterId">
        <Select id="chapterId" name="chapterId" value={chapterId} disabled={!subject} onChange={(e) => { setChapterId(e.target.value); setTopicId(""); }}>
          <option value="">{allLabel} chapters</option>
          {subject?.chapters.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </Select>
      </Field>
      {showTopic ? (
        <Field label="Topic" htmlFor="topicId">
          <Select id="topicId" name="topicId" value={topicId} disabled={!chapter} onChange={(e) => setTopicId(e.target.value)}>
            <option value="">{allLabel} topics</option>
            {chapter?.topics.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </Select>
        </Field>
      ) : null}
    </>
  );
}
