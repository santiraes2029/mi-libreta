// Ingresos y reparto en sobres.

import { db, guardar } from './storage.js';
import {
  SOBRES, uid, euros, aCentimos, esc, abrirHoja, cerrarHoja, cabeceraHoja,
  campoImporte, errorHoja, toast, registrar, nombreDia,
} from './utils.js';

export const sumaPorcentajes = (p) => SOBRES.reduce((t, s) => t + (Number(p[s.id]) || 0), 0);

/** Reparte un importe (céntimos) según los porcentajes. Lo que sobra por redondeo va al Ahorro. */
export function calcularReparto(importe, porcentajes) {
  const r = {};
  let asignado = 0;
  for (const s of SOBRES) {
    r[s.id] = Math.floor((importe * (Number(porcentajes[s.id]) || 0)) / 100);
    asignado += r[s.id];
  }
  r.ahorro += importe - asignado;
  return r;
}

export function nuevoIngreso({ importe, nota = '', reparto, fecha = new Date().toISOString() }) {
  const ingreso = { id: uid(), fecha, importe, nota, reparto };
  db.estado.ingresos.push(ingreso);
  for (const s of SOBRES) db.estado.sobres[s.id] += reparto[s.id] || 0;
  return ingreso;
}

/** Borra un ingreso y deshace su reparto. */
export function borrarIngreso(id) {
  const i = db.estado.ingresos.findIndex((x) => x.id === id);
  if (i < 0) return;
  const { reparto } = db.estado.ingresos[i];
  for (const s of SOBRES) db.estado.sobres[s.id] -= reparto[s.id] || 0;
  db.estado.ingresos.splice(i, 1);
}

// ---------- Hoja: nuevo ingreso ----------

export function abrirIngreso() {
  const pct = db.estado.ajustes.porcentajes;
  const dlg = abrirHoja(`
    ${cabeceraHoja('Nuevo ingreso')}
    ${campoImporte('i-importe')}
    <input class="campo" id="i-nota" placeholder="Nota: nómina, venta, regalo…" maxlength="60" autocomplete="off">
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
    <label class="check"><input type="checkbox" id="i-recordar"> Usar estos % la próxima vez</label>
    <p class="error" data-error></p>
    <button type="button" class="btn primario ancho" id="i-ok">Repartir en sobres</button>
  `);

  const importe = dlg.querySelector('#i-importe');
  const leerPct = () => Object.fromEntries([...dlg.querySelectorAll('[data-pct]')].map((x) => [x.dataset.pct, Number(x.value) || 0]));
  const actualizar = () => {
    const p = leerPct();
    const total = sumaPorcentajes(p);
    const c = aCentimos(importe.value);
    const r = calcularReparto(Number.isNaN(c) ? 0 : c, p);
    for (const s of SOBRES) dlg.querySelector(`[data-cant="${s.id}"]`).textContent = euros(r[s.id]);
    const aviso = dlg.querySelector('[data-suma]');
    aviso.textContent = total === 100 ? 'Total: 100 % ✓' : `Total: ${total} % — tiene que sumar 100 %`;
    aviso.classList.toggle('mal', total !== 100);
  };
  dlg.querySelectorAll('input').forEach((x) => x.addEventListener('input', actualizar));
  actualizar();
  importe.focus();

  const confirmar = () => {
    const c = aCentimos(importe.value);
    if (!(c > 0)) return errorHoja('Escribe cuánto has cobrado.', importe);
    const p = leerPct();
    if (sumaPorcentajes(p) !== 100) return errorHoja('Los porcentajes tienen que sumar 100 %.');
    if (dlg.querySelector('#i-recordar').checked) db.estado.ajustes.porcentajes = p;
    nuevoIngreso({ importe: c, nota: dlg.querySelector('#i-nota').value.trim(), reparto: calcularReparto(c, p) });
    guardar();
    cerrarHoja();
    toast(`+${euros(c)} repartidos. Ya tienes ${euros(db.estado.sobres.libre)} para gastar.`);
  };
  dlg.querySelector('#i-ok').addEventListener('click', confirmar);
  importe.addEventListener('keydown', (e) => e.key === 'Enter' && confirmar());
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

