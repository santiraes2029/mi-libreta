// Metas de ahorro: se llenan con dinero del sobre Ahorro.
// Cada meta puede recibir automáticamente un % del Ahorro de cada ingreso.
// Las de tipo "inversión" no tienen final: acumulan lo que vas aportando cada mes.

import { db, guardar } from './storage.js';
import {
  uid, euros, aCentimos, aTextoImporte, esc, suma, abrirHoja, cerrarHoja, cabeceraHoja, campoImporte,
  errorHoja, toast, registrar, barra, columnas, sumarDias,
} from './utils.js';

const EMOJIS = ['🎯', '🖥️', '🏋️', '📈', '🚨', '✈️', '🚗', '🏠', '📱', '🎓', '🎁', '🐶'];

const esInversion = (m) => m.tipo === 'inversion';
const falta = (m) => (esInversion(m) ? Infinity : Math.max(0, m.objetivo - m.ahorrado));

/** Lo que ha ido al sobre Ahorro en los últimos 30 días: el ritmo mensual de ahorro. */
export function ahorroMensual(ahora = new Date()) {
  const desde = sumarDias(ahora, -30).toISOString();
  return db.estado.ingresos.filter((i) => i.fecha >= desde).reduce((t, i) => t + (i.reparto.ahorro || 0), 0);
}

/**
 * Cuánto recibe cada meta de una cantidad de Ahorro, según su %.
 * Una meta no recibe más de lo que le falta; lo que no se asigna se queda en el sobre Ahorro.
 */
export function calcularParaMetas(ahorro) {
  const r = {};
  for (const m of db.estado.metas) {
    if (!(m.porcentaje > 0)) continue;
    const parte = Math.min(Math.floor((ahorro * m.porcentaje) / 100), falta(m));
    if (parte > 0) r[m.id] = parte;
  }
  return r;
}

/** Mueve dinero del sobre Ahorro a las metas (signo = -1 para deshacerlo). */
export function moverAMetas(partes, signo = 1) {
  for (const [id, c] of Object.entries(partes ?? {})) {
    const m = db.estado.metas.find((x) => x.id === id);
    if (!m) continue; // meta borrada: su dinero ya se gestionó al borrarla
    m.ahorrado += signo * c;
    db.estado.sobres.ahorro -= signo * c;
  }
}

export const textoPartes = (partes) => Object.entries(partes)
  .map(([id, c]) => { const m = db.estado.metas.find((x) => x.id === id); return m ? `${euros(c)} a ${m.emoji} ${m.nombre}` : ''; })
  .filter(Boolean).join(', ');

