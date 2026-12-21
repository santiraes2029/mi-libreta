// Ingresos y reparto en sobres.

import { db, guardar } from './storage.js';
import { calcularParaMetas, moverAMetas, textoPartes } from './metas.js';
import { htmlTransferencias, bancoDe } from './bancos.js';
import {
  SOBRES, uid, euros, aCentimos, esc, abrirHoja, cerrarHoja, cabeceraHoja,
  campoImporte, errorHoja, toast, registrar, nombreDia,
} from './utils.js';

export const sumaPorcentajes = (p) => SOBRES.reduce((t, s) => t + (Number(p[s.id]) || 0), 0);

/** Reparte un importe (céntimos) según los porcentajes. */
export function calcularReparto(importe, porcentajes) {
  const r = {};
  let asignado = 0;
  for (const s of SOBRES) {
    r[s.id] = Math.floor((importe * (Number(porcentajes[s.id]) || 0)) / 100);
    asignado += r[s.id];
  }
  // Los céntimos del redondeo van al Ahorro; si el Ahorro está al 0 %, al sobre con más %.
  const destino = (Number(porcentajes.ahorro) || 0) > 0 ? 'ahorro'
    : SOBRES.reduce((m, s) => ((Number(porcentajes[s.id]) || 0) > (Number(porcentajes[m]) || 0) ? s.id : m), 'ahorro');
  r[destino] += importe - asignado;
  return r;
}

export function nuevoIngreso({ importe, nota = '', reparto, fecha = new Date().toISOString(), devolucion = false }) {
  // Una parte del Ahorro pasa sola a las metas que tienen %; se guarda para poder deshacerlo.
  const aMetas = calcularParaMetas(reparto.ahorro || 0);
  const ingreso = { id: uid(), fecha, importe, nota, reparto, aMetas, ...(devolucion ? { devolucion: true } : {}) };
  db.estado.ingresos.push(ingreso);
  for (const s of SOBRES) db.estado.sobres[s.id] += reparto[s.id] || 0;
  moverAMetas(aMetas);
  return ingreso;
}

/** Borra un ingreso y deshace su reparto. */
export function borrarIngreso(id) {
  const i = db.estado.ingresos.findIndex((x) => x.id === id);
  if (i < 0) return;
  const { reparto, aMetas } = db.estado.ingresos[i];
  moverAMetas(aMetas, -1);
  for (const s of SOBRES) db.estado.sobres[s.id] -= reparto[s.id] || 0;
  db.estado.ingresos.splice(i, 1);
}

// ---------- Hoja: nuevo ingreso ----------

