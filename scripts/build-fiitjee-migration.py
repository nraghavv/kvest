"""Generate supabase/migrations/0008_fiitjee_aits_2024_25.sql from the FIITJEE AITS CSV.

- Every question gets a fixed UUID (so the migration is idempotent) plus a chapter,
  topic and difficulty classified by hand (the CSV has none).
- Questions that need a figure are stored as drafts until images are added.
- Builds 7 published JEE Main mocks: 1 full (25/25/25), 3 short balanced (8/8/8)
  and 3 longer uneven mocks, shuffled within each subject, sections P -> C -> M.

Usage: python3 scripts/build-fiitjee-migration.py path/to/JEE_Main_Questions_Answers.csv
"""
import csv
import random
import sys
import uuid

NS = uuid.UUID("6f1c3e2a-4b7d-4f0e-9a1c-2d5e8b7f9a10")

# ---- abbreviation -> (chapter slug, topic name or None) ----
T = {
    # Physics
    "K": ("mechanics", "Kinematics"), "L": ("mechanics", "Laws of Motion"), "W": ("mechanics", "Work, Energy and Power"),
    "R": ("mechanics", "Rotational Motion"), "G": ("mechanics", "Gravitation"), "FL": ("mechanics", None), "MEAS": ("mechanics", None),
    "TH": ("thermodynamics", "First Law of Thermodynamics"), "KT": ("thermodynamics", "Kinetic Theory of Gases"),
    "HT": ("thermodynamics", "Heat Transfer"), "THX": ("thermodynamics", None),
    "SHM": ("waves-oscillations", "Simple Harmonic Motion"), "WM": ("waves-oscillations", "Wave Motion"),
    "CE": ("electrostatics", "Coulomb Law and Electric Field"), "EP": ("electrostatics", "Electric Potential"), "CAP": ("electrostatics", "Capacitors"),
    "OHM": ("current-electricity", "Ohm Law and Resistance"), "KIR": ("current-electricity", "Kirchhoff Laws"), "INS": ("current-electricity", "Electrical Instruments"),
    "MF": ("magnetism", "Magnetic Force"), "BS": ("magnetism", "Biot-Savart and Ampere Law"), "MM": ("magnetism", "Magnetic Materials"),
    "FAR": ("emi", "Faraday Law"), "AC": ("emi", "Alternating Current"), "EMW": ("emi", None),
    "RO": ("optics", "Ray Optics"), "LM": ("optics", "Lenses and Mirrors"), "WO": ("optics", "Wave Optics"),
    "PE": ("modern-physics", "Photoelectric Effect"), "AT": ("modern-physics", "Atomic Structure"), "NU": ("modern-physics", "Nuclear Physics"), "SEMI": ("modern-physics", None),
    # Chemistry
    "MOLE": ("physical", "Mole Concept"), "KIN": ("physical", "Chemical Kinetics"), "IONEQ": ("physical", "Ionic Equilibrium"),
    "TC": ("physical", "Thermochemistry"), "EC": ("physical", "Electrochemistry"), "PHYS": ("physical", None),
    "GOC": ("organic", "General Organic Chemistry"), "HC": ("organic", "Hydrocarbons"), "ISO": ("organic", "Isomerism"),
    "CARB": ("organic", "Carbonyl Compounds"), "ORG": ("organic", None),
    "PT": ("inorganic", "Periodic Table"), "CB": ("inorganic", "Chemical Bonding"), "CC": ("inorganic", "Coordination Compounds"),
    "PB": ("inorganic", "p-Block Elements"), "INORG": ("inorganic", None),
    # Mathematics
    "QE": ("algebra", "Quadratic Equations"), "CN": ("algebra", "Complex Numbers"), "SS": ("algebra", "Sequences and Series"),
    "PC": ("algebra", "Permutations and Combinations"), "ALG": ("algebra", None),
    "LIM": ("calculus", "Limits"), "DIF": ("calculus", "Differentiation"), "INT": ("calculus", "Integration"),
    "AOD": ("calculus", "Application of Derivatives"), "CAL": ("calculus", None),
    "SL": ("coordinate-geometry", "Straight Lines"), "CIR": ("coordinate-geometry", "Circles"), "CON": ("coordinate-geometry", "Conic Sections"),
    "TR": ("trigonometry", "Trigonometric Ratios"), "TE": ("trigonometry", "Trigonometric Equations"), "TRIG": ("trigonometry", None),
    "VA": ("vectors-3d", "Vector Algebra"), "TD": ("vectors-3d", "Three Dimensional Geometry"),
    "PR": ("probability-statistics", "Probability"), "ST": ("probability-statistics", "Statistics"),
}
DIFF = {"e": "easy", "m": "medium", "h": "hard"}

