// Widgets de Inicio: tres cifras para controlarte de un vistazo.
//  1. Hoy puedes gastar: lo que tenías en Libre al empezar el día ÷ días que quedan del mes, menos lo gastado hoy.
//  2. Gasto del mes: cuánto llevas gastado de Libre frente a lo que va de mes (semáforo).
//  3. Progreso de tu meta principal (el Setup): % y fecha estimada.

import { db } from './storage.js';
import { prevision } from './metas.js';
import { euros, esc, suma, claveDia, claveMes } from './utils.js';

const diasDelMes = (d) => new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
const gastosLibre = (filtro) => db.estado.gastos.filter((g) => g.sobre === 'libre' && filtro(new Date(g.fecha)));

export function hoyPuedesGastar(ahora = new Date()) {
  const hoy = claveDia(ahora);
  const gastadoHoy = suma(gastosLibre((f) => claveDia(f) === hoy));
  const diasRestantes = diasDelMes(ahora) - ahora.getDate() + 1;
  const alEmpezarElDia = db.estado.sobres.libre + gastadoHoy;
  const diario = Math.max(0, Math.floor(alEmpezarElDia / diasRestantes));
  return { diario, gastadoHoy, queda: diario - gastadoHoy, diasRestantes };
}

export function gastoDelMes(ahora = new Date()) {
  const mes = claveMes(ahora);
  const gastado = suma(gastosLibre((f) => claveMes(f) === mes));
  const disponible = gastado + Math.max(0, db.estado.sobres.libre); // lo que había para gastar este mes
  const usado = disponible ? gastado / disponible : gastado ? 1 : 0;
  const transcurrido = ahora.getDate() / diasDelMes(ahora);
  return { gastado, disponible, usado, transcurrido, dia: ahora.getDate(), dias: diasDelMes(ahora) };
}

/** La meta con objetivo que más % recibe (y no está conseguida); si no, la primera sin conseguir. */
export function metaPrincipal() {
  const candidatas = db.estado.metas.filter((m) => m.tipo !== 'inversion' && m.ahorrado < m.objetivo);
  return [...candidatas].sort((a, b) => (b.porcentaje || 0) - (a.porcentaje || 0))[0] ?? null;
}

function widgetHoy() {
  const { diario, queda, diasRestantes } = hoyPuedesGastar();
  const nivel = queda < 0 ? 'rojo' : queda < diario * 0.25 ? 'ambar' : 'verde';
  return `
    <button class="widget ${nivel}" data-accion="nuevo-gasto" aria-label="Hoy puedes gastar ${euros(Math.max(0, queda))}. Apuntar un gasto">
      <span class="w-titulo"><span class="solo-movil">💸 Para hoy</span><span class="solo-escritorio">💸 Hoy puedes gastar</span></span>
      <strong class="w-cifra">${queda < 0 ? `−${euros(-queda)}` : euros(queda)}</strong>
      <small>${queda < 0 ? 'Te has pasado hoy' : `${euros(diario)}/día · ${diasRestantes} ${diasRestantes === 1 ? 'día' : 'días'}`}</small>
    </button>`;
}

function widgetMes() {
  const { gastado, disponible, usado, transcurrido, dia, dias } = gastoDelMes();
  const adelanto = usado - transcurrido; // >0: gastas más rápido de lo que pasa el mes
  const nivel = usado >= 1 || adelanto > 0.15 ? 'rojo' : adelanto > 0 ? 'ambar' : 'verde';
  return `
    <a class="widget ${nivel}" href="#gastos" aria-label="Gasto del mes: ${euros(gastado)}, ${Math.round(usado * 100)} %">
      <span class="w-titulo">📅 Gasto del mes</span>
      <strong class="w-cifra">${euros(gastado)}</strong>
      <span class="w-barra" style="--usado:${Math.min(100, usado * 100)}%;--hoy:${transcurrido * 100}%"><span></span><i title="Hoy"></i></span>
      <small>${Math.round(usado * 100)} % de ${euros(disponible)} · día ${dia}/${dias}</small>
    </a>`;
}

function widgetMeta() {
  const m = metaPrincipal();
  if (!m) {
    return `
      <a class="widget neutro" href="#metas">
        <span class="w-titulo">Tu meta</span>
        <strong class="w-cifra">🎯</strong>
        <small>Crea tu meta (p. ej. 🖥️ Setup)</small>
      </a>`;
  }
  const fr = m.objetivo ? m.ahorrado / m.objetivo : 0;
  const prev = prevision(m);
  return `
    <a class="widget meta-w" href="#metas" aria-label="${esc(m.nombre)}: ${Math.floor(fr * 100)} %">
      <span class="w-titulo">${m.emoji} ${esc(m.nombre)}</span>
      <strong class="w-cifra">${Math.floor(fr * 100)} %</strong>
      <span class="w-barra" style="--usado:${Math.min(100, fr * 100)}%"><span></span></span>
      <small>${prev?.fecha ? `≈ ${prev.fecha}` : m.porcentaje ? `${euros(m.ahorrado)} de ${euros(m.objetivo)}` : 'En pausa'}</small>
    </a>`;
}

/**
 * Datos para los widgets de la app de Android. Se mandan "en bruto" para que el widget
 * pueda recalcular "Para hoy" y el mes cuando cambie el día, aunque no abras la app.
 */
export function datosParaAndroid(ahora = new Date()) {
  const hoy = claveDia(ahora);
  const mes = claveMes(ahora);
  const m = metaPrincipal();
  let meta = null;
  if (m) {
    const prev = prevision(m);
    meta = {
      titulo: `${m.emoji} ${m.nombre}`,
      pct: Math.floor((m.objetivo ? m.ahorrado / m.objetivo : 0) * 100),
      detalle: prev?.fecha ? `≈ ${prev.fecha}` : m.porcentaje ? `${euros(m.ahorrado)} de ${euros(m.objetivo)}` : 'En pausa',
    };
  }
  return {
    v: 1,
    dia: hoy,
    mes,
    libre: db.estado.sobres.libre,
    gastadoHoy: suma(gastosLibre((f) => claveDia(f) === hoy)),
    gastadoMes: suma(gastosLibre((f) => claveMes(f) === mes)),
    meta,
  };
}

export function htmlWidgets(estilo = '') {
  return `<div class="widgets" style="${estilo}">${widgetHoy()}${widgetMes()}${widgetMeta()}</div>`;
}
