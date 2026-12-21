// Registro rápido de gastos, lista del mes y gastos fijos recurrentes.

import { db, guardar } from './storage.js';
import { bancoDe } from './bancos.js';
import {
  sobrePorId, uid, euros, aCentimos, aTextoImporte, esc, suma, abrirHoja, cerrarHoja,
  cabeceraHoja, campoImporte, errorHoja, toast, registrar, repintar, claveDia, claveMes,
  desdeClaveDia, sumarMeses, mesLargo, nombreDia, fechaCorta, columnas, diasEntre,
} from './utils.js';

// ================= Datos =================

export function nuevoGasto({ importe, sobre, nota = '', impulsivo = false, fecha = new Date().toISOString(), fijoId = null }) {
  const g = { id: uid(), fecha, importe, sobre, nota, impulsivo, fijoId };
  db.estado.gastos.push(g);
  db.estado.sobres[sobre] -= importe;
  return g;
}

export function editarGasto(id, cambios) {
  const g = db.estado.gastos.find((x) => x.id === id);
  if (!g) return;
  db.estado.sobres[g.sobre] += g.importe;
  Object.assign(g, cambios);
  db.estado.sobres[g.sobre] -= g.importe;
}

/** Borra un gasto y devuelve el dinero a su sobre. */
export function borrarGasto(id) {
  const i = db.estado.gastos.findIndex((x) => x.id === id);
  if (i < 0) return;
  const g = db.estado.gastos[i];
  db.estado.sobres[g.sobre] += g.importe;
  db.estado.gastos.splice(i, 1);
}

// ----- Gastos fijos -----

/** Fecha de cobro de un fijo en un mes ("AAAA-MM"). Un día 31 en febrero se cobra el último día. */
function fechaCobro(mes, dia) {
  const [y, m] = mes.split('-').map(Number);
  const ultimo = new Date(y, m, 0).getDate();
  return new Date(y, m - 1, Math.min(dia, ultimo), 12);
}

/** Si el día de este mes ya pasó, se considera pagado: empieza a cobrarse el mes que viene. */
function ultimoCobroInicial(dia, hoy = new Date()) {
  const mes = claveMes(hoy);
  return claveDia(fechaCobro(mes, dia)) <= claveDia(hoy) ? mes : sumarMeses(mes, -1);
}

export const proximoCobro = (f) => fechaCobro(sumarMeses(f.ultimoCobro, 1), f.diaDelMes);

// ---------- Aviso antes de un cobro fijo ----------
// Uno o dos días antes, para tener el dinero en la cuenta de la que se cobra (p. ej. Claude en Revolut).

const DIAS_ANTES = 2;

export function cobrosProximos(ahora = new Date()) {
  const vistos = db.estado.avisos.fijos ?? {};
  return db.estado.fijos
    .map((f) => ({ f, fecha: proximoCobro(f), dias: diasEntre(ahora, proximoCobro(f)) }))
    .filter(({ f, fecha, dias }) => dias >= 0 && dias <= DIAS_ANTES && vistos[f.id] !== claveMes(fecha))
    .sort((a, b) => a.dias - b.dias);
}

export function htmlAvisosFijos(estilo = '') {
  const lista = cobrosProximos();
  if (!lista.length) return '';
  const banco = bancoDe('fijos');
  const cuando = (d) => (d === 0 ? 'hoy' : d === 1 ? 'mañana' : 'pasado mañana');
  return lista.map(({ f, fecha, dias }) => `
    <div class="banner aviso-fijo" role="status" style="${estilo}">
      <p><strong>📅 ${esc(f.nombre)} se cobra ${cuando(dias)} (${fechaCorta(fecha)}): ${euros(f.importe)}</strong><br>
      <small>${banco ? `Asegúrate de tener ese dinero en 🏦 ${esc(banco)}.` : 'Asegúrate de tener ese dinero en la cuenta.'} Tu sobre 🏠 Fijos tiene ${euros(db.estado.sobres.fijos)}.</small></p>
      <div class="banner-botones">
        <button class="btn primario" data-accion="fijo-avisado" data-id="${f.id}" data-mes="${claveMes(fecha)}">Ya lo tengo</button>
      </div>
    </div>`).join('');
}

/**
 * Descuenta del sobre Fijos los gastos fijos cuyo día ya ha llegado.
 * Si la app lleva días sin abrirse, cobra los meses que falten. Devuelve cuántos ha cobrado.
 */
