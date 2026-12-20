// HYBRID / 27 — plan base de running por objetivos (cualquier distancia, carreras A y B, HYROX)
// Devuelve los objetivos de una semana; el motor (planner.js) decide en qué días caen.

export const RUN_DEFAULTS = { usePlan: true, raceDate: '2027-11-07', raceGoal: '2:00:00', ref5k: '30:00', hyroxDate: '' };
export const DISTANCES = { 5: '5K', 10: '10K', 15: '15K', 20: '20K', 21.1: 'Media maratón', 42.2: 'Maratón' };

const toSec = t => { const p = String(t || '').split(':').map(Number); return p.length === 3 ? p[0] * 3600 + p[1] * 60 + p[2] : p.length === 2 ? p[0] * 60 + p[1] : NaN; };
export const fmtPace = s => { s = Math.round(s); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
export const fmtTime = s => { s = Math.round(s); const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return `${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
const weeksBetween = (a, b) => Math.floor((new Date(b) - new Date(a)) / (7 * 864e5));
const lerp = (a, b, t) => a + (b - a) * Math.min(1, Math.max(0, t));
const r05 = x => Math.round(x * 2) / 2;
const addD = (d, n) => { const x = new Date(d); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };

// Objetivos: si no hay lista, se construye a partir de los ajustes antiguos (Behobia + HYROX)
export function goalsOf(cfg = {}) {
  if (Array.isArray(cfg.goals)) return cfg.goals;
  const g = [{ id: 'behobia', type: 'race', name: 'Behobia-San Sebastián', date: cfg.raceDate || RUN_DEFAULTS.raceDate, distance: 20, elevation: 226, goal: cfg.raceGoal || RUN_DEFAULTS.raceGoal, priority: 'A' }];
  if (cfg.hyroxDate) g.push({ id: 'hyrox', type: 'hyrox', name: 'HYROX', date: cfg.hyroxDate, priority: 'B' });
  return g;
}

// Volumen pico y tirada larga máxima según distancia (escala ajustada a tu nivel actual)
function peakFor(d, elev = 0) {
  const base = d <= 5 ? { km: 25, long: 10 } : d <= 10 ? { km: 30, long: 14 } : d <= 15 ? { km: 32, long: 17 } : d <= 21.1 ? { km: 34, long: 19 } : d <= 30 ? { km: 42, long: 24 } : { km: 50, long: 30 };
  return elev >= 800 ? { km: base.km * 0.9, long: base.long * 0.85 } : base;   // trail: menos km, más desnivel
}
const taperWeeks = d => d <= 10 ? 1 : d <= 21.1 ? 2 : 3;

export function paces(ref5k, goal) {
  const p5 = toSec(ref5k) / 5;
  const dist = +goal?.distance || 20, elev = +goal?.elevation || 0;
  const goalSec = toSec(goal?.goal || goal?.raceGoal);
  const pred = toSec(ref5k) * Math.pow(dist / 5, 1.06) * (1 + elev * 0.0001);
  return {
    easy: [p5 * 1.18, p5 * 1.27], tempo: p5 * 1.06, interval: p5 * 0.98,
    race: isNaN(goalSec) ? pred / dist : goalSec / dist,
    predicted: pred, distance: dist, goalSec: isNaN(goalSec) ? null : goalSec,
  };
}

const PHASES = [
  { name: 'Base 1',     from: 99, to: 35, km: [0.42, 0.5],  long: [0.33, 0.47] },
  { name: 'Base 2',     from: 34, to: 21, km: [0.5, 0.65],  long: [0.47, 0.63] },
  { name: 'Desarrollo', from: 20, to: 9,  km: [0.65, 0.82], long: [0.58, 0.79] },
  { name: 'Específica', from: 8,  to: 3,  km: [0.82, 1],    long: [0.79, 1] },
];

function quality(phase, w, pc, g) {
  const P = fmtPace, e = `rodaje a ${P(pc.easy[1])}–${P(pc.easy[0])}/km`, d = +g.distance, hills = (+g.elevation || 0) >= 150;
  const behobia = /behobia/i.test(g.name || '');
  const rp = d <= 5 ? `5 × 1 km a ${P(pc.race)}/km (rec. 90 s)` : d <= 10 ? `4 × 2 km a ${P(pc.race)}/km (rec. 2 min)` : d <= 21.1 ? `3 × 3 km a ${P(pc.race)}/km (rec. 3 min)` : `2 × 6 km a ${P(pc.race)}/km (rec. 3 min)`;
  const opts = {
    'Base 1': [
      { title: 'Fartlek suave', d: `15 min ${e} + 6 × (1 min alegre / 2 min suave) + 10 min suave.` },
      { title: 'Rodaje con progresivos', d: `Rodaje cómodo + 6 progresivos de 80 m en llano.` },
    ],
    'Base 2': [
      { title: 'Tempo', d: `15 min suave + 2 × 8 min a ${P(pc.tempo)}/km (rec. 2 min) + 10 min suave.` },
      hills ? { title: 'Cuestas cortas', d: `15 min suave + 8 × 30 s cuesta arriba fuerte (bajar andando) + 10 min suave.` } : { title: 'Series cortas', d: `15 min suave + 8 × 400 m a ${P(pc.interval - 8)}/km (rec. 90 s) + 10 min suave.` },
      { title: 'Fartlek', d: `15 min suave + 5 × (3 min a ritmo de 10K / 2 min suave) + 10 min suave.` },
    ],
    'Desarrollo': [
      { title: 'Series 1 km', d: `15 min suave + 5 × 1 km a ${P(pc.interval)}/km (rec. 2 min trote) + 10 min suave.` },
      hills ? { title: 'Cuestas largas', d: `15 min suave + 6 × 90 s cuesta arriba a esfuerzo 8/10 (bajar trotando) + 10 min suave.` } : { title: 'Series 800 m', d: `15 min suave + 6 × 800 m a ${P(pc.interval - 5)}/km (rec. 2 min) + 10 min suave.` },
      { title: 'Tempo', d: `15 min suave + ${d >= 21 ? '25–30' : '20–25'} min continuos a ${P(pc.tempo)}/km + 10 min suave.` },
    ],
    'Específica': [
      { title: 'Ritmo carrera', d: `15 min suave + ${rp} + 10 min suave.` },
      hills ? { title: 'Cuestas largas', d: `15 min suave + 5 × 2 min cuesta arriba${behobia ? ' (como Gaintxurizketa / Miracruz)' : ''} + 10 min suave.` } : { title: 'Series 1 km', d: `15 min suave + 6 × 1 km a ${P(pc.interval)}/km (rec. 90 s) + 10 min suave.` },
      { title: d >= 21 ? 'Tempo largo' : 'Series 1 km', d: d >= 21 ? `15 min suave + 35 min a ${P(pc.tempo + 8)}/km + 10 min suave.` : `15 min suave + 6 × 1 km a ${P(pc.interval)}/km (rec. 90 s) + 10 min suave.` },
    ],
  }[phase];
  return opts[Math.abs(w) % opts.length];
}

// Cómo hacer cada sesión de calidad al aire libre y en cinta (velocidades calculadas con tus ritmos)
const kmh = pace => (3600 / pace).toFixed(1).replace('.', ',');
export function howTo(title, pc) {
  const t = (title || '').toLowerCase(), E = kmh(pc.easy[1]), Ef = kmh(pc.easy[0]), I = kmh(pc.interval), T = kmh(pc.tempo), R = kmh(pc.race);
  const tip = 'Truco cinta: sube la velocidad unos 10 s antes de empezar cada bloque, porque tarda en acelerar. Pon siempre 1 % de inclinación.';
  if (/test/.test(t)) return { fuera: 'En pista (12,5 vueltas) o en un recorrido llano y medido. Empieza unos segundos por debajo de tu ritmo y aprieta en el último km.', cinta: `Empieza a ${kmh(pc.interval / 0.98 * 1.02)} km/h y sube 0,2–0,3 km/h cada km si vas bien. En cinta suele salir algo más rápido que en la calle.` };
  if (/serie|hyrox/.test(t)) return { fuera: 'Mejor en pista: 1 km son 2,5 vueltas, 800 m son 2 y 400 m es 1. Si no tienes pista, busca un tramo llano y usa la vuelta automática del reloj. Recupera trotando muy suave.', cinta: `Series a ${/hyrox/.test(t) ? T : I} km/h y recuperación a ${E} km/h o caminando. ${tip}` };
  if (/cuesta/.test(t)) return { fuera: 'Busca una cuesta del 4–8 % de 150–300 m. Sube con pasos cortos, braceo activo y tronco erguido; baja andando o trotando muy suave.', cinta: `Inclinación del 6–8 % a ${Ef} km/h o la velocidad que te dé un esfuerzo 8/10. Recupera bajando a 1 % y trotando suave.` };
  if (/tempo|ritmo carrera|ritmo behobia/.test(t)) return { fuera: 'Recorrido llano y sin semáforos. Fíjate en el ritmo medio del bloque, no en el instantáneo del reloj.', cinta: `Bloques a ${/ritmo/.test(t) ? R : T} km/h al 1 %. Si se te hace largo, divídelo en bloques de 8–10 min con 1 min suave.` };
  if (/fartlek/.test(t)) return { fuera: 'Haz los cambios por tiempo con el reloj, donde caigan. Los rápidos, a ritmo de 10K: puedes decir frases cortas, no conversar.', cinta: `Alterna ${I} km/h en los rápidos y ${E} km/h en los suaves.` };
  if (/progresiv/.test(t)) return { fuera: 'Progresivos en llano: empieza suave y acelera poco a poco hasta un ritmo rápido pero controlado, sin esprintar. Vuelve andando.', cinta: `4–6 × 20 s subiendo hasta ${I} km/h y bajando de nuevo a ${E} km/h.` };
  if (/activaci/.test(t)) return { fuera: 'Muy suave, solo para soltar piernas. Los cambios cortos, alegres pero sin cansarte.', cinta: `${E} km/h y cambios de 1 min a ${R} km/h.` };
  return null;
}

const dayIdx = date => { const g = new Date(date + 'T12:00').getDay(); return g === 0 ? 6 : g - 1; };

export function runWeek(weekStart, cfg = {}) {
  const c = { ...RUN_DEFAULTS, ...cfg };
  const goals = goalsOf(c).filter(g => g.date).sort((a, b) => a.date.localeCompare(b.date));
  const races = goals.filter(g => g.type !== 'hyrox');
  const weekEnd = addD(weekStart, 6);
  const target = races.find(g => g.priority === 'A' && g.date >= weekStart) || null;
  const pc = paces(c.ref5k, target || races[races.length - 1] || { distance: 20, goal: c.raceGoal });
  const P = fmtPace, easyTxt = `${P(pc.easy[1])}–${P(pc.easy[0])}/km`;
  const notes = [];
  let phase, km, longKm, q, long = null, W = target ? weeksBetween(weekStart, target.date) : null, normal = false;
  const recentA = races.filter(g => g.date < weekStart && weeksBetween(g.date, weekStart) <= 1 && g.priority === 'A').pop();

  if (target) {
    const pk = peakFor(+target.distance, +target.elevation), tw = taperWeeks(+target.distance);
    if (W === 0) {
      phase = 'Semana de carrera'; longKm = +target.distance; km = longKm + 9;
      q = { title: 'Activación', d: `10 min suave + 4 × 1 min a ${P(pc.race)}/km + 5 min suave. Dos o tres días antes.` };
      long = { title: target.name || 'Carrera', d: `${DISTANCES[target.distance] || target.distance + ' km'}${target.goal ? ` · objetivo ${target.goal} (${P(pc.race)}/km)` : ''}. Sal prudente los primeros km y aprieta en el último tercio.`, fixedDay: dayIdx(target.date) };
      notes.push('Semana de carrera: ni pierna pesada ni WOD intensos en los 3 días previos.');
    } else if (W <= tw) {
      phase = 'Afinamiento'; const f = W === 1 ? 0.55 : W === 2 ? 0.7 : 0.8;
      km = pk.km * f; longKm = pk.long * (W === 1 ? 0.45 : 0.65);
      q = { title: 'Ritmo carrera', d: `15 min suave + ${W === 1 ? '3 × 1 km' : '2 × 3 km'} a ${P(pc.race)}/km + 10 min suave.` };
      notes.push('Afinamiento: baja el volumen pero mantén algo de ritmo.');
    } else {
      const ph = PHASES.find(p => W <= p.from && W >= p.to) || PHASES[0];
      const t = ph.from === 99 ? 1 - (W - ph.to) / 12 : (ph.from - W) / (ph.from - ph.to);
      phase = ph.name; km = pk.km * lerp(ph.km[0], ph.km[1], t); longKm = pk.long * lerp(ph.long[0], ph.long[1], t);
      q = quality(ph.name, W, pc, target); normal = true;
      if (W % 8 === 5) q = { title: 'Test 5K', d: '15 min suave + 5 km a tope en llano + 10 min suave. Apunta solo los 5 km del test (distancia y tiempo): la app actualiza tus ritmos.', test: true };
      if (W === tw + 1) { km = pk.km * 0.85; longKm = pk.long * 0.85; }
      else if (W % 4 === 0) { km *= 0.75; longKm -= 2; phase += ' · descarga'; notes.push('Semana de descarga (−25 %): absorbe el trabajo de las anteriores.'); }
    }
  } else {
    phase = 'Mantenimiento'; km = 15; longKm = 8; q = { title: 'Fartlek suave', d: 'Libre, por sensaciones.' }; normal = true;
    notes.push(races.length ? 'No hay ninguna carrera principal por delante: mantenimiento. Añade un objetivo para volver a planificar.' : 'Sin objetivos: mantenimiento. Añade una carrera en «Mis objetivos».');
  }

  // Recuperación tras una carrera principal (2 semanas)
  if (recentA && W !== 0) {
    const wa = weeksBetween(recentA.date, weekStart) + 1; const f = wa <= 1 ? 0.5 : 0.7;
    km = Math.min(km, 30) * f; longKm = Math.min(longKm, 12) * f; q = { title: 'Rodaje con progresivos', d: 'Solo si las piernas responden. Si no, rodaje suave.' }; normal = false;
    phase = `Recuperación tras ${recentA.name}`; notes.unshift(`Semana ${wa} después de ${recentA.name}: recuperación antes de volver a cargar.`);
  }

  // Carreras secundarias (B) dentro de esta semana o la anterior
  const bThis = races.find(g => g.priority === 'B' && g.date >= weekStart && g.date <= weekEnd);
  const bPrev = races.find(g => g.priority === 'B' && g.date < weekStart && g.date >= addD(weekStart, -7));
  if (bThis && W !== 0) {
    km *= 0.8; normal = false;
    const asLong = +bThis.distance >= longKm * 0.7;
    const raceItem = { title: bThis.name || 'Carrera', d: `Carrera secundaria (${DISTANCES[bThis.distance] || bThis.distance + ' km'}). Disfrútala; cuenta como ${asLong ? 'tirada larga' : 'sesión de calidad'}.`, fixedDay: dayIdx(bThis.date), km: +bThis.distance };
    if (asLong) { long = raceItem; longKm = +bThis.distance; if (q.test) q = { title: 'Rodaje con progresivos', d: 'Suave: el domingo corres.' }; } else { q = raceItem; }
    notes.push(`Esta semana corres ${bThis.name}: semana algo más suave y la carrera sustituye a la ${asLong ? 'tirada larga' : 'sesión de calidad'}.`);
  } else if (bPrev) {
    km *= +bPrev.distance >= 15 ? 0.75 : 0.85; normal = false;
    if (+bPrev.distance >= 15) q = { title: 'Rodaje con progresivos', d: 'Recuperación de la carrera: sin calidad esta semana.' };
    notes.push(`Semana después de ${bPrev.name}: algo más suave.`);
  }

  // Bloques de HYROX
  for (const h of goals.filter(g => g.type === 'hyrox')) {
    const H = weeksBetween(weekStart, h.date);
    if (H >= 1 && H <= 3 && !q.fixedDay && !q.test) {
      q = { title: 'Series HYROX', d: `15 min suave + 5–6 × 1 km a ritmo HYROX (${P(pc.tempo)}/km aprox.) con 1 min de recuperación (en carrera irá una estación entre cada km) + 10 min suave.` };
      notes.push(`Bloque ${h.name || 'HYROX'} (faltan ${H} semana${H > 1 ? 's' : ''}): la calidad pasa a kilómetros a ritmo de competición.`);
    } else if (H === 0) {
      km *= 0.5; longKm = Math.min(longKm, 6); q = { title: 'Activación', d: '20 min suave + 4 × 1 min alegre.' }; normal = false;
      notes.push(`Semana de ${h.name || 'HYROX'}: la competición va fija en su día y el running queda en mínimos.`);
    } else if (H === -1) {
      km *= 0.6; longKm = Math.min(longKm, 8); q = { title: 'Rodaje con progresivos', d: 'Solo si las piernas están recuperadas.' }; normal = false;
      notes.push(`Semana posterior a ${h.name || 'HYROX'}: recuperación.`);
    }
  }

  { const h = !q.fixedDay && howTo(q.title, pc); if (h) q = { ...q, d: `${q.d}\n\nAl aire libre: ${h.fuera}\nEn cinta: ${h.cinta}` }; }
  km = r05(km); longKm = r05(longKm);
  const qKm = q.km ?? (W === 0 || q.title === 'Activación' || q.test ? 5 : r05(Math.max(4, km * 0.3)));
  const easyKm = r05(Math.max(4, km - longKm - qKm));
  km = longKm + qKm + easyKm;
  return {
    W, phase, km, notes, paces: pc, goal: target, normal,
    long: long ? { ...long, km: longKm } : { title: 'Tirada larga', d: `Ritmo cómodo, ${easyTxt}.${(+target?.elevation || 0) >= 150 && W > 2 ? ' Busca un recorrido con alguna cuesta.' : ''}`, km: longKm },
    quality: { title: q.title, d: q.d, km: qKm, fixedDay: q.fixedDay },
    easy: { title: 'Rodaje suave', d: `Zona 2, ${easyTxt}. Tiene que poder mantenerse una conversación.`, km: easyKm },
  };
}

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

  if (rp.normal) {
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
    // No subir de golpe respecto a lo que de verdad estás corriendo
    const hist = [w1, w2].filter(w => w.ratio !== null).map(w => w.done);
    if (hist.length) { const cap = Math.max(...hist) * 1.2 + 2; if (km > cap) { km = cap; adj.push(`Limito el volumen a ${Math.round(cap)} km: no conviene subir más de un 20 % sobre lo que has corrido últimamente.`); } }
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
