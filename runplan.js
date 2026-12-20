// HYBRID / 27 — plan base de running hacia la Behobia (20 km, con cuestas)
// Devuelve los objetivos de una semana; el motor (planner.js) decide en qué días caen.

export const RUN_DEFAULTS = { usePlan: true, raceDate: '2027-11-07', raceGoal: '2:00:00', ref5k: '30:00', hyroxDate: '' };

const toSec = t => { const p = String(t || '').split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : NaN; };
export const fmtPace = s => { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
export const fmtTime = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const weeksBetween = (a, b) => Math.floor((new Date(b) - new Date(a)) / (7 * 864e5));
const lerp = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t));
const r05 = x => Math.round(x * 2) / 2;

export function paces(ref5k, raceGoal) {
  const p5 = toSec(ref5k) / 5;                 // s/km a ritmo de 5K
  const goal = toSec(raceGoal) / 20;           // s/km objetivo en la Behobia
  // predicción 20 km (Riegel) + ~2 % por el desnivel
  const pred = toSec(ref5k) * Math.pow(4, 1.06) * 1.02;
  return {
    easy: [p5 * 1.18, p5 * 1.27],              // rodaje / tirada larga
    tempo: p5 * 1.06,                          // umbral
    interval: p5 * 0.98,                       // series de 1 km
    race: goal,                                // ritmo objetivo Behobia
    predicted: pred,
  };
}

// Fases contando semanas que faltan para la carrera (W = 0 → semana de la carrera)
const PHASES = [
  { name: 'Base 1',      from: 99, to: 35, km: [12, 17], long: [6, 9] },
  { name: 'Base 2',      from: 34, to: 21, km: [17, 22], long: [9, 12] },
  { name: 'Desarrollo',  from: 20, to: 9,  km: [22, 28], long: [11, 15] },
  { name: 'Específica',  from: 8,  to: 3,  km: [28, 34], long: [15, 19] },
];

function quality(phase, w, pc) {
  const P = fmtPace, e = `rodaje a ${P(pc.easy[1])}–${P(pc.easy[0])}/km`;
  const opts = {
    'Base 1': [
      { title: 'Fartlek suave', d: `15 min ${e} + 6 × (1 min alegre / 2 min suave) + 10 min suave.` },
      { title: 'Rodaje con progresivos', d: `Rodaje cómodo + 6 progresivos de 80 m en llano.` },
    ],
    'Base 2': [
      { title: 'Tempo', d: `15 min suave + 2 × 8 min a ${P(pc.tempo)}/km (rec. 2 min) + 10 min suave.` },
      { title: 'Cuestas cortas', d: `15 min suave + 8 × 30 s cuesta arriba fuerte (bajar andando) + 10 min suave.` },
      { title: 'Fartlek', d: `15 min suave + 5 × (3 min a ritmo de 10K / 2 min suave) + 10 min suave.` },
    ],
    'Desarrollo': [
      { title: 'Series 1 km', d: `15 min suave + 5 × 1 km a ${P(pc.interval)}/km (rec. 2 min trote) + 10 min suave.` },
      { title: 'Cuestas largas', d: `15 min suave + 6 × 90 s cuesta arriba a esfuerzo 8/10 (bajar trotando) + 10 min suave.` },
      { title: 'Tempo', d: `15 min suave + 20–25 min continuos a ${P(pc.tempo)}/km + 10 min suave.` },
    ],
    'Específica': [
      { title: 'Ritmo Behobia', d: `15 min suave + 3 × 3 km a ${P(pc.race)}/km (rec. 3 min) + 10 min suave.` },
      { title: 'Cuestas largas', d: `15 min suave + 5 × 2 min cuesta arriba (como Gaintxurizketa / Miracruz) + 10 min suave.` },
      { title: 'Series 1 km', d: `15 min suave + 6 × 1 km a ${P(pc.interval)}/km (rec. 90 s) + 10 min suave.` },
    ],
  }[phase];
  return opts[Math.abs(w) % opts.length];
}

