-- Kvest — SAMPLE questions for development and demo.
-- These are original, Kvest-written practice questions. They are NOT previous-year
-- questions (PYQs) and are labelled as samples (is_sample = true, source = 'Kvest sample').
-- Real PYQs must come from verified, appropriately authorised material.

create or replace function public.kvest_seed_q(
  p_family text, p_subject text, p_chapter text, p_topic text,
  p_exams text[], p_difficulty text, p_qtype text,
  p_statement text, p_options text[], p_correct text[],
  p_numeric numeric, p_tolerance numeric,
  p_solution text, p_tags text[]
) returns void language plpgsql as $fn$
declare
  s_id uuid; c_id uuid; t_id uuid; q_id uuid; i int;
  v_marks numeric := 4; v_neg numeric := 1;
begin
  if exists (select 1 from public.questions where is_sample and statement = p_statement) then
    return;
  end if;
  select id into s_id from public.subjects where family = p_family and slug = p_subject;
  select id into c_id from public.chapters where subject_id = s_id and slug = p_chapter;
  select id into t_id from public.topics where chapter_id = c_id and name = p_topic;
  if s_id is null or c_id is null then
    raise exception 'seed: unknown subject/chapter %/%/%', p_family, p_subject, p_chapter;
  end if;
  if p_qtype = 'multiple' then v_neg := 2; end if;

  insert into public.questions (subject_id, chapter_id, topic_id, exams, difficulty, qtype, statement,
    marks, negative_marks, source, tags, status, is_sample)
  values (s_id, c_id, t_id, p_exams, p_difficulty, p_qtype, p_statement,
    v_marks, v_neg, 'Kvest sample (not a PYQ)', coalesce(p_tags, '{}'), 'published', true)
  returning id into q_id;

  if p_options is not null then
    for i in 1 .. array_length(p_options, 1) loop
      insert into public.question_options (question_id, label, body, sort_order)
      values (q_id, chr(64 + i), p_options[i], i);
    end loop;
  end if;

  insert into public.question_answers (question_id, correct_options, numeric_value, numeric_tolerance)
  values (q_id, coalesce(p_correct, '{}'), p_numeric, coalesce(p_tolerance, 0));

  insert into public.question_solutions (question_id, body) values (q_id, p_solution);
end; $fn$;

-- =========================== JEE PHYSICS ===================================
select public.kvest_seed_q('jee','physics','mechanics','Kinematics', array['jee_main','jee_advanced'], 'easy','single',
 'A ball is thrown vertically upward with a speed of $20\ \text{m/s}$. Taking $g = 10\ \text{m/s}^2$, what is the maximum height it reaches?',
 array['$10\ \text{m}$','$20\ \text{m}$','$40\ \text{m}$','$80\ \text{m}$'], array['B'], null, null,
 'At the highest point $v = 0$. Using $v^2 = u^2 - 2gh$: $h = \dfrac{u^2}{2g} = \dfrac{400}{20} = 20\ \text{m}$.', array['projectile','1D motion']);

select public.kvest_seed_q('jee','physics','mechanics','Laws of Motion', array['jee_main','jee_advanced'], 'medium','single',
 'Two blocks of mass $2\ \text{kg}$ and $3\ \text{kg}$ are in contact on a frictionless floor. A horizontal force of $10\ \text{N}$ pushes the $2\ \text{kg}$ block. What is the contact force between the blocks?',
 array['$4\ \text{N}$','$6\ \text{N}$','$10\ \text{N}$','$2\ \text{N}$'], array['B'], null, null,
 'Common acceleration $a = \dfrac{10}{2+3} = 2\ \text{m/s}^2$. The contact force is the only horizontal force on the $3\ \text{kg}$ block: $N = 3 \times 2 = 6\ \text{N}$.', array['contact force']);

select public.kvest_seed_q('jee','physics','mechanics','Rotational Motion', array['jee_main','jee_advanced'], 'medium','single',
 'What is the moment of inertia of a uniform solid sphere of mass $M$ and radius $R$ about an axis tangent to its surface?',
 array['$\tfrac{2}{5}MR^2$','$\tfrac{7}{5}MR^2$','$\tfrac{7}{10}MR^2$','$\tfrac{5}{3}MR^2$'], array['B'], null, null,
 'By the parallel axis theorem: $I = I_{cm} + MR^2 = \tfrac{2}{5}MR^2 + MR^2 = \tfrac{7}{5}MR^2$.', array['moment of inertia','parallel axis']);

