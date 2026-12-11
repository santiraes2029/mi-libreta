// Regalos: planificar a quién regalar, con presupuesto, y controlar lo gastado.
// "Ya gastado antes" permite empezar a mitad de temporada sin apuntar cada compra pasada.

import { db, guardar } from './storage.js';
import { nuevoGasto, borrarGasto } from './gastos.js';
import { bancoDe } from './bancos.js';
import {
  sobrePorId, uid, euros, aCentimos, aTextoImporte, esc, suma, abrirHoja, cerrarHoja, cabeceraHoja,
  campoImporte, errorHoja, toast, registrar, barra, plural, claveDia, desdeClaveDia, diasEntre, columnas,
} from './utils.js';

const OCASIONES = [
  { id: 'Navidad', emoji: '🎄', dia: '12-25' },
  { id: 'Reyes', emoji: '👑', dia: '01-06' },
  { id: 'Cumpleaños', emoji: '🎂' },
  { id: 'Otro', emoji: '🎁' },
];
const ocasion = (id) => OCASIONES.find((o) => o.id === id) ?? OCASIONES[3];

/** Próxima fecha (AAAA-MM-DD) de un día fijo del año, p. ej. "12-25". */
function proximaFecha(dia, hoy = new Date()) {
  const y = hoy.getFullYear();
  return `${y}-${dia}` >= claveDia(hoy) ? `${y}-${dia}` : `${y + 1}-${dia}`;
}

function cuando(fecha) {
  const n = diasEntre(new Date(), desdeClaveDia(fecha));
  if (n < 0) return 'ya pasó';
  if (n === 0) return '¡es hoy!';
  if (n === 1) return 'mañana';
  return `en ${n} días`;
}

export const pendientes = () => db.estado.regalos.filter((r) => r.estado === 'pendiente');

export function cuentas() {
  const { presupuesto, gastadoAntes } = db.estado.ajustes.regalos;
  const comprados = db.estado.regalos.filter((r) => r.estado === 'comprado');
  const gastado = gastadoAntes + suma(comprados);
  const previsto = suma(pendientes(), 'presupuesto');
  return { presupuesto, gastadoAntes, gastado, previsto, quedan: presupuesto - gastado };
}

// ---------- Hojas ----------

function abrirPresupuesto() {
  const { presupuesto, gastadoAntes } = db.estado.ajustes.regalos;
  const dlg = abrirHoja(`
    ${cabeceraHoja('Presupuesto de regalos')}
    <label class="etiqueta">¿Cuánto quieres gastar en regalos en total?${campoImporte('rp-total', presupuesto ? aTextoImporte(presupuesto) : '', 'Presupuesto total')}</label>
    <label class="etiqueta">¿Cuánto llevas ya gastado en regalos? <small>No hace falta apuntar cada compra: pon el total aproximado. No se resta de tus sobres.</small>${campoImporte('rp-antes', gastadoAntes ? aTextoImporte(gastadoAntes) : '', 'Ya gastado')}</label>
    <p class="error" data-error></p>
    <button type="button" class="btn primario ancho" id="rp-ok">Guardar</button>
  `);
  const total = dlg.querySelector('#rp-total');
  const antes = dlg.querySelector('#rp-antes');
  total.focus();
  dlg.querySelector('#rp-ok').addEventListener('click', () => {
    const t = total.value.trim() ? aCentimos(total.value) : 0;
    const a = antes.value.trim() ? aCentimos(antes.value) : 0;
    if (!(t >= 0)) return errorHoja('Revisa el presupuesto.', total);
    if (!(a >= 0)) return errorHoja('Revisa lo que llevas gastado.', antes);
    db.estado.ajustes.regalos = { presupuesto: t, gastadoAntes: a };
    guardar();
    cerrarHoja();
    toast('Presupuesto guardado ✓');
  });
}

