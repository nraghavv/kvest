-- Kvest — syllabus hierarchy and exam templates.
-- Everything here is editable later from the admin content manager.

-- helper: upsert subject/chapter/topic by slugs
create or replace function public.kvest_upsert_topic(
  p_family text, p_subject_slug text, p_subject_name text, p_subject_sort int,
  p_chapter_slug text, p_chapter_name text, p_chapter_sort int,
  p_topics text[]
) returns void language plpgsql as $fn$
declare
  s_id uuid; c_id uuid; i int;
begin
  insert into public.subjects (family, slug, name, sort_order)
  values (p_family, p_subject_slug, p_subject_name, p_subject_sort)
  on conflict (family, slug) do update set name = excluded.name
  returning id into s_id;

  insert into public.chapters (subject_id, slug, name, sort_order)
  values (s_id, p_chapter_slug, p_chapter_name, p_chapter_sort)
  on conflict (subject_id, slug) do update set name = excluded.name
  returning id into c_id;

  if p_topics is not null then
    for i in 1 .. array_length(p_topics, 1) loop
      insert into public.topics (chapter_id, slug, name, sort_order)
      values (c_id, lower(regexp_replace(p_topics[i], '[^a-zA-Z0-9]+', '-', 'g')), p_topics[i], i)
      on conflict (chapter_id, slug) do nothing;
    end loop;
  end if;
end; $fn$;

-- JEE — Physics
select public.kvest_upsert_topic('jee','physics','Physics',1,'mechanics','Mechanics',1, array['Kinematics','Laws of Motion','Work, Energy and Power','Rotational Motion','Gravitation']);
select public.kvest_upsert_topic('jee','physics','Physics',1,'thermodynamics','Thermodynamics',2, array['First Law of Thermodynamics','Kinetic Theory of Gases','Heat Transfer']);
select public.kvest_upsert_topic('jee','physics','Physics',1,'waves-oscillations','Waves and Oscillations',3, array['Simple Harmonic Motion','Wave Motion','Sound Waves']);
select public.kvest_upsert_topic('jee','physics','Physics',1,'electrostatics','Electrostatics',4, array['Coulomb Law and Electric Field','Electric Potential','Capacitors']);
select public.kvest_upsert_topic('jee','physics','Physics',1,'current-electricity','Current Electricity',5, array['Ohm Law and Resistance','Kirchhoff Laws','Electrical Instruments']);
select public.kvest_upsert_topic('jee','physics','Physics',1,'magnetism','Magnetism',6, array['Magnetic Force','Biot-Savart and Ampere Law','Magnetic Materials']);
select public.kvest_upsert_topic('jee','physics','Physics',1,'emi','Electromagnetic Induction',7, array['Faraday Law','Self and Mutual Induction','Alternating Current']);
select public.kvest_upsert_topic('jee','physics','Physics',1,'optics','Optics',8, array['Ray Optics','Lenses and Mirrors','Wave Optics']);
select public.kvest_upsert_topic('jee','physics','Physics',1,'modern-physics','Modern Physics',9, array['Photoelectric Effect','Atomic Structure','Nuclear Physics']);

-- JEE — Chemistry
select public.kvest_upsert_topic('jee','chemistry','Chemistry',2,'physical','Physical Chemistry',1, array['Mole Concept','Chemical Kinetics','Ionic Equilibrium','Thermochemistry','Electrochemistry']);
select public.kvest_upsert_topic('jee','chemistry','Chemistry',2,'organic','Organic Chemistry',2, array['General Organic Chemistry','Hydrocarbons','Isomerism','Carbonyl Compounds']);
select public.kvest_upsert_topic('jee','chemistry','Chemistry',2,'inorganic','Inorganic Chemistry',3, array['Periodic Table','Chemical Bonding','Coordination Compounds','p-Block Elements']);

-- JEE — Mathematics
select public.kvest_upsert_topic('jee','mathematics','Mathematics',3,'algebra','Algebra',1, array['Quadratic Equations','Complex Numbers','Sequences and Series','Permutations and Combinations']);
select public.kvest_upsert_topic('jee','mathematics','Mathematics',3,'calculus','Calculus',2, array['Limits','Differentiation','Integration','Application of Derivatives']);
select public.kvest_upsert_topic('jee','mathematics','Mathematics',3,'coordinate-geometry','Coordinate Geometry',3, array['Straight Lines','Circles','Conic Sections']);
select public.kvest_upsert_topic('jee','mathematics','Mathematics',3,'trigonometry','Trigonometry',4, array['Trigonometric Ratios','Trigonometric Equations']);
select public.kvest_upsert_topic('jee','mathematics','Mathematics',3,'vectors-3d','Vectors and 3D Geometry',5, array['Vector Algebra','Three Dimensional Geometry']);
select public.kvest_upsert_topic('jee','mathematics','Mathematics',3,'probability-statistics','Probability and Statistics',6, array['Probability','Statistics']);