select public.kvest_seed_q('jee','physics','mechanics','Rotational Motion', array['jee_main','jee_advanced'], 'hard','numerical',
 'A solid cylinder starts from rest and rolls without slipping down an incline of vertical height $3\ \text{m}$. Find its speed (in m/s) at the bottom. Take $g = 10\ \text{m/s}^2$ and give your answer to two decimal places.',
 null, null, 6.32, 0.05,
 'Energy conservation: $Mgh = \tfrac{1}{2}Mv^2 + \tfrac{1}{2}I\omega^2$ with $I = \tfrac{1}{2}MR^2$ and $\omega = v/R$. So $gh = \tfrac{3}{4}v^2$ and $v = \sqrt{\tfrac{4gh}{3}} = \sqrt{40} \approx 6.32\ \text{m/s}$.', array['rolling','energy']);

select public.kvest_seed_q('jee','physics','thermodynamics','First Law of Thermodynamics', array['jee_main','jee_advanced'], 'easy','single',
 'For an ideal gas undergoing an isothermal process, the change in internal energy $\Delta U$ is:',
 array['Equal to the heat supplied','Equal to the work done by the gas','Zero','Negative of the work done on the gas'], array['C'], null, null,
 'The internal energy of an ideal gas depends only on temperature. In an isothermal process $\Delta T = 0$, so $\Delta U = 0$ (and therefore $Q = W$).', array['isothermal']);

select public.kvest_seed_q('jee','physics','thermodynamics','Kinetic Theory of Gases', array['jee_main','jee_advanced'], 'medium','numerical',
 'The temperature of an ideal gas is raised from $300\ \text{K}$ to $1200\ \text{K}$. By what factor does the rms speed of its molecules increase?',
 null, null, 2, 0,
 '$v_{rms} = \sqrt{\dfrac{3RT}{M}} \propto \sqrt{T}$. The factor is $\sqrt{1200/300} = \sqrt{4} = 2$.', array['rms speed']);

select public.kvest_seed_q('jee','physics','electrostatics','Coulomb Law and Electric Field', array['jee_main','jee_advanced'], 'easy','single',
 'Two point charges exert a force $F$ on each other. If the distance between them is doubled, the new force is:',
 array['$2F$','$F/2$','$F/4$','$4F$'], array['C'], null, null,
 'Coulomb force $F \propto \dfrac{1}{r^2}$. Doubling $r$ gives $F/4$.', array['inverse square']);

select public.kvest_seed_q('jee','physics','current-electricity','Ohm Law and Resistance', array['jee_main','jee_advanced'], 'medium','single',
 'Three resistors of $6\,\Omega$ each are connected so that two are in parallel and that combination is in series with the third. What is the equivalent resistance?',
 array['$18\,\Omega$','$9\,\Omega$','$4\,\Omega$','$2\,\Omega$'], array['B'], null, null,
 'Parallel pair: $\dfrac{6 \times 6}{6 + 6} = 3\,\Omega$. In series with $6\,\Omega$: $3 + 6 = 9\,\Omega$.', array['series parallel']);

select public.kvest_seed_q('jee','physics','modern-physics','Photoelectric Effect', array['jee_advanced'], 'medium','multiple',
 'Which of the following statements about the photoelectric effect are correct? (One or more options may be correct.)',
 array['The maximum kinetic energy of photoelectrons depends on the frequency of the incident light','The saturation photocurrent increases with the intensity of the incident light','The stopping potential increases with the intensity of the incident light','No photoelectrons are emitted below a threshold frequency, however intense the light'],
 array['A','B','D'], null, null,
 'Einstein''s equation $K_{max} = h\nu - \phi$ shows $K_{max}$ depends on frequency, not intensity, so (A) is correct and (C) is wrong. Intensity sets the number of photons, so it sets the saturation current (B). Below the threshold frequency $h\nu < \phi$ and no emission occurs (D).', array['photoelectric','einstein equation']);

