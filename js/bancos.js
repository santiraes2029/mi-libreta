// Bancos: en qué cuenta real está el dinero de cada sobre, y "cuadrar" los sobres con el saldo real.
// Por defecto: Fijos y Emergencias en Santander (donde entra la nómina); Libre y Ahorro en Revolut.

import { db, guardar } from './storage.js';
import {
  SOBRES, sobrePorId, euros, esc, aCentimos, abrirHoja, cerrarHoja, cabeceraHoja, campoImporte, errorHoja, toast,
  registrar,
} from './utils.js';

const BANCOS = ['Santander', 'Revolut'];

export const bancoDe = (sobre) => db.estado.ajustes.bancos?.[sobre] ?? '';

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

/** A qué sobre va por defecto la diferencia al cuadrar: el más "flexible" de esa cuenta. */
const PREFERENCIA = ['libre', 'emergencias', 'ahorro', 'fijos'];
const sobrePorDefecto = (c) => PREFERENCIA.find((s) => c.sobres.includes(s));

export function htmlBancos(estilo = '') {
  const lista = cuentas();
  if (!lista.length) return '';
  return `
    <div class="tarjeta bancos" style="${estilo}">
      <div class="bancos-totales">
        ${lista.map((c) => `<span>🏦 ${c.nombre} <strong class="${c.total < 0 ? 'negativo' : ''}">${euros(c.total)}</strong></span>`).join('')}
      </div>
      <button class="btn secundario ancho" data-accion="cuadrar-bancos">¿No coincide con tu banco? Cuadrar</button>
    </div>`;
}

function abrirCuadrar() {
  const lista = cuentas();
  const dlg = abrirHoja(`
    ${cabeceraHoja('Cuadrar con el banco')}
    <p class="ayuda">Abre la app de cada banco y escribe el saldo que tienes ahora. La diferencia se suma o se resta en el sobre que elijas. Deja en blanco el banco que no quieras tocar.</p>
    ${lista.map((c, i) => `
      <section class="cuadre" data-i="${i}">
        <h3>🏦 ${c.nombre}</h3>
        <p class="ayuda">En la app: ${c.sobres.map((s) => `${sobrePorId(s).emoji} ${sobrePorId(s).nombre} ${euros(db.estado.sobres[s])}`).join(' + ')} = <strong>${euros(c.total)}</strong></p>
        <label class="etiqueta">Saldo real en ${c.nombre}${c.sobres.includes('ahorro') ? ' <small>(sin contar las huchas de tus metas)</small>' : ''}
          ${campoImporte(`cb-${i}`, '', `Saldo real en ${c.nombre}`)}
        </label>
        <p class="diferencia" data-dif></p>
        <div class="opciones" role="radiogroup" aria-label="Sobre donde ajustar la diferencia de ${c.nombre}">
          ${c.sobres.map((s) => `<label><input type="radio" name="cb-sobre-${i}" value="${s}" ${s === sobrePorDefecto(c) ? 'checked' : ''}><span>${sobrePorId(s).emoji} ${sobrePorId(s).nombre}</span></label>`).join('')}
        </div>
      </section>`).join('')}
    <p class="error" data-error></p>
    <button type="button" class="btn primario ancho" id="cb-ok">Cuadrar</button>
  `);

  const leer = (i) => {
    const v = dlg.querySelector(`#cb-${i}`).value.trim();
    if (!v) return null;
    const neg = v.startsWith('-') || v.startsWith('−');
    const c = aCentimos(v.replace(/^[-−]/, ''));
    return Number.isNaN(c) ? NaN : neg ? -c : c;
  };
  const actualizar = () => lista.forEach((c, i) => {
    const real = leer(i);
    const p = dlg.querySelector(`.cuadre[data-i="${i}"] [data-dif]`);
    if (real === null || Number.isNaN(real)) { p.textContent = ''; return; }
    const dif = real - c.total;
    p.textContent = dif === 0 ? '✓ Ya cuadra' : `Diferencia: ${dif > 0 ? '+' : '−'}${euros(Math.abs(dif))}`;
    p.className = `diferencia ${dif === 0 ? 'positivo' : ''}`;
  });
  dlg.querySelectorAll('input').forEach((x) => x.addEventListener('input', actualizar));
  dlg.querySelector('#cb-0')?.focus();

  dlg.querySelector('#cb-ok').addEventListener('click', () => {
    const cambios = [];
    for (const [i, c] of lista.entries()) {
      const real = leer(i);
      if (real === null) continue;
      if (Number.isNaN(real)) return errorHoja(`Revisa el saldo de ${c.nombre}.`, dlg.querySelector(`#cb-${i}`));
      const dif = real - c.total;
      if (!dif) continue;
      const sobre = dlg.querySelector(`[name="cb-sobre-${i}"]:checked`).value;
      cambios.push({ sobre, dif });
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
  const sobre = e.target.dataset?.banco;
  if (!sobre) return;
  db.estado.ajustes.bancos = { ...db.estado.ajustes.bancos, [sobre]: e.target.value };
  guardar();
  toast(`${sobrePorId(sobre).emoji} ${sobrePorId(sobre).nombre} → ${e.target.value} ✓`);
});

registrar({ 'cuadrar-bancos': () => abrirCuadrar() });
