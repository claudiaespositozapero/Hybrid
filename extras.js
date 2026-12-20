// HYBRID / 27 — actividades extra: natación (con entrenamiento generado), monte, caminata, bici, movilidad

export const EXTRA_TYPES = {
  'Natación':  { color: '#7cc6e8', icon: 'swim' },
  'HYROX':     { color: '#edc66e', icon: 'heart' },
  'Monte':     { color: '#c9a77c', icon: 'mountain' },
  'Caminata':  { color: '#9fb8a5', icon: 'walk' },
  'Bici':      { color: '#e8d27c', icon: 'bike' },
  'Movilidad': { color: '#d7a8d8', icon: 'stretch' },
};
export const EXTRA_INTENSITY = { 1: 'Suave', 2: 'Moderada', 3: 'Intensa' };
export const GENERATED = ['Natación', 'HYROX'];
export const HYROX_FOCUS = { simulacro: 'Simulacro', comprometido: 'Running comprometido', estaciones: 'Estaciones' };
export const HYROX_EQUIP = { remo: 'Remo', ski: 'SkiErg', trineo: 'Trineo', balon: 'Balón medicinal', cinta: 'Cinta', pesas: 'Mancuernas / kettlebells' };
export const HYROX_EQUIP_DEFAULT = ['remo', 'cinta', 'pesas'];
export const SWIM_FOCUS = { recuperacion: 'Recuperación', tecnica: 'Técnica', aerobico: 'Aeróbico' };

// Caminata en cinta: ecuación del ACSM (VO2 = 0,1·v + 1,8·v·pendiente + 3,5; v en m/min)
export function walkLoad(incline = 0, speed = 5, minutes = 30) {
  const v = (+speed || 5) * 1000 / 60, g = (+incline || 0) / 100;
  const met = (0.1 * v + 1.8 * v * g + 3.5) / 3.5;
  const intensity = met >= 7 ? 3 : met >= 4.5 ? 2 : 1;
  const leg = (+incline >= 10 && minutes >= 30) || minutes >= 120 ? 2 : +incline >= 5 || minutes >= 60 ? 1 : 0;
  return { met: Math.round(met * 10) / 10, intensity, leg };
}

// carga estimada de cada extra
export function extraLoad(type, intensity = 1, elevation = 0, minutes = 60, incline = null, speed = null) {
  const i = +intensity || 1;
  switch (type) {
    case 'Natación':  return { leg: 0, intensity: i, muscles: i >= 3 ? ['pull', 'push'] : [] };
    case 'HYROX':     return { leg: 3, intensity: Math.max(2, i), muscles: ['quads', 'posterior', 'pull', 'push'] };
    case 'Monte':     return { leg: elevation >= 800 || minutes >= 240 ? 3 : 2, intensity: Math.max(2, i), muscles: ['quads', 'posterior'] };
    case 'Caminata':  { if (incline != null && incline !== '') { const w = walkLoad(incline, speed, minutes); return { leg: w.leg, intensity: w.intensity, muscles: [] }; } return { leg: minutes >= 120 || i >= 2 ? 1 : 0, intensity: i >= 2 ? 2 : 1, muscles: [] }; }
    case 'Bici':      return { leg: i >= 2 ? 2 : 1, intensity: i, muscles: i >= 2 ? ['quads'] : [] };
    default:          return { leg: 0, intensity: 1, muscles: [] };
  }
}

const pick = (arr, seed) => arr[Math.abs(seed) % arr.length];
const DRILLS = ['un solo brazo (25 dcha / 25 izda)', 'catch-up (un brazo espera al otro)', 'puños cerrados', '6 patadas + 1 brazada', 'dedos arrastrando por el agua', 'respiración cada 3 y cada 5'];

