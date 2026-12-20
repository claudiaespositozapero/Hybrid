// HYBRID / 27 — actividades extra: natación (con entrenamiento generado), monte, caminata, bici, movilidad

export const EXTRA_TYPES = {
  'Natación':  { color: '#7cc6e8', icon: 'swim' },
  'Monte':     { color: '#c9a77c', icon: 'mountain' },
  'Caminata':  { color: '#9fb8a5', icon: 'walk' },
  'Bici':      { color: '#e8d27c', icon: 'bike' },
  'Movilidad': { color: '#d7a8d8', icon: 'stretch' },
};
export const EXTRA_INTENSITY = { 1: 'Suave', 2: 'Moderada', 3: 'Intensa' };
export const SWIM_FOCUS = { recuperacion: 'Recuperación', tecnica: 'Técnica', aerobico: 'Aeróbico' };

// carga estimada de cada extra
export function extraLoad(type, intensity = 1, elevation = 0, minutes = 60) {
  const i = +intensity || 1;
  switch (type) {
    case 'Natación':  return { leg: 0, intensity: i, muscles: i >= 3 ? ['pull', 'push'] : [] };
    case 'Monte':     return { leg: elevation >= 800 || minutes >= 240 ? 3 : 2, intensity: Math.max(2, i), muscles: ['quads', 'posterior'] };
    case 'Caminata':  return { leg: minutes >= 120 ? 1 : 0, intensity: 1, muscles: [] };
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
    case 'Natación': return swimWorkout(m, x.focus || (+x.intensity === 1 ? 'recuperacion' : 'aerobico'), x.seed ?? Date.now());
    case 'Monte':    return { title: x.title || 'Monte', description: `${Math.round(m / 60 * 10) / 10} h${x.elevation ? ` · +${x.elevation} m` : ''}. Ritmo de conversación en subida; usa bastones en bajadas largas para cuidar cuádriceps.` };
    case 'Caminata': return { title: x.title || 'Caminata', description: `${m} min a paso vivo. Suma pasos y recuperación activa.` };
    case 'Bici':     return { title: x.title || 'Bici', description: `${m} min ${+x.intensity >= 2 ? 'a ritmo moderado' : 'suave, cadencia alta'}.` };
    default:         return { title: x.title || 'Movilidad', description: `${m} min: cadera, tobillo, columna torácica y hombro. Respiración tranquila.` };
  }
}
