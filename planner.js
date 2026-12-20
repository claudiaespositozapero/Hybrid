import { extraLoad, extraTemplate, walkLoad } from './extras.js?v=20261220k';
// HYBRID / 27 — motor de planificación semanal
// Lógica pura: no toca Supabase ni el DOM. index.html la usa para generar la propuesta.

export const SLOTS = {
  manana:   { label: 'Mañana',   time: '07:30' },
  mediodia: { label: 'Mediodía', time: '14:00' },
  tarde:    { label: 'Tarde',    time: '19:00' },
};
export const SLOT_KEYS = Object.keys(SLOTS);

export const DEFAULT_SETTINGS = {
  gymTarget: 4, gymMin: 3,          // sesiones de gimnasio: objetivo y mínimo
  runTarget: 3, runMin: 2,          // sesiones de running: objetivo y mínimo
  runKmTarget: 25,                  // km semanales objetivo
  longRunKm: 10, seriesKm: 7,       // km de tirada larga y de la sesión de series
  maxLegPerDay: 4,                  // carga de piernas máxima en un día (escala 0–3 por sesión)
  restDaysMin: 1,                   // días de descanso mínimos (el día lo elige el motor)
  gymSlot: 'manana', runSlot: 'tarde',
  slotTimes: { manana: '07:30', mediodia: '14:00', tarde: '19:00' },
  fatigueLimit: 7,                  // a partir de este valor (1–10) el motor baja la carga
};

export const defaultAvailability = () =>
  Array.from({ length: 7 }, (_, i) => ({ slots: i < 5 ? ['manana', 'tarde'] : ['manana'], max: 2 }));

export const MUSCLES = { quads: 'Cuádriceps', posterior: 'Glúteo e isquios', pull: 'Tirón (espalda, bíceps)', push: 'Empuje (pecho, hombro, tríceps)', core: 'Core' };
export const MUSCLE_SHORT = { quads: 'Cuádriceps', posterior: 'Glúteo/isquios', pull: 'Tirón', push: 'Empuje', core: 'Core' };
const LOWER = ['quads', 'posterior'], UPPER = ['pull', 'push', 'core'];
export const ZONES = {
  rodilla:  { label: 'Rodilla', run: true, muscles: ['quads'], swap: 'Natación' },
  tobillo:  { label: 'Tobillo / pie', run: true, muscles: [], swap: 'Natación' },
  aquiles:  { label: 'Aquiles / gemelo', run: true, muscles: [], swap: 'Bici' },
  cadera:   { label: 'Cadera / isquio', run: true, muscles: ['posterior'], swap: 'Natación' },
  espalda:  { label: 'Espalda baja', run: false, muscles: ['posterior'], swap: null },
  hombro:   { label: 'Hombro', run: false, muscles: ['push', 'pull'], swap: null },
  codo:     { label: 'Codo / muñeca', run: false, muscles: ['push', 'pull'], swap: null },
};
export const SEVERITY = { 1: 'Leve', 2: 'Moderada', 3: 'Fuerte' };
export const DEFAULT_ROUTINES = [
  { name: 'Glúteo y femoral', muscles: ['posterior'] },
  { name: 'Espalda y bíceps', muscles: ['pull'] },
  { name: 'Glúteo y cuádriceps', muscles: ['quads', 'posterior'] },
  { name: 'Pecho y tríceps', muscles: ['push'] },
];

