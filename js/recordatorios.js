// Recordatorios diario y semanal.
// Sin servidor, una web no puede avisar a una hora fija con la app cerrada. Por eso:
//  - si la app está abierta o en segundo plano y hay permiso → notificación del navegador;
//  - siempre → aviso (banner) en la pantalla principal hasta que lo atiendas.

import { db, guardar } from './storage.js';
import { abrirGasto } from './gastos.js';
import { registrar, claveDia, sumarDias, diasEntre, toast, repintar } from './utils.js';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

const TEXTOS = {
  diario: { titulo: '¿Has gastado algo hoy?', cuerpo: 'Apúntalo en 5 segundos.', url: './#inicio' },
  semanal: { titulo: 'Revisa tu semana', cuerpo: 'Mira cuánto has gastado y ahorrado.', url: './#resumen' },
};

const minutos = (hhmm) => {
  const [h, m] = String(hhmm).split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
};

/** Devuelve el aviso que toca mostrar ahora ('semanal', 'diario') o null. */
export function avisoPendiente(ahora = new Date()) {
  const r = db.estado.ajustes.recordatorios;
  const av = db.estado.avisos;
  if (!r.activos) return null;
  const horaPasada = ahora.getHours() * 60 + ahora.getMinutes() >= minutos(r.diario);
  const hoy = claveDia(ahora);
  const inicio = claveDia(new Date(db.estado.inicio));

  // Semanal: el último día elegido (hoy si ya pasó la hora); se sigue mostrando hasta 2 días después.
  let dia = sumarDias(ahora, -((ahora.getDay() - r.semanal + 7) % 7));
  if (claveDia(dia) === hoy && !horaPasada) dia = sumarDias(dia, -7);
  const claveSemanal = claveDia(dia);
  if (claveSemanal > inicio && diasEntre(dia, ahora) <= 2 && (av.ultimoSemanal ?? '') < claveSemanal) return 'semanal';

  // Diario: a partir de la hora elegida, si hoy no has apuntado ningún gasto.
  if (horaPasada && av.ultimoDiario !== hoy) {
    const apuntadoHoy = db.estado.gastos.some((g) => !g.fijoId && claveDia(new Date(g.fecha)) === hoy);
    if (!apuntadoHoy) return 'diario';
  }
  return null;
}

export function marcarAviso(tipo, ahora = new Date()) {
  const k = claveDia(ahora);
  if (tipo === 'semanal') db.estado.avisos.ultimoSemanal = k;
  else db.estado.avisos.ultimoDiario = k;
  guardar();
}

export function htmlBanner() {
  const tipo = avisoPendiente();
  if (!tipo) return '';
  const t = TEXTOS[tipo];
  const botones = tipo === 'diario'
    ? `<button class="btn primario" data-accion="aviso-gasto">+ Gasto</button>
       <button class="btn secundario" data-accion="aviso-hecho" data-tipo="diario">No, nada</button>`
    : `<button class="btn primario" data-accion="aviso-resumen">Ver resumen</button>
       <button class="btn secundario" data-accion="aviso-hecho" data-tipo="semanal">Luego</button>`;
  return `
    <div class="banner" role="status">
      <p><strong>${tipo === 'diario' ? '🧾' : '📊'} ${t.titulo}</strong><br><small>${t.cuerpo}</small></p>
      <div class="banner-botones">${botones}</div>
    </div>`;
}

// ---------- Notificaciones del navegador ----------

const notificadas = new Set();
export const soportaNotificaciones = () => 'Notification' in window && 'serviceWorker' in navigator;

/** Se llama cada minuto y al cambiar de pestaña. */
export async function comprobar() {
  const tipo = avisoPendiente();
  if (!tipo || !soportaNotificaciones() || Notification.permission !== 'granted') return;
  if (document.visibilityState === 'visible') return; // con la app delante basta el banner
  const clave = `${tipo}-${claveDia()}`;
  if (notificadas.has(clave)) return;
  notificadas.add(clave);
  const t = TEXTOS[tipo];
  try {
    const reg = await navigator.serviceWorker.ready;
    await reg.showNotification(t.titulo, { body: t.cuerpo, tag: tipo, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: t.url } });
  } catch (err) {
    console.warn('No se pudo mostrar la notificación', err);
  }
}

// ---------- Ajustes ----------

export function htmlAjustes() {
  const r = db.estado.ajustes.recordatorios;
  let estadoPermiso = '';
  if (!soportaNotificaciones()) {
    estadoPermiso = '<p class="ayuda">Este navegador no permite notificaciones (en iPhone, instala la app en la pantalla de inicio). Verás los avisos al abrir la app.</p>';
  } else if (Notification.permission === 'granted') {
    estadoPermiso = '<p class="ayuda">✅ Notificaciones permitidas. Llegan mientras la app está abierta o en segundo plano; si no, verás el aviso al abrirla.</p>';
  } else if (Notification.permission === 'denied') {
    estadoPermiso = '<p class="ayuda">🔕 Has bloqueado las notificaciones en el navegador. Verás los avisos al abrir la app.</p>';
  } else {
    estadoPermiso = '<button type="button" class="btn secundario ancho" data-accion="pedir-notificaciones">🔔 Permitir notificaciones</button>';
  }
  return `
    <label class="interruptor"><input type="checkbox" id="r-activos" ${r.activos ? 'checked' : ''}><span class="pista" aria-hidden="true"></span>Activar recordatorios</label>
    <div class="fila-ajuste"><span>🧾 «¿Has gastado algo hoy?» a las</span><input class="campo corto" type="time" id="r-hora" value="${r.diario}"></div>
    <div class="fila-ajuste"><span>📊 «Revisa tu semana» los</span>
      <select class="campo corto" id="r-dia">${DIAS.map((d, i) => `<option value="${i}" ${i === r.semanal ? 'selected' : ''}>${d}</option>`).join('')}</select>
    </div>
    ${estadoPermiso}`;
}

function guardarAjustes() {
  const r = db.estado.ajustes.recordatorios;
  r.activos = document.getElementById('r-activos').checked;
  r.diario = document.getElementById('r-hora').value || '21:00';
  r.semanal = Number(document.getElementById('r-dia').value);
  guardar();
}

registrar({
  'aviso-gasto': () => {
    marcarAviso('diario');
    abrirGasto();
  },
  'aviso-resumen': () => { marcarAviso('semanal'); location.hash = '#resumen'; },
  'aviso-hecho': (b) => { marcarAviso(b.dataset.tipo); toast(b.dataset.tipo === 'diario' ? '¡Bien! Un día sin gastar 💪' : 'Vale, luego'); },
  'pedir-notificaciones': async () => {
    const res = await Notification.requestPermission();
    toast(res === 'granted' ? 'Notificaciones activadas 🔔' : 'Sin permiso: verás los avisos al abrir la app');
    repintar();
  },
});

/** Los ajustes de recordatorios se guardan al cambiar cualquier campo. */
document.addEventListener('change', (e) => {
  if (['r-activos', 'r-hora', 'r-dia'].includes(e.target.id)) guardarAjustes();
});