export function aplicarFijos(ahora = new Date()) {
  const hoy = claveDia(ahora);
  let cobrados = 0;
  for (const f of db.estado.fijos) {
    for (let vueltas = 0; vueltas < 24; vueltas++) {
      const mes = sumarMeses(f.ultimoCobro, 1);
      const fecha = fechaCobro(mes, f.diaDelMes);
      if (claveDia(fecha) > hoy) break;
      nuevoGasto({ importe: f.importe, sobre: 'fijos', nota: f.nombre, fecha: fecha.toISOString(), fijoId: f.id });
      f.ultimoCobro = mes;
      cobrados++;
    }
  }
  if (cobrados) guardar();
  return cobrados;
}

// ================= Hoja: nuevo / editar gasto =================

const ORDEN_BOTONES = ['libre', 'fijos', 'emergencias', 'ahorro'];

export function abrirGasto(id = null) {
  const g = id ? db.estado.gastos.find((x) => x.id === id) : null;
  const saldo = (s) => db.estado.sobres[s];
  const dlg = abrirHoja(`
    ${cabeceraHoja(g ? 'Editar gasto' : 'Nuevo gasto')}
    ${campoImporte('g-importe', g ? aTextoImporte(g.importe) : '')}
    <input class="campo" id="g-nota" placeholder="Nota (opcional): café, súper…" maxlength="80" autocomplete="off" value="${esc(g?.nota ?? '')}">
    ${g ? `<label class="etiqueta">Fecha<input class="campo" type="date" id="g-fecha" value="${claveDia(new Date(g.fecha))}" max="${claveDia()}"></label>` : ''}
    <label class="interruptor"><input type="checkbox" id="g-capricho" ${g?.impulsivo ? 'checked' : ''}><span class="pista" aria-hidden="true"></span>🙈 Ha sido un capricho</label>
    <p class="error" data-error></p>
    <p class="ayuda">${g ? 'Toca un sobre para guardar los cambios:' : 'Toca el sobre y listo <small>(Intro = Libre)</small>'}</p>
    <div class="botones-sobre">
      ${ORDEN_BOTONES.map((s) => `
        <button type="button" class="btn-sobre ${g?.sobre === s ? 'actual' : ''}" data-sobre="${s}" style="--c:var(--c-${s})">
          <span class="e">${sobrePorId(s).emoji}</span><span>${sobrePorId(s).nombre}</span>
          <small class="${saldo(s) < 0 ? 'negativo' : ''}">${euros(saldo(s))}</small>
          ${bancoDe(s) ? `<small class="banco">🏦 ${bancoDe(s)}</small>` : ''}
        </button>`).join('')}
    </div>
    ${g?.fijoId ? '<p class="ayuda">🔁 Este gasto se cobró automáticamente como gasto fijo.</p>' : ''}
    ${g ? '<button type="button" class="btn peligro texto ancho" id="g-borrar">Borrar gasto</button>' : ''}
  `);

  const importe = dlg.querySelector('#g-importe');
  if (!g) importe.focus();

  const guardarEn = (sobre) => {
    const c = aCentimos(importe.value);
    if (!(c > 0)) return errorHoja('Escribe el importe.', importe);
    const datos = {
      importe: c,
      sobre,
      nota: dlg.querySelector('#g-nota').value.trim(),
      impulsivo: dlg.querySelector('#g-capricho').checked,
    };
    if (g) {
      const f = dlg.querySelector('#g-fecha').value;
      if (f && f !== claveDia(new Date(g.fecha))) datos.fecha = desdeClaveDia(f).toISOString();
      editarGasto(g.id, datos);
      guardar();
      cerrarHoja();
      toast('Gasto actualizado ✓');
      return;
    }
    const nuevo = nuevoGasto(datos);
    guardar();
    cerrarHoja();
    const s = sobrePorId(sobre);
    const quedan = db.estado.sobres[sobre];
    toast(`−${euros(c)} en ${s.emoji} ${s.nombre}${quedan < 0 ? ' · ¡sobre en negativo!' : ''}`, {
      texto: 'Deshacer',
      alPulsar: () => { borrarGasto(nuevo.id); guardar(); },
    });
  };

  dlg.querySelectorAll('[data-sobre]').forEach((b) => b.addEventListener('click', () => guardarEn(b.dataset.sobre)));
  importe.addEventListener('keydown', (e) => e.key === 'Enter' && guardarEn(g?.sobre ?? 'libre'));
  dlg.querySelector('#g-borrar')?.addEventListener('click', () => {
    if (!confirm('¿Borrar este gasto? El dinero vuelve a su sobre.')) return;
    borrarGasto(g.id);
    guardar();
    cerrarHoja();
    toast('Gasto borrado');
  });
}

// ================= Hoja: gasto fijo =================

