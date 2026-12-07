// Metas de ahorro: se llenan con dinero del sobre Ahorro.

import { db, guardar } from './storage.js';
import {
  uid, euros, aCentimos, aTextoImporte, esc, suma, abrirHoja, cerrarHoja, cabeceraHoja, campoImporte,
  errorHoja, toast, registrar, barra, columnas,
} from './utils.js';

const EMOJIS = ['🎯', '🚨', '✈️', '🏖️', '🚗', '🏠', '💻', '📱', '🎓', '🎁', '💍', '🐶'];

function abrirMeta(id = null) {
  const m = id ? db.estado.metas.find((x) => x.id === id) : null;
  const dlg = abrirHoja(`
    ${cabeceraHoja(m ? 'Editar meta' : 'Nueva meta')}
    <div class="emojis" role="radiogroup" aria-label="Icono">
      ${EMOJIS.map((e, i) => `<label><input type="radio" name="m-emoji" value="${e}" ${(m ? m.emoji === e : i === 0) ? 'checked' : ''}><span>${e}</span></label>`).join('')}
    </div>
    <input class="campo" id="m-nombre" placeholder="Nombre: viaje, fondo de emergencia…" maxlength="40" autocomplete="off" value="${esc(m?.nombre ?? '')}">
    <label class="etiqueta">Objetivo ${campoImporte('m-objetivo', m ? aTextoImporte(m.objetivo) : '', 'Objetivo en euros')}</label>
    ${m ? '' : `<label class="etiqueta">¿Ya tienes algo ahorrado para esto? <small>(opcional, no sale de tus sobres)</small>${campoImporte('m-ya', '', 'Ya ahorrado')}</label>`}
    <p class="error" data-error></p>
    <button type="button" class="btn primario ancho" id="m-ok">${m ? 'Guardar cambios' : 'Crear meta'}</button>
    ${m ? '<button type="button" class="btn peligro texto ancho" id="m-borrar">Borrar meta</button>' : ''}
  `);
  const nombre = dlg.querySelector('#m-nombre');
  const objetivo = dlg.querySelector('#m-objetivo');
  if (!m) nombre.focus();

  dlg.querySelector('#m-ok').addEventListener('click', () => {
    const n = nombre.value.trim();
    const obj = aCentimos(objetivo.value);
    const emoji = dlg.querySelector('[name="m-emoji"]:checked')?.value ?? '🎯';
    if (!n) return errorHoja('Ponle un nombre.', nombre);
    if (!(obj > 0)) return errorHoja('¿Cuánto quieres ahorrar?', objetivo);
    if (m) {
      Object.assign(m, { nombre: n, objetivo: obj, emoji });
    } else {
      const ya = dlg.querySelector('#m-ya');
      const inicial = ya.value.trim() ? aCentimos(ya.value) : 0;
      if (!(inicial >= 0)) return errorHoja('Revisa lo que ya tienes ahorrado.', ya);
      db.estado.metas.push({ id: uid(), nombre: n, emoji, objetivo: obj, ahorrado: inicial });
    }
    guardar();
    cerrarHoja();
    toast(m ? 'Meta actualizada ✓' : `${emoji} Meta creada. ¡A por ella!`);
  });

  dlg.querySelector('#m-borrar')?.addEventListener('click', () => {
    if (!confirm(`¿Borrar la meta "${m.nombre}"?`)) return;
    if (m.ahorrado > 0 && confirm(`¿Devolver los ${euros(m.ahorrado)} ahorrados al sobre 🐷 Ahorro?\n(Cancelar = no devolverlos, por ejemplo si ya los has gastado en la meta)`)) {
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
  const falta = Math.max(0, m.objetivo - m.ahorrado);
  if (disponible <= 0) {
    abrirHoja(`
      ${cabeceraHoja(`${m.emoji} ${m.nombre}`)}
      <p>Tu sobre 🐷 Ahorro está vacío. Cuando añadas un ingreso, una parte irá ahí y podrás aportarla a esta meta.</p>
      <button type="button" class="btn primario ancho" data-accion="nuevo-ingreso">+ Añadir ingreso</button>`);
    return;
  }
  const sugerido = Math.min(disponible, falta || disponible);
  const dlg = abrirHoja(`
    ${cabeceraHoja(`Aportar a ${m.emoji} ${m.nombre}`)}
    <p class="ayuda">En tu sobre 🐷 Ahorro hay <strong>${euros(disponible)}</strong>.${falta ? ` Te faltan ${euros(falta)} para la meta.` : ''}</p>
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
    toast(antes < m.objetivo && m.ahorrado >= m.objetivo ? `🎉 ¡Meta "${m.nombre}" conseguida!` : `+${euros(c)} a ${m.emoji} ${m.nombre}`);
  };
  dlg.querySelector('#a-ok').addEventListener('click', ok);
  importe.addEventListener('keydown', (e) => e.key === 'Enter' && ok());
}

export function render(el) {
  const metas = db.estado.metas;
  el.innerHTML = columnas(`
    <div class="dos-cifras">
      <div class="tarjeta"><small>🐷 Para repartir</small><strong>${euros(db.estado.sobres.ahorro)}</strong></div>
      <div class="tarjeta"><small>En tus metas</small><strong class="positivo">${euros(suma(metas, 'ahorrado'))}</strong></div>
    </div>
    <button class="btn primario ancho solo-escritorio" data-accion="nueva-meta">+ Nueva meta</button>`, `
    ${metas.length === 0
      ? '<div class="vacio"><p>🎯</p><p>Crea tu primera meta. Por ejemplo: 🚨 Fondo de emergencia de 1.500 € o ✈️ Viaje de 600 €.</p></div>'
      : `<div class="lista-metas">${metas.map((m) => {
          const fr = m.objetivo ? m.ahorrado / m.objetivo : 0;
          const hecha = m.ahorrado >= m.objetivo;
          return `
          <div class="meta ${hecha ? 'hecha' : ''}">
            <button class="meta-cab" data-accion="editar-meta" data-id="${m.id}" aria-label="Editar ${esc(m.nombre)}">
              <span class="emoji-meta">${m.emoji}</span>
              <span class="mov-texto"><strong>${esc(m.nombre)}</strong><small>${euros(m.ahorrado)} de ${euros(m.objetivo)}</small></span>
              <span class="pct-meta">${Math.floor(fr * 100)} %</span>
            </button>
            ${barra(fr, hecha ? 'var(--ok)' : 'var(--c-ahorro)')}
            ${hecha ? '<p class="ayuda">🎉 ¡Conseguida!</p>' : `<button class="btn secundario ancho" data-accion="aportar-meta" data-id="${m.id}">+ Aportar desde 🐷 Ahorro</button>`}
          </div>`;
        }).join('')}</div>`}
    <button class="btn primario ancho solo-movil" data-accion="nueva-meta">+ Nueva meta</button>`);
}

registrar({
  'nueva-meta': () => abrirMeta(),
  'editar-meta': (b) => abrirMeta(b.dataset.id),
  'aportar-meta': (b) => abrirAportar(b.dataset.id),
});