export function runWeek(weekStart, cfg = {}) {
  const c = { ...RUN_DEFAULTS, ...cfg };
  const pc = paces(c.ref5k, c.raceGoal);
  const P = fmtPace, easyTxt = `${P(pc.easy[1])}–${P(pc.easy[0])}/km`;
  const W = weeksBetween(weekStart, c.raceDate);
  const notes = [];
  let phase, km, longKm, q, long = null, easyDesc = `Zona 2, ${easyTxt}. Tiene que poder mantenerse una conversación.`;

  if (W < 0) {
    phase = 'Mantenimiento'; km = 15; longKm = 8; q = { title: 'Fartlek suave', d: 'Libre, por sensaciones.' };
  } else if (W === 0) {
    phase = 'Semana de carrera'; km = 30; longKm = 20;
    q = { title: 'Activación', d: `10 min suave + 4 × 1 min a ${P(pc.race)}/km + 5 min suave. Martes o miércoles.` };
    long = { title: 'Behobia-San Sebastián', d: `Salida prudente: primeros 5 km a ${P(pc.race + 10)}/km, sube Gaintxurizketa por esfuerzo y aprieta desde Miracruz.`, fixedDay: new Date(c.raceDate).getDay() === 0 ? 6 : new Date(c.raceDate).getDay() - 1 };
    notes.push('Semana de carrera: ni gimnasio de pierna ni WOD intensos desde el jueves.');
  } else if (W <= 2) {
    phase = 'Afinamiento'; km = W === 2 ? 24 : 18; longKm = W === 2 ? 12 : 8;
    q = { title: 'Ritmo Behobia', d: `15 min suave + ${W === 2 ? '2 × 3 km' : '3 × 1 km'} a ${P(pc.race)}/km + 10 min suave.` };
    notes.push('Afinamiento: baja el volumen pero mantén algo de ritmo.');
  } else {
    const ph = PHASES.find(p => W <= p.from && W >= p.to) || PHASES[0];
    const t = ph.from === 99 ? 1 - (W - ph.to) / 12 : (ph.from - W) / (ph.from - ph.to);
    phase = ph.name; km = lerp(ph.km[0], ph.km[1], t); longKm = lerp(ph.long[0], ph.long[1], t);
    q = quality(ph.name, W, pc);
    if (W % 8 === 5) q = { title: 'Test 5K', d: '15 min suave + 5 km a tope en llano + 10 min suave. Apunta solo los 5 km del test (distancia y tiempo): la app actualiza tus ritmos.', test: true };
    if (W === 3) { km = 28; longKm = 16; }
    else if (W % 4 === 0) { km *= 0.75; longKm -= 2; phase += ' · descarga'; notes.push('Semana de descarga (−25 %): absorbe el trabajo de las anteriores.'); }
  }

  // Bloque HYROX: 3 semanas previas, semana de la competición y semana posterior
  if (c.hyroxDate) {
    const H = weeksBetween(weekStart, c.hyroxDate);
    if (H >= 1 && H <= 3) {
      q = { title: 'Series HYROX', d: `15 min suave + 5–6 × 1 km a ritmo HYROX (${P(pc.tempo)}/km aprox.) con 1 min de recuperación (en carrera irá una estación entre cada km) + 10 min suave.` };
      notes.push(`Bloque HYROX (faltan ${H} semana${H > 1 ? 's' : ''}): la calidad pasa a kilómetros a ritmo de competición.`);
    } else if (H === 0) {
      km *= 0.5; longKm = Math.min(longKm, 6); q = { title: 'Activación', d: '20 min suave + 4 × 1 min alegre.' };
      notes.push('Semana de HYROX: añade la competición como WOD de interés alto; el running queda en mínimos.');
    } else if (H === -1) {
      km *= 0.6; longKm = Math.min(longKm, 8); q = { title: 'Rodaje con progresivos', d: 'Solo si las piernas están recuperadas.' };
      notes.push('Semana posterior al HYROX: recuperación.');
    }
  }

  km = r05(km); longKm = r05(longKm);
  const qKm = W === 0 || q.title === 'Activación' || q.test ? 5 : r05(Math.max(4, km * 0.3));
  const easyKm = r05(Math.max(4, km - longKm - qKm));
  km = longKm + qKm + easyKm;
  return {
    W, phase, km, notes, paces: pc,
    long: long ? { ...long, km: longKm } : { title: 'Tirada larga', d: `Ritmo cómodo, ${easyTxt}.${W <= 20 && W > 2 ? ' Busca un recorrido con alguna cuesta.' : ''}`, km: longKm },
    quality: { title: q.title, d: q.d, km: qKm },
    easy: { title: 'Rodaje suave', d: easyDesc, km: easyKm },
  };
}

