// Arranque, navegación entre pantallas, pantalla principal y ajustes.

import { db, exportar, leerCopia, reemplazarEstado, borrarTodo, pedirAlmacenamientoPersistente } from './storage.js';
import { SOBRES, euros, acciones, registrar, cerrarHoja, toast, plural, diasEntre } from './utils.js';
import { htmlAjustesPorcentajes } from './sobres.js';
import * as gastos from './gastos.js';
import * as deseos from './deseos.js';
import * as metas from './metas.js';
import * as resumen from './resumen.js';
import * as recordatorios from './recordatorios.js';

// ---------- Pantalla principal ----------

function renderInicio(el) {
  const { sobres, ingresos } = db.estado;
  const libre = sobres.libre;
  const r = resumen.racha();
  const listos = deseos.deseosListos();

  el.innerHTML = `
    ${recordatorios.htmlBanner()}
    <section class="disponible ${libre < 0 ? 'en-rojo' : ''}">
      <p>Disponible para gastar</p>
      <strong data-testid="disponible">${euros(libre)}</strong>
      <small>${libre < 0 ? '⚠️ Te has pasado del sobre Libre. Frena hasta el próximo ingreso.' : 'en tu sobre 🎉 Libre'}</small>
    </section>

    ${ingresos.length === 0 ? `
      <div class="tarjeta bienvenida">
        <strong>👋 Empieza por aquí</strong>
        <p>Cuando cobres, apunta el ingreso: la app lo reparte en sobres <em>antes</em> de que puedas gastarlo.</p>
        <button class="btn primario ancho" data-accion="nuevo-ingreso">+ Añadir mi primer ingreso</button>
      </div>` : ''}

    <div class="sobres-grid">
      ${SOBRES.map((s) => `
        <div class="sobre" style="--c:var(--c-${s.id})">
          <span>${s.emoji} ${s.nombre}</span>
          <strong class="${sobres[s.id] < 0 ? 'negativo' : ''}">${euros(sobres[s.id])}</strong>
        </div>`).join('')}
    </div>

    <button class="btn primario enorme" data-accion="nuevo-gasto">+ Gasto</button>
    ${ingresos.length ? '<button class="btn secundario ancho" data-accion="nuevo-ingreso">+ Ingreso</button>' : ''}

    <div class="chips">
      <a class="chip" href="#resumen">🔥 ${r.actual ? `${plural(r.actual, 'día', 'días')} sin caprichos` : r.sinCaprichosNunca ? 'Hoy empieza tu racha' : 'Racha a cero: mañana vuelves a empezar'}</a>
      ${listos ? `<a class="chip aviso" href="#deseos">⏳ ${plural(listos, 'deseo listo', 'deseos listos')} para decidir</a>` : ''}
    </div>`;
}

// ---------- Ajustes ----------

function renderAjustes(el) {
  const ultima = db.estado.avisos.ultimaCopia;
  const hace = ultima ? diasEntre(new Date(ultima), new Date()) : null;
  el.innerHTML = `
    <section class="tarjeta">
      <h3>Reparto de cada ingreso</h3>
      <p class="ayuda">Los porcentajes que se proponen al añadir un ingreso. Tienen que sumar 100 %.</p>
      ${htmlAjustesPorcentajes()}
    </section>

    <section class="tarjeta">
      <h3>Recordatorios</h3>
      ${recordatorios.htmlAjustes()}
    </section>

    <section class="tarjeta">
      <h3>Copia de seguridad</h3>
      <p class="ayuda">Tus datos solo están en este dispositivo. Exporta una copia de vez en cuando, y úsala para pasarlos del ordenador al móvil.
        <br><strong>${ultima ? `Última copia: ${hace === 0 ? 'hoy' : `hace ${plural(hace, 'día', 'días')}`}` : 'Aún no has hecho ninguna copia.'}</strong></p>
      <button type="button" class="btn secundario ancho" data-accion="exportar">⬇️ Exportar copia (.json)</button>
      <label class="btn secundario ancho">⬆️ Importar copia<input type="file" id="importar" accept="application/json,.json" hidden></label>
    </section>

    <section class="tarjeta">
      <h3>Zona peligrosa</h3>
      <button type="button" class="btn peligro texto ancho" data-accion="borrar-todo">Borrar todos los datos</button>
    </section>
    <p class="ayuda centro">Mi Libreta · los datos nunca salen de tu dispositivo</p>`;
}