function abrirFijo(id = null) {
  const f = id ? db.estado.fijos.find((x) => x.id === id) : null;
  const dlg = abrirHoja(`
    ${cabeceraHoja(f ? 'Editar gasto fijo' : 'Nuevo gasto fijo')}
    <input class="campo" id="f-nombre" placeholder="Nombre: alquiler, móvil, Netflix…" maxlength="40" autocomplete="off" value="${esc(f?.nombre ?? '')}">
    ${campoImporte('f-importe', f ? aTextoImporte(f.importe) : '')}
    <label class="etiqueta">Día del mes en que se cobra
      <input class="campo" type="number" inputmode="numeric" id="f-dia" min="1" max="31" value="${f?.diaDelMes ?? 1}">
    </label>
    <p class="ayuda" data-pista></p>
    <p class="error" data-error></p>
    <button type="button" class="btn primario ancho" id="f-ok">${f ? 'Guardar cambios' : 'Añadir'}</button>
    ${f ? '<button type="button" class="btn peligro texto ancho" id="f-borrar">Borrar gasto fijo</button>' : ''}
  `);
  const nombre = dlg.querySelector('#f-nombre');
  const importe = dlg.querySelector('#f-importe');
  const dia = dlg.querySelector('#f-dia');
  const pista = () => {
    const d = Math.min(31, Math.max(1, Number(dia.value) || 1));
    const ultimo = f && Number(dia.value) === f.diaDelMes ? f.ultimoCobro : ultimoCobroInicial(d);
    dlg.querySelector('[data-pista]').textContent =
      `Se descontará solo del sobre 🏠 Fijos. Próximo cobro: ${fechaCorta(fechaCobro(sumarMeses(ultimo, 1), d))}.`;
  };
  dia.addEventListener('input', pista);
  pista();
  if (!f) nombre.focus();

  dlg.querySelector('#f-ok').addEventListener('click', () => {
    const n = nombre.value.trim();
    const c = aCentimos(importe.value);
    const d = Number(dia.value);
    if (!n) return errorHoja('Ponle un nombre.', nombre);
    if (!(c > 0)) return errorHoja('Escribe el importe.', importe);
    if (!(d >= 1 && d <= 31 && Number.isInteger(d))) return errorHoja('El día tiene que estar entre 1 y 31.', dia);
    if (f) {
      if (d !== f.diaDelMes) f.ultimoCobro = ultimoCobroInicial(d);
      Object.assign(f, { nombre: n, importe: c, diaDelMes: d });
    } else {
      db.estado.fijos.push({ id: uid(), nombre: n, importe: c, diaDelMes: d, ultimoCobro: ultimoCobroInicial(d) });
    }
    guardar();
    cerrarHoja();
    toast(f ? 'Gasto fijo actualizado ✓' : 'Gasto fijo añadido ✓');
  });
  dlg.querySelector('#f-borrar')?.addEventListener('click', () => {
    if (!confirm(`¿Borrar "${f.nombre}"? Los cobros ya hechos se quedan en tu lista.`)) return;
    db.estado.fijos = db.estado.fijos.filter((x) => x.id !== f.id);
    guardar();
    cerrarHoja();
    toast('Gasto fijo borrado');
  });
}

// ================= Vista =================

let mesVista = claveMes();
let pestana = 'movimientos';

export function render(el) {
  if (mesVista > claveMes()) mesVista = claveMes();
  const segmento = `
    <div class="segmento" role="tablist">
      <button role="tab" aria-selected="${pestana === 'movimientos'}" data-accion="gastos-pestana" data-p="movimientos">Movimientos</button>
      <button role="tab" aria-selected="${pestana === 'fijos'}" data-accion="gastos-pestana" data-p="fijos">Gastos fijos</button>
    </div>`;
  const { lateral, principal } = pestana === 'movimientos' ? htmlMovimientos() : htmlFijos();
  el.innerHTML = `${columnas(segmento + lateral, principal)}
    <button class="fab" data-accion="nuevo-gasto" aria-label="Añadir gasto">+</button>`;
}

/** Gastos e ingresos mezclados, del más reciente al más antiguo. */
export function movimientos(filtro = () => true) {
  return [
    ...db.estado.gastos.filter(filtro).map((g) => ({ ...g, tipo: 'gasto' })),
    ...db.estado.ingresos.filter(filtro).map((i) => ({ ...i, tipo: 'ingreso' })),
  ].sort((a, b) => b.fecha.localeCompare(a.fecha));
}