# Per test, 75 entries in question-number order: "ABBR:difficulty".
CLASS = {
    "I": """R:m LM:h FL:m L:m G:h SHM:h INS:m MM:e BS:m W:e L:m AT:e CE:h RO:h L:h W:m L:m CAP:h EP:m SHM:h
R:h G:m FL:h HT:m RO:m
ORG:m INORG:m CC:m PB:m INORG:e CC:e PT:e CARB:m IONEQ:m TC:e KIN:e ORG:e PHYS:m CB:e PHYS:m GOC:h CB:m EC:h KIN:m CB:m
PHYS:e KIN:e PHYS:e PHYS:e CB:m
ALG:m CIR:m CN:h SL:h CAL:m PC:m TRIG:m PC:m PR:h SS:e SS:m QE:h SL:m TR:m TD:m AOD:h AOD:m INT:m CON:m ST:e
CAL:h LIM:h VA:e CAL:m INT:m""",
    "II": """K:m W:m G:e MF:e EP:h SHM:h CE:m KIR:m FL:e CAP:m EMW:m LM:h FAR:h R:m TH:e SEMI:m WO:m AT:e MEAS:e L:m
K:h BS:m EP:e AC:m WM:e
KIN:m EC:m HC:m PB:m PHYS:e PHYS:m TC:m MOLE:m CB:m HC:m MOLE:m CARB:h PHYS:m PHYS:h IONEQ:m ORG:e HC:m ORG:e ISO:m ISO:h
INORG:e PT:m ORG:m ISO:e CARB:h
ALG:m ALG:h PC:m CN:m TR:m SS:h LIM:m AOD:h CAL:m CAL:h INT:m SL:m CON:h CON:h CON:m VA:m VA:h TD:e SS:h ST:m
CIR:m PR:h TD:m INT:h CON:e""",
    "OPEN": """FL:h CAP:m PE:e WO:e KIR:m CE:m WO:e L:m MF:h CAP:m SHM:e CAP:m LM:e SHM:m R:m HT:m THX:m NU:m LM:h MM:e
SHM:h L:h R:h R:m AC:h
INORG:m PB:m CC:m GOC:h ISO:m TC:h PHYS:m CARB:m PHYS:m KIN:h ORG:h ORG:e GOC:h MOLE:e PHYS:e ORG:h EC:m ORG:h PT:m CB:e
CC:e PB:m CB:m INORG:m IONEQ:h
QE:m TD:m ALG:m CON:h CON:h CAL:m SS:m ALG:e TRIG:h ALG:h LIM:h DIF:h PR:h INT:h VA:m CAL:e CN:m SS:h SL:e CIR:m
PC:h TE:h INT:h INT:m ALG:m""",
}

# Printed with two identical options and the key on one of them: hold back.
FLAWED = {("II", "Chemistry", 39)}

SUBJ = {"Physics": "physics", "Chemistry": "chemistry", "Mathematics": "mathematics"}
SUBJ_ORDER = ["Physics", "Chemistry", "Mathematics"]


def test_key(name):
    if "Full Test II" in name:
        return "II"
    if "Full Test I" in name:
        return "I"
    if "Open Test" in name:
        return "OPEN"
    raise ValueError(name)


def q(s):
    s = s or ""
    assert "$fq$" not in s
    return "$fq$" + s + "$fq$"


