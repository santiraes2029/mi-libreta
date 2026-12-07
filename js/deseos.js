// Lista de deseos: los caprichos esperan 48 horas antes de poder comprarse.

import { db, guardar } from './storage.js';
import { nuevoGasto } from './gastos.js';
import {
  uid, euros, aCentimos, esc, suma, abrirHoja, cerrarHoja, cabeceraHoja, campoImporte, errorHoja,
  toast, registrar, barra, plural, fechaCorta, sumarDias, columnas,
} from './utils.js';

export const ESPERA_HORAS = 48;
const ESPERA_MS = ESPERA_HORAS * 3600 * 1000;

export const msRestantes = (d, ahora = Date.now()) => Math.max(0, new Date(d.fechaAlta).getTime() + ESPERA_MS - ahora);
export const listo = (d) => d.estado === 'esperando' && msRestantes(d) === 0;
export const deseosListos = () => db.estado.deseos.filter(listo).length;
export const dineroNoGastado = () => suma(db.estado.deseos.filter((d) => d.estado === 'descartado'), 'precio');

/** Lo que apartas al sobre Ahorro de media al día (últimos 30 días). */
export function ahorroDiario(ahora = new Date()) {
  const desde = sumarDias(ahora, -30).toISOString();
  const apartado = db.estado.ingresos.filter((i) => i.fecha >= desde).reduce((t, i) => t + (i.reparto.ahorro || 0), 0);
  return apartado / 30;
}

/** "Esto equivale a X días de tu meta de ahorro", o null si aún no hay datos. */
export function diasEquivalentes(precio) {
  const diario = ahorroDiario();
  return diario > 0 ? Math.max(1, Math.round(precio / diario)) : null;
}

function textoEquivalencia(precio) {
  const dias = diasEquivalentes(precio);
  return dias
    ? `Esto equivale a <strong>${plural(dias, 'día', 'días')}</strong> de tu meta de ahorro.`
    : 'Cuando apuntes ingresos te diré a cuántos días de ahorro equivale.';
}

function textoRestante(d) {
  const h = Math.ceil(msRestantes(d) / 3600000);
  return h > 1 ? `Faltan ${h} h` : 'Falta menos de 1 h';
}

// ---------- Hojas ----------

function abrirNuevoDeseo() {
  const dlg = abrirHoja(`
    ${cabeceraHoja('¿Qué te quieres comprar?')}
    <input class="campo" id="d-nombre" placeholder="Zapatillas, auriculares…" maxlength="60" autocomplete="off">
    ${campoImporte('d-precio', '', 'Precio en euros')}
    <p class="ayuda">Lo apuntamos y esperas ${ESPERA_HORAS} horas. Si después lo sigues queriendo, adelante.</p>
    <p class="error" data-error></p>
    <button type="button" class="btn primario ancho" id="d-ok">⏳ Apuntar y esperar ${ESPERA_HORAS} h</button>
  `);
  const nombre = dlg.querySelector('#d-nombre');
  const precio = dlg.querySelector('#d-precio');
  nombre.focus();
  const ok = () => {
    const n = nombre.value.trim();
    const c = aCentimos(precio.value);
    if (!n) return errorHoja('¿Qué es?', nombre);
    if (!(c > 0)) return errorHoja('¿Cuánto cuesta?', precio);
    db.estado.deseos.push({ id: uid(), nombre: n, precio: c, fechaAlta: new Date().toISOString(), estado: 'esperando', fechaDecision: null });
    guardar();
    abrirHoja(`
      <div class="pausa">
        <p class="emoji-grande">⏳</p>
        <h2>${esc(n)} · ${euros(c)}</h2>
        <p>${textoEquivalencia(c)}</p>
        <p class="ayuda">Te aviso cuando pasen ${ESPERA_HORAS} horas. Mientras tanto, piénsatelo.</p>
        <button type="button" class="btn primario ancho" data-accion="cerrar-hoja">Vale, me espero</button>
      </div>`);
  };
  dlg.querySelector('#d-ok').addEventListener('click', ok);
  precio.addEventListener('keydown', (e) => e.key === 'Enter' && ok());
}