select public.kvest_seed_q('jee','physics','optics','Lenses and Mirrors', array['jee_main','jee_advanced'], 'medium','numerical',
 'An object is placed $30\ \text{cm}$ in front of a convex lens of focal length $20\ \text{cm}$. At what distance (in cm) from the lens is the image formed?',
 null, null, 60, 0,
 'Lens formula $\dfrac{1}{v} - \dfrac{1}{u} = \dfrac{1}{f}$ with $u = -30$, $f = +20$: $\dfrac{1}{v} = \dfrac{1}{20} - \dfrac{1}{30} = \dfrac{1}{60}$, so $v = 60\ \text{cm}$ on the other side.', array['lens formula']);

select public.kvest_seed_q('jee','physics','magnetism','Magnetic Force', array['jee_main','jee_advanced'], 'easy','single',
 'A charged particle moves parallel to a uniform magnetic field. The magnetic force on it is:',
 array['Maximum','Zero','Equal to $qvB$','Perpendicular to the field and equal to $qvB/2$'], array['B'], null, null,
 '$\vec F = q\vec v \times \vec B$ and $|\vec F| = qvB\sin\theta$. For $\theta = 0$ the force is zero.', array['lorentz force']);

select public.kvest_seed_q('jee','physics','emi','Faraday Law', array['jee_main','jee_advanced'], 'medium','single',
 'The magnetic flux through a coil varies as $\Phi = 5t^2$ Wb. What is the magnitude of the induced emf at $t = 2\ \text{s}$?',
 array['$10\ \text{V}$','$20\ \text{V}$','$40\ \text{V}$','$5\ \text{V}$'], array['B'], null, null,
 '$|\varepsilon| = \dfrac{d\Phi}{dt} = 10t = 20\ \text{V}$ at $t = 2\ \text{s}$.', array['faraday']);

select public.kvest_seed_q('jee','physics','waves-oscillations','Simple Harmonic Motion', array['jee_main','jee_advanced'], 'easy','single',
 'A simple pendulum has length $1\ \text{m}$. Taking $g = \pi^2\ \text{m/s}^2$, its time period is:',
 array['$1\ \text{s}$','$2\ \text{s}$','$\pi\ \text{s}$','$4\ \text{s}$'], array['B'], null, null,
 '$T = 2\pi\sqrt{\dfrac{L}{g}} = 2\pi\sqrt{\dfrac{1}{\pi^2}} = 2\ \text{s}$.', array['pendulum']);

-- =========================== JEE CHEMISTRY =================================
select public.kvest_seed_q('jee','chemistry','physical','Mole Concept', array['jee_main','jee_advanced'], 'easy','single',
 'How many moles of $\mathrm{CO_2}$ are present in $22\ \text{g}$ of carbon dioxide? (Molar mass $= 44\ \text{g/mol}$)',
 array['$0.25$','$0.5$','$1$','$2$'], array['B'], null, null,
 '$n = \dfrac{22}{44} = 0.5\ \text{mol}$.', array['moles']);

select public.kvest_seed_q('jee','chemistry','physical','Chemical Kinetics', array['jee_main','jee_advanced'], 'medium','single',
 'The half-life of a first-order reaction is:',
 array['Directly proportional to the initial concentration','Inversely proportional to the initial concentration','Independent of the initial concentration','Proportional to the square of the initial concentration'], array['C'], null, null,
 'For a first-order reaction $t_{1/2} = \dfrac{0.693}{k}$, which contains no concentration term.', array['half-life']);

select public.kvest_seed_q('jee','chemistry','physical','Chemical Kinetics', array['jee_main','jee_advanced'], 'medium','numerical',
 'A first-order reaction has rate constant $k = 0.0693\ \text{min}^{-1}$. What is its half-life in minutes?',
 null, null, 10, 0,
 '$t_{1/2} = \dfrac{0.693}{k} = \dfrac{0.693}{0.0693} = 10\ \text{min}$.', array['half-life']);

select public.kvest_seed_q('jee','chemistry','physical','Ionic Equilibrium', array['jee_main','jee_advanced'], 'easy','numerical',
 'What is the pH of a $0.01\ \text{M}$ HCl solution at $25^\circ\text{C}$?',
 null, null, 2, 0,
 'HCl is a strong acid, so $[\mathrm{H^+}] = 10^{-2}\ \text{M}$ and $\mathrm{pH} = -\log(10^{-2}) = 2$.', array['pH']);