/** "Al ritmo actual la tendrás en diciembre de 2028", o null si no se puede calcular. */
export function prevision(m) {
  const ritmo = Math.floor((ahorroMensual() * (m.porcentaje || 0)) / 100);
  if (!ritmo) return null;
  if (esInversion(m)) return { ritmo };
  const meses = Math.ceil(falta(m) / ritmo);
  const fecha = new Date();
  fecha.setMonth(fecha.getMonth() + meses);
  return { ritmo, meses, fecha: fecha.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' }) };
}

const porcentajeLibre = (excepto = null) =>
  100 - db.estado.metas.filter((m) => m.id !== excepto).reduce((t, m) => t + (m.porcentaje || 0), 0);

// ---------- Hojas ----------

function abrirMeta(id = null) {
  const m = id ? db.estado.metas.find((x) => x.id === id) : null;
  const libre = porcentajeLibre(m?.id);
  const tipo = m?.tipo ?? 'meta';
  const dlg = abrirHoja(`
    ${cabeceraHoja(m ? 'Editar meta' : 'Nueva meta')}
    <div class="opciones" role="radiogroup" aria-label="Tipo de meta">
      <label><input type="radio" name="m-tipo" value="meta" ${tipo === 'meta' ? 'checked' : ''}><span>🎯 Con objetivo</span></label>
      <label><input type="radio" name="m-tipo" value="inversion" ${tipo === 'inversion' ? 'checked' : ''}><span>📈 Inversión (sin final)</span></label>
    </div>
    <div class="emojis" role="radiogroup" aria-label="Icono">
      ${EMOJIS.map((e, i) => `<label><input type="radio" name="m-emoji" value="${e}" ${(m ? m.emoji === e : i === 0) ? 'checked' : ''}><span>${e}</span></label>`).join('')}
    </div>
    <input class="campo" id="m-nombre" placeholder="Nombre: setup, viaje, fondo de emergencia…" maxlength="40" autocomplete="off" value="${esc(m?.nombre ?? '')}">
    <label class="etiqueta" data-solo-objetivo>Objetivo ${campoImporte('m-objetivo', m?.objetivo ? aTextoImporte(m.objetivo) : '', 'Objetivo en euros')}</label>
    <label class="etiqueta">% de tu 🐷 Ahorro que va aquí solo, en cada ingreso
      <small>Te queda ${libre} % sin asignar. Pon 0 para aportar a mano.</small>
      <input class="campo" type="number" inputmode="numeric" min="0" max="${libre}" id="m-pct" value="${m?.porcentaje ?? 0}">
    </label>
    ${m ? '' : `<label class="etiqueta">¿Ya tienes algo ahorrado o invertido para esto? <small>(opcional, no sale de tus sobres)</small>${campoImporte('m-ya', '', 'Ya ahorrado')}</label>`}
    <p class="error" data-error></p>
    <button type="button" class="btn primario ancho" id="m-ok">${m ? 'Guardar cambios' : 'Crear meta'}</button>
    ${m ? '<button type="button" class="btn peligro texto ancho" id="m-borrar">Borrar meta</button>' : ''}
  `);
  const nombre = dlg.querySelector('#m-nombre');
  const objetivo = dlg.querySelector('#m-objetivo');
  const pct = dlg.querySelector('#m-pct');
  const leerTipo = () => dlg.querySelector('[name="m-tipo"]:checked').value;
  const mostrarObjetivo = () => { dlg.querySelector('[data-solo-objetivo]').hidden = leerTipo() === 'inversion'; };
  dlg.querySelectorAll('[name="m-tipo"]').forEach((x) => x.addEventListener('change', () => {
    mostrarObjetivo();
    if (x.value === 'inversion' && !m) dlg.querySelector('[name="m-emoji"][value="📈"]').checked = true;
  }));
  mostrarObjetivo();
  if (!m) nombre.focus();

  dlg.querySelector('#m-ok').addEventListener('click', () => {
    const n = nombre.value.trim();
    const t = leerTipo();
    const obj = t === 'inversion' ? null : aCentimos(objetivo.value);
    const p = Number(pct.value || 0);
    const emoji = dlg.querySelector('[name="m-emoji"]:checked')?.value ?? '🎯';
    if (!n) return errorHoja('Ponle un nombre.', nombre);
    if (t === 'meta' && !(obj > 0)) return errorHoja('¿Cuánto quieres ahorrar?', objetivo);
    if (!(Number.isInteger(p) && p >= 0)) return errorHoja('El % tiene que ser un número entero.', pct);
    if (p > libre) return errorHoja(`Solo te queda ${libre} % del Ahorro sin asignar. Baja el % de otra meta primero.`, pct);
    if (m) {
      Object.assign(m, { nombre: n, objetivo: obj, emoji, tipo: t, porcentaje: p });
    } else {
      const ya = dlg.querySelector('#m-ya');
      const inicial = ya.value.trim() ? aCentimos(ya.value) : 0;
      if (!(inicial >= 0)) return errorHoja('Revisa lo que ya tienes ahorrado.', ya);
      db.estado.metas.push({ id: uid(), nombre: n, emoji, objetivo: obj, ahorrado: inicial, porcentaje: p, tipo: t });
    }
    guardar();
    cerrarHoja();
    toast(m ? 'Meta actualizada ✓' : `${emoji} Meta creada. ¡A por ella!`);
  });

  dlg.querySelector('#m-borrar')?.addEventListener('click', () => {
    if (!confirm(`¿Borrar la meta "${m.nombre}"?`)) return;
    if (m.ahorrado > 0 && confirm(`¿Devolver los ${euros(m.ahorrado)} al sobre 🐷 Ahorro?\n(Cancelar = no devolverlos, por ejemplo si ya los has gastado o invertido)`)) {
      db.estado.sobres.ahorro += m.ahorrado;
    }
    db.estado.metas = db.estado.metas.filter((x) => x.id !== m.id);
    guardar();
    cerrarHoja();
    toast('Meta borrada');
  });
}

function abrirAportar(id) {
  const m = db.estado.metas.find((x) => x.id === id);
  if (!m) return;
  const disponible = db.estado.sobres.ahorro;
  const resto = falta(m);
  if (disponible <= 0) {
    abrirHoja(`
      ${cabeceraHoja(`${m.emoji} ${m.nombre}`)}
      <p>Tu sobre 🐷 Ahorro está vacío. Cuando añadas un ingreso, una parte irá ahí y podrás aportarla a esta meta.</p>
      <button type="button" class="btn primario ancho" data-accion="nuevo-ingreso">+ Añadir ingreso</button>`);
    return;
  }
  const sugerido = Math.min(disponible, resto);
  const dlg = abrirHoja(`
    ${cabeceraHoja(`Aportar a ${m.emoji} ${m.nombre}`)}
    <p class="ayuda">En tu sobre 🐷 Ahorro hay <strong>${euros(disponible)}</strong>.${resto !== Infinity ? ` Te faltan ${euros(resto)} para la meta.` : ''}</p>
    ${campoImporte('a-importe', aTextoImporte(sugerido))}
    <p class="error" data-error></p>
    <button type="button" class="btn primario ancho" id="a-ok">Aportar</button>
  `);
  const importe = dlg.querySelector('#a-importe');
  importe.focus();
  importe.select();
  const ok = () => {
    const c = aCentimos(importe.value);
    if (!(c > 0)) return errorHoja('Escribe cuánto quieres aportar.', importe);
    if (c > db.estado.sobres.ahorro) return errorHoja(`Solo tienes ${euros(db.estado.sobres.ahorro)} en el sobre Ahorro.`, importe);
    const antes = m.ahorrado;
    db.estado.sobres.ahorro -= c;
    m.ahorrado += c;
    guardar();
    cerrarHoja();
    const conseguida = !esInversion(m) && antes < m.objetivo && m.ahorrado >= m.objetivo;
    toast(conseguida ? `🎉 ¡Meta "${m.nombre}" conseguida!` : `+${euros(c)} a ${m.emoji} ${m.nombre}`);
  };
  dlg.querySelector('#a-ok').addEventListener('click', ok);
  importe.addEventListener('keydown', (e) => e.key === 'Enter' && ok());
}

// ---------- Vista ----------

function htmlMeta(m) {
  const prev = prevision(m);
  const pctTexto = m.porcentaje ? `Recibe el ${m.porcentaje} % de tu Ahorro` : 'Aportas tú a mano';
  if (esInversion(m)) {
    return `
      <div class="meta inversion">
        <button class="meta-cab" data-accion="editar-meta" data-id="${m.id}" aria-label="Editar ${esc(m.nombre)}">
          <span class="emoji-meta">${m.emoji}</span>
          <span class="mov-texto"><strong>${esc(m.nombre)}</strong><small>Llevas ${euros(m.ahorrado)} · ${pctTexto}</small></span>
        </button>
        <p class="ayuda">${prev ? `≈ ${euros(prev.ritmo)} al mes. Cuando te entre, pásalo a tu bróker.` : 'Ponle un % o aporta a mano. Cuando te entre, pásalo a tu bróker.'}</p>
        <button class="btn secundario ancho" data-accion="aportar-meta" data-id="${m.id}">+ Aportar desde 🐷 Ahorro</button>
      </div>`;
  }
  const fr = m.objetivo ? m.ahorrado / m.objetivo : 0;
  const hecha = m.ahorrado >= m.objetivo;
  return `
    <div class="meta ${hecha ? 'hecha' : ''}">
      <button class="meta-cab" data-accion="editar-meta" data-id="${m.id}" aria-label="Editar ${esc(m.nombre)}">
        <span class="emoji-meta">${m.emoji}</span>
        <span class="mov-texto"><strong>${esc(m.nombre)}</strong><small>${euros(m.ahorrado)} de ${euros(m.objetivo)} · ${pctTexto}</small></span>
        <span class="pct-meta">${Math.floor(fr * 100)} %</span>
      </button>
      ${barra(fr, hecha ? 'var(--ok)' : 'var(--c-ahorro)')}
      ${hecha ? '<p class="ayuda">🎉 ¡Conseguida!</p>' : `
        <p class="ayuda">${prev ? `📅 A ≈ ${euros(prev.ritmo)} al mes, la tendrás en <strong>${prev.fecha}</strong> (${prev.meses} ${prev.meses === 1 ? 'mes' : 'meses'}).` : m.porcentaje ? '📅 Cuando apuntes ingresos te diré cuándo la tendrás.' : ''}</p>
        <button class="btn secundario ancho" data-accion="aportar-meta" data-id="${m.id}">+ Aportar desde 🐷 Ahorro</button>`}
    </div>`;
}

export function render(el) {
  const metas = db.estado.metas;
  const conPct = metas.filter((m) => m.porcentaje > 0);
  const sinAsignar = porcentajeLibre();
  el.innerHTML = columnas(`
    <div class="dos-cifras">
      <div class="tarjeta"><small>🐷 Para repartir</small><strong>${euros(db.estado.sobres.ahorro)}</strong></div>
      <div class="tarjeta"><small>En tus metas</small><strong class="positivo">${euros(suma(metas, 'ahorrado'))}</strong></div>
    </div>
    ${conPct.length ? `
      <section class="tarjeta">
        <h3>Reparto automático del Ahorro</h3>
        <ul class="lista-simple">
          ${conPct.map((m) => `<li><span>${m.emoji} ${esc(m.nombre)}${falta(m) === 0 ? ' <small>(conseguida: su parte se queda en Ahorro)</small>' : ''}</span><strong>${m.porcentaje} %</strong></li>`).join('')}
          ${sinAsignar ? `<li><span>🐷 Se queda en Ahorro</span><strong>${sinAsignar} %</strong></li>` : ''}
        </ul>
      </section>` : ''}
    <button class="btn primario ancho solo-escritorio" data-accion="nueva-meta">+ Nueva meta</button>`, `
    ${metas.length === 0
      ? '<div class="vacio"><p>🎯</p><p>Crea tu primera meta, por ejemplo 🖥️ Setup, o una 📈 Inversión. Dale un % y se llenará sola con cada ingreso.</p></div>'
      : `<div class="lista-metas">${metas.map(htmlMeta).join('')}</div>`}
    <button class="btn primario ancho solo-movil" data-accion="nueva-meta">+ Nueva meta</button>`);
}

registrar({
  'nueva-meta': () => abrirMeta(),
  'editar-meta': (b) => abrirMeta(b.dataset.id),
  'aportar-meta': (b) => abrirAportar(b.dataset.id),
});