function abrirRegalo(id = null) {
  const r = id ? db.estado.regalos.find((x) => x.id === id) : null;
  const oc = r?.ocasion ?? 'Navidad';
  const fechaInicial = r ? r.fecha ?? '' : proximaFecha('12-25');
  const dlg = abrirHoja(`
    ${cabeceraHoja(r ? 'Editar regalo' : 'Nuevo regalo')}
    <input class="campo" id="r-persona" placeholder="¿Para quién? Mamá, Lucía…" maxlength="40" autocomplete="off" value="${esc(r?.persona ?? '')}">
    <input class="campo" id="r-idea" placeholder="Idea de regalo (opcional)" maxlength="60" autocomplete="off" value="${esc(r?.idea ?? '')}">
    <div class="opciones" role="radiogroup" aria-label="Ocasión">
      ${OCASIONES.map((o) => `<label><input type="radio" name="r-ocasion" value="${o.id}" ${o.id === oc ? 'checked' : ''}><span>${o.emoji} ${o.id}</span></label>`).join('')}
    </div>
    <label class="etiqueta">Fecha <small>(opcional)</small><input class="campo" type="date" id="r-fecha" value="${fechaInicial}"></label>
    <label class="etiqueta">Presupuesto para este regalo <small>(opcional)</small>${campoImporte('r-presupuesto', r?.presupuesto ? aTextoImporte(r.presupuesto) : '', 'Presupuesto del regalo')}</label>
    ${r?.estado === 'comprado' ? `<p class="ayuda">✅ Comprado por ${euros(r.importe)}${r.gastoId ? '' : ' (ya estaba pagado)'}.</p>` : ''}
    <p class="error" data-error></p>
    <button type="button" class="btn primario ancho" id="r-ok">${r ? 'Guardar cambios' : 'Añadir'}</button>
    ${r?.estado === 'comprado' ? '<button type="button" class="btn secundario ancho" id="r-pendiente">Volver a «por comprar»</button>' : ''}
    ${r ? '<button type="button" class="btn peligro texto ancho" id="r-borrar">Borrar regalo</button>' : ''}
  `);
  const persona = dlg.querySelector('#r-persona');
  const fecha = dlg.querySelector('#r-fecha');
  if (!r) persona.focus();

  // Navidad y Reyes ponen su fecha solos.
  dlg.querySelectorAll('[name="r-ocasion"]').forEach((x) => x.addEventListener('change', () => {
    const o = ocasion(x.value);
    if (o.dia) fecha.value = proximaFecha(o.dia);
  }));

  dlg.querySelector('#r-ok').addEventListener('click', () => {
    const p = persona.value.trim();
    const pres = dlg.querySelector('#r-presupuesto');
    const c = pres.value.trim() ? aCentimos(pres.value) : null;
    if (!p) return errorHoja('¿Para quién es?', persona);
    if (c !== null && !(c >= 0)) return errorHoja('Revisa el presupuesto.', pres);
    const datos = {
      persona: p,
      idea: dlg.querySelector('#r-idea').value.trim(),
      ocasion: dlg.querySelector('[name="r-ocasion"]:checked').value,
      fecha: fecha.value || null,
      presupuesto: c,
    };
    if (r) Object.assign(r, datos);
    else db.estado.regalos.push({ id: uid(), ...datos, estado: 'pendiente', importe: null, gastoId: null, fechaCompra: null });
    guardar();
    cerrarHoja();
    toast(r ? 'Regalo actualizado ✓' : `🎁 Apuntado: ${p}`);
  });

  dlg.querySelector('#r-pendiente')?.addEventListener('click', () => {
    if (r.gastoId) borrarGasto(r.gastoId); // devuelve el dinero al sobre
    Object.assign(r, { estado: 'pendiente', importe: null, gastoId: null, fechaCompra: null });
    guardar();
    cerrarHoja();
    toast(`${r.persona} vuelve a «por comprar»`);
  });

  dlg.querySelector('#r-borrar')?.addEventListener('click', () => {
    const aviso = r.gastoId ? '\nEl gasto que se apuntó al comprarlo se queda en tu lista.' : '';
    if (!confirm(`¿Borrar el regalo de ${r.persona}?${aviso}`)) return;
    db.estado.regalos = db.estado.regalos.filter((x) => x.id !== r.id);
    guardar();
    cerrarHoja();
    toast('Regalo borrado');
  });
}

