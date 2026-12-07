// Resumen semanal y racha de días sin caprichos.

import { db } from './storage.js';
import {
  SOBRES, euros, esc, suma, registrar, repintar, barra, plural, inicioSemana, sumarDias, diasEntre,
  claveDia, fechaCorta, columnas,
} from './utils.js';

/** Días desde el último capricho (o desde que empezaste a usar la app) y la mejor racha. */
export function racha(hoy = new Date()) {
  const dias = [...new Set(db.estado.gastos.filter((g) => g.impulsivo).map((g) => claveDia(new Date(g.fecha))))]
    .sort()
    .map((k) => new Date(`${k}T12:00`));
  const inicio = new Date(db.estado.inicio);
  const puntos = [inicio, ...dias.filter((d) => d >= inicio)];
  const actual = Math.max(0, diasEntre(puntos.at(-1), hoy));
  let mejor = actual;
  for (let i = 1; i < puntos.length; i++) mejor = Math.max(mejor, diasEntre(puntos[i - 1], puntos[i]));
  return { actual, mejor, sinCaprichosNunca: dias.length === 0 };
}

let desplazamiento = 0; // 0 = esta semana, -1 = la anterior…

function datosSemana(lunes) {
  const desde = lunes.toISOString();
  const hasta = sumarDias(lunes, 7).toISOString();
  const enSemana = (fecha) => fecha && fecha >= desde && fecha < hasta;
  const gastos = db.estado.gastos.filter((g) => enSemana(g.fecha));
  const ingresos = db.estado.ingresos.filter((i) => enSemana(i.fecha));
  const descartados = db.estado.deseos.filter((d) => d.estado === 'descartado' && enSemana(d.fechaDecision));
  return {
    gastos,
    total: suma(gastos),
    porSobre: Object.fromEntries(SOBRES.map((s) => [s.id, suma(gastos.filter((g) => g.sobre === s.id))])),
    caprichos: gastos.filter((g) => g.impulsivo),
    apartado: ingresos.reduce((t, i) => t + (i.reparto.ahorro || 0) + (i.reparto.emergencias || 0), 0),
    noGastado: suma(descartados, 'precio'),
  };
}

export function render(el) {
  const lunes = sumarDias(inicioSemana(), desplazamiento * 7);
  const domingo = sumarDias(lunes, 6);
  const s = datosSemana(lunes);
  const anterior = datosSemana(sumarDias(lunes, -7));
  const r = racha();
  const dif = s.total - anterior.total;
  const mayores = [...s.gastos].sort((a, b) => b.importe - a.importe).slice(0, 5);
  const titulo = desplazamiento === 0 ? 'Esta semana' : desplazamiento === -1 ? 'Semana pasada' : `${fechaCorta(lunes)} – ${fechaCorta(domingo)}`;

  el.innerHTML = columnas(`
    <div class="tarjeta racha">
      <span class="fuego">🔥</span>
      <div>
        <strong>${r.actual === 0 ? (r.sinCaprichosNunca ? '¡Hoy empieza tu racha!' : 'Racha a cero: mañana vuelves a empezar') : `${plural(r.actual, 'día', 'días')} sin caprichos`}</strong>
        <small>Mejor racha: ${plural(r.mejor, 'día', 'días')}</small>
      </div>
    </div>

    <div class="nav-mes">
      <button class="icono" data-accion="resumen-semana" data-d="-1" aria-label="Semana anterior">‹</button>
      <h2>${titulo}<small>${fechaCorta(lunes)} – ${fechaCorta(domingo)}</small></h2>
      <button class="icono" data-accion="resumen-semana" data-d="1" aria-label="Semana siguiente" ${desplazamiento >= 0 ? 'disabled' : ''}>›</button>
    </div>

    <div class="dos-cifras">
      <div class="tarjeta"><small>Gastado</small><strong class="negativo">${euros(s.total)}</strong>
        <small>${anterior.total || s.total ? (dif <= 0 ? `${euros(-dif)} menos que la semana anterior 👏` : `${euros(dif)} más que la semana anterior`) : '&nbsp;'}</small></div>
      <div class="tarjeta"><small>Ahorrado</small><strong class="positivo">${euros(s.apartado + s.noGastado)}</strong>
        <small>${euros(s.apartado)} apartado${s.noGastado ? ` + ${euros(s.noGastado)} no gastado` : ''}</small></div>
    </div>`, `

    <section class="tarjeta">
      <h3>¿En qué se fue?</h3>
      ${s.total === 0 ? '<p class="ayuda">Sin gastos esta semana.</p>' : SOBRES.filter((x) => s.porSobre[x.id]).map((x) => `
        <div class="fila-barra">
          <span>${x.emoji} ${x.nombre}</span><strong>${euros(s.porSobre[x.id])}</strong>
          ${barra(s.porSobre[x.id] / s.total, `var(--c-${x.id})`)}
        </div>`).join('')}
    </section>

    ${mayores.length ? `
      <section class="tarjeta">
        <h3>Los gastos más grandes</h3>
        <ul class="lista-simple">${mayores.map((g) => `<li><span>${esc(g.nota || SOBRES.find((x) => x.id === g.sobre).nombre)}${g.impulsivo ? ' 🙈' : ''}</span><strong>${euros(g.importe)}</strong></li>`).join('')}</ul>
      </section>` : ''}

    <section class="tarjeta">
      <h3>🙈 Caprichos</h3>
      <p>${s.caprichos.length ? `${plural(s.caprichos.length, 'capricho', 'caprichos')} por ${euros(suma(s.caprichos))}.` : 'Ningún capricho esta semana. ¡Muy bien!'}</p>
    </section>`);
}

registrar({
  'resumen-semana': (b) => { desplazamiento = Math.min(0, desplazamiento + Number(b.dataset.d)); repintar(); },
});
