// Bancos: en qué cuenta real está el dinero de cada sobre, y "cuadrar" los sobres con el saldo real.
// Por defecto: Fijos y Emergencias en Santander (donde entra la nómina); Libre y Ahorro en Revolut.

import { db, guardar } from './storage.js';
import {
  SOBRES, sobrePorId, euros, esc, aCentimos, aTextoImporte, abrirHoja, cerrarHoja, cabeceraHoja, campoImporte, errorHoja, toast,
  registrar,
} from './utils.js';

const BANCOS = ['Santander', 'Revolut'];

export const bancoDe = (sobre) => db.estado.ajustes.bancos?.[sobre] ?? '';
export const bancoCobro = () => db.estado.ajustes.bancoCobro || 'Santander';

/**
 * Qué transferencias hay que hacer tras repartir un ingreso: el dinero entra en el banco de cobro
 * y la parte de los sobres que están en otro banco hay que pasarla allí.
 * Devuelve [{ banco, importe, sobres: [{ id, importe }] }].
 */
export function transferenciasDeReparto(reparto) {
  const origen = bancoCobro();
  const porBanco = new Map();
  for (const s of SOBRES) {
    const c = reparto?.[s.id] || 0;
    const banco = bancoDe(s.id);
    if (c <= 0 || !banco || banco === origen) continue;
    if (!porBanco.has(banco)) porBanco.set(banco, { banco, importe: 0, sobres: [] });
    const t = porBanco.get(banco);
    t.importe += c;
    t.sobres.push({ id: s.id, importe: c });
  }
  return [...porBanco.values()];
}

/** Bloque "📲 Pasa X € de Santander a Revolut" para enseñar tras repartir un ingreso. */
export function htmlTransferencias(reparto) {
  const lista = transferenciasDeReparto(reparto);
  if (!lista.length) return '';
  const origen = bancoCobro();
  const seQueda = SOBRES.filter((s) => bancoDe(s.id) === origen || !bancoDe(s.id)).reduce((t, s) => t + (reparto[s.id] || 0), 0);
  return `
    ${lista.map((t) => `
      <div class="transferencia">
        <strong>📲 Pasa ${euros(t.importe)} de ${esc(origen)} a ${esc(t.banco)}</strong>
        <small>${t.sobres.map((x) => `${sobrePorId(x.id).emoji} ${sobrePorId(x.id).nombre} ${euros(x.importe)}`).join(' + ')}</small>
      </div>`).join('')}
    <p class="ayuda">Se quedan <strong>${euros(seQueda)}</strong> en ${esc(origen)}.</p>`;
}

/** [{ nombre, sobres: ['fijos', 'emergencias'], total }] en el orden de los sobres. */
export function cuentas() {
  const lista = [];
  for (const s of SOBRES) {
    const nombre = bancoDe(s.id);
    if (!nombre) continue;
    let c = lista.find((x) => x.nombre === nombre);
    if (!c) lista.push((c = { nombre, sobres: [], total: 0 }));
    c.sobres.push(s.id);
    c.total += db.estado.sobres[s.id];
  }
  return lista;
}


export function htmlBancos(estilo = '') {
  const lista = cuentas();
  if (!lista.length) return '';
  return `
    <div class="tarjeta bancos" style="${estilo}">
      <div class="bancos-totales">
        ${lista.map((c) => `<span>🏦 ${c.nombre} <strong class="${c.total < 0 ? 'negativo' : ''}">${euros(c.total)}</strong></span>`).join('')}
      </div>
      <button class="btn secundario ancho" data-accion="cuadrar-bancos">¿No coincide con tu banco? Cuadrar</button>
      <button class="btn secundario ancho" data-accion="repartir-todo">🔄 Repartir todo mi dinero de nuevo</button>
    </div>`;
}

/** Lee un importe que puede ser negativo ("-5", "−5,20"). null si está vacío, NaN si no es válido. */
function leerImporte(texto) {
  const v = String(texto ?? '').trim();
  if (!v) return null;
  const neg = /^[-−]/.test(v);
  const c = aCentimos(v.replace(/^[-−]/, ''));
  return Number.isNaN(c) ? NaN : neg ? -c : c;
}

const textoImporte = (c) => (c < 0 ? '-' : '') + aTextoImporte(Math.abs(c));