const ORDEN_BOTONES = ['libre', 'fijos', 'emergencias', 'ahorro'];

function abrirCompra(id) {
  const r = db.estado.regalos.find((x) => x.id === id);
  if (!r) return;
  const dlg = abrirHoja(`
    ${cabeceraHoja(`Comprado: ${r.persona}`)}
    ${campoImporte('rc-importe', r.presupuesto ? aTextoImporte(r.presupuesto) : '', '¿Cuánto ha costado?')}
    <p class="error" data-error></p>
    <p class="ayuda">¿De qué sobre sale? Elige según la tarjeta con la que lo has pagado:</p>
    <div class="botones-sobre">
      ${ORDEN_BOTONES.map((s) => `
        <button type="button" class="btn-sobre" data-sobre="${s}" style="--c:var(--c-${s})">
          <span class="e">${sobrePorId(s).emoji}</span><span>${sobrePorId(s).nombre}</span>
          <small class="${db.estado.sobres[s] < 0 ? 'negativo' : ''}">${euros(db.estado.sobres[s])}</small>
          ${bancoDe(s) ? `<small class="banco">🏦 ${bancoDe(s)}</small>` : ''}
        </button>`).join('')}
    </div>
    <button type="button" class="btn secundario ancho" id="rc-antes">Ya lo había pagado (no restar de mis sobres)</button>
  `);
  const importe = dlg.querySelector('#rc-importe');
  importe.focus();
  importe.select();

  const marcar = (sobre) => {
    const c = aCentimos(importe.value);
    if (!(c > 0)) return errorHoja('¿Cuánto ha costado?', importe);
    let gastoId = null;
    if (sobre) {
      const nota = `🎁 ${r.persona}${r.idea ? `: ${r.idea}` : ''}`;
      gastoId = nuevoGasto({ importe: c, sobre, nota }).id;
    }
    Object.assign(r, { estado: 'comprado', importe: c, gastoId, fechaCompra: new Date().toISOString() });
    guardar();
    cerrarHoja();
    const { presupuesto, quedan } = cuentas();
    toast(`✅ ${r.persona} tachado${presupuesto ? ` · ${quedan >= 0 ? `te quedan ${euros(quedan)}` : `te has pasado ${euros(-quedan)}`}` : ''}`);
  };
  dlg.querySelectorAll('[data-sobre]').forEach((b) => b.addEventListener('click', () => marcar(b.dataset.sobre)));
  importe.addEventListener('keydown', (e) => e.key === 'Enter' && marcar('libre'));
  dlg.querySelector('#rc-antes').addEventListener('click', () => marcar(null));
}

// ---------- Vista ----------

function htmlFila(r) {
  const o = ocasion(r.ocasion);
  const detalle = [r.idea || 'Sin idea todavía', r.fecha ? `${o.id} ${cuando(r.fecha)}` : o.id].join(' · ');
  if (r.estado === 'comprado') {
    return `
      <button class="mov" data-accion="editar-regalo" data-id="${r.id}">
        <span class="mov-icono" style="--c:var(--ok)">✅</span>
        <span class="mov-texto"><strong>${esc(r.persona)}</strong><small>${esc(r.idea || o.id)}${r.gastoId ? '' : ' · ya estaba pagado'}</small></span>
        <span class="mov-importe">${euros(r.importe)}</span>
      </button>`;
  }
  return `
    <div class="fila-regalo">
      <button class="mov" data-accion="editar-regalo" data-id="${r.id}">
        <span class="mov-icono" style="--c:var(--c-regalos)">${o.emoji}</span>
        <span class="mov-texto"><strong>${esc(r.persona)}</strong><small>${esc(detalle)}</small></span>
        ${r.presupuesto ? `<span class="mov-importe suave">${euros(r.presupuesto)}</span>` : ''}
      </button>
      <button class="btn-mini" data-accion="comprar-regalo" data-id="${r.id}" aria-label="Marcar ${esc(r.persona)} como comprado">✓ Comprado</button>
    </div>`;
}

