// Utilidades comunes: sobres, dinero, fechas, ids y piezas de interfaz reutilizables.
// Todos los importes se guardan en CÉNTIMOS (enteros) para evitar errores de redondeo.

export const SOBRES = [
  { id: 'fijos', nombre: 'Fijos', emoji: '🏠', desc: 'Alquiler, facturas, transporte, suscripciones' },
  { id: 'ahorro', nombre: 'Ahorro', emoji: '🐷', desc: 'Para tus metas (se aparta primero)' },
  { id: 'emergencias', nombre: 'Emergencias', emoji: '🚨', desc: 'Imprevistos' },
  { id: 'libre', nombre: 'Libre', emoji: '🎉', desc: 'Lo que puedes gastar sin culpa' },
];
export const sobrePorId = (id) => SOBRES.find((s) => s.id === id) ?? SOBRES[3];

// ---------- Dinero ----------
// useGrouping 'always' → "1.500,00 €" (por defecto, en español, 4 cifras van sin punto).
const formato = new Intl.NumberFormat('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
export const euros = (centimos) => formato.format((centimos || 0) / 100);

/** Convierte lo que escribe el usuario ("12,5", "1.500", "3.99 €") a céntimos. Devuelve NaN si no es válido. */
export function aCentimos(texto) {
  let t = String(texto ?? '').trim().replace(/[\s€]/g, '');
  if (!t) return NaN;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(t)) t = t.replace(/\./g, ''); // "1.500" → 1500
  if (!/^\d*\.?\d*$/.test(t)) return NaN;
  const n = Number(t);
  return Number.isFinite(n) ? Math.round(n * 100) : NaN;
}

/** Céntimos → texto para un campo editable ("12,50"). */
export const aTextoImporte = (c) => (c / 100).toFixed(2).replace('.', ',').replace(/,00$/, '');

export const suma = (lista, campo = 'importe') => lista.reduce((t, x) => t + (x[campo] || 0), 0);

// ---------- Fechas (siempre en hora local) ----------
const dos = (n) => String(n).padStart(2, '0');
export const claveDia = (d = new Date()) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`;
export const claveMes = (d = new Date()) => `${d.getFullYear()}-${dos(d.getMonth() + 1)}`;
export function desdeClaveDia(k) {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
}
export function sumarMeses(clave, n) {
  const [y, m] = clave.split('-').map(Number);
  return claveMes(new Date(y, m - 1 + n, 1));
}
export function sumarDias(fecha, n) {
  const x = new Date(fecha);
  x.setDate(x.getDate() + n);
  return x;
}
const soloDia = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
export const diasEntre = (a, b) => Math.round((soloDia(b) - soloDia(a)) / 864e5);
/** Lunes de la semana de la fecha dada, a las 00:00. */
export function inicioSemana(d = new Date()) {
  const x = soloDia(d);
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7));
  return x;
}

const capitalizar = (s) => s.charAt(0).toUpperCase() + s.slice(1);
export function mesLargo(clave) {
  const [y, m] = clave.split('-').map(Number);
  return capitalizar(new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }));
}
export const fechaCorta = (d) => new Date(d).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
export function nombreDia(d) {
  const hoy = new Date();
  const dif = diasEntre(new Date(d), hoy);
  if (dif === 0) return 'Hoy';
  if (dif === 1) return 'Ayer';
  return capitalizar(new Date(d).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }));
}

// ---------- Varios ----------
export const uid = () =>
  globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);

export const esc = (s) =>
  String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

export const plural = (n, uno, varios) => `${n} ${n === 1 ? uno : varios}`;

// ---------- Interfaz ----------

/** Acciones por atributo data-accion: un único listener en app.js las despacha. */
export const acciones = {};
export const registrar = (obj) => Object.assign(acciones, obj);

/** Vuelve a pintar la vista actual sin que hayan cambiado los datos. */
export const repintar = () => document.dispatchEvent(new CustomEvent('repintar'));

/** Abre la hoja inferior (un <dialog>) con el HTML dado y la devuelve. */
export function abrirHoja(html) {
  const dlg = document.getElementById('hoja');
  dlg.innerHTML = `<div class="hoja-contenido">${html}</div>`;
  if (!dlg.open) dlg.showModal();
  return dlg;
}
export const cerrarHoja = () => document.getElementById('hoja').close();

export const cabeceraHoja = (titulo) =>
  `<div class="hoja-cab"><h2>${esc(titulo)}</h2><button type="button" class="cerrar" data-accion="cerrar-hoja" aria-label="Cerrar">✕</button></div>`;

export const campoImporte = (id, valor = '', etiqueta = 'Importe en euros') =>
  `<div class="campo-importe"><input id="${id}" inputmode="decimal" enterkeyhint="done" placeholder="0" autocomplete="off" value="${esc(valor)}" aria-label="${esc(etiqueta)}"><span>€</span></div>`;

/** Muestra un error dentro de la hoja abierta. */
export function errorHoja(texto, campo) {
  const p = document.querySelector('#hoja [data-error]');
  if (p) p.textContent = texto;
  if (campo) {
    campo.classList.remove('temblor');
    void campo.offsetWidth; // reinicia la animación
    campo.classList.add('temblor');
    campo.focus();
  }
}

let temporizadorToast;
/** Mensaje breve abajo; opcionalmente con un botón (p. ej. "Deshacer"). */
export function toast(texto, accion) {
  const el = document.getElementById('toast');
  el.innerHTML = `<span>${esc(texto)}</span>${accion ? `<button type="button">${esc(accion.texto)}</button>` : ''}`;
  const ocultar = () => el.classList.remove('visible');
  if (accion) el.querySelector('button').onclick = () => { ocultar(); accion.alPulsar(); };
  el.classList.add('visible');
  clearTimeout(temporizadorToast);
  temporizadorToast = setTimeout(ocultar, accion ? 5000 : 2800);
}

/** Dos columnas en ordenador (cifras a la izquierda, listas a la derecha); una sola en el móvil. */
export const columnas = (lateral, principal) =>
  `<div class="lateral">${lateral}</div><div class="principal">${principal}</div>`;

export const barra = (fraccion, color = 'var(--primario)') =>
  `<div class="barra-progreso" style="--c:${color}"><span style="width:${Math.max(0, Math.min(1, fraccion)) * 100}%"></span></div>`;