select public.kvest_seed_q('jee','chemistry','organic','General Organic Chemistry', array['jee_main','jee_advanced'], 'medium','single',
 'Which carbocation is the most stable?',
 array['$\mathrm{CH_3^+}$','$\mathrm{CH_3CH_2^+}$','$\mathrm{(CH_3)_2CH^+}$','$\mathrm{(CH_3)_3C^+}$'], array['D'], null, null,
 'Stability increases with the number of alkyl groups (hyperconjugation and +I effect): tertiary > secondary > primary > methyl.', array['carbocation','hyperconjugation']);

select public.kvest_seed_q('jee','chemistry','organic','Hydrocarbons', array['jee_main','jee_advanced'], 'medium','single',
 'The major product when HBr adds to propene (no peroxide) is:',
 array['1-bromopropane','2-bromopropane','1,2-dibromopropane','propan-2-ol'], array['B'], null, null,
 'Markovnikov addition: $\mathrm{H^+}$ adds to the terminal carbon to give the more stable secondary carbocation, which is then attacked by $\mathrm{Br^-}$, giving 2-bromopropane.', array['markovnikov']);

select public.kvest_seed_q('jee','chemistry','organic','Isomerism', array['jee_advanced'], 'hard','multiple',
 'Which of the following compounds show geometrical (cis-trans) isomerism? (One or more options may be correct.)',
 array['But-2-ene','But-1-ene','1,2-Dichloroethene','2-Methylpropene'], array['A','C'], null, null,
 'Geometrical isomerism needs two different groups on each doubly bonded carbon. But-2-ene and 1,2-dichloroethene satisfy this. But-1-ene has two H atoms on C-1 and 2-methylpropene has two methyl groups on C-2, so they do not.', array['cis-trans']);

select public.kvest_seed_q('jee','chemistry','inorganic','Periodic Table', array['jee_main','jee_advanced'], 'easy','single',
 'Which element has the highest electronegativity on the Pauling scale?',
 array['Oxygen','Chlorine','Fluorine','Nitrogen'], array['C'], null, null,
 'Fluorine is the most electronegative element (about 4.0 on the Pauling scale).', array['electronegativity']);

select public.kvest_seed_q('jee','chemistry','inorganic','Chemical Bonding', array['jee_main','jee_advanced'], 'medium','single',
 'What is the hybridisation of sulfur in $\mathrm{SF_6}$?',
 array['$sp^3$','$sp^3d$','$sp^3d^2$','$dsp^2$'], array['C'], null, null,
 'Sulfur forms six bonding pairs and has no lone pairs: steric number 6, octahedral geometry, $sp^3d^2$ hybridisation.', array['hybridisation','VSEPR']);

select public.kvest_seed_q('jee','chemistry','inorganic','Coordination Compounds', array['jee_main','jee_advanced'], 'hard','numerical',
 'How many unpaired electrons are present in the complex ion $[\mathrm{Fe(CN)_6}]^{3-}$?',
 null, null, 1, 0,
 'Fe is in the +3 state ($3d^5$). $\mathrm{CN^-}$ is a strong-field ligand, so the complex is low spin: $t_{2g}^5 e_g^0$, leaving 1 unpaired electron.', array['crystal field']);

-- =========================== JEE MATHEMATICS ===============================
select public.kvest_seed_q('jee','mathematics','algebra','Quadratic Equations', array['jee_main','jee_advanced'], 'easy','single',
 'The sum of the roots of $2x^2 - 6x + 3 = 0$ is:',
 array['$3$','$-3$','$\tfrac{3}{2}$','$6$'], array['A'], null, null,
 'Sum of roots $= -\dfrac{b}{a} = -\dfrac{-6}{2} = 3$.', array['roots']);

select public.kvest_seed_q('jee','mathematics','algebra','Complex Numbers', array['jee_main','jee_advanced'], 'medium','single',
 'What is the value of $i^{2026}$, where $i = \sqrt{-1}$?',
 array['$1$','$-1$','$i$','$-i$'], array['B'], null, null,
 'Powers of $i$ repeat with period 4. $2026 = 4 \times 506 + 2$, so $i^{2026} = i^2 = -1$.', array['powers of i']);