-- NEET — Physics
select public.kvest_upsert_topic('neet','physics','Physics',1,'mechanics','Mechanics',1, array['Kinematics','Laws of Motion','Work, Energy and Power','Rotational Motion','Gravitation']);
select public.kvest_upsert_topic('neet','physics','Physics',1,'thermodynamics','Thermodynamics',2, array['First Law of Thermodynamics','Kinetic Theory of Gases']);
select public.kvest_upsert_topic('neet','physics','Physics',1,'waves-oscillations','Waves and Oscillations',3, array['Simple Harmonic Motion','Wave Motion']);
select public.kvest_upsert_topic('neet','physics','Physics',1,'electrostatics','Electrostatics',4, array['Coulomb Law and Electric Field','Electric Potential','Capacitors']);
select public.kvest_upsert_topic('neet','physics','Physics',1,'current-electricity','Current Electricity',5, array['Ohm Law and Resistance','Kirchhoff Laws']);
select public.kvest_upsert_topic('neet','physics','Physics',1,'magnetism','Magnetism',6, array['Magnetic Force','Magnetic Materials']);
select public.kvest_upsert_topic('neet','physics','Physics',1,'emi','Electromagnetic Induction',7, array['Faraday Law','Alternating Current']);
select public.kvest_upsert_topic('neet','physics','Physics',1,'optics','Optics',8, array['Ray Optics','Wave Optics']);
select public.kvest_upsert_topic('neet','physics','Physics',1,'modern-physics','Modern Physics',9, array['Dual Nature of Matter','Atoms and Nuclei','Semiconductors']);

-- NEET — Chemistry
select public.kvest_upsert_topic('neet','chemistry','Chemistry',2,'physical','Physical Chemistry',1, array['Mole Concept','Chemical Kinetics','Equilibrium','Solutions']);
select public.kvest_upsert_topic('neet','chemistry','Chemistry',2,'organic','Organic Chemistry',2, array['General Organic Chemistry','Hydrocarbons','Biomolecules']);
select public.kvest_upsert_topic('neet','chemistry','Chemistry',2,'inorganic','Inorganic Chemistry',3, array['Periodic Table','Chemical Bonding','p-Block Elements']);

-- NEET — Biology
select public.kvest_upsert_topic('neet','biology','Biology',3,'botany','Botany',1, array['Photosynthesis','Plant Physiology','Plant Kingdom']);
select public.kvest_upsert_topic('neet','biology','Biology',3,'zoology','Zoology',2, array['Animal Kingdom','Structural Organisation in Animals']);
select public.kvest_upsert_topic('neet','biology','Biology',3,'genetics','Genetics',3, array['Principles of Inheritance','Molecular Basis of Inheritance']);
select public.kvest_upsert_topic('neet','biology','Biology',3,'human-physiology','Human Physiology',4, array['Excretion','Neural and Chemical Coordination','Circulation']);
select public.kvest_upsert_topic('neet','biology','Biology',3,'ecology','Ecology',5, array['Ecosystem','Biodiversity']);
select public.kvest_upsert_topic('neet','biology','Biology',3,'biotechnology','Biotechnology',6, array['Principles and Processes','Applications']);
select public.kvest_upsert_topic('neet','biology','Biology',3,'reproduction','Reproduction',7, array['Sexual Reproduction in Flowering Plants','Human Reproduction']);
select public.kvest_upsert_topic('neet','biology','Biology',3,'cell-biology','Cell Biology',8, array['Cell Structure','Cell Cycle and Division']);

-- ---------------------------------------------------------------------------
-- Exam templates (configurable — official patterns change, edit these rows)
-- ---------------------------------------------------------------------------
insert into public.exam_templates (exam, slug, name, duration_minutes, sections, marking, instructions) values
('jee_main', 'jee-main-full', 'JEE Main — Full Length', 180,
 '[{"subject":"physics","single":20,"multiple":0,"numerical":5},{"subject":"chemistry","single":20,"multiple":0,"numerical":5},{"subject":"mathematics","single":20,"multiple":0,"numerical":5}]',
 '{"single":{"correct":4,"wrong":-1},"multiple":{"correct":4,"wrong":-2,"partial":1},"numerical":{"correct":4,"wrong":-1}}',
 'Three sections (Physics, Chemistry, Mathematics). Each section has single-correct MCQs and numerical-answer questions. +4 for a correct answer, -1 for an incorrect answer, 0 if unattempted. Check the latest NTA information bulletin; this template can be edited by an admin.'),
('jee_advanced', 'jee-advanced-paper', 'JEE Advanced — Paper Style', 180,
 '[{"subject":"physics","single":4,"multiple":4,"numerical":6},{"subject":"chemistry","single":4,"multiple":4,"numerical":6},{"subject":"mathematics","single":4,"multiple":4,"numerical":6}]',
 '{"single":{"correct":3,"wrong":-1},"multiple":{"correct":4,"wrong":-2,"partial":1},"numerical":{"correct":4,"wrong":0}}',
 'Paper-style practice with single-correct, multiple-correct (partial marking) and numerical questions. JEE Advanced patterns change every year; treat this as practice, not the official scheme.'),
('neet', 'neet-full', 'NEET UG — Full Length', 180,
 '[{"subject":"physics","single":45,"multiple":0,"numerical":0},{"subject":"chemistry","single":45,"multiple":0,"numerical":0},{"subject":"biology","single":90,"multiple":0,"numerical":0}]',
 '{"single":{"correct":4,"wrong":-1},"multiple":{"correct":4,"wrong":-1,"partial":0},"numerical":{"correct":4,"wrong":0}}',
 'Physics, Chemistry and Biology single-correct MCQs. +4 for a correct answer, -1 for an incorrect answer. Check the latest NTA information bulletin; this template can be edited by an admin.')
on conflict (slug) do nothing;