// Detección de grupos musculares a partir del texto de un WOD (español e inglés)
const KW = [
  [/thruster/, { quads: 3, push: 2 }], [/wall ?ball/, { quads: 3, push: 2 }],
  [/front squat|back squat|overhead squat|\bohs\b|air squat|sentadilla|\bsquat/, { quads: 3 }],
  [/lunge|zancada|step.?up|pistol/, { quads: 2, posterior: 2 }],
  [/box jump|salto.{0,8}caj[oó]n|broad jump|burpee broad/, { quads: 2 }],
  [/sled push|empuje.{0,6}trineo/, { quads: 3, push: 1 }], [/sled pull|arrastre.{0,6}trineo|tir[oó]n.{0,6}trineo/, { posterior: 2, pull: 2 }],
  [/deadlift|peso muerto|\brdl\b|good morning/, { posterior: 3, pull: 1 }], [/swing/, { posterior: 2 }],
  [/hip thrust|empuje de cadera/, { posterior: 3 }],
  [/clean|cargada/, { posterior: 2, quads: 2, pull: 1 }], [/snatch|arrancada/, { posterior: 2, quads: 2, push: 1, pull: 1 }],
  [/pull.?ups?|dominad|chest.?to.?bar|\bc2b\b|muscle.?up|rope climb|trepa|cuerda/, { pull: 3 }],
  [/ring row|remo con anillas|bent.?over row|remo con barra|remo con mancuerna|\bremo\b(?! ?erg)/, { pull: 2 }],
  [/\brow(?:ing)?\b|remo.?erg|erg[oó]metro|concept ?2|\bcal row/, { pull: 1, posterior: 1, quads: 1 }],
  [/ski ?erg|\bski\b/, { pull: 2, core: 1 }],
  [/hspu|handstand|pino|push.?ups?|flexi[oó]n|\bdips?\b|fondos|bench|press banca/, { push: 3 }],
  [/push press|push jerk|split jerk|\bjerk\b|shoulder press|strict press|press militar|press de hombro/, { push: 3, quads: 1 }],
  [/burpee/, { push: 1, quads: 1 }],
  [/curl|b[ií]ceps/, { pull: 2 }], [/tr[ií]ceps|skull|extensi[oó]n de codo|press franc[eé]s|devil press|man ?maker/, { push: 2 }],
  [/toes.?to.?bar|\bt2b\b|knees.?to.?elbow|sit.?ups?|abmat|ghd|hollow|v.?ups?|plancha|plank|l.?sit|abdominal/, { core: 3 }],
  [/farmer|carry|paseo del granjero|sandbag|saco/, { core: 2, pull: 1, posterior: 1 }],
  [/assault|echo bike|air ?bike|\bbike\b|bici/, { quads: 2 }],
  [/double.?unders|\bdu\b|comba|saltos? de comba/, { quads: 1 }],
  [/\brun\b|carrera|correr|\d+ ?m run|running/, { quads: 1, posterior: 1 }],
];
export function detectMuscles(text, sport) {
  const t = String(text || '').toLowerCase(), lv = {};
  for (const [re, g] of KW) if (re.test(t)) for (const [k, v] of Object.entries(g)) lv[k] = Math.max(lv[k] || 0, v);
  if (sport === 'HYROX' && !Object.keys(lv).length) Object.assign(lv, { quads: 3, posterior: 2, push: 2, pull: 2, core: 1 });
  const muscles = Object.keys(MUSCLES).filter(k => (lv[k] || 0) >= 2);
  const leg = Math.min(3, Math.max(lv.quads || 0, lv.posterior || 0, 0));
  return { muscles, leg, levels: lv };
}
const routineMuscles = (name, routines) => {
  const r = routines?.find(x => (x.name || x).toLowerCase() === String(name || '').toLowerCase());
  if (r?.muscles) return r.muscles;
  const n = String(name || '').toLowerCase(), m = [];
  if (/cu[aá]dri|pierna|inferior/.test(n)) m.push('quads');
  if (/gl[uú]te|femoral|isquio/.test(n)) m.push('posterior');
  if (/espalda|b[ií]ceps|tir[oó]n|pull/.test(n)) m.push('pull');
  if (/pecho|tr[ií]ceps|hombro|empuje|push/.test(n)) m.push('push');
  return m;
};

export const INTEREST = { 3: 'Alto', 2: 'Medio', 1: 'Bajo' };
export const LEVEL = { 0: 'Nula', 1: 'Baja', 2: 'Media', 3: 'Alta' };

const DAY_NAMES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
export const isLower = n => /gl[uú]te|femoral|cu[aá]dri|pierna|inferior|lower|leg/i.test(n || '');
export const slotOf = t => { if (!t) return null; const h = +String(t).slice(0, 2); return h < 12 ? 'manana' : h < 16 ? 'mediodia' : 'tarde'; };
const runKind = t => /larga|long|behobia/i.test(t || '') ? 'long' : /serie|interval|tempo|calidad|fartlek|cuesta|ritmo|progresiv|activaci/i.test(t || '') ? 'series' : 'easy';

// Estimación de carga para sesiones que no la tienen guardada (manuales o antiguas)
export function guessLoad(s) {
  if (s.sport === 'Caminata') { const t = `${s.title} ${s.description || ''}`, inc = /(\d+(?:[.,]\d+)?)\s*%/.exec(t), sp = /(\d+(?:[.,]\d+)?)\s*km\/h/i.exec(t), mn = /(\d+)\s*min/.exec(t);
    if (inc) { const w = walkLoad(+inc[1].replace(',', '.'), sp ? +sp[1].replace(',', '.') : 5, mn ? +mn[1] : 40); return { leg: w.leg, intensity: w.intensity }; }
    if (/inclin|cinta|pendiente/i.test(t)) return { leg: 1, intensity: 2 }; }
  if (['Natación', 'Monte', 'Caminata', 'Bici', 'Movilidad'].includes(s.sport)) { const l = extraLoad(s.sport, s.intensity || 1, 0, 60); return { leg: l.leg, intensity: l.intensity }; }
  if (s.sport === 'HYROX') return { leg: 3, intensity: 3 };
  if (s.sport === 'CrossFit') return { leg: 2, intensity: 3 };
  if (s.sport === 'Gimnasio') return { leg: isLower(s.title) ? 3 : 0, intensity: 2 };
  const k = runKind(s.title);
  return k === 'series' ? { leg: 2, intensity: 3 } : k === 'long' ? { leg: 2, intensity: 2 } : { leg: 1, intensity: 1 };
}

/**
 * planWeek
 *  dates        7 fechas 'YYYY-MM-DD' (lunes → domingo)
 *  startIdx     primer día que se puede planificar (0 = semana completa; hoy si es reorganización)
 *  availability [{slots:['manana',...], max:0|1|2}] × 7
 *  wods         [{id, day:0-6, time:'19:00', sport:'CrossFit'|'HYROX', title, description, interest:1-3, intensity:1-3, leg:0-3}]
 *  routines     nombres de las rutinas de gimnasio, en orden
 *  kept         sesiones que se conservan (pasadas, realizadas o creadas a mano)
 *  fatigue      {fatigue, leg_fatigue} del registro de recuperación más reciente, o null
 */