// ---------- Datos reales ----------
export const parseTime = t => {
  const p = String(t || '').trim().split(':').map(Number);
  if (p.some(isNaN) || !p.length || !p[0] && p.length === 1) return null;
  return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : p[0] * 60;
};
export const paceOf = r => r.actual_km > 0 && r.actual_seconds > 0 ? r.actual_seconds / r.actual_km : null;
const isTest = r => /test\s*5\s*k/i.test(r.title || '');

// Marca de 5K vigente: el test más reciente registrado; si no hay, la de ajustes
export function current5k(cfg, runs) {
  const tests = runs.filter(r => isTest(r) && r.actual_km >= 4.8 && r.actual_km <= 5.5 && r.actual_seconds > 0)
    .sort((a, b) => b.session_date.localeCompare(a.session_date));
  if (!tests.length) return { ref5k: cfg.ref5k, from: null };
  const t = tests[0], sec = t.actual_seconds * 5 / t.actual_km;
  return { ref5k: fmtPace(sec), from: t.session_date };
}

const addDays = (d, n) => { const x = new Date(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

function weekStats(runs, ws) {
  const we = addDays(ws, 6), rs = runs.filter(r => r.session_date >= ws && r.session_date <= we);
  const planned = rs.reduce((n, r) => n + (+r.planned_km || 0), 0);
  const ok = r => r.status === 'completed' || r.status === 'adapted';
  const done = rs.filter(ok).reduce((n, r) => n + (+(r.actual_km ?? r.planned_km) || 0), 0);
  const long = rs.find(r => /larga|behobia/i.test(r.title || ''));
  return { planned, done, ratio: planned ? done / planned : null, longMissed: long ? !ok(long) : false, n: rs.length };
}

/**
 * Plan de la semana ajustado a lo que has hecho.
 *  runs     sesiones de running (con actual_km / actual_seconds / rpe) de las últimas semanas
 *  recovery registros de recuperación de los últimos 7 días
 */
export function adaptedWeek(weekStart, cfg, runs = [], recovery = [], fatigueLimit = 7) {
  const c = { ...RUN_DEFAULTS, ...cfg };
  const cur = current5k(c, runs);
  const rp = runWeek(weekStart, { ...c, ref5k: cur.ref5k });
  rp.ref5k = cur.ref5k; rp.ref5kFrom = cur.from;
  const adj = [];
  const w1 = weekStats(runs, addDays(weekStart, -7)), w2 = weekStats(runs, addDays(weekStart, -14));
  const prev = runWeek(addDays(weekStart, -7), { ...c, ref5k: cur.ref5k });
  const pct = x => `${Math.round(x * 100)} %`;

  if (rp.W > 2) {
    let km = rp.km, long = rp.long.km;
    if (w1.ratio !== null && w2.ratio !== null && w1.ratio < 0.7 && w2.ratio < 0.7) {
      km = Math.min(km, prev.km * 0.75); long = Math.min(long, prev.long.km * 0.8);
      adj.push(`Dos semanas por debajo del 70 % (${pct(w2.ratio)} y ${pct(w1.ratio)}): adelanto una descarga.`);
    } else if (w1.ratio !== null && (w1.ratio < 0.7 || w1.longMissed)) {
      km = Math.min(km, prev.km); long = Math.min(long, prev.long.km);
      adj.push(w1.ratio < 0.7 ? `La semana pasada hiciste ${Math.round(w1.done * 10) / 10} de ${Math.round(w1.planned * 10) / 10} km (${pct(w1.ratio)}): repito volumen en vez de subir.` : 'La semana pasada no hiciste la tirada larga: la repito con la misma distancia.');
    } else if (w1.ratio !== null && w1.ratio >= 0.9) {
      adj.push(`Semana pasada cumplida (${pct(w1.ratio)}): sigue la progresión.`);
    }
    const fat = recovery.filter(r => r.fatigue != null);
    const avg = fat.length ? fat.reduce((n, r) => n + +r.fatigue, 0) / fat.length : null;
    if (avg !== null && avg >= fatigueLimit) { km *= 0.85; adj.push(`Fatiga media de los últimos días ${avg.toFixed(1)}/10: bajo el volumen un 15 %.`); }
    if (km !== rp.km || long !== rp.long.km) {
      long = r05(long);
      const easy = r05(Math.max(3, km - long - rp.quality.km));
      rp.long.km = long; rp.easy.km = easy; rp.km = long + easy + rp.quality.km;
    }
  }

  // Ritmos reales de las dos últimas semanas
  const recent = runs.filter(r => r.session_date >= addDays(weekStart, -14) && r.session_date < weekStart && paceOf(r));
  const easyRuns = recent.filter(r => /rodaje|larga/i.test(r.title || '') && !/progresiv/i.test(r.title || ''));
  if (easyRuns.length >= 2) {
    const ep = easyRuns.reduce((n, r) => n + paceOf(r), 0) / easyRuns.length;
    const rpe = easyRuns.filter(r => r.rpe).map(r => +r.rpe);
    const avgRpe = rpe.length ? rpe.reduce((a, b) => a + b, 0) / rpe.length : null;
    if (ep < rp.paces.easy[0] - 10) adj.push(`Tus rodajes van a ${fmtPace(ep)}/km, más rápido que tu zona fácil (${fmtPace(rp.paces.easy[1])}–${fmtPace(rp.paces.easy[0])}). ${avgRpe !== null && avgRpe <= 5 ? 'Con esfuerzo bajo: puede que estés en mejor forma; el próximo test 5K lo confirmará.' : 'Baja el ritmo: el rodaje es para sumar volumen, no para cansarte.'}`);
    else if (ep > rp.paces.easy[1] + 20 && avgRpe !== null && avgRpe >= 7) adj.push(`Rodajes lentos (${fmtPace(ep)}/km) con esfuerzo alto (${avgRpe.toFixed(1)}/10): señal de fatiga. Prioriza dormir y no fuerces la calidad.`);
    else adj.push(`Ritmo medio de rodaje reciente: ${fmtPace(ep)}/km, dentro de tu zona.`);
  }
  const hard = recent.filter(r => r.rpe >= 9 && !isTest(r));
  if (hard.length >= 2) adj.push(`${hard.length} sesiones con esfuerzo 9–10 en dos semanas: demasiadas. Los rodajes deberían quedarse en 4–6.`);
  if (cur.from) adj.unshift(`Ritmos calculados con tu test 5K del ${cur.from.slice(8)}/${cur.from.slice(5, 7)} (${cur.ref5k}).`);

  rp.adjustments = adj;
  rp.notes = [...adj.filter(a => !a.startsWith('Ritmo medio') && !a.startsWith('Ritmos calculados') && !a.startsWith('Semana pasada cumplida')), ...rp.notes];
  return rp;
}