export function abrirIngreso() {
  const pct = db.estado.ajustes.porcentajes;
  const dlg = abrirHoja(`
    ${cabeceraHoja('Nuevo ingreso')}
    ${campoImporte('i-importe')}
    <input class="campo" id="i-nota" placeholder="Nota: nómina, Bizum de…, venta…" maxlength="60" autocomplete="off">
    <label class="interruptor"><input type="checkbox" id="i-devolucion"><span class="pista" aria-hidden="true"></span>↩️ Es una devolución <small>(te devuelven algo que pagaste tú)</small></label>
    <p class="ayuda" data-solo-devolucion hidden>Va entero a 🎉 Libre: es dinero que ya era tuyo para gastar, así que no se reparte.</p>
    <div data-solo-reparto>
    <p class="ayuda">Repártelo ahora, antes de que te dé tiempo a gastarlo:</p>
    <div class="reparto">
      ${SOBRES.map((s) => `
        <label class="fila-reparto" style="--c:var(--c-${s.id})">
          <span class="nombre">${s.emoji} ${s.nombre}</span>
          <span class="pct"><input type="number" inputmode="numeric" min="0" max="100" data-pct="${s.id}" value="${pct[s.id]}" aria-label="% para ${s.nombre}">%</span>
          <strong data-cant="${s.id}">0,00 €</strong>
        </label>`).join('')}
    </div>
    <p class="suma-pct" data-suma></p>
    <p class="ayuda" data-metas></p>
    <label class="check"><input type="checkbox" id="i-recordar"> Usar estos % la próxima vez</label>
    </div>
    <p class="error" data-error></p>
    <button type="button" class="btn primario ancho" id="i-ok">Repartir en sobres</button>
  `);
  const devolucion = dlg.querySelector('#i-devolucion');

  const importe = dlg.querySelector('#i-importe');
  const leerPct = () => Object.fromEntries([...dlg.querySelectorAll('[data-pct]')].map((x) => [x.dataset.pct, Number(x.value) || 0]));
  const actualizar = () => {
    const esDevolucion = devolucion.checked;
    dlg.querySelector('[data-solo-reparto]').hidden = esDevolucion;
    dlg.querySelector('[data-solo-devolucion]').hidden = !esDevolucion;
    dlg.querySelector('#i-ok').textContent = esDevolucion ? 'Devolver a 🎉 Libre' : 'Repartir en sobres';
    const p = leerPct();
    const total = sumaPorcentajes(p);
    const c = aCentimos(importe.value);
    const r = calcularReparto(Number.isNaN(c) ? 0 : c, p);
    for (const s of SOBRES) dlg.querySelector(`[data-cant="${s.id}"]`).textContent = euros(r[s.id]);
    const aviso = dlg.querySelector('[data-suma]');
    aviso.textContent = total === 100 ? 'Total: 100 % ✓' : `Total: ${total} % — tiene que sumar 100 %`;
    aviso.classList.toggle('mal', total !== 100);
    const partes = textoPartes(calcularParaMetas(r.ahorro));
    dlg.querySelector('[data-metas]').textContent = partes ? `Del Ahorro van solos: ${partes}.` : '';
  };
  dlg.querySelectorAll('input').forEach((x) => x.addEventListener('input', actualizar));
  devolucion.addEventListener('change', actualizar);
  actualizar();
  importe.focus();

  const confirmar = () => {
    const c = aCentimos(importe.value);
    if (!(c > 0)) return errorHoja('Escribe cuánto has cobrado.', importe);
    if (devolucion.checked) {
      const reparto = { fijos: 0, ahorro: 0, emergencias: 0, libre: c };
      nuevoIngreso({ importe: c, nota: dlg.querySelector('#i-nota').value.trim() || 'Devolución', reparto, devolucion: true });
      guardar();
      const transferencias = htmlTransferencias(reparto);
      if (!transferencias) {
        cerrarHoja();
        toast(`↩️ +${euros(c)} vuelven a 🎉 Libre. Para gastar: ${euros(db.estado.sobres.libre)}.`);
        return;
      }
      abrirHoja(`
        ${cabeceraHoja('↩️ Devolución apuntada')}
        <p>+${euros(c)} vuelven a 🎉 Libre. Ahora, en tu banco:</p>
        ${transferencias}
        <button type="button" class="btn primario ancho" data-accion="cerrar-hoja">Hecho</button>`);
      return;
    }
    const p = leerPct();
    if (sumaPorcentajes(p) !== 100) return errorHoja('Los porcentajes tienen que sumar 100 %.');
    if (dlg.querySelector('#i-recordar').checked) db.estado.ajustes.porcentajes = p;
    const ing = nuevoIngreso({ importe: c, nota: dlg.querySelector('#i-nota').value.trim(), reparto: calcularReparto(c, p) });
    guardar();
    const partes = textoPartes(ing.aMetas);
    const transferencias = htmlTransferencias(ing.reparto);
    if (!transferencias) {
      cerrarHoja();
      toast(`+${euros(c)} repartidos. ${partes ? `${partes}. ` : ''}Para gastar: ${euros(db.estado.sobres.libre)}.`);
      return;
    }
    // Lo que hay que hacer ahora en el banco para que el dinero real coincida con los sobres.
    abrirHoja(`
      ${cabeceraHoja('✅ Ingreso repartido')}
      <p>+${euros(c)} repartidos en tus sobres. Ahora, en tu banco:</p>
      ${transferencias}
      ${partes ? `<p class="ayuda">De tu Ahorro, a tus metas: ${partes}.</p>` : ''}
      <button type="button" class="btn primario ancho" data-accion="cerrar-hoja">Hecho</button>`);
  };
  dlg.querySelector('#i-ok').addEventListener('click', confirmar);
  importe.addEventListener('keydown', (e) => e.key === 'Enter' && confirmar());
}

// ---------- Hoja: repartir todo el dinero de nuevo ----------
// Para empezar de cero: escribes todo lo que tienes y se reparte con tus porcentajes,
// como si fuera un ingreso nuevo. Las metas no se tocan.

