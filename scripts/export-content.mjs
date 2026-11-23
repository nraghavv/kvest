#!/usr/bin/env node
// Kvest content export.
// Writes the published question bank, syllabus and exam templates to public/content/*.json
// so students load content from the CDN instead of the database. Answer keys and
// solutions are NOT exported — they stay in Postgres behind functions.

import fs from "node:fs";
import path from "node:path";
import pg from "pg";

const out = path.join(process.cwd(), "public", "content");
const url =
  process.env.SUPABASE_DB_URL ||
  process.env.POSTGRES_URL_NON_POOLING ||
  process.env.DATABASE_URL ||
  process.env.POSTGRES_URL;

function write(file, data) {
  const p = path.join(out, file);
  fs.mkdirSync(path.dirname(p), { recursive: true });
  fs.writeFileSync(p, JSON.stringify(data));
}

function connectionConfig(raw) {
  const u = new URL(raw);
  const local = ["localhost", "127.0.0.1"].includes(u.hostname) || u.searchParams.get("sslmode") === "disable";
  for (const k of ["sslmode", "supa", "pgbouncer"]) u.searchParams.delete(k);
  return { connectionString: u.toString(), ssl: local ? false : { rejectUnauthorized: false }, connectionTimeoutMillis: 20000 };
}

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

if (!url) {
  console.warn("[kvest:content] No database URL — writing an empty content bundle.");
  write("syllabus.json", { subjects: [], templates: [], generatedAt: new Date().toISOString() });
  write("index-jee.json", []);
  write("index-neet.json", []);
  process.exit(0);
}

const client = new pg.Client(connectionConfig(url));
await client.connect();
try {
  const { rows: subjects } = await client.query(`
    select s.id, s.family, s.slug, s.name, s.sort_order,
      coalesce((select json_agg(json_build_object('id', c.id, 'slug', c.slug, 'name', c.name,
        'topics', coalesce((select json_agg(json_build_object('id', t.id, 'name', t.name) order by t.sort_order, t.name) from topics t where t.chapter_id = c.id), '[]'))
        order by c.sort_order, c.name) from chapters c where c.subject_id = s.id), '[]') chapters
    from subjects s order by s.family, s.sort_order, s.name`);
  const { rows: templates } = await client.query(
    `select id, exam, slug, name, duration_minutes, sections, marking, instructions from exam_templates where is_active order by exam, created_at`
  );
  write("syllabus.json", { subjects, templates, generatedAt: new Date().toISOString() });

  const { rows: questions } = await client.query(`
    select q.id, q.seq, q.code, q.subject_id, q.chapter_id, q.topic_id, q.exams, q.difficulty, q.qtype, q.statement, q.image_url,
      q.marks::float marks, q.negative_marks::float negative_marks, q.source, q.year, q.tags, q.is_sample, s.family,
      coalesce((select json_agg(json_build_object('l', o.label, 'b', o.body) order by o.sort_order) from question_options o where o.question_id = q.id), '[]') options
    from questions q join subjects s on s.id = q.subject_id
    where q.status = 'published'
    order by q.seq`);

  const index = { jee: [], neet: [] };
  const byChapter = new Map();
  for (const q of questions) {
    const snippet = q.statement.replace(/\$\$?[^$]*\$\$?/g, " … ").replace(/\s+/g, " ").trim().slice(0, 140);
    index[q.family].push([q.id, q.code, q.subject_id, q.chapter_id, q.topic_id, q.difficulty[0], q.qtype[0], q.exams.map((e) => e[0] + (e.includes("adv") ? "a" : e === "neet" ? "" : "m")), q.is_sample ? 1 : 0, snippet, (q.tags || []).join(" "), q.year]);
    const list = byChapter.get(q.chapter_id) ?? {};
    list[q.id] = {
      code: q.code, s: q.subject_id, ch: q.chapter_id, t: q.topic_id, d: q.difficulty, y: q.qtype, x: q.statement,
      img: q.image_url, mk: q.marks, ng: q.negative_marks, src: q.source, yr: q.year, sm: q.is_sample, o: q.options,
    };
    byChapter.set(q.chapter_id, list);
  }
  write("index-jee.json", index.jee);
  write("index-neet.json", index.neet);
  for (const [chapter, list] of byChapter) write(`q/${chapter}.json`, list);
  console.log(`[kvest:content] exported ${questions.length} published questions in ${byChapter.size} chapter files`);
} finally {
  await client.end();
}