def main(path):
    rows = list(csv.DictReader(open(path, encoding="utf-8-sig")))
    cls = {k: v.split() for k, v in CLASS.items()}
    for k, v in cls.items():
        assert len(v) == 75, (k, len(v))

    qs = []
    for r in rows:
        tk = test_key(r["Test"])
        n = int(r["Q No"])
        abbr, d = cls[tk][n - 1].split(":")
        chapter, topic = T[abbr]
        qtype = "numerical" if r["Type"].startswith("Numerical") else "single"
        figure = r["Has Figure/Diagram"].strip().lower() == "yes"
        flawed = (tk, r["Subject"], n) in FLAWED
        dd, mm, yyyy = r["Test Date"].split("-")
        qs.append({
            "id": str(uuid.uuid5(NS, f"{tk}|{n}")),
            "test": tk, "testname": r["Test"].replace(" (JEE Main)", ""), "n": n, "subject": r["Subject"],
            "chapter": chapter, "topic": topic, "difficulty": DIFF[d], "qtype": qtype,
            "statement": r["Question"].strip(),
            "options": [r["Option " + k].strip() for k in "ABCD"] if qtype == "single" else None,
            "answer": r["Correct Answer"].strip(),
            "year": int(yyyy),
            "status": "draft" if (figure or flawed) else "published",
            "tags": ["fiitjee-aits"] + (["needs-figure"] if figure else []) + (["needs-review"] if flawed else []),
        })

    out = ["-- FIITJEE AITS 2024-25 (JEE Main): Full Test I, Full Test II, Open Test.",
           "-- Generated by scripts/build-fiitjee-migration.py. Published with the rights holder's permission (per the site owner).",
           "-- Figure-dependent questions are drafts (tag needs-figure) until images are added in /admin.",
           ""]
    for x in qs:
        sid = f"(select id from public.subjects where family = 'jee' and slug = '{SUBJ[x['subject']]}')"
        cid = f"(select c.id from public.chapters c join public.subjects s on s.id = c.subject_id where s.family = 'jee' and s.slug = '{SUBJ[x['subject']]}' and c.slug = '{x['chapter']}')"
        tid = "null" if not x["topic"] else (
            f"(select t.id from public.topics t join public.chapters c on c.id = t.chapter_id join public.subjects s on s.id = c.subject_id "
            f"where s.family = 'jee' and s.slug = '{SUBJ[x['subject']]}' and c.slug = '{x['chapter']}' and t.name = {q(x['topic'])})")
        tags = "array[" + ",".join(q(t) for t in x["tags"]) + "]"
        out.append(
            "insert into public.questions (id, subject_id, chapter_id, topic_id, exams, difficulty, qtype, statement, marks, negative_marks, source, year, tags, status) values "
            f"('{x['id']}', {sid}, {cid}, {tid}, array['jee_main'], '{x['difficulty']}', '{x['qtype']}', {q(x['statement'])}, 4, 1, "
            f"{q(x['testname'] + ' · Q' + str(x['n']))}, {x['year']}, {tags}, '{x['status']}') on conflict (id) do nothing;")
        if x["options"]:
            vals = ", ".join(f"('{x['id']}', '{lab}', {q(body)}, {i + 1})" for i, (lab, body) in enumerate(zip("ABCD", x["options"])))
            out.append(f"insert into public.question_options (question_id, label, body, sort_order) values {vals} on conflict (question_id, label) do nothing;")
            out.append(f"insert into public.question_answers (question_id, correct_options) values ('{x['id']}', array['{x['answer']}']) on conflict (question_id) do nothing;")
        else:
            float(x["answer"])
            out.append(f"insert into public.question_answers (question_id, correct_options, numeric_value, numeric_tolerance) values ('{x['id']}', '{{}}', {x['answer']}, 0) on conflict (question_id) do nothing;")
        out.append(f"insert into public.question_solutions (question_id, body) values ('{x['id']}', '') on conflict (question_id) do nothing;")

    # ---------------- mocks ----------------
    pub = [x for x in qs if x["status"] == "published"]
    pool = {(s, t): [x for x in pub if x["subject"] == s and x["qtype"] == t] for s in SUBJ_ORDER for t in ("single", "numerical")}
    for k in pool:
        pool[k].sort(key=lambda x: (x["test"], x["n"]))

    def split(lst, sizes, seed):
        lst = lst[:]
        random.Random(seed).shuffle(lst)
        res, i = [], 0
        for s in sizes:
            res.append(lst[i:i + s])
            i += s
        return res

    def ordered(parts, seed):
        """parts: {subject: (singles, numericals)} -> list of (qid, section), shuffled within subject/type."""
        rnd = random.Random(seed)
        seq = []
        for s in SUBJ_ORDER:
            singles, nums = parts[s]
            singles, nums = singles[:], nums[:]
            rnd.shuffle(singles)
            rnd.shuffle(nums)
            seq += [(x["id"], s) for x in singles + nums]
        return seq

    counts = {k: len(v) for k, v in pool.items()}
    mocks = []

    # 1) One full real-pattern mock: 25 per subject.
    full_parts = {}
    for s in SUBJ_ORDER:
        n_num = min(5, counts[(s, "numerical")])
        n_sing = 25 - n_num if counts[(s, "single")] >= 25 - n_num else counts[(s, "single")]
        if n_sing + n_num < 25:  # Physics: take every numerical to reach 25
            n_num = min(counts[(s, "numerical")], 25 - n_sing)
        full_parts[s] = (split(pool[(s, "single")], [n_sing], f"full-{s}-s")[0], split(pool[(s, "numerical")], [n_num], f"full-{s}-n")[0])
    mocks.append(("Kvest Full Mock 1 · JEE Main pattern", "full", 180,
                  "Full-length mock: 25 Physics, 25 Chemistry, 25 Mathematics in the JEE Main pattern. Questions from FIITJEE AITS 2024-25, shuffled within each subject.",
                  ordered(full_parts, "full")))

    # 2) Three short balanced mocks: 8 per subject, disjoint.
    def three_way(s, per_mock, seed):
        sing, num = pool[(s, "single")], pool[(s, "numerical")]
        n_num_total = min(len(num), 3 * max(1, per_mock // 4))
        num_sizes = [n_num_total // 3 + (1 if i < n_num_total % 3 else 0) for i in range(3)]
        sing_sizes = [min(per_mock - num_sizes[i], len(sing) // 3 + (1 if i < len(sing) % 3 else 0)) for i in range(3)]
        return list(zip(split(sing, sing_sizes, seed + "-s"), split(num, num_sizes, seed + "-n")))

    short = {s: three_way(s, 8, f"short-{s}") for s in SUBJ_ORDER}
    for i in range(3):
        parts = {s: short[s][i] for s in SUBJ_ORDER}
        n = sum(len(a) + len(b) for a, b in parts.values())
        mocks.append((f"Kvest Short Mock {i + 1}", "custom", max(30, round(n * 2.4 / 5) * 5),
                      f"Quick {n}-question mock: Physics, Chemistry and Mathematics sections. FIITJEE AITS 2024-25 questions, shuffled within each subject.",
                      ordered(parts, f"short-{i}")))

    # 3) Three longer uneven mocks: every text-only question used once across the three.
    def all_three(s, seed):
        sing, num = pool[(s, "single")], pool[(s, "numerical")]
        ss = [len(sing) // 3 + (1 if i < len(sing) % 3 else 0) for i in range(3)]
        ns = [len(num) // 3 + (1 if i < len(num) % 3 else 0) for i in range(3)]
        return list(zip(split(sing, ss, seed + "-s"), split(num, ns, seed + "-n")))

    long_ = {s: all_three(s, f"long-{s}") for s in SUBJ_ORDER}
    for i in range(3):
        parts = {s: long_[s][i] for s in SUBJ_ORDER}
        n = sum(len(a) + len(b) for a, b in parts.values())
        per = ", ".join(f"{len(parts[s][0]) + len(parts[s][1])} {s}" for s in SUBJ_ORDER)
        mocks.append((f"Kvest Practice Mock {'ABC'[i]}", "custom", round(n * 2.4 / 5) * 5,
                      f"{n} questions ({per}). FIITJEE AITS 2024-25 questions, shuffled within each subject.",
                      ordered(parts, f"long-{i}")))

    # Newest first in the student list: give the full mock the latest timestamp.
    out.append("")
    tpl = "(select id from public.exam_templates where slug = 'jee-main-full')"
    total = len(mocks)
    for idx, (title, kind, dur, desc, seq) in enumerate(reversed(mocks)):
        mid = str(uuid.uuid5(NS, "mock|" + title))
        out.append(
            "insert into public.mock_tests (id, title, exam, kind, template_id, duration_minutes, marking, description, owner_id, is_published, created_at) "
            f"select '{mid}', {q(title)}, 'jee_main', '{kind}', t.id, {dur}, t.marking, {q(desc)}, null, true, now() + interval '{idx} seconds' "
            f"from public.exam_templates t where t.slug = 'jee-main-full' on conflict (id) do nothing;")
        vals = ", ".join(f"('{mid}', '{qid}', {p + 1}, '{sec}')" for p, (qid, sec) in enumerate(seq))
        out.append(f"insert into public.mock_test_questions (mock_test_id, question_id, position, section) values {vals} on conflict do nothing;")

    open("supabase/migrations/0008_fiitjee_aits_2024_25.sql", "w").write("\n".join(out) + "\n")

    # report
    print("questions:", len(qs), "published:", len(pub), "draft:", len(qs) - len(pub))
    print("pool:", {f"{s[:4]}-{t[:3]}": len(v) for (s, t), v in pool.items()})
    for title, kind, dur, desc, seq in mocks:
        by = {s: sum(1 for _, sec in seq if sec == s) for s in SUBJ_ORDER}
        print(f"{title:42s} {kind:6s} {dur:4d} min  {len(seq):3d} q  {by}")


if __name__ == "__main__":
    main(sys.argv[1])
