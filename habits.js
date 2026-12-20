// HYBRID / 27 — constancia: plan B y racha de semanas

const KEY_EX = {
  posterior: ['Empuje de caderas', 'Peso muerto rumano', 'Abducción de cadera'],
  quads: ['Prensa', 'Sentadilla búlgara', 'Aducción de cadera'],
  pull: ['Jalón al pecho', 'Remo sentado', 'Curl de bíceps'],
  push: ['Press de banca', 'Press de hombros', 'Extensión de tríceps'],
  core: ['Plancha', 'Hollow', 'Pallof press'],
};

/** Versión corta de una sesión para un día sin tiempo o sin energía */
export function planB(r, routines = []) {
  const t = (r.title || '').toLowerCase();
  if (r.sport === 'Running') {
    if (/larga|behobia/.test(t)) { const km = Math.max(4, Math.round((+r.planned_km || 8) * 0.6)); return { km, leg: 1, intensity: 1, text: `Tirada corta: ${km} km a ritmo fácil. Mejor algo de volumen que nada.` }; }
    if (/serie|tempo|ritmo|cuesta|fartlek|test|progresiv|calidad/.test(t)) return { km: 3.5, leg: 1, intensity: 1, text: '20–25 min de rodaje suave + 4 progresivos de 15 s. Mantienes el hábito sin el desgaste de la calidad.' };
    return { km: 3, leg: 1, intensity: 1, text: '20 min muy suaves (unos 3 km). Si a los 10 min te sientes bien, termina el rodaje previsto.' };
  }
  if (r.sport === 'Gimnasio') {
    const rt = routines.find(x => x.name.toLowerCase() === t);
    const mus = rt?.muscles?.length ? rt.muscles : ['posterior'];
    const ex = [...new Set(mus.flatMap(m => KEY_EX[m] || []))].slice(0, 3);
    return { leg: mus.some(m => m === 'quads' || m === 'posterior') ? 2 : 0, intensity: 1, text: `Versión exprés (25 min): ${ex.join(', ')}. 3 series de cada, dejando 2–3 repeticiones en reserva. Calentamiento corto y fuera.` };
  }
  if (r.sport === 'CrossFit' || r.sport === 'HYROX') return { leg: 1, intensity: 1, text: 'Escala el WOD: la mitad de rondas o de tiempo y la carga al 60–70 %. Si no puedes ir al box: EMOM 20 min suave (remo o bici 10 cal / 10 sentadillas / 8 flexiones).' };
  const m = /(\d+)\s*min/.exec(r.description || '');
  return { leg: 0, intensity: 1, text: `Versión corta: ${m ? Math.round(+m[1] / 2) : 20} min a intensidad suave.` };
}

const monday = d => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x.toISOString().slice(0, 10); };
const ok = r => r.status === 'completed' || r.status === 'adapted';

/**
 * Racha de semanas cumplidas (≥ 70 % de las sesiones planificadas).
 * Las semanas sin nada planificado (vacaciones) ni suman ni rompen la racha.
 */
export function weekStreak(rows, todayStr, threshold = 0.7) {
  const byWeek = {};
  for (const r of rows) (byWeek[monday(r.session_date)] ||= []).push(r);
  const thisW = monday(todayStr);
  const weeks = Object.keys(byWeek).filter(w => w < thisW).sort().reverse();
  const good = w => { const rs = byWeek[w]; return rs.length && rs.filter(ok).length / rs.length >= threshold; };
  let streak = 0;
  for (const w of weeks) { if (good(w)) streak++; else break; }
  let best = 0, run = 0;
  for (const w of [...weeks].reverse()) { if (good(w)) best = Math.max(best, ++run); else run = 0; }
  const cur = byWeek[thisW] || [], done = cur.filter(ok).length, need = Math.max(0, Math.ceil(cur.length * threshold) - done);
  return { streak, best: Math.max(best, streak), cur: { total: cur.length, done, need, achieved: cur.length > 0 && need === 0 } };
}