/** Entrenamiento de natación por minutos y enfoque. seed cambia la variante. */
export function swimWorkout(minutes = 45, focus = 'aerobico', seed = Date.now()) {
  const total = Math.round(minutes * 36 / 50) * 50;          // ~2:45/100 m incluyendo descansos
  const warm = minutes >= 40 ? 300 : 200, cool = minutes >= 40 ? 200 : 100;
  let main = Math.max(200, total - warm - cool - 200), lines = [];
  lines.push(`Calentamiento ${warm} m: ${warm / 2} crol suave + ${warm / 2} alternando espalda y braza.`);
  lines.push(`Técnica 4 × 50 m: ${pick(DRILLS, seed)} (25 m) + crol (25 m). Descanso 20 s.`);
  if (focus === 'tecnica') {
    const n = Math.max(4, Math.round(main / 50));
    lines.push(`Principal ${n} × 50 m alternando ejercicios: ${[pick(DRILLS, seed + 1), pick(DRILLS, seed + 2), pick(DRILLS, seed + 3)].join(', ')}. Descanso 20 s. Prioriza alargar la brazada, no la velocidad.`);
  } else if (focus === 'recuperacion') {
    lines.push(`Principal ${main} m continuos muy suaves (esfuerzo 3/10), cambiando de estilo cada 100 m. Si las piernas están cargadas, usa pull-buoy y no patees.`);
  } else {
    const v = seed % 3;
    if (v === 0) { const n = Math.max(3, Math.round(main / 100)); lines.push(`Principal ${n} × 100 m crol a ritmo cómodo-constante (esfuerzo 6/10). Descanso 20 s.`); }
    else if (v === 1) { const blocks = main >= 1000 ? [100, 200, 300, 200, 100] : main >= 600 ? [100, 200, 200, 100] : [100, 200, 100]; lines.push(`Principal pirámide ${blocks.join('-')} m crol (esfuerzo 6/10). Descanso 30 s entre bloques.`); }
    else { const n = Math.max(2, Math.round(main / 200)); lines.push(`Principal ${n} × 200 m: 150 crol + 50 espalda. Descanso 30 s.`); }
  }
  lines.push(`Vuelta a la calma ${cool} m muy suave.`);
  return { title: `Natación · ${SWIM_FOCUS[focus] || 'Aeróbico'}`, description: `≈ ${total} m · ${minutes} min\n` + lines.join('\n'), km: total / 1000 };
}

export function extraTemplate(x) {
  const m = +x.minutes || 60;
  switch (x.type) {
    case 'HYROX': return hyroxWorkout(m, x.focus || 'comprometido', x.equip || HYROX_EQUIP_DEFAULT, x.seed ?? Date.now());
    case 'Natación': return swimWorkout(m, x.focus || (+x.intensity === 1 ? 'recuperacion' : 'aerobico'), x.seed ?? Date.now());
    case 'Monte':    return { title: x.title || 'Monte', description: `${Math.round(m / 60 * 10) / 10} h${x.elevation ? ` · +${x.elevation} m` : ''}. Ritmo de conversación en subida; usa bastones en bajadas largas para cuidar cuádriceps.` };
    case 'Caminata': if (x.incline != null && x.incline !== '') { const w = walkLoad(x.incline, x.speed, m), lvl = ['', 'suave', 'moderada', 'alta'][w.intensity];
      return { title: x.title || `Cinta ${x.incline} %`, description: `${m} min en cinta al ${x.incline} % a ${x.speed || 5} km/h (≈ ${String(w.met).replace('.', ',')} MET, intensidad ${lvl}). 5 min de calentamiento en llano antes y 5 de vuelta a la calma; sin agarrarte a la barra.` }; }
      return +x.intensity >= 2
      ? { title: x.title || 'Cinta inclinada', description: `${m} min: 5 min de calentamiento en llano, ${Math.max(10, m - 10)} min al ${+x.intensity >= 3 ? '12–15' : '8–12'} % a 5–5,5 km/h sin agarrarte a la barra, 5 min de vuelta a la calma. Trabaja glúteo, gemelo y Aquiles con poco impacto.` }
      : { title: x.title || 'Caminata', description: `${m} min a paso vivo. Suma pasos y recuperación activa.` };
    case 'Bici':     return { title: x.title || 'Bici', description: `${m} min ${+x.intensity >= 2 ? 'a ritmo moderado' : 'suave, cadencia alta'}.` };
    default:         return { title: x.title || 'Movilidad', description: `${m} min: cadera, tobillo, columna torácica y hombro. Respiración tranquila.` };
  }
}