/**
 * Cuadrar sobre a sobre: escribes lo que hay de verdad en cada sobre (en Revolut, cada pocket;
 * en Santander, el saldo) y la app pone exactamente eso. Si en total cuadra pero está en el banco
 * equivocado, avisa de que falta una transferencia en vez de cambiar los sobres.
 */
function abrirCuadrar() {
  const lista = cuentas();
  const sueltos = SOBRES.filter((s) => !bancoDe(s.id)).map((s) => s.id);
  const grupos = [...lista.map((c) => ({ nombre: c.nombre, sobres: c.sobres })), ...(sueltos.length ? [{ nombre: '', sobres: sueltos }] : [])];
  const dlg = abrirHoja(`
    ${cabeceraHoja('Cuadrar con tus bancos')}
    <p class="ayuda">Escribe lo que tienes <strong>de verdad</strong> en cada sobre: en Revolut, lo que hay en cada pocket; en Santander, el saldo. La app pondrá exactamente esas cantidades.</p>
    ${grupos.map((g) => `
      <section class="cuadre">
        <h3>${g.nombre ? `🏦 ${esc(g.nombre)}` : 'Sin banco'}</h3>
        ${g.sobres.map((s) => `
          <label class="fila-cuadre">
            <span>${sobrePorId(s).emoji} ${sobrePorId(s).nombre}<small>En la app: ${euros(db.estado.sobres[s])}</small></span>
            <span class="cuadre-importe"><input class="campo" inputmode="decimal" autocomplete="off" data-sobre-real="${s}" value="${textoImporte(db.estado.sobres[s])}" aria-label="Lo que hay de verdad en ${sobrePorId(s).nombre}">€</span>
          </label>`).join('')}
        ${g.nombre && g.sobres.length > 1 ? `<p class="ayuda total-cuadre">Total en ${esc(g.nombre)}: <strong data-total="${esc(g.nombre)}"></strong></p>` : ''}
      </section>`).join('')}
    <p class="diferencia" data-resumen></p>
    <div class="transferencia" data-mover hidden></div>
    <p class="error" data-error></p>
    <button type="button" class="btn primario ancho" id="cb-mover" data-accion="cerrar-hoja" hidden>Vale, lo paso ahora en el banco</button>
    <button type="button" class="btn primario ancho" id="cb-ok">Guardar estas cantidades</button>
  `);

  const leerTodo = () => Object.fromEntries([...dlg.querySelectorAll('[data-sobre-real]')].map((x) => [x.dataset.sobreReal, leerImporte(x.value)]));

  const actualizar = () => {
    const reales = leerTodo();
    const valor = (s) => (reales[s] === null || Number.isNaN(reales[s]) ? db.estado.sobres[s] : reales[s]);
    // Totales por banco y lo que cambia cada sobre
    const difBanco = lista.map((c) => {
      const total = c.sobres.reduce((t, s) => t + valor(s), 0);
      const el = dlg.querySelector(`[data-total="${CSS.escape(c.nombre)}"]`);
      if (el) el.textContent = euros(total);
      return { c, dif: total - c.total };
    });
    const cambios = SOBRES.filter((s) => valor(s.id) !== db.estado.sobres[s.id])
      .map((s) => `${s.emoji} ${s.nombre} ${valor(s.id) > db.estado.sobres[s.id] ? '+' : '−'}${euros(Math.abs(valor(s.id) - db.estado.sobres[s.id]))}`);
    const resumen = dlg.querySelector('[data-resumen]');
    resumen.textContent = cambios.length ? `Cambios: ${cambios.join(' · ')}` : '✓ Ya cuadra con lo que dice la app';
    resumen.className = `diferencia ${cambios.length ? '' : 'positivo'}`;
    // ¿Es solo dinero en el banco equivocado? (un banco de más y otro de menos, mismo total)
    const conDif = difBanco.filter((x) => x.dif);
    const deMas = conDif.find((x) => x.dif > 0);
    const deMenos = conDif.find((x) => x.dif < 0);
    const esMover = conDif.length === 2 && deMas && deMenos && Math.abs(deMas.dif + deMenos.dif) <= 100;
    const mover = dlg.querySelector('[data-mover]');
    mover.hidden = !esMover;
    dlg.querySelector('#cb-mover').hidden = !esMover;
    const ok = dlg.querySelector('#cb-ok');
    ok.textContent = esMover ? 'Guardar estas cantidades igualmente' : 'Guardar estas cantidades';
    ok.className = `btn ${esMover ? 'secundario' : 'primario'} ancho`;
    if (esMover) {
      mover.innerHTML = `<strong>📲 ¿Falta pasar ${euros(Math.min(deMas.dif, -deMenos.dif))} de ${esc(deMas.c.nombre)} a ${esc(deMenos.c.nombre)}?</strong>
        <small>En total tienes lo mismo que dice la app, solo que en el banco equivocado. Si es eso, haz la transferencia y no cambies los sobres.</small>`;
    }
  };
  dlg.querySelectorAll('[data-sobre-real]').forEach((x) => {
    x.addEventListener('input', actualizar);
    x.addEventListener('focus', () => x.select());
  });
  actualizar();

  dlg.querySelector('#cb-ok').addEventListener('click', () => {
    const reales = leerTodo();
    const cambios = [];
    for (const s of SOBRES) {
      const real = reales[s.id];
      if (real === null || real === undefined) continue;
      if (Number.isNaN(real)) return errorHoja(`Revisa la cantidad de ${s.nombre}.`, dlg.querySelector(`[data-sobre-real="${s.id}"]`));
      const dif = real - db.estado.sobres[s.id];
      if (dif) cambios.push({ sobre: s.id, dif });
    }
    if (!cambios.length) { cerrarHoja(); return toast('Todo cuadra ✓'); }
    for (const { sobre, dif } of cambios) db.estado.sobres[sobre] += dif;
    db.estado.ajustesSaldo.push({ fecha: new Date().toISOString(), cambios });
    guardar();
    cerrarHoja();
    toast(`Cuadrado ✓ ${cambios.map(({ sobre, dif }) => `${sobrePorId(sobre).nombre} ${dif > 0 ? '+' : '−'}${euros(Math.abs(dif))}`).join(', ')}`);
  });
}