select public.kvest_seed_q('jee','mathematics','algebra','Sequences and Series', array['jee_main','jee_advanced'], 'medium','numerical',
 'Find the sum of the infinite geometric series $1 + \tfrac{1}{3} + \tfrac{1}{9} + \tfrac{1}{27} + \cdots$',
 null, null, 1.5, 0.01,
 'For $|r| < 1$, $S_\infty = \dfrac{a}{1 - r} = \dfrac{1}{1 - 1/3} = \dfrac{3}{2} = 1.5$.', array['GP']);

select public.kvest_seed_q('jee','mathematics','calculus','Limits', array['jee_main','jee_advanced'], 'easy','single',
 'Evaluate $\displaystyle\lim_{x \to 0} \frac{\sin 3x}{x}$.',
 array['$0$','$1$','$3$','$\tfrac{1}{3}$'], array['C'], null, null,
 '$\dfrac{\sin 3x}{x} = 3 \cdot \dfrac{\sin 3x}{3x} \to 3 \cdot 1 = 3$.', array['standard limits']);

select public.kvest_seed_q('jee','mathematics','calculus','Differentiation', array['jee_main','jee_advanced'], 'medium','single',
 'If $y = x e^x$, then $\dfrac{dy}{dx}$ equals:',
 array['$e^x$','$x e^x$','$e^x(1 + x)$','$e^x(x - 1)$'], array['C'], null, null,
 'Product rule: $\dfrac{d}{dx}(x e^x) = e^x + x e^x = e^x(1 + x)$.', array['product rule']);

select public.kvest_seed_q('jee','mathematics','calculus','Integration', array['jee_main','jee_advanced'], 'medium','numerical',
 'Evaluate $\displaystyle\int_0^2 (2x + 1)\,dx$.',
 null, null, 6, 0,
 '$\int_0^2 (2x + 1)\,dx = \left[x^2 + x\right]_0^2 = 4 + 2 = 6$.', array['definite integral']);