// ---------- Navegación ----------

const VISTAS = {
  inicio: { titulo: 'Mi Libreta', render: renderInicio },
  gastos: { titulo: 'Gastos', render: gastos.render },
  deseos: { titulo: 'Lista de deseos', render: deseos.render },
  metas: { titulo: 'Metas de ahorro', render: metas.render },
  resumen: { titulo: 'Resumen', render: resumen.render },
  ajustes: { titulo: 'Ajustes', render: renderAjustes },
};

const vistaActual = () => {
  const v = location.hash.slice(1);
  return VISTAS[v] ? v : 'inicio';
};

function pintar() {
  const v = vistaActual();
  const main = document.getElementById('vista');
  VISTAS[v].render(main);
  main.dataset.vista = v;
  document.getElementById('titulo').textContent = VISTAS[v].titulo;
  document.title = v === 'inicio' ? 'Mi Libreta' : `${VISTAS[v].titulo} · Mi Libreta`;
  document.querySelectorAll('.tabs a').forEach((a) => {
    if (a.dataset.vista === v) a.setAttribute('aria-current', 'page');
    else a.removeAttribute('aria-current');
  });
}

registrar({
  'cerrar-hoja': () => cerrarHoja(),
  exportar: async () => {
    if (await exportar()) toast('Copia exportada ✓');
  },
  'borrar-todo': () => {
    if (!confirm('¿Seguro? Se borrarán TODOS tus datos de este dispositivo.')) return;
    if (!confirm('Última oportunidad: ¿has exportado una copia? Esto no se puede deshacer.')) return;
    borrarTodo();
    location.hash = '#inicio';
    toast('Datos borrados');
  },
});

/** Revisa cosas que dependen de la fecha: gastos fijos y recordatorios. */
function revisar() {
  const n = gastos.aplicarFijos();
  if (n) toast(`🔁 Se ${n === 1 ? 'ha' : 'han'} descontado ${plural(n, 'gasto fijo', 'gastos fijos')}`);
  recordatorios.comprobar();
}

function iniciar() {
  // Un único listener para todos los botones con data-accion.
  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-accion]');
    const accion = el && acciones[el.dataset.accion];
    if (!accion || el.disabled) return;
    e.preventDefault();
    accion(el, e);
  });

  // Cerrar la hoja tocando fuera.
  const hoja = document.getElementById('hoja');
  hoja.addEventListener('click', (e) => { if (e.target === hoja) cerrarHoja(); });

  // Importar copia.
  document.addEventListener('change', async (e) => {
    if (e.target.id !== 'importar' || !e.target.files[0]) return;
    try {
      const nuevo = await leerCopia(e.target.files[0]);
      const resumenCopia = `${plural(nuevo.ingresos.length, 'ingreso', 'ingresos')}, ${plural(nuevo.gastos.length, 'gasto', 'gastos')}, ${plural(nuevo.metas.length, 'meta', 'metas')}`;
      if (confirm(`La copia tiene ${resumenCopia}.\n¿Sustituir los datos de este dispositivo por los de la copia?`)) {
        reemplazarEstado(nuevo);
        toast('Copia importada ✓');
      }
    } catch (err) {
      alert(err.message);
    }
    e.target.value = '';
  });

  window.addEventListener('hashchange', () => { cerrarHoja(); pintar(); window.scrollTo(0, 0); });
  document.addEventListener('datos-cambiados', pintar);
  document.addEventListener('repintar', pintar);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { revisar(); if (!hoja.open) pintar(); }
    else recordatorios.comprobar();
  });

  // Cada minuto: cuentas atrás de deseos, cambio de día, recordatorios.
  setInterval(() => {
    revisar();
    const v = vistaActual();
    if (!hoja.open && (v === 'inicio' || v === 'deseos')) pintar();
  }, 60_000);

  revisar();
  pintar();
  pedirAlmacenamientoPersistente();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('service-worker.js').catch((err) => console.warn('Sin modo offline:', err));
  }
}

iniciar();

// Acceso para depurar desde la consola del navegador.
window.miLibreta = { db };