function comprar(id) {
  const d = db.estado.deseos.find((x) => x.id === id);
  if (!d || !listo(d)) return;
  if (!confirm(`Se apuntará un gasto de ${euros(d.precio)} en 🎉 Libre. ¿Lo compras?`)) return;
  d.estado = 'comprado';
  d.fechaDecision = new Date().toISOString();
  nuevoGasto({ importe: d.precio, sobre: 'libre', nota: d.nombre });
  guardar();
  toast('Compra pensada, compra sin culpa 👍');
}

function descartar(id) {
  const d = db.estado.deseos.find((x) => x.id === id);
  if (!d) return;
  d.estado = 'descartado';
  d.fechaDecision = new Date().toISOString();
  guardar();
  toast(`💪 ${euros(d.precio)} que no has gastado`);
}

// ---------- Vista ----------

export function render(el) {
  const esperando = db.estado.deseos.filter((d) => d.estado === 'esperando').sort((a, b) => a.fechaAlta.localeCompare(b.fechaAlta));
  const historial = db.estado.deseos.filter((d) => d.estado !== 'esperando').sort((a, b) => (b.fechaDecision ?? '').localeCompare(a.fechaDecision ?? ''));
  const descartados = historial.filter((d) => d.estado === 'descartado').length;

  el.innerHTML = columnas(`
    <div class="tarjeta destacada">
      <small>💪 Dinero que no has gastado</small>
      <strong class="cifra">${euros(dineroNoGastado())}</strong>
      <small>${plural(descartados, 'capricho descartado', 'caprichos descartados')}</small>
    </div>
    <button class="btn primario ancho" data-accion="nuevo-deseo">+ Quiero algo…</button>
    <p class="ayuda solo-escritorio">Cada capricho espera ${ESPERA_HORAS} horas antes de poder comprarlo. Si después ya no lo quieres, lo que te ahorras suma aquí arriba.</p>`, `
    ${esperando.length === 0
      ? '<div class="vacio"><p>⏳</p><p>¿Te apetece comprar algo que no tenías pensado? Apúntalo aquí antes de comprarlo.</p></div>'
      : `<h3 class="dia">En espera</h3>
         <div class="lista">${esperando.map((d) => {
           const ya = listo(d);
           return `
            <div class="deseo ${ya ? 'listo' : ''}">
              <div class="deseo-cab"><strong>${esc(d.nombre)}</strong><span>${euros(d.precio)}</span></div>
              ${barra(1 - msRestantes(d) / ESPERA_MS, ya ? 'var(--ok)' : 'var(--c-emergencias)')}
              <small>${ya ? '✅ Ya han pasado 48 h. ¿Lo sigues queriendo?' : `⏳ ${textoRestante(d)} · ${textoEquivalencia(d.precio).replace(/<[^>]+>/g, '')}`}</small>
              <div class="deseo-botones">
                <button class="btn secundario" data-accion="descartar-deseo" data-id="${d.id}">Lo he descartado</button>
                <button class="btn ${ya ? 'primario' : 'secundario'}" data-accion="comprar-deseo" data-id="${d.id}" ${ya ? '' : 'disabled'}>${ya ? 'Lo compro' : '🔒 Comprar'}</button>
              </div>
            </div>`;
         }).join('')}</div>`}

    ${historial.length ? `
      <h3 class="dia">Historial</h3>
      <div class="lista">${historial.slice(0, 30).map((d) => `
        <div class="mov">
          <span class="mov-icono" style="--c:${d.estado === 'descartado' ? 'var(--ok)' : 'var(--suave)'}">${d.estado === 'descartado' ? '💪' : '🛍️'}</span>
          <span class="mov-texto"><strong>${esc(d.nombre)}</strong><small>${d.estado === 'descartado' ? 'Descartado' : 'Comprado'} · ${fechaCorta(d.fechaDecision)}</small></span>
          <span class="mov-importe ${d.estado === 'descartado' ? 'positivo' : ''}">${euros(d.precio)}</span>
        </div>`).join('')}</div>` : ''}`);
}

registrar({
  'nuevo-deseo': () => abrirNuevoDeseo(),
  'comprar-deseo': (b) => comprar(b.dataset.id),
  'descartar-deseo': (b) => descartar(b.dataset.id),
});