select public.kvest_seed_q('jee','mathematics','calculus','Application of Derivatives', array['jee_advanced'], 'hard','multiple',
 'For $f(x) = x^3 - 3x$, which of the following are true? (One or more options may be correct.)',
 array['$f$ has a local maximum at $x = -1$','$f$ has a local minimum at $x = 1$','$f$ is increasing on $(-1, 1)$','$f(x) = 0$ has three distinct real roots'],
 array['A','B','D'], null, null,
 '$f''(x) = 3x^2 - 3 = 0$ at $x = \pm 1$ and $f''''(x) = 6x$. At $x = -1$, $f'''' < 0$ (maximum); at $x = 1$, $f'''' > 0$ (minimum). On $(-1, 1)$, $f''(x) < 0$, so $f$ is decreasing. $x^3 - 3x = x(x^2 - 3) = 0$ gives $x = 0, \pm\sqrt{3}$.', array['maxima minima']);

select public.kvest_seed_q('jee','mathematics','coordinate-geometry','Straight Lines', array['jee_main','jee_advanced'], 'easy','single',
 'What is the slope of the line $3x + 4y = 12$?',
 array['$\tfrac{3}{4}$','$-\tfrac{3}{4}$','$\tfrac{4}{3}$','$-\tfrac{4}{3}$'], array['B'], null, null,
 'Rewrite as $y = -\tfrac{3}{4}x + 3$. The slope is $-\tfrac{3}{4}$.', array['slope']);

select public.kvest_seed_q('jee','mathematics','coordinate-geometry','Circles', array['jee_main','jee_advanced'], 'medium','single',
 'The radius of the circle $x^2 + y^2 - 4x + 6y - 12 = 0$ is:',
 array['$3$','$4$','$5$','$\sqrt{12}$'], array['C'], null, null,
 'Centre $(2, -3)$. $r = \sqrt{g^2 + f^2 - c} = \sqrt{4 + 9 + 12} = 5$.', array['circle equation']);

select public.kvest_seed_q('jee','mathematics','trigonometry','Trigonometric Ratios', array['jee_main','jee_advanced'], 'medium','single',
 'The maximum value of $3\sin x + 4\cos x$ is:',
 array['$3$','$4$','$5$','$7$'], array['C'], null, null,
 '$a\sin x + b\cos x$ has maximum $\sqrt{a^2 + b^2} = \sqrt{9 + 16} = 5$.', array['range']);

select public.kvest_seed_q('jee','mathematics','vectors-3d','Vector Algebra', array['jee_main','jee_advanced'], 'medium','numerical',
 'Find the dot product of $\vec a = \hat i + 2\hat j + 3\hat k$ and $\vec b = 4\hat i - 5\hat j + 6\hat k$.',
 null, null, 12, 0,
 '$\vec a \cdot \vec b = (1)(4) + (2)(-5) + (3)(6) = 4 - 10 + 18 = 12$.', array['dot product']);

select public.kvest_seed_q('jee','mathematics','probability-statistics','Probability', array['jee_main','jee_advanced'], 'medium','single',
 'Two fair dice are rolled. What is the probability that the sum is 7?',
 array['$\tfrac{1}{12}$','$\tfrac{1}{6}$','$\tfrac{5}{36}$','$\tfrac{7}{36}$'], array['B'], null, null,
 'Favourable outcomes: (1,6), (2,5), (3,4), (4,3), (5,2), (6,1) — 6 of 36. Probability $= \tfrac{6}{36} = \tfrac{1}{6}$.', array['dice']);

-- =========================== NEET PHYSICS ==================================
select public.kvest_seed_q('neet','physics','mechanics','Kinematics', array['neet'], 'easy','single',
 'A car accelerates uniformly from rest to $20\ \text{m/s}$ in $5\ \text{s}$. Its acceleration is:',
 array['$2\ \text{m/s}^2$','$4\ \text{m/s}^2$','$5\ \text{m/s}^2$','$100\ \text{m/s}^2$'], array['B'], null, null,
 '$a = \dfrac{v - u}{t} = \dfrac{20 - 0}{5} = 4\ \text{m/s}^2$.', array['acceleration']);

select public.kvest_seed_q('neet','physics','mechanics','Work, Energy and Power', array['neet'], 'easy','single',
 'What is the kinetic energy of a $2\ \text{kg}$ body moving at $3\ \text{m/s}$?',
 array['$6\ \text{J}$','$9\ \text{J}$','$18\ \text{J}$','$3\ \text{J}$'], array['B'], null, null,
 '$K = \tfrac{1}{2}mv^2 = \tfrac{1}{2}(2)(9) = 9\ \text{J}$.', array['kinetic energy']);

select public.kvest_seed_q('neet','physics','electrostatics','Coulomb Law and Electric Field', array['neet'], 'easy','single',
 'The SI unit of electric field is:',
 array['$\text{N/C}$','$\text{C/N}$','$\text{N·m}$','$\text{J/C}^2$'], array['A'], null, null,
 'Electric field is force per unit charge: $E = F/q$, so its unit is N/C (equivalently V/m).', array['units']);

select public.kvest_seed_q('neet','physics','optics','Ray Optics', array['neet'], 'medium','single',
 'The power of a convex lens of focal length $50\ \text{cm}$ is:',
 array['$+0.5\ \text{D}$','$+2\ \text{D}$','$-2\ \text{D}$','$+50\ \text{D}$'], array['B'], null, null,
 '$P = \dfrac{1}{f\,(\text{in m})} = \dfrac{1}{0.5} = +2\ \text{D}$ (positive for a converging lens).', array['lens power']);

select public.kvest_seed_q('neet','physics','modern-physics','Dual Nature of Matter', array['neet'], 'medium','single',
 'The de Broglie wavelength of a particle is:',
 array['Directly proportional to its momentum','Inversely proportional to its momentum','Independent of its momentum','Proportional to the square of its momentum'], array['B'], null, null,
 '$\lambda = \dfrac{h}{p}$, so the wavelength is inversely proportional to momentum.', array['de broglie']);

-- =========================== NEET CHEMISTRY ================================
select public.kvest_seed_q('neet','chemistry','physical','Mole Concept', array['neet'], 'easy','single',
 'The molar mass of $\mathrm{H_2SO_4}$ is (H = 1, S = 32, O = 16):',
 array['$49\ \text{g/mol}$','$96\ \text{g/mol}$','$98\ \text{g/mol}$','$100\ \text{g/mol}$'], array['C'], null, null,
 '$2(1) + 32 + 4(16) = 98\ \text{g/mol}$.', array['molar mass']);

select public.kvest_seed_q('neet','chemistry','organic','General Organic Chemistry', array['neet'], 'easy','single',
 'Which functional group is characteristic of an aldehyde?',
 array['$-\mathrm{OH}$','$-\mathrm{CHO}$','$-\mathrm{COOH}$','$>\mathrm{C=O}$ between two carbon atoms'], array['B'], null, null,
 'Aldehydes contain the formyl group $-\mathrm{CHO}$. A carbonyl between two carbons is a ketone.', array['functional groups']);

select public.kvest_seed_q('neet','chemistry','inorganic','p-Block Elements', array['neet'], 'medium','single',
 'Which noble gas has the highest boiling point?',
 array['Helium','Neon','Argon','Xenon'], array['D'], null, null,
 'Boiling points rise down the group as atomic size and London dispersion forces increase, so xenon is highest among these.', array['noble gases']);

select public.kvest_seed_q('neet','chemistry','organic','Hydrocarbons', array['neet'], 'medium','single',
 'Benzene mainly undergoes which type of reaction?',
 array['Electrophilic addition','Electrophilic substitution','Nucleophilic substitution','Free radical addition'], array['B'], null, null,
 'Substitution keeps the stable aromatic sextet intact, so benzene typically undergoes electrophilic substitution (nitration, halogenation, etc.).', array['aromaticity']);

select public.kvest_seed_q('neet','chemistry','physical','Equilibrium', array['neet'], 'medium','single',
 'For the equilibrium $\mathrm{N_2(g) + 3H_2(g) \rightleftharpoons 2NH_3(g)}$, increasing the pressure will:',
 array['Shift the equilibrium to the left','Shift the equilibrium to the right','Have no effect','Stop the reaction'], array['B'], null, null,
 'By Le Chatelier''s principle, higher pressure favours the side with fewer gas moles: 2 moles on the right versus 4 on the left.', array['le chatelier']);

-- =========================== NEET BIOLOGY ==================================
select public.kvest_seed_q('neet','biology','cell-biology','Cell Structure', array['neet'], 'easy','single',
 'Which organelle is the main site of aerobic respiration (ATP synthesis) in a eukaryotic cell?',
 array['Golgi apparatus','Mitochondrion','Lysosome','Ribosome'], array['B'], null, null,
 'The Krebs cycle and oxidative phosphorylation take place in mitochondria, which produce most of the cell''s ATP.', array['organelles']);

select public.kvest_seed_q('neet','biology','cell-biology','Cell Structure', array['neet'], 'medium','single',
 'Ribosomes in prokaryotic cells are of which type?',
 array['80S','70S','60S','90S'], array['B'], null, null,
 'Prokaryotes have 70S ribosomes (50S + 30S subunits); eukaryotic cytoplasmic ribosomes are 80S.', array['ribosomes']);

select public.kvest_seed_q('neet','biology','genetics','Principles of Inheritance', array['neet'], 'easy','single',
 'In a Mendelian monohybrid cross, the phenotypic ratio in the F2 generation is:',
 array['1 : 2 : 1','3 : 1','9 : 3 : 3 : 1','1 : 1'], array['B'], null, null,
 'Selfing $Tt \times Tt$ gives $TT : Tt : tt = 1 : 2 : 1$, which appears as 3 dominant : 1 recessive.', array['monohybrid']);

select public.kvest_seed_q('neet','biology','genetics','Principles of Inheritance', array['neet'], 'medium','single',
 'The F2 phenotypic ratio of a Mendelian dihybrid cross with independent assortment is:',
 array['3 : 1','1 : 2 : 1','9 : 3 : 3 : 1','1 : 1 : 1 : 1'], array['C'], null, null,
 'Two independently assorting 3 : 1 ratios combine to $(3:1)^2 = 9 : 3 : 3 : 1$.', array['dihybrid']);

select public.kvest_seed_q('neet','biology','human-physiology','Excretion', array['neet'], 'easy','single',
 'The structural and functional unit of the kidney is the:',
 array['Neuron','Nephron','Alveolus','Villus'], array['B'], null, null,
 'Each kidney has about a million nephrons, which filter blood and form urine.', array['kidney']);

select public.kvest_seed_q('neet','biology','human-physiology','Neural and Chemical Coordination', array['neet'], 'medium','single',
 'Insulin is secreted by which cells?',
 array['Alpha cells of the islets of Langerhans','Beta cells of the islets of Langerhans','Delta cells of the islets of Langerhans','Acinar cells of the pancreas'], array['B'], null, null,
 'Beta cells secrete insulin; alpha cells secrete glucagon; acinar cells secrete digestive enzymes.', array['hormones']);

select public.kvest_seed_q('neet','biology','ecology','Ecosystem', array['neet'], 'easy','single',
 'According to the ten percent law, roughly what fraction of energy is passed from one trophic level to the next?',
 array['1%','10%','50%','90%'], array['B'], null, null,
 'Lindeman''s ten percent law: on average only about 10% of energy at one trophic level is transferred to the next.', array['energy flow']);

select public.kvest_seed_q('neet','biology','biotechnology','Principles and Processes', array['neet'], 'medium','single',
 'Which enzymes are known as "molecular scissors" in recombinant DNA technology?',
 array['DNA ligases','Restriction endonucleases','DNA polymerases','Reverse transcriptases'], array['B'], null, null,
 'Restriction endonucleases cut DNA at specific recognition sequences. Ligases join fragments ("molecular glue").', array['rDNA']);

select public.kvest_seed_q('neet','biology','botany','Photosynthesis', array['neet'], 'medium','single',
 'Where do the light reactions of photosynthesis take place?',
 array['Stroma','Thylakoid membranes','Cytoplasm','Outer chloroplast membrane'], array['B'], null, null,
 'Photosystems and the electron transport chain are embedded in the thylakoid membranes; the Calvin cycle runs in the stroma.', array['light reaction']);

select public.kvest_seed_q('neet','biology','botany','Photosynthesis', array['neet'], 'hard','single',
 'In $\mathrm{C_4}$ plants, the first stable product of carbon dioxide fixation is:',
 array['3-Phosphoglyceric acid','Oxaloacetic acid','Ribulose bisphosphate','Malic acid'], array['B'], null, null,
 'PEP carboxylase fixes $\mathrm{CO_2}$ onto phosphoenolpyruvate in mesophyll cells, forming the 4-carbon oxaloacetic acid.', array['C4 pathway']);

select public.kvest_seed_q('neet','biology','reproduction','Sexual Reproduction in Flowering Plants', array['neet'], 'medium','single',
 'Double fertilisation is a characteristic feature of:',
 array['Gymnosperms','Angiosperms','Bryophytes','Pteridophytes'], array['B'], null, null,
 'In angiosperms one male gamete fuses with the egg (syngamy) and the other with the polar nuclei (triple fusion) to form the endosperm.', array['double fertilisation']);

select public.kvest_seed_q('neet','biology','zoology','Animal Kingdom', array['neet'], 'medium','single',
 'An open circulatory system is found in:',
 array['Earthworm','Cockroach','Frog','Humans'], array['B'], null, null,
 'Arthropods such as the cockroach have an open circulatory system where haemolymph flows through open spaces (haemocoel). Annelids and vertebrates have closed systems.', array['circulation']);

-- ---------------------------------------------------------------------------
-- Sample mock tests built from the sample questions
-- ---------------------------------------------------------------------------
do $seed$
declare
  m_id uuid; t record;
begin
  for t in select * from (values
    ('Sample JEE Main Mini Mock', 'jee_main', 'jee-main-full', 60, 'A short sample mock built from Kvest sample questions to try the exam interface.'),
    ('Sample JEE Advanced Mini Mock', 'jee_advanced', 'jee-advanced-paper', 60, 'Includes multiple-correct questions with partial marking. Sample questions only.'),
    ('Sample NEET Mini Mock', 'neet', 'neet-full', 30, 'A short sample mock built from Kvest sample NEET questions.')
  ) as v(title, exam, tslug, dur, descr) loop
    if not exists (select 1 from public.mock_tests where title = t.title and owner_id is null) then
      insert into public.mock_tests (title, exam, kind, template_id, duration_minutes, marking, description, is_published)
      select t.title, t.exam, 'full', et.id, t.dur, et.marking, t.descr, true
      from public.exam_templates et where et.slug = t.tslug
      returning id into m_id;

      insert into public.mock_test_questions (mock_test_id, question_id, position, section)
      select m_id, q.id, row_number() over (order by s.sort_order, q.qtype desc, q.code), s.name
      from public.questions q join public.subjects s on s.id = q.subject_id
      where q.is_sample and q.status = 'published' and t.exam = any(q.exams);
    end if;
  end loop;
end
$seed$;
