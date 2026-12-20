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
  fatigueLimit: 7,                  // a partir de este valor (1–10) el motor baja la carga
};

export const defaultAvailability = () =>
  Array.from({ length: 7 }, (_, i) => ({ slots: i < 5 ? ['manana', 'tarde'] : ['manana'], max: 2 }));

export const DEFAULT_ROUTINES = ['Glúteo-femoral', 'Espalda, hombro y bíceps', 'Glúteo-cuádriceps', 'Pecho, hombro y tríceps'];

export const INTEREST = { 3: 'Alto', 2: 'Medio', 1: 'Bajo' };
export const LEVEL = { 0: 'Nula', 1: 'Baja', 2: 'Media', 3: 'Alta' };

const DAY_NAMES = ['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
export const isLower = n => /gl[uú]te|femoral|cu[aá]dri|pierna|inferior|lower|leg/i.test(n || '');
export const slotOf = t => { if (!t) return null; const h = +String(t).slice(0, 2); return h < 12 ? 'manana' : h < 16 ? 'mediodia' : 'tarde'; };
const runKind = t => /larga|long|behobia/i.test(t || '') ? 'long' : /serie|interval|tempo|calidad|fartlek|cuesta|ritmo|progresiv|activaci/i.test(t || '') ? 'series' : 'easy';

// Estimación de carga para sesiones que no la tienen guardada (manuales o antiguas)
export function guessLoad(s) {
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

function build({ dates, startIdx = 0, availability, wods = [], routines = [], kept = [], settings = {}, fatigue = null, runPlan = null, options = {} }, excluded = new Set()) {
  const s = { ...DEFAULT_SETTINGS, ...settings };
  const notes = [];
  // días con gimnasio esta semana (null = todos); compatibilidad con la opción antigua noGym
  const gymDays = options.noGym ? [] : Array.isArray(options.gymDays) && options.gymDays.length < 7 ? options.gymDays.map(Number) : null;
  const days = dates.map((date, i) => {
    const a = availability?.[i] || { slots: [], max: 0 };
    return { i, date, slots: SLOT_KEYS.filter(k => a.slots?.includes(k)), max: Math.min(+a.max || 0, 2), items: [], locked: i < startIdx, rest: false };
  });

  // 1. Sesiones que se conservan
  let gymDone = 0, runDone = 0, runKmDone = 0;
  const routinesDone = new Set(), runKindsDone = [];
  for (const k of kept) {
    const d = days.find(x => x.date === k.session_date);
    if (!d || k.status === 'skipped') continue;
    const g = guessLoad(k);
    d.items.push({ ...k, kept: true, leg: k.leg_load ?? g.leg, intensity: k.intensity ?? g.intensity, slot: slotOf(k.session_time) });
    if (k.sport === 'Gimnasio') { gymDone++; routinesDone.add((k.title || '').toLowerCase()); }
    if (k.sport === 'Running') { runDone++; runKmDone += +k.planned_km || 0; runKindsDone.push(runKind(k.title)); }
  }

  // 2. Fatiga
  const legTired = fatigue?.leg_fatigue >= s.fatigueLimit;
  const tired = fatigue?.fatigue >= s.fatigueLimit + 1;
  let gymTarget = s.gymTarget, runTarget = s.runTarget;
  if (tired) {
    gymTarget = s.gymMin; runTarget = s.runMin;
    notes.push(`Fatiga general ${fatigue.fatigue}/10: planifico solo los mínimos (${s.gymMin} gimnasio, ${s.runMin} running) y descarto los WOD de interés bajo.`);
  }
  if (legTired) notes.push(`Fatiga de piernas ${fatigue.leg_fatigue}/10: cambio las series por rodaje suave y evito carga de piernas el primer día.`);

  // utilidades
  const legOf = d => d ? d.items.reduce((n, x) => n + (+x.leg || 0), 0) : 0;
  const used = d => new Set(d.items.map(x => x.slot).filter(Boolean));
  const free = d => d.locked || d.rest ? 0 : Math.max(0, Math.min(d.max, d.slots.length) - d.items.length);

  function feasible(d, c, slot, fixed = false) {
    if (c.sport === 'Gimnasio' && !c.home && gymDays && !gymDays.includes(d.i)) return 'sin acceso al gimnasio ese día';
    if (d.locked || d.rest) return 'día bloqueado o de descanso';
    if (d.items.length >= d.max) return `ya hay ${d.items.length} sesión(es) ese día`;
    if (!fixed && !d.slots.includes(slot)) return 'franja no disponible';
    if (used(d).has(slot)) return 'franja ya ocupada';
    if (d.items.some(x => x.sport === c.sport)) return `ya hay una sesión de ${c.sport} ese día`;
    if (c.intensity >= 3 && d.items.some(x => x.intensity >= 3)) return 'ya hay otra sesión intensa ese día';
    if (legOf(d) + c.leg > s.maxLegPerDay) return 'superaría la carga de piernas máxima del día';
    if (legTired && d.i === startIdx && c.leg >= 2) return 'fatiga de piernas alta hoy';
    if (!fixed && c.leg >= 3 && (legOf(days[d.i - 1]) >= 3 || legOf(days[d.i + 1]) >= 3)) return 'dos días seguidos con carga alta de piernas';
    return null;
  }

  function score(d, c, slot) {
    let sc = 0; const why = [];
    if (slot === c.slotPref) { sc += 3; why.push(`franja preferida (${SLOTS[slot].label.toLowerCase()})`); }
    if (d.items.length === 0) { sc += 2; why.push('día sin otras sesiones'); }
    else { why.push(`doble sesión compatible con ${d.items.map(x => x.title).join(', ')}`); }
    const nb = legOf(days[d.i - 1]) + legOf(days[d.i + 1]);
    sc -= nb * c.leg * 0.5;
    if (c.leg >= 2 && nb <= 1) why.push('lejos de días con carga de piernas');
    const near = [d.i - 1, d.i, d.i + 1].reduce((n, j) => n + (days[j]?.items.filter(x => x.sport === c.sport).length || 0), 0);
    sc -= near * 1.5;
    if (c.kind === 'long') { if (d.i >= 5) { sc += 4; why.push('fin de semana para la tirada larga'); } }
    if (c.kind === 'series' && legOf(days[d.i - 1]) >= 3) sc -= 3;
    if (c.kind === 'series' && [d.i - 1, d.i + 1].some(j => days[j]?.items.some(x => x.kind === 'long'))) sc -= 4;
    if (c.kind === 'series' && legOf(days[d.i - 1]) < 2) why.push('llegas sin carga de piernas del día anterior');
    if (c.sport === 'Gimnasio' && !c.lower && d.items.some(x => x.leg >= 2)) why.push('tren superior: no suma carga de piernas');
    sc -= d.i * 0.01; // desempate: antes en la semana
    return { sc, why };
  }

  const placed = [];
  function put(d, c, slot, why) {
    const item = { ...c, slot, date: d.date, day: d.i, session_time: c.time || SLOTS[slot].time, rationale: why };
    d.items.push(item); placed.push(item); return item;
  }

  function place(c) {
    let best = null;
    for (const d of days) for (const slot of d.slots) {
      if (c.fixedDay != null && d.i !== c.fixedDay) continue;
      if (feasible(d, c, slot)) continue;
      const r = score(d, c, slot);
      if (!best || r.sc > best.sc) best = { d, slot, ...r };
    }
    if (!best) return false;
    put(best.d, c, best.slot, `${c.reason}. ${cap(DAY_NAMES[best.d.i])}: ${best.why.join('; ')}.`);
    return true;
  }

  function placeFixed(w) {
    const d = days[w.day];
    const c = { sport: w.sport, title: w.title || w.sport, description: w.description || '', intensity: +w.intensity || 3, leg: +(w.leg ?? (w.sport === 'HYROX' ? 3 : 2)), time: w.time || null, wod: w.id };
    const slot = slotOf(w.time) || d?.slots[0] || 'tarde';
    const err = !d ? 'día no válido' : feasible(d, c, slot, true);
    if (err) { notes.push(`No incluyo «${c.title}» (${DAY_NAMES[w.day]}): ${err}.`); return false; }
    const nb = Math.max(legOf(days[w.day - 1]), legOf(days[w.day + 1]));
    put(d, c, slot, `WOD con interés ${INTEREST[w.interest].toLowerCase()}; tiene día y hora fijos.${c.leg >= 3 && nb >= 3 ? ' Ojo: queda junto a otro día con mucha carga de piernas.' : ''}`);
    return true;
  }

  // 3. WOD de interés alto (día y hora fijos): primero, porque condicionan todo lo demás
  const activeWods = wods.filter(w => !(tired && +w.interest === 1) && w.day >= startIdx && !excluded.has(w.id));
  activeWods.filter(w => +w.interest === 3).forEach(placeFixed);

  // 4. Descanso flexible
  const restCount = () => days.filter(d => d.rest || (d.items.length === 0 && (d.max === 0 || d.slots.length === 0))).length;
  while (restCount() < s.restDaysMin) {
    const cands = days.filter(d => !d.locked && !d.rest && d.items.length === 0 && d.max > 0 && d.slots.length > 0);
    if (!cands.length) { notes.push('No queda ningún día libre para descansar: revisa la disponibilidad o los WOD.'); break; }
    const rs = d => {
      const wodHere = activeWods.some(w => w.day === d.i);
      return (wodHere ? 10 : 0) + free(d) * 0.5 - legOf(days[d.i - 1]) * 1.2 - (d.i === 6 ? 0.3 : 0);
    };
    const r = cands.sort((a, b) => rs(a) - rs(b))[0];
    r.rest = true;
    const prev = days[r.i - 1];
    notes.push(`Descanso el ${DAY_NAMES[r.i]}${prev && legOf(prev) >= 3 ? `, después de la carga de piernas del ${DAY_NAMES[prev.i]}` : r.max < 2 || r.slots.length < 2 ? ', el día con menos disponibilidad' : ''}.`);
  }

  // 5. Colas de gimnasio y running
  const rts = (routines.length ? routines : DEFAULT_ROUTINES).filter(n => !routinesDone.has(n.toLowerCase()));
  const homeQ = [
    { sport: 'Gimnasio', kind: 'gym', title: 'Fuerza en casa · tren inferior', description: 'Sin material: sentadilla búlgara, hip thrust a una pierna, zancadas, puente de glúteo, isométricos. 3–4 rondas.', lower: true, leg: 2, intensity: 2, slotPref: s.gymSlot },
    { sport: 'Gimnasio', kind: 'gym', title: 'Fuerza en casa · tren superior y core', description: 'Sin material: flexiones, fondos en silla, remo con toalla o mochila, plancha y hollow. 3–4 rondas.', lower: false, leg: 0, intensity: 2, slotPref: s.gymSlot },
  ];
  const noGym = gymDays && gymDays.length === 0;
  const gymLimited = gymDays && gymDays.length > 0;
  if (noGym) notes.push(options.homeStrength ? 'Sin gimnasio esta semana: lo sustituyo por dos sesiones de fuerza en casa sin material.' : 'Sin gimnasio esta semana: no planifico sesiones de gimnasio.');
  if (gymLimited) notes.push(`Gimnasio solo ${gymDays.map(i => DAY_NAMES[i]).join(', ')}.${options.homeStrength ? ' Lo que no quepa, en casa.' : ''}`);
  const homeHomeQ = homeQ.map(h => ({ ...h, home: true }));
  const gymQ = noGym ? (options.homeStrength ? homeHomeQ : []) : rts.map(name => ({ sport: 'Gimnasio', kind: 'gym', title: name, lower: isLower(name), leg: isLower(name) ? 3 : 0, intensity: 2, slotPref: s.gymSlot }));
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
  });

  // WOD de interés medio antes que los mínimos (tienen día y hora fijos; el resto se puede mover)
  const mediumPlaced = activeWods.filter(w => +w.interest === 2).filter(placeFixed);
  const gymMinLeft = [], runMinLeft = [];
  const runMinQ = runQ.slice(0, runMinN);
  // la tirada larga primero (quiere el fin de semana), luego gimnasio, luego el resto de running
  runMinQ.filter(c => c.kind === 'long').forEach(c => { if (!place({ ...c, reason: `Mínimo de running (${s.runMin}/semana)` })) runMinLeft.push(c); });
  for (const c of gymMinQ) if (!place({ ...c, reason: noGym ? 'Semana sin gimnasio: fuerza en casa' : `Mínimo de gimnasio (${s.gymMin}/semana)` }) && !tryHome(c)) (noGym ? notes.push(`Sin hueco para «${c.title}».`) : gymMinLeft.push(c));
  runMinQ.filter(c => c.kind !== 'long').forEach(c => { if (!place({ ...c, reason: `Mínimo de running (${s.runMin}/semana)` })) runMinLeft.push(c); });
  for (const c of gymExtraQ) if (!place({ ...c, reason: `Objetivo de gimnasio (${gymTarget}/semana)` }) && !tryHome(c)) notes.push(`Sin hueco para «${c.title}» (objetivo, no mínimo).`);
  runQ.slice(runMinN).forEach(c => { if (!place({ ...c, reason: `Objetivo de running (${runTarget}/semana)` })) notes.push(`Sin hueco para «${c.title}» (objetivo, no mínimo).`); });
  activeWods.filter(w => +w.interest === 1).forEach(placeFixed);

  if (gymMinLeft.length) (gymLimited ? notes.push(`Con tus días de gimnasio no llegas al mínimo: quedan fuera ${gymMinLeft.map(c => c.title).join(', ')}.${options.homeStrength ? '' : ' Marca «Lo que no quepa, hacerlo en casa» para cubrirlas.'}`) : notes.unshift(`⚠ No llegas al mínimo de gimnasio: faltan ${gymMinLeft.map(c => c.title).join(', ')}. Añade disponibilidad o baja el interés de algún WOD.`));
  if (runMinLeft.length) notes.unshift(`⚠ No llegas al mínimo de running: falta ${runMinLeft.map(c => c.title.toLowerCase()).join(', ')}.`);

  // 6. Kilómetros
  const runs = placed.filter(p => p.sport === 'Running');
  const kmGoal = runPlan ? runPlan.km : s.runKmTarget;
  if (runPlan) for (const r of runs) r.planned_km = r.planKm;
  else {
    const fixedKm = runs.reduce((n, r) => n + (r.kind === 'long' ? s.longRunKm : r.kind === 'series' ? s.seriesKm : 0), 0);
    const easy = runs.filter(r => r.kind === 'easy');
    const easyKm = easy.length ? Math.min(12, Math.max(5, Math.round((s.runKmTarget - runKmDone - fixedKm) / easy.length))) : 0;
    for (const r of runs) r.planned_km = r.kind === 'long' ? s.longRunKm : r.kind === 'series' ? s.seriesKm : easyKm;
  }
  const kmTotal = Math.round((runKmDone + runs.reduce((n, r) => n + r.planned_km, 0)) * 10) / 10;
  if (runs.length && Math.abs(kmTotal - kmGoal) > 3) notes.push(`Volumen de running previsto: ${kmTotal} km (objetivo de la semana ${kmGoal} km).`);
  if (runPlan) notes.unshift(...runPlan.notes);

  placed.sort((a, b) => a.day - b.day || a.session_time.localeCompare(b.session_time));
  return { minMissing: (gymLimited ? 0 : gymMinLeft.length) + runMinLeft.length > 0, mediumPlaced, sessions: placed, notes, restDays: days.filter(d => d.rest).map(d => d.i), legByDay: days.map(legOf) };
}

const cap = t => t[0].toUpperCase() + t.slice(1);