export function planWeek(args) {
  // Intento con todos los WOD de interés medio; si alguno impide llegar a un mínimo, lo descarto y repito.
  const dropped = [];
  for (;;) {
    const r = build(args, new Set(dropped.map(w => w.id)));
    if (!r.minMissing || !r.mediumPlaced.length) {
      dropped.forEach(w => r.notes.push(`Descarto «${w.title}» (interés medio) para poder cumplir los mínimos.`));
      return r;
    }
    dropped.push(r.mediumPlaced.sort((a, b) => b.leg - a.leg)[0]);
  }
}

function build({ dates, startIdx = 0, availability, wods = [], routines = [], kept = [], settings = {}, fatigue = null, runPlan = null, options = {}, steps = [], edge = {}, injuries = [], goals = [] }, excluded = new Set()) {
  const s = { ...DEFAULT_SETTINGS, ...settings };
  const notes = [];
  // Molestias activas
  const inj = (injuries || []).filter(i => i.active !== false && ZONES[i.zone]);
  const runInj = inj.filter(i => ZONES[i.zone].run).sort((a, b) => b.severity - a.severity)[0] || null;
  const runSev = runInj ? +runInj.severity : 0;
  const musInj = m => inj.filter(i => ZONES[i.zone].muscles.includes(m)).sort((a, b) => b.severity - a.severity)[0];
  const zl = i => ZONES[i.zone].label.toLowerCase();
  for (const i of inj) notes.push(`Molestia ${SEVERITY[i.severity].toLowerCase()} en ${zl(i)}: ${+i.severity >= 3 ? 'quito todo lo que la carga. Si no mejora en unos días, consulta con un fisio.' : +i.severity === 2 ? 'quito o sustituyo lo que la carga.' : 'bajo la intensidad de lo que la carga.'}`);
  const injuryCheck = c => {
    if (c.sport === 'Running' || !inj.length) return null;
    const hit = (c.muscles || []).map(musInj).filter(Boolean).sort((a, b) => b.severity - a.severity)[0];
    const legHit = runInj && c.leg >= 2 && c.sport !== 'Gimnasio' ? runInj : null;
    const worst = [hit, legHit].filter(Boolean).sort((a, b) => b.severity - a.severity)[0];
    if (!worst) return null;
    return +worst.severity >= 2 ? { drop: `por la molestia en ${zl(worst)}` } : { warn: `Ojo con ${zl(worst)}: baja carga o rango si molesta.` };
  };
  const routineList = (routines?.length ? routines : DEFAULT_ROUTINES).map(r => typeof r === 'string' ? { name: r, muscles: routineMuscles(r) } : r);
  // días con gimnasio esta semana (null = todos); compatibilidad con la opción antigua noGym
  const gymDays = options.noGym ? [] : Array.isArray(options.gymDays) && options.gymDays.length < 7 ? options.gymDays.map(Number) : null;
  const days = dates.map((date, i) => {
    const a = availability?.[i] || { slots: [], max: 0 };
    return { i, date, slots: SLOT_KEYS.filter(k => a.slots?.includes(k)), max: Math.min(+a.max || 0, 2), items: [], locked: i < startIdx, rest: false };
  });

  const goalDays = (goals || []).map(g => ({ i: dates.indexOf(g.date), name: g.name, guard: g.priority === 'A' ? 3 : 2 })).filter(g => g.i >= 0);

  // Días frontera: domingo de la semana anterior y lunes de la siguiente (solo para comparar cargas)
  const edgeDay = (i, list) => ({ i, date: null, slots: [], max: 0, locked: true, rest: false, items: (list || []).filter(k => k.status !== 'skipped').map(k => { const g = guessLoad(k); return { ...k, kept: true, leg: k.leg_load ?? g.leg, intensity: k.intensity ?? g.intensity, muscles: k.details?.muscles ? k.details.muscles : k.sport === 'Gimnasio' ? routineMuscles(k.title, routineList) : ['CrossFit', 'HYROX'].includes(k.sport) ? detectMuscles(`${k.title} ${k.description || ''}`, k.sport).muscles : k.sport === 'Monte' ? ['quads', 'posterior'] : [] }; }) });
  // edge.prev: sesiones de los 7 días anteriores; edge.next: lunes siguiente
  const dayDiff = (a, b) => Math.round((new Date(a) - new Date(b)) / 864e5);
  const prevDays = {};
  for (let j = -7; j <= -1; j++) prevDays[j] = edgeDay(j, (edge.prev || []).filter(k => dayDiff(k.session_date, dates[0]) === j));
  const nextEdge = edgeDay(7, edge.next);
  const at = j => j < 0 ? prevDays[j] : j === 7 ? nextEdge : days[j];
  const prevWeek = Object.values(prevDays).flatMap(d => d.items);
  const prevHard = prevWeek.filter(x => x.intensity >= 3).length, prevLeg = prevWeek.reduce((n, x) => n + (+x.leg || 0), 0);

  // 1. Sesiones que se conservan
  let gymDone = 0, runDone = 0, runKmDone = 0;
  const routinesDone = new Set(), runKindsDone = [];
  for (const k of kept) {
    const d = days.find(x => x.date === k.session_date);
    if (!d || k.status === 'skipped') continue;
    const g = guessLoad(k);
    const mus = k.details?.muscles ? k.details.muscles : k.sport === 'Gimnasio' ? routineMuscles(k.title, routineList) : ['CrossFit', 'HYROX'].includes(k.sport) ? detectMuscles(`${k.title} ${k.description || ''}`, k.sport).muscles : [];
    d.items.push({ ...k, kept: true, muscles: mus, leg: k.leg_load ?? g.leg, intensity: k.intensity ?? g.intensity, slot: slotOf(k.session_time) });
    if (k.sport === 'Gimnasio') { gymDone++; routinesDone.add((k.title || '').toLowerCase()); }
    if (k.sport === 'Running') { runDone++; runKmDone += +k.planned_km || 0; runKindsDone.push(runKind(k.title)); }
  }

  // Pasos: días con muchos pasos cuentan como algo de carga de piernas
  for (const st of steps || []) { const d = days.find(x => x.date === st.date); if (d && +st.steps >= 15000) d.items.push({ title: `${Math.round(st.steps / 1000)}k pasos`, sport: 'Pasos', virtual: true, leg: +st.steps >= 25000 ? 2 : 1, intensity: 1, muscles: [], slot: null }); }

  // 2. Fatiga
  const legTired = fatigue?.leg_fatigue >= s.fatigueLimit;
  const tired = fatigue?.fatigue >= s.fatigueLimit + 1;
  let gymTarget = s.gymTarget, runTarget = s.runTarget;
  if (tired) {
    gymTarget = s.gymMin; runTarget = s.runMin;
    notes.push(`Fatiga general ${fatigue.fatigue}/10: planifico solo los mínimos (${s.gymMin} gimnasio, ${s.runMin} running) y descarto los WOD de interés bajo.`);
  }
  if (legTired) notes.push(`Fatiga de piernas ${fatigue.leg_fatigue}/10: cambio las series por rodaje suave y evito carga de piernas el primer día.`);

  if (startIdx === 0 && (prevHard >= 5 || prevLeg >= 16)) notes.push(`La semana pasada fue muy cargada (${prevHard} sesiones intensas, carga de piernas ${prevLeg}): el principio de esta semana empieza más suave.`);
  const heavyCarry = startIdx === 0 && (prevHard >= 5 || prevLeg >= 16);

  // utilidades
  const legOf = d => d ? d.items.reduce((n, x) => n + (+x.leg || 0), 0) : 0;
  const used = d => new Set(d.items.map(x => x.slot).filter(Boolean));
  const free = d => d.locked || d.rest ? 0 : Math.max(0, Math.min(d.max, d.slots.length) - d.items.filter(x => !x.virtual).length);

  function feasible(d, c, slot, fixed = false) {
    if (c.sport === 'Gimnasio' && !c.home && gymDays && !gymDays.includes(d.i)) return 'sin acceso al gimnasio ese día';
    if (d.locked || d.rest) return 'día bloqueado o de descanso';
    const real = d.items.filter(x => !x.virtual).length;
    if (real >= d.max) return `ya hay ${real} sesión(es) ese día`;
    if (!fixed && !d.slots.includes(slot)) return 'franja no disponible';
    if (used(d).has(slot)) return 'franja ya ocupada';
    if (d.items.some(x => x.sport === c.sport)) return `ya hay una sesión de ${c.sport} ese día`;
    if (c.intensity >= 3 && d.items.some(x => x.intensity >= 3)) return 'ya hay otra sesión intensa ese día';
    if (legOf(d) + c.leg > s.maxLegPerDay) return 'superaría la carga de piernas máxima del día';
    if (legTired && d.i === startIdx && c.leg >= 2) return 'fatiga de piernas alta hoy';
    if (!fixed && c.leg >= 3 && (legOf(at(d.i - 1)) >= 3 || legOf(at(d.i + 1)) >= 3)) return 'dos días seguidos con carga alta de piernas';
    // Proteger los días previos a un objetivo: 3 días sin pierna fuerte ni intensidad alta (2 si es secundario)
    if (!fixed && !c.goal) { const gd = goalDays.find(g => d.i < g.i && g.i - d.i <= g.guard); if (gd && (c.leg >= 3 || c.intensity >= 3)) return `quedan ${gd.i - d.i} día(s) para ${gd.name}`; }
    return null;
  }

  function score(d, c, slot) {
    let sc = 0; const why = [];
    if (slot === c.slotPref) { sc += 3; why.push(`franja preferida (${SLOTS[slot].label.toLowerCase()})`); }
    const realItems = d.items.filter(x => !x.virtual);
    if (realItems.length === 0) { sc += 2; why.push('día sin otras sesiones'); }
    else { why.push(`doble sesión compatible con ${realItems.map(x => x.title).join(', ')}`); }
    if (c.intensity >= 3 && d.items.some(x => x.recovery)) sc -= 4;
    if (c.recovery) { const prevLeg = legOf(at(d.i - 1)); if (prevLeg >= 3) { sc += 3; why.push('recuperación activa tras un día de mucha carga'); } if (d.items.some(x => x.intensity >= 3)) sc -= 3; }
    if (c.kind === 'monte' && d.i >= 5) { sc += 3; why.push('fin de semana para el monte'); }
    const nb = legOf(at(d.i - 1)) + legOf(at(d.i + 1));
    sc -= nb * c.leg * 0.5;
    if (c.leg >= 2 && nb <= 1) why.push('lejos de días con carga de piernas');
    const near = [d.i - 1, d.i, d.i + 1].reduce((n, j) => n + (at(j)?.items.filter(x => x.sport === c.sport).length || 0), 0);
    sc -= near * 1.5;
    if (c.kind === 'long') { if (d.i >= 5) { sc += 4; why.push('fin de semana para la tirada larga'); } }
    if (c.kind === 'series' && legOf(at(d.i - 1)) >= 3) sc -= 3;
    if (c.kind === 'series' && [d.i - 1, d.i + 1].some(j => at(j)?.items.some(x => x.kind === 'long'))) sc -= 4;
    if (c.kind === 'series' && legOf(at(d.i - 1)) < 2) why.push('llegas sin carga de piernas del día anterior');
    if (c.sport === 'Gimnasio' && !c.lower && d.items.some(x => x.leg >= 2)) why.push('tren superior: no suma carga de piernas');
    // regla de 48 h y tres días intensos seguidos
    if (c.leg >= 3 && legOf(at(d.i - 2)) >= 3) { sc -= 4; }
    if (c.leg >= 3 && legOf(at(d.i - 2)) < 3 && legOf(at(d.i - 1)) < 3 && [d.i - 2, d.i - 3].some(j => j < 0 && legOf(at(j)) >= 3)) why.push('ya han pasado 48 h desde la última pierna fuerte');
    const hardAt = j => (at(j)?.items || []).some(x => x.intensity >= 3);
    if (c.intensity >= 3 && ((hardAt(d.i - 1) && hardAt(d.i - 2)) || (hardAt(d.i - 1) && hardAt(d.i + 1)) || (hardAt(d.i + 1) && hardAt(d.i + 2)))) sc -= 4;
    if (heavyCarry && d.i <= 1 && (c.intensity >= 3 || c.leg >= 3)) sc -= d.i === 0 ? 8 : 4;
    // solapamiento de grupos musculares (mismo día o días contiguos)
    if (c.muscles?.length) {
      const clash = [], near2 = [d.i - 1, d.i, d.i + 1].flatMap(j => (at(j)?.items || []).map(x => ({ x, j })));
      for (const { x, j } of near2) for (const m of c.muscles) if (x.muscles?.includes(m)) {
        sc -= UPPER.includes(m) ? 8 : 2;
        if (UPPER.includes(m)) clash.push(`${MUSCLE_SHORT[m].toLowerCase()} con «${x.title}» (${j === d.i ? 'mismo día' : j === -1 ? 'domingo anterior' : j === 7 ? 'lunes siguiente' : DAY_NAMES[j]})`);
      }
      if (clash.length) why.push(`⚠ coincide en ${[...new Set(clash)].join(', ')}: no había un hueco mejor`);
      else {
        const others = days.flatMap(dd => dd.items).filter(x => x.title !== c.title && x.muscles?.some(m => UPPER.includes(m) && c.muscles.includes(m)));
        if (others.length) why.push(`sin solapar ${[...new Set(c.muscles.filter(m => UPPER.includes(m)))].map(m => MUSCLE_SHORT[m].toLowerCase()).join(' ni ')} con ${others.map(x => `«${x.title}»`).join(', ')}`);
      }
    }
    sc -= d.i * 0.01; // desempate: antes en la semana
    return { sc, why };
  }

  const placed = [];
  function put(d, c, slot, why) {
    const item = { ...c, slot, date: d.date, day: d.i, session_time: c.time || s.slotTimes?.[slot] || SLOTS[slot].time, rationale: why };
    d.items.push(item); placed.push(item); return item;
  }

  function place(c) {
    const ic = injuryCheck(c);
    if (ic?.drop) { notes.push(`Quito «${c.title}» ${ic.drop}.`); return 'injury'; }
    if (ic?.warn) c = { ...c, reason: `${c.reason}. ${ic.warn}` };
    let best = null;
    for (const d of days) for (const slot of d.slots) {
      if (c.fixedDay != null && d.i !== c.fixedDay) continue;
      if (feasible(d, c, slot)) continue;
      const r = score(d, c, slot);
      if (!best || r.sc > best.sc) best = { d, slot, ...r };
    }
    if (!best) return false;
    if (c.optional && best.why.some(w => w.startsWith('⚠'))) {
      notes.push(`Quito «${c.title}» (objetivo, no mínimo): solo cabía donde ${best.why.find(w => w.startsWith('⚠')).replace('⚠ ', '').replace(': no había un hueco mejor', '')}.`);
      return 'skipped';
    }
    put(best.d, c, best.slot, `${c.reason}. ${cap(DAY_NAMES[best.d.i])}: ${best.why.join('; ')}.`);
    return true;
  }

  function placeFixed(w) {
    const d = days[w.day];
    const det = detectMuscles(`${w.title || ''} ${w.description || ''}`, w.sport);
    const c = { sport: w.sport, title: w.title || w.sport, description: w.description || '', intensity: +w.intensity || 3, leg: +(w.leg ?? det.leg), muscles: w.muscles ?? det.muscles, time: w.time || null, wod: w.id };
    const icw = injuryCheck(c);
    if (icw?.drop) { notes.push(`No incluyo «${c.title}» (${DAY_NAMES[w.day]}) ${icw.drop}.`); return false; }
    const slot = slotOf(w.time) || d?.slots[0] || 'tarde';
    const err = !d ? 'día no válido' : feasible(d, c, slot, true);
    if (err) { notes.push(`No incluyo «${c.title}» (${DAY_NAMES[w.day]}): ${err}.`); return false; }
    const nb = Math.max(legOf(at(w.day - 1)), legOf(at(w.day + 1)));
    put(d, c, slot, `WOD con interés ${INTEREST[w.interest].toLowerCase()}; tiene día y hora fijos.${c.leg >= 3 && nb >= 3 ? ' Ojo: queda junto a otro día con mucha carga de piernas.' : ''}`);
    return true;
  }

  // 3. WOD de interés alto (día y hora fijos): primero, porque condicionan todo lo demás
  const activeWods = wods.filter(w => !(tired && +w.interest === 1) && w.day >= startIdx && !excluded.has(w.id));
  activeWods.filter(w => +w.interest === 3).forEach(placeFixed);

  // Objetivos (carreras y HYROX) que caen esta semana: sesión fija en su día, antes que nada
  for (const g of goals || []) {
    const d = days.find(x => x.date === g.date);
    if (!d || d.i < startIdx) continue;
    if (d.items.some(x => (x.title || '').toLowerCase() === (g.name || '').toLowerCase())) continue; // ya está en el calendario
    const isH = g.type === 'hyrox', km = +g.distance || 0;
    const c = isH
      ? { sport: 'HYROX', kind: 'goal', title: g.name || 'HYROX', description: `Competición${g.category ? ' · ' + g.category : ''}. Calienta bien, sal controlada en los primeros km y no te pases en el primer trineo.`, leg: 3, intensity: 3, muscles: ['quads', 'posterior', 'pull', 'push'] }
      : { sport: 'Running', kind: km >= Math.max(8, (runPlan?.long?.km || 10) * 0.7) ? 'long' : 'series', title: g.name || 'Carrera', planned_km: km, description: `${g.priority === 'A' ? 'Carrera principal' : 'Carrera secundaria'}${g.goal ? ` · objetivo ${g.goal}` : ''}. Sal prudente y aprieta en el último tercio.`, leg: km >= 15 ? 3 : 2, intensity: 3, muscles: [] };
    const slot = d.slots.includes('manana') || !d.slots.length ? 'manana' : d.slots[0];
    put(d, { ...c, goal: true }, slot, `${g.priority === 'A' ? '🎯 Objetivo principal' : 'Objetivo'}: ${g.name}. Fecha fija; el resto de la semana se organiza alrededor.`);
    if (!isH) { runDone++; runKindsDone.push(c.kind); }
  }

  // Extras de la semana (no cuentan para los objetivos de gimnasio/running)
  const extras = (options.extras || []).filter(x => x.day == null || x.day === '' || +x.day >= startIdx);
  const autoExtras = [];
  for (const x of extras) {
    const ld = extraLoad(x.type, x.intensity, +x.elevation || 0, +x.minutes || 60, x.incline, x.speed), tp = x.workout || extraTemplate(x);
    const c = { sport: x.type, kind: x.type === 'Monte' ? 'monte' : 'extra', title: tp.title, description: tp.description, planned_km: tp.km ?? null, leg: ld.leg, intensity: ld.intensity, muscles: ld.muscles, recovery: ld.intensity === 1 && ld.leg <= 1, slotPref: x.slot || (x.type === 'Monte' ? 'manana' : s.runSlot), time: x.time || null, extra: x.id };
    if (x.day != null && x.day !== '') {
      const d = days[+x.day], slot = slotOf(x.time) || (d.slots.includes(c.slotPref) ? c.slotPref : d.slots[0]) || 'manana';
      const icx = injuryCheck(c);
      let err = icx?.drop ? icx.drop : feasible(d, c, slot, true), warn = '';
      // Extras con día fijo: si solo falla por carga de piernas o intensidad, se respeta tu elección y se avisa
      if (err === 'superaría la carga de piernas máxima del día' || err === 'ya hay otra sesión intensa ese día') {
        warn = ` ⚠ Ojo: ${err === 'ya hay otra sesión intensa ese día' ? 'coincide con otra sesión intensa' : `con lo demás de ese día suma ${legOf(d) + c.leg} de carga de piernas (tu máximo es ${s.maxLegPerDay})`}. La mantengo porque la has elegido tú; si vas cargada, baja inclinación o duración.`;
        err = null;
      }
      if (err) notes.push(`No incluyo «${c.title}» (${DAY_NAMES[d.i]}): ${err}.`);
      else { put(d, c, slot, `Extra que has elegido para el ${DAY_NAMES[d.i]}.${warn}`); if (warn) notes.push(`«${c.title}» el ${DAY_NAMES[d.i]}:${warn}`); }
    } else autoExtras.push(c);
  }

  // 4. Descanso flexible
  const restCount = () => days.filter(d => d.rest || (d.items.length === 0 && (d.max === 0 || d.slots.length === 0))).length;
  while (restCount() < s.restDaysMin) {
    const cands = days.filter(d => !d.locked && !d.rest && d.items.length === 0 && d.max > 0 && d.slots.length > 0);
    if (!cands.length) { notes.push('No queda ningún día libre para descansar: revisa la disponibilidad o los WOD.'); break; }
    const rs = d => {
      const wodHere = activeWods.some(w => w.day === d.i);
      return (wodHere ? 10 : 0) + free(d) * 0.5 - legOf(at(d.i - 1)) * 1.2 - (d.i === 6 ? 0.3 : 0) - (heavyCarry && d.i === 0 ? 1.5 : 0);
    };
    const r = cands.sort((a, b) => rs(a) - rs(b))[0];
    r.rest = true;
    const prev = at(r.i - 1);
    notes.push(`Descanso el ${DAY_NAMES[r.i]}${prev && legOf(prev) >= 3 ? `, después de la carga de piernas del ${prev.i === -1 ? 'domingo anterior' : DAY_NAMES[prev.i]}` : heavyCarry && r.i === 0 ? ', para empezar la semana recuperando' : r.max < 2 || r.slots.length < 2 ? ', el día con menos disponibilidad' : ''}.`);
  }

  // 5. Colas de gimnasio y running
  const rts = routineList.filter(r => !routinesDone.has(r.name.toLowerCase()));
  const homeQ = [
    { sport: 'Gimnasio', kind: 'gym', title: 'Fuerza en casa · tren inferior', description: 'Sin material: sentadilla búlgara, hip thrust a una pierna, zancadas, puente de glúteo, isométricos. 3–4 rondas.', muscles: ['quads', 'posterior'], lower: true, leg: 2, intensity: 2, slotPref: s.gymSlot },
    { sport: 'Gimnasio', kind: 'gym', title: 'Fuerza en casa · tren superior y core', description: 'Sin material: flexiones, fondos en silla, remo con toalla o mochila, plancha y hollow. 3–4 rondas.', muscles: ['push', 'core'], lower: false, leg: 0, intensity: 2, slotPref: s.gymSlot },
  ];
  const noGym = gymDays && gymDays.length === 0;
  const gymLimited = gymDays && gymDays.length > 0;
  if (noGym) notes.push(options.homeStrength ? 'Sin gimnasio esta semana: lo sustituyo por dos sesiones de fuerza en casa sin material.' : 'Sin gimnasio esta semana: no planifico sesiones de gimnasio.');
  if (gymLimited) notes.push(`Gimnasio solo ${gymDays.map(i => DAY_NAMES[i]).join(', ')}.${options.homeStrength ? ' Lo que no quepa, en casa.' : ''}`);
  const homeHomeQ = homeQ.map(h => ({ ...h, home: true }));
  const gymQ = noGym ? (options.homeStrength ? homeHomeQ : []) : rts.map(r => { const low = r.muscles.some(m => LOWER.includes(m)); return { sport: 'Gimnasio', kind: 'gym', title: r.name, muscles: r.muscles, lower: low, leg: low ? 3 : 0, intensity: 2, slotPref: s.gymSlot }; });
  // si una sesión de gimnasio no cabe en los días con acceso, se cambia por su versión en casa (máx. una de cada)
  const homeUsed = new Set();
  const tryHome = c => {
    if (!gymLimited || !options.homeStrength) return false;
    const h = homeHomeQ[c.lower ? 0 : 1];
    if (homeUsed.has(h.title)) return false;
    if (place({ ...h, reason: `«${c.title}» no cabe en tus días de gimnasio: fuerza en casa` })) { homeUsed.add(h.title); return true; }
    return false;
  };
  const gymMinN = noGym ? gymQ.length : Math.max(0, s.gymMin - gymDone), gymTotN = noGym ? gymQ.length : Math.max(0, gymTarget - gymDone);
  const gymOrdered = [...gymQ.filter(g => g.lower), ...gymQ.filter(g => !g.lower)];
  const gymMinQ = gymOrdered.slice(0, gymMinN);
  const gymExtraQ = gymQ.filter(g => !gymMinQ.includes(g)).slice(0, Math.max(0, gymTotN - gymMinQ.length));

  const kinds = ['long', 'series', 'easy', 'easy', 'easy', 'easy'];
  for (const k of runKindsDone) { const j = kinds.indexOf(k); if (j >= 0) kinds.splice(j, 1); }
  const runN = Math.max(0, runTarget - runDone), runMinN = Math.max(0, s.runMin - runDone);
  const fromPlan = (kk, base) => runPlan ? { ...base, title: runPlan[kk].title, description: runPlan[kk].d, planKm: runPlan[kk].km, fixedDay: runPlan[kk].fixedDay } : base;
  const runQ = kinds.slice(0, runN).map(k => {
    const kk = legTired && k === 'series' ? 'easy' : k;
    const plKey = kk === 'long' ? 'long' : kk === 'series' ? 'quality' : 'easy';
    return fromPlan(plKey, kk === 'long' ? { sport: 'Running', kind: 'long', title: 'Tirada larga', leg: 2, intensity: 2, slotPref: s.runSlot, description: 'Ritmo cómodo y constante, conversacional.' }
      : kk === 'series' ? { sport: 'Running', kind: 'series', title: 'Series', leg: 2, intensity: 3, slotPref: s.runSlot, description: 'Calentamiento 15 min + bloque de calidad a ritmo 10K + vuelta a la calma.' }
      : { sport: 'Running', kind: 'easy', title: 'Rodaje suave', leg: 1, intensity: 1, slotPref: s.runSlot, description: 'Zona 2, ritmo fácil.' });
  }).map(c => {
    if (!runSev) return c;
    const why = `por la molestia en ${zl(runInj)}`, swap = ZONES[runInj.zone].swap || 'Natación';
    const cross = (min, focus) => { const t = swap === 'Natación' ? extraTemplate({ type: 'Natación', minutes: min, focus, seed: min }) : extraTemplate({ type: 'Bici', minutes: min, intensity: 1 }); return { sport: swap, kind: 'extra', title: `${t.title} (en lugar de «${c.title}»)`, description: `${t.description}\nSustituye a la carrera ${why}.`, planned_km: t.km ?? null, leg: 0, intensity: 1, muscles: [], slotPref: c.slotPref }; };
    if (runSev >= 3) return cross(c.kind === 'long' ? 50 : 35, c.kind === 'long' ? 'aerobico' : 'recuperacion');
    if (runSev === 2) {
      if (c.kind === 'easy') return { ...c, planKm: Math.min(c.planKm ?? 5, 5), description: `Muy suave y en llano. Para si la molestia pasa de 3/10. (Reducido ${why}.)` };
      return cross(c.kind === 'long' ? 50 : 35, 'aerobico');
    }
    if (c.kind === 'series') return { ...c, kind: 'easy', title: 'Rodaje suave', leg: 1, intensity: 1, planKm: runPlan?.easy?.km ?? c.planKm, description: `Zona 2, en llano. Sin calidad esta semana ${why}.` };
    if (c.kind === 'long') return { ...c, planKm: c.planKm ? Math.round(c.planKm * 0.8 * 2) / 2 : c.planKm, description: `${c.description} Distancia reducida un 20 % ${why}.` };
    return c;
  });

  // WOD de interés medio antes que los mínimos (tienen día y hora fijos; el resto se puede mover)
  const mediumPlaced = activeWods.filter(w => +w.interest === 2).filter(placeFixed);
  const gymMinLeft = [], runMinLeft = [];
  const runMinQ = runQ.slice(0, runMinN);
  // la tirada larga primero (quiere el fin de semana), luego gimnasio, luego el resto de running
  runMinQ.filter(c => c.kind === 'long').forEach(c => { if (!place({ ...c, reason: `Mínimo de running (${s.runMin}/semana)` })) runMinLeft.push(c); });
  for (const c of gymMinQ) if (!place({ ...c, reason: noGym ? 'Semana sin gimnasio: fuerza en casa' : `Mínimo de gimnasio (${s.gymMin}/semana)` }) && !tryHome(c)) (noGym ? notes.push(`Sin hueco para «${c.title}».`) : gymMinLeft.push(c));
  runMinQ.filter(c => c.kind !== 'long').forEach(c => { if (!place({ ...c, reason: `Mínimo de running (${s.runMin}/semana)` })) runMinLeft.push(c); });
  for (const c of autoExtras) if (!place({ ...c, reason: 'Extra de la semana' })) notes.push(`Sin hueco para «${c.title}».`);
  for (const c of gymExtraQ) if (!place({ ...c, optional: true, reason: `Objetivo de gimnasio (${gymTarget}/semana)` }) && !tryHome(c)) notes.push(`Sin hueco para «${c.title}» (objetivo, no mínimo).`);
  runQ.slice(runMinN).forEach(c => { if (!place({ ...c, reason: `Objetivo de running (${runTarget}/semana)` })) notes.push(`Sin hueco para «${c.title}» (objetivo, no mínimo).`); });
  activeWods.filter(w => +w.interest === 1).forEach(placeFixed);

  if (gymMinLeft.length) (gymLimited ? notes.push(`Con tus días de gimnasio no llegas al mínimo: quedan fuera ${gymMinLeft.map(c => c.title).join(', ')}.${options.homeStrength ? '' : ' Marca «Lo que no quepa, hacerlo en casa» para cubrirlas.'}`) : notes.unshift(`⚠ No llegas al mínimo de gimnasio: faltan ${gymMinLeft.map(c => c.title).join(', ')}. Añade disponibilidad o baja el interés de algún WOD.`));
  if (runMinLeft.length) notes.unshift(`⚠ No llegas al mínimo de running: falta ${runMinLeft.map(c => c.title.toLowerCase()).join(', ')}.`);

  // 6. Kilómetros
  const runs = placed.filter(p => p.sport === 'Running');
  const kmGoal = runPlan ? runPlan.km : s.runKmTarget;
  if (runPlan) for (const r of runs) if (!r.goal) r.planned_km = r.planKm;
  else {
    const fixedKm = runs.filter(r => !r.goal).reduce((n, r) => n + (r.kind === 'long' ? s.longRunKm : r.kind === 'series' ? s.seriesKm : 0), 0);
    const easy = runs.filter(r => r.kind === 'easy');
    const easyKm = easy.length ? Math.min(12, Math.max(5, Math.round((s.runKmTarget - runKmDone - fixedKm) / easy.length))) : 0;
    for (const r of runs) if (!r.goal) r.planned_km = r.planKm ?? (r.kind === 'long' ? s.longRunKm : r.kind === 'series' ? s.seriesKm : easyKm);
  }
  const kmTotal = Math.round((runKmDone + runs.reduce((n, r) => n + r.planned_km, 0)) * 10) / 10;
  if (runs.length && !runSev && Math.abs(kmTotal - kmGoal) > 3) notes.push(`Volumen de running previsto: ${kmTotal} km (objetivo de la semana ${kmGoal} km).`);
  if (runPlan) notes.unshift(...runPlan.notes);

  placed.sort((a, b) => a.day - b.day || a.session_time.localeCompare(b.session_time));
  return { minMissing: (gymLimited ? 0 : gymMinLeft.length) + runMinLeft.length > 0, mediumPlaced, sessions: placed, notes, restDays: days.filter(d => d.rest).map(d => d.i), legByDay: days.map(legOf) };
}

const cap = t => t[0].toUpperCase() + t.slice(1);