// ---------- HYROX en un gimnasio convencional ----------
function stations(eq, seed, half = false) {
  const h = (full, part) => half ? part : full, has = k => eq.includes(k);
  return [
    { name: 'SkiErg', txt: has('ski') ? `${h(1000, 500)} m SkiErg` : pick([`${h(100, 50)} jalones con brazos rectos en polea alta, en bloques de 20`, `${h(80, 40)} «ski» con mancuernas ligeras (bisagra de cadera + brazos)`], seed) },
    { name: 'Empuje de trineo', txt: has('trineo') ? `${h(50, 25)} m empuje de trineo` : has('cinta') ? `Cinta apagada empujando: ${h(4, 2)} × 30 s fuerte` : `Prensa pesada ${h(4, 2)} × 12 + ${h(20, 10)} m de zancadas rápidas` },
    { name: 'Arrastre de trineo', txt: has('trineo') ? `${h(50, 25)} m arrastre de trineo` : `Polea baja: ${h(4, 2)} × 12 remo pesado + ${h(4, 2)} × 10 pasos caminando hacia atrás tirando de la polea` },
    { name: 'Burpee broad jumps', txt: `${h(80, 40)} m de burpees con salto horizontal (o ${h(40, 20)} burpees con salto si no hay espacio)` },
    { name: 'Remo', txt: has('remo') ? `${h(1000, 500)} m de remo` : `Bici ${h(2.5, 1.2)} km a ritmo fuerte` },
    { name: 'Paseo del granjero', txt: `${h(200, 100)} m de paseo del granjero con 2 × 16 kg${has('pesas') ? '' : ' (discos si no hay mancuernas)'}` },
    { name: 'Zancadas con saco', txt: `${h(100, 50)} m de zancadas con 10 kg (disco al pecho o 2 × 5 kg)` },
    { name: 'Wall balls', txt: has('balon') ? `${h(100, 50)} wall balls con 4 kg` : `${h(75, 40)} thrusters con 2 × 5 kg, en bloques` },
  ];
}
const RUN_GYM = (km, eq) => eq.includes('cinta') ? `${km} km en cinta (1 % de pendiente) a ritmo HYROX` : `${km} km de carrera a ritmo HYROX`;

export function hyroxWorkout(minutes = 60, focus = 'comprometido', eq = HYROX_EQUIP_DEFAULT, seed = Date.now()) {
  const L = [], warm = 'Calentamiento 10 min: 5 min remo o bici suave + movilidad de cadera y 2 rondas de 5 sentadillas, 5 burpees y 10 balanceos.';
  L.push(warm);
  let title;
  if (focus === 'simulacro') {
    const full = minutes >= 85, st = stations(eq, seed, !full);
    title = full ? 'HYROX · simulacro completo' : 'HYROX · medio simulacro';
    if (full) st.forEach((x, i) => L.push(`${i + 1}. ${RUN_GYM(1, eq)} → ${x.txt}`));
    else { [0, 2, 4, 6].forEach((i, n) => L.push(`${n + 1}. ${RUN_GYM(1, eq)} → ${st[i].txt} → ${st[i + 1].txt}`)); }
    L.push('Sin descanso entre bloques: es un simulacro. Apunta el tiempo total para compararlo la próxima vez.');
  } else if (focus === 'estaciones') {
    const st = stations(eq, seed, true), sel = [0, 1, 2, 3, 4, 5, 6, 7].sort((a, b) => ((a * 7 + seed) % 11) - ((b * 7 + seed) % 11)).slice(0, minutes >= 50 ? 5 : 4);
    const rounds = minutes >= 50 ? 3 : 2;
    title = 'HYROX · estaciones';
    L.push(`${rounds} rondas, esfuerzo 7/10, 2 min de descanso entre rondas:`);
    sel.forEach(i => L.push(`· ${st[i].txt}`));
    L.push('Prioriza técnica y transiciones rápidas, no el máximo peso.');
  } else {
    const n = Math.max(3, Math.min(6, Math.floor((minutes - 20) / 9))), st = stations(eq, seed, true);
    title = 'HYROX · running comprometido';
    L.push(`${n} rondas: ${RUN_GYM(1, eq)} + una estación (rotando). 1 min de descanso entre rondas:`);
    for (let r = 0; r < n; r++) L.push(`${r + 1}. 1 km → ${st[(r * 3 + seed) % 8].txt}`);
    L.push('Objetivo: que el km después de la estación salga a un ritmo parecido al primero.');
  }
  L.push('Vuelta a la calma 5–10 min: caminar o bici suave y estirar cuádriceps, glúteo y gemelo.');
  return { title, description: `${minutes} min · material: ${eq.map(k => HYROX_EQUIP[k]).join(', ') || 'básico'}\n` + L.join('\n') };
}