function htmlMovimientos() {
  const movs = movimientos((x) => claveMes(new Date(x.fecha)) === mesVista);
  const gastado = suma(movs.filter((m) => m.tipo === 'gasto'));
  const ingresado = suma(movs.filter((m) => m.tipo === 'ingreso'));

  const porDia = new Map();
  for (const m of movs) {
    const k = claveDia(new Date(m.fecha));
    if (!porDia.has(k)) porDia.set(k, []);
    porDia.get(k).push(m);
  }

  return {
    lateral: `
      <div class="nav-mes">
        <button class="icono" data-accion="gastos-mes" data-d="-1" aria-label="Mes anterior">‹</button>
        <h2>${mesLargo(mesVista)}</h2>
        <button class="icono" data-accion="gastos-mes" data-d="1" aria-label="Mes siguiente" ${mesVista >= claveMes() ? 'disabled' : ''}>›</button>
      </div>
      <div class="dos-cifras">
        <div class="tarjeta"><small>Gastado</small><strong class="negativo">${euros(gastado)}</strong></div>
        <div class="tarjeta"><small>Ingresado</small><strong class="positivo">${euros(ingresado)}</strong></div>
      </div>`,
    principal: movs.length === 0
      ? '<div class="vacio"><p>🧾</p><p>No hay movimientos este mes.</p><button class="btn primario" data-accion="nuevo-gasto">+ Apuntar un gasto</button></div>'
      : [...porDia].map(([dia, lista]) => `
          <h3 class="dia">${nombreDia(desdeClaveDia(dia))}</h3>
          <div class="lista">${lista.map(htmlMovimiento).join('')}</div>`).join(''),
  };
}

export function htmlMovimiento(m) {
  if (m.tipo === 'ingreso') {
    return `
      <button class="mov" data-accion="ver-ingreso" data-id="${m.id}">
        <span class="mov-icono" style="--c:var(--ok)">${m.devolucion ? '↩️' : '💶'}</span>
        <span class="mov-texto"><strong>${esc(m.nota || 'Ingreso')}</strong><small>${m.devolucion ? '↩️ Devolución · vuelve a Libre' : 'Repartido en sobres'}</small></span>
        <span class="mov-importe positivo">+${euros(m.importe)}</span>
      </button>`;
  }
  const s = sobrePorId(m.sobre);
  const etiquetas = [m.nota && s.nombre, m.fijoId && '🔁 fijo', m.impulsivo && '🙈 capricho'].filter(Boolean).join(' · ') || 'Sin nota';
  return `
    <button class="mov" data-accion="editar-gasto" data-id="${m.id}">
      <span class="mov-icono" style="--c:var(--c-${s.id})">${s.emoji}</span>
      <span class="mov-texto"><strong>${esc(m.nota || s.nombre)}</strong><small>${etiquetas}</small></span>
      <span class="mov-importe">−${euros(m.importe)}</span>
    </button>`;
}

function htmlFijos() {
  const fijos = [...db.estado.fijos].sort((a, b) => a.diaDelMes - b.diaDelMes);
  return {
    lateral: `
      <div class="dos-cifras">
        <div class="tarjeta"><small>Fijos al mes</small><strong>${euros(suma(fijos))}</strong></div>
        <div class="tarjeta"><small>🏠 Sobre Fijos</small><strong class="${db.estado.sobres.fijos < 0 ? 'negativo' : ''}">${euros(db.estado.sobres.fijos)}</strong></div>
      </div>
      <button class="btn secundario ancho" data-accion="nuevo-fijo">+ Añadir gasto fijo</button>`,
    principal: fijos.length === 0
      ? '<div class="vacio"><p>🔁</p><p>Apunta una vez tus gastos de cada mes (alquiler, móvil, Netflix…) y se descontarán solos.</p></div>'
      : `<div class="lista">${fijos.map((f) => `
          <button class="mov" data-accion="editar-fijo" data-id="${f.id}">
            <span class="mov-icono" style="--c:var(--c-fijos)">🔁</span>
            <span class="mov-texto"><strong>${esc(f.nombre)}</strong><small>Día ${f.diaDelMes} · próximo: ${fechaCorta(proximoCobro(f))}</small></span>
            <span class="mov-importe">${euros(f.importe)}</span>
          </button>`).join('')}</div>`,
  };
}

registrar({
  'nuevo-gasto': () => abrirGasto(),
  'editar-gasto': (b) => abrirGasto(b.dataset.id),
  'nuevo-fijo': () => abrirFijo(),
  'editar-fijo': (b) => abrirFijo(b.dataset.id),
  'gastos-pestana': (b) => { pestana = b.dataset.p; repintar(); },
  'fijo-avisado': (b) => {
    db.estado.avisos.fijos = { ...(db.estado.avisos.fijos ?? {}), [b.dataset.id]: b.dataset.mes };
    guardar();
    toast('👍 Perfecto, cobro preparado');
  },
  'gastos-mes': (b) => { mesVista = sumarMeses(mesVista, Number(b.dataset.d)); repintar(); },
});