// ---------- Ajustes: en qué banco está cada sobre ----------

export function htmlAjustesBancos() {
  const nombres = [...new Set([...BANCOS, ...Object.values(db.estado.ajustes.bancos ?? {}).filter(Boolean)])];
  return `
    <div class="fila-ajuste">
      <span>💶 El dinero me entra en</span>
      <select class="campo corto" id="aj-cobro" aria-label="Banco donde te entra el dinero">
        ${nombres.map((n) => `<option value="${esc(n)}" ${bancoCobro() === n ? 'selected' : ''}>🏦 ${esc(n)}</option>`).join('')}
      </select>
    </div>
    <p class="ayuda">Elige en qué cuenta tienes el dinero de cada sobre. Inicio te dirá cuánto debería haber en cada banco, y al apuntar un gasto verás qué sobre va con cada tarjeta.</p>
    ${SOBRES.map((s) => `
      <div class="fila-ajuste">
        <span>${s.emoji} ${s.nombre}</span>
        <select class="campo corto" data-banco="${s.id}" aria-label="Banco del sobre ${s.nombre}">
          ${nombres.map((n) => `<option value="${esc(n)}" ${bancoDe(s.id) === n ? 'selected' : ''}>🏦 ${esc(n)}</option>`).join('')}
        </select>
      </div>`).join('')}
    <p class="ayuda">Cambiar esto no mueve dinero: después haz la transferencia en tu banco y pulsa «Cuadrar» en Inicio.</p>`;
}

document.addEventListener('change', (e) => {
  if (e.target.id === 'aj-cobro') {
    db.estado.ajustes.bancoCobro = e.target.value;
    guardar();
    toast(`💶 Los ingresos entran en ${e.target.value} ✓`);
    return;
  }
  const sobre = e.target.dataset?.banco;
  if (!sobre) return;
  db.estado.ajustes.bancos = { ...db.estado.ajustes.bancos, [sobre]: e.target.value };
  guardar();
  toast(`${sobrePorId(sobre).emoji} ${sobrePorId(sobre).nombre} → ${e.target.value} ✓`);
});

registrar({ 'cuadrar-bancos': () => abrirCuadrar() });