function abrirRepartirTodo() {
  const pct = db.estado.ajustes.porcentajes;
  const dlg = abrirHoja(`
    ${cabeceraHoja('🔄 Repartir todo mi dinero')}
    <p class="ayuda">Escribe cuánto dinero tienes ahora <strong>en total</strong>, sumando tus bancos. Se reparte en tus sobres con tus porcentajes y te digo qué dejar en cada banco.</p>
    ${campoImporte('rt-total', '', 'Dinero total que tienes')}
    <ul class="lista-simple" data-previa></ul>
    <p class="error" data-error></p>
    <button type="button" class="btn primario ancho" id="rt-ok">Repartir así</button>
  `);
  const total = dlg.querySelector('#rt-total');
  const previa = () => {
    const c = aCentimos(total.value);
    const r = calcularReparto(c > 0 ? c : 0, pct);
    dlg.querySelector('[data-previa]').innerHTML = SOBRES.map((s) =>
      `<li><span>${s.emoji} ${s.nombre} <small>${pct[s.id]} %${bancoDe(s.id) ? ` · ${esc(bancoDe(s.id))}` : ''}</small></span><strong>${euros(r[s.id])}</strong></li>`).join('');
  };
  total.addEventListener('input', previa);
  previa();
  total.focus();
  const ok = () => {
    const c = aCentimos(total.value);
    if (!(c > 0)) return errorHoja('Escribe cuánto tienes en total.', total);
    const antes = { ...db.estado.sobres };
    const reparto = calcularReparto(c, pct);
    db.estado.sobres = { ...reparto };
    db.estado.ajustesSaldo.push({ fecha: new Date().toISOString(), tipo: 'repartir-todo', antes, despues: { ...reparto } });
    guardar();
    abrirHoja(`
      ${cabeceraHoja('✅ Dinero repartido')}
      <p>${euros(c)} repartidos en tus sobres. Si ahora lo tienes todo en un banco:</p>
      ${htmlTransferencias(reparto) || '<p class="ayuda">No hace falta mover nada entre bancos.</p>'}
      <p class="ayuda">Si ya tenías parte en el otro banco, pulsa después «Cuadrar» en Inicio y te digo exactamente cuánto falta mover.</p>
      <button type="button" class="btn primario ancho" data-accion="cerrar-hoja">Hecho</button>`);
  };
  dlg.querySelector('#rt-ok').addEventListener('click', ok);
  total.addEventListener('keydown', (e) => e.key === 'Enter' && ok());
}

// ---------- Hoja: detalle de un ingreso ----------

export function abrirDetalleIngreso(id) {
  const ing = db.estado.ingresos.find((x) => x.id === id);
  if (!ing) return;
  const dlg = abrirHoja(`
    ${cabeceraHoja(ing.nota || 'Ingreso')}
    <p class="grande positivo">+${euros(ing.importe)}</p>
    <p class="ayuda">${nombreDia(ing.fecha)} · repartido así:</p>
    <ul class="lista-simple">
      ${SOBRES.map((s) => `<li><span>${s.emoji} ${s.nombre}</span><strong>${euros(ing.reparto[s.id])}</strong></li>`).join('')}
    </ul>
    ${textoPartes(ing.aMetas ?? {}) ? `<p class="ayuda">Del Ahorro fueron a tus metas: ${textoPartes(ing.aMetas)}.</p>` : ''}
    ${htmlTransferencias(ing.reparto) ? `<p class="ayuda">Lo que había que mover entre bancos:</p>${htmlTransferencias(ing.reparto)}` : ''}
    <button type="button" class="btn peligro texto ancho" id="i-borrar">Borrar ingreso (deshace el reparto)</button>
  `);
  dlg.querySelector('#i-borrar').addEventListener('click', () => {
    if (!confirm('¿Borrar este ingreso? Se restará de cada sobre lo que se repartió.')) return;
    borrarIngreso(id);
    guardar();
    cerrarHoja();
    toast('Ingreso borrado');
  });
}

// ---------- Ajustes: porcentajes por defecto ----------

export function htmlAjustesPorcentajes() {
  const p = db.estado.ajustes.porcentajes;
  return `
    <div class="reparto" id="aj-pct">
      ${SOBRES.map((s) => `
        <label class="fila-reparto" style="--c:var(--c-${s.id})">
          <span class="nombre">${s.emoji} ${s.nombre}<small>${esc(s.desc)}</small></span>
          <span class="pct"><input type="number" inputmode="numeric" min="0" max="100" data-pct="${s.id}" value="${p[s.id]}" aria-label="% para ${s.nombre}">%</span>
        </label>`).join('')}
    </div>
    <button type="button" class="btn secundario ancho" data-accion="guardar-porcentajes">Guardar reparto</button>`;
}

registrar({
  'nuevo-ingreso': () => abrirIngreso(),
  'repartir-todo': () => abrirRepartirTodo(),
  'ver-ingreso': (b) => abrirDetalleIngreso(b.dataset.id),
  'guardar-porcentajes': () => {
    const p = Object.fromEntries([...document.querySelectorAll('#aj-pct [data-pct]')].map((x) => [x.dataset.pct, Number(x.value) || 0]));
    const total = sumaPorcentajes(p);
    if (total !== 100) return toast(`Suman ${total} %. Tienen que sumar 100 %.`);
    db.estado.ajustes.porcentajes = p;
    guardar();
    toast('Reparto guardado ✓');
  },
});