export function render(el) {
  const c = cuentas();
  const porComprar = pendientes().sort((a, b) => (a.fecha ?? '9999').localeCompare(b.fecha ?? '9999') || a.persona.localeCompare(b.persona));
  const comprados = db.estado.regalos.filter((r) => r.estado === 'comprado').sort((a, b) => (b.fechaCompra ?? '').localeCompare(a.fechaCompra ?? ''));
  const exceso = c.gastado + c.previsto - c.presupuesto;

  const resumen = `
    <div class="tarjeta regalos-resumen">
      <small>🎁 Presupuesto de regalos</small>
      ${c.presupuesto ? `
        <strong class="cifra-regalos ${c.quedan < 0 ? 'negativo' : ''}">${c.quedan >= 0 ? `Te quedan ${euros(c.quedan)}` : `Te has pasado ${euros(-c.quedan)}`}</strong>
        ${barra(c.gastado / c.presupuesto, c.quedan < 0 ? 'var(--peligro)' : 'var(--c-regalos)')}
        <small>Gastado ${euros(c.gastado)} de ${euros(c.presupuesto)}</small>`
      : `<strong class="cifra-regalos">Gastado ${euros(c.gastado)}</strong><small>Ponte un presupuesto para saber cuánto te queda.</small>`}
      ${c.gastadoAntes ? `<small>Incluye ${euros(c.gastadoAntes)} que ya llevabas gastados.</small>` : ''}
      ${c.previsto ? `<p class="${c.presupuesto && exceso > 0 ? 'aviso-regalos' : 'ayuda'}">${
        c.presupuesto && c.quedan < 0 ? `⚠️ Y aún te falta comprar por unos ${euros(c.previsto)}.`
        : c.presupuesto && exceso > 0 ? `⚠️ Con lo que te falta por comprar (${euros(c.previsto)}) te pasarías ${euros(exceso)}.`
        : `Te falta comprar por unos ${euros(c.previsto)}.`}</p>` : ''}
      <button class="btn secundario ancho" data-accion="regalos-presupuesto">${c.presupuesto || c.gastadoAntes ? 'Cambiar presupuesto' : 'Poner presupuesto'}</button>
    </div>
    <button class="btn primario ancho" data-accion="nuevo-regalo">+ Añadir regalo</button>`;

  const listas = db.estado.regalos.length === 0
    ? '<div class="vacio"><p>🎄</p><p>Apunta a quién te queda por regalar, con una idea y lo que quieres gastar. Lo que ya hayas gastado, ponlo de una vez en «Poner presupuesto».</p></div>'
    : `
      ${porComprar.length ? `<h3 class="dia">Por comprar · ${plural(porComprar.length, 'regalo', 'regalos')}</h3><div class="lista">${porComprar.map(htmlFila).join('')}</div>` : '<div class="vacio"><p>🎉</p><p>¡Todos los regalos comprados!</p></div>'}
      ${comprados.length ? `<h3 class="dia">Comprados</h3><div class="lista">${comprados.map(htmlFila).join('')}</div>` : ''}`;

  el.innerHTML = columnas(resumen, listas);
}

registrar({
  'nuevo-regalo': () => abrirRegalo(),
  'editar-regalo': (b) => abrirRegalo(b.dataset.id),
  'comprar-regalo': (b) => abrirCompra(b.dataset.id),
  'regalos-presupuesto': () => abrirPresupuesto(),
});
