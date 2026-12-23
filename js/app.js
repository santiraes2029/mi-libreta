// Arranque, navegación entre pantallas, pantalla principal y ajustes.

import { db, guardar, exportar, leerCopia, leerTextoCopia, reemplazarEstado, borrarTodo, pedirAlmacenamientoPersistente } from './storage.js';
import { SOBRES, euros, esc, acciones, registrar, abrirHoja, cerrarHoja, cabeceraHoja, toast, plural, diasEntre, columnas } from './utils.js';
import { htmlAjustesPorcentajes, abrirIngreso } from './sobres.js';
import * as gastos from './gastos.js';
import * as deseos from './deseos.js';
import * as metas from './metas.js';
import * as regalos from './regalos.js';
import * as resumen from './resumen.js';
import * as recordatorios from './recordatorios.js';
import { htmlColchon } from './colchon.js';
import { htmlBancos, htmlAjustesBancos, bancoDe, cuentas } from './bancos.js';
import { htmlWidgets, datosParaAndroid } from './widgets.js';

// ---------- Pantalla principal ----------

/** La cifra grande de Inicio: el saldo de la cuenta principal o lo disponible para gastar. */
function htmlCifraPrincipal(libre) {
  const banco = cuentas().find((c) => c.nombre === db.estado.ajustes.cifraPrincipal);
  const avisoLibre = libre < 0 ? '⚠️ Te has pasado del sobre Libre. Frena hasta el próximo ingreso.' : '';
  if (!banco) {
    return `
      <section class="disponible ${libre < 0 ? 'en-rojo' : ''}" style="order:2">
        <p>Disponible para gastar</p>
        <strong data-testid="disponible">${euros(libre)}</strong>
        <small>${avisoLibre || 'en tu sobre 🎉 Libre'}</small>
      </section>`;
  }
  const desglose = banco.sobres.map((s) => {
    const sobre = SOBRES.find((x) => x.id === s);
    const cifra = euros(db.estado.sobres[s]);
    return `${sobre.emoji} ${sobre.nombre} ${s === 'libre' ? `<span data-testid="disponible">${cifra}</span>` : cifra}`;
  }).join(' + ');
  const gastarEnOtro = !banco.sobres.includes('libre');
  return `
    <section class="disponible ${banco.total < 0 ? 'en-rojo' : ''}" style="order:2">
      <p>🏦 ${esc(banco.nombre)} · cuenta principal</p>
      <strong data-testid="principal">${euros(banco.total)}</strong>
      <small>${desglose}</small>
      ${gastarEnOtro ? `
        <div class="para-gastar ${libre < 0 ? 'negativo' : ''}">
          <span>🎉 Para gastar${bancoDe('libre') ? ` (${esc(bancoDe('libre'))})` : ''}</span>
          <strong data-testid="disponible">${euros(libre)}</strong>
        </div>
        ${avisoLibre ? `<small>${avisoLibre}</small>` : ''}` : ''}
    </section>`;
}

function renderInicio(el) {
  const { sobres, ingresos } = db.estado;
  const libre = sobres.libre;
  const r = resumen.racha();
  const listos = deseos.deseosListos();
  const regalosPendientes = regalos.pendientes().length;
  const ultimos = gastos.movimientos().slice(0, 5);

  // En el móvil todo va en una columna en el orden de "order"; en ordenador, en dos columnas.
  const lateral = `
    ${htmlCifraPrincipal(libre)}
    <button class="btn primario enorme" data-accion="nuevo-gasto" style="order:5">+ Gasto</button>
    ${ingresos.length ? '<button class="btn secundario ancho" data-accion="nuevo-ingreso" style="order:6">+ Ingreso</button>' : ''}
    <div class="chips" style="order:7">
      <a class="chip" href="#resumen">🔥 ${r.actual ? `${plural(r.actual, 'día', 'días')} sin caprichos` : r.sinCaprichosNunca ? 'Hoy empieza tu racha' : 'Racha a cero: mañana vuelves a empezar'}</a>
      ${listos ? `<a class="chip aviso" href="#deseos">⏳ ${plural(listos, 'deseo listo', 'deseos listos')} para decidir</a>` : ''}
      ${regalosPendientes ? `<a class="chip" href="#regalos">🎁 ${plural(regalosPendientes, 'regalo', 'regalos')} por comprar</a>` : ''}
    </div>`;

  const principal = `
    ${recordatorios.htmlBanner().replace('class="banner"', 'class="banner" style="order:1"')}
    ${gastos.htmlAvisosFijos('order:1')}
    ${ingresos.length ? htmlWidgets('order:3') : ''}
    ${ingresos.length === 0 ? `
      <div class="tarjeta bienvenida" style="order:3">
        <strong>👋 Empieza por aquí</strong>
        <p>Cuando cobres, apunta el ingreso: la app lo reparte en sobres <em>antes</em> de que puedas gastarlo.</p>
        <button class="btn primario ancho" data-accion="nuevo-ingreso">+ Añadir mi primer ingreso</button>
      </div>` : ''}
    <div class="sobres-grid" style="order:4">
      ${SOBRES.map((s) => `
        <div class="sobre" style="--c:var(--c-${s.id})">
          <span>${s.emoji} ${s.nombre}</span>
          <strong class="${sobres[s.id] < 0 ? 'negativo' : ''}">${euros(sobres[s.id])}</strong>
          <small>${bancoDe(s.id) ? `🏦 ${bancoDe(s.id)}` : ''}<span class="solo-escritorio">${bancoDe(s.id) ? ' · ' : ''}${esc(s.desc)}</span></small>
        </div>`).join('')}
    </div>
    ${ingresos.length ? htmlBancos('order:4') : ''}
    ${ingresos.length || db.estado.fijos.length ? htmlColchon('order:8') : ''}
    ${ultimos.length ? `
      <section style="order:9">
        <div class="titulo-seccion"><h3>Últimos movimientos</h3><a href="#gastos">Ver todos</a></div>
        <div class="lista">${ultimos.map(gastos.htmlMovimiento).join('')}</div>
      </section>` : ''}`;

  el.innerHTML = columnas(lateral, principal);
}

// ---------- Ajustes ----------

function renderAjustes(el) {
  const ultima = db.estado.avisos.ultimaCopia;
  const hace = ultima ? diasEntre(new Date(ultima), new Date()) : null;
  el.innerHTML = columnas(`
    <section class="tarjeta">
      <h3>Reparto de cada ingreso</h3>
      <p class="ayuda">Los porcentajes que se proponen al añadir un ingreso. Tienen que sumar 100 %.</p>
      ${htmlAjustesPorcentajes()}
    </section>`, `

    <section class="tarjeta">
      <h3>🏦 Bancos</h3>
      ${htmlAjustesBancos()}
    </section>

    <section class="tarjeta">
      <h3>Pantalla de inicio</h3>
      <label class="etiqueta">Cifra grande al abrir la app
        <select class="campo" id="aj-cifra">
          ${cuentas().map((c) => `<option value="${esc(c.nombre)}" ${db.estado.ajustes.cifraPrincipal === c.nombre ? 'selected' : ''}>🏦 Saldo de ${esc(c.nombre)}</option>`).join('')}
          <option value="libre" ${cuentas().some((c) => c.nombre === db.estado.ajustes.cifraPrincipal) ? '' : 'selected'}>🎉 Disponible para gastar (sobre Libre)</option>
        </select>
      </label>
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
      ${window.MiLibretaAndroid?.elegirCopia
        ? `<button type="button" class="btn secundario ancho" data-accion="importar-android">⬆️ Importar copia</button>
           <p class="ayuda">También puedes tocar el archivo en WhatsApp → <strong>Abrir con</strong> (o Compartir) → <strong>Mi Libreta</strong>.</p>`
        : '<label class="btn secundario ancho">⬆️ Importar copia<input type="file" id="importar" accept="application/json,.json" hidden></label>'}
    </section>

    ${!window.MiLibretaAndroid && /Android/i.test(navigator.userAgent) ? `
    <section class="tarjeta">
      <h3>📱 App de Android con widgets</h3>
      <p class="ayuda">Con la app puedes poner 💸 Para hoy, 📅 Gasto del mes y 🎯 Tu meta en la pantalla de inicio del móvil.</p>
      <ol class="pasos">
        <li><strong>Primero exporta una copia</strong> (botón de arriba): la app guarda sus datos aparte.</li>
        <li>Descarga e instala la app. Android te pedirá permitir instalar apps de este origen.</li>
        <li>Ábrela → Ajustes → <strong>Importar copia</strong>.</li>
      </ol>
      <a class="btn primario ancho" href="descargas/mi-libreta.apk" download="mi-libreta.apk">⬇️ Descargar la app (APK)</a>
    </section>` : ''}

    ${window.MiLibretaAndroid ? `
    <section class="tarjeta">
      <h3>📱 Widgets</h3>
      <p class="ayuda">Mantén pulsado un hueco de tu pantalla de inicio → <strong>Widgets</strong> → <strong>Mi Libreta</strong>, y arrastra 💸 Para hoy, 📅 Gasto del mes o 🎯 Tu meta. Se actualizan cada vez que apuntas algo.</p>
    </section>` : ''}

    <section class="tarjeta">
      <h3>Zona peligrosa</h3>
      <button type="button" class="btn peligro texto ancho" data-accion="borrar-todo">Borrar todos los datos</button>
    </section>
    <p class="ayuda centro">Mi Libreta · los datos nunca salen de tu dispositivo</p>`);
}

// ---------- Navegación ----------

const VISTAS = {
  inicio: { titulo: 'Mi Libreta', render: renderInicio },
  gastos: { titulo: 'Gastos', render: gastos.render },
  deseos: { titulo: 'Lista de deseos', render: deseos.render },
  regalos: { titulo: 'Regalos', render: regalos.render },
  metas: { titulo: 'Metas de ahorro', render: metas.render },
  resumen: { titulo: 'Resumen', render: resumen.render },
  ajustes: { titulo: 'Ajustes', render: renderAjustes },
};

const vistaActual = () => {
  const v = location.hash.slice(1);
  return VISTAS[v] ? v : 'inicio';
};

/** En la app de Android, manda las cifras a los widgets de la pantalla de inicio. */
function actualizarWidgetsAndroid() {
  try {
    window.MiLibretaAndroid?.actualizarWidgets(JSON.stringify(datosParaAndroid()));
  } catch (err) {
    console.warn('No se pudieron actualizar los widgets', err);
  }
}

function pintar() {
  actualizarWidgetsAndroid();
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

// ---------- Importar copia ----------

/** Enseña qué trae la copia y pide confirmación (con una hoja propia, no con confirm()). */
function confirmarImportacion(nuevo) {
  const dlg = abrirHoja(`
    ${cabeceraHoja('Importar copia')}
    <p>La copia tiene:</p>
    <ul class="lista-simple">
      <li><span>Ingresos</span><strong>${nuevo.ingresos.length}</strong></li>
      <li><span>Gastos</span><strong>${nuevo.gastos.length}</strong></li>
      <li><span>Metas</span><strong>${nuevo.metas.length}</strong></li>
      <li><span>Regalos</span><strong>${nuevo.regalos.length}</strong></li>
      ${SOBRES.map((s) => `<li><span>${s.emoji} ${s.nombre}</span><strong>${euros(nuevo.sobres[s.id])}</strong></li>`).join('')}
    </ul>
    <p class="ayuda">Los datos que haya ahora en este dispositivo se sustituyen por los de la copia.</p>
    <button type="button" class="btn primario ancho" id="imp-ok">Sustituir mis datos por la copia</button>
    <button type="button" class="btn secundario ancho" data-accion="cerrar-hoja">Cancelar</button>
  `);
  dlg.querySelector('#imp-ok').addEventListener('click', () => {
    reemplazarEstado(nuevo);
    cerrarHoja();
    if (location.hash !== '#inicio') location.hash = '#inicio';
    toast(`Copia importada ✓ ${plural(nuevo.gastos.length, 'gasto', 'gastos')}, ${plural(nuevo.ingresos.length, 'ingreso', 'ingresos')}`);
  });
}

function errorImportacion(mensaje) {
  abrirHoja(`
    ${cabeceraHoja('No se ha podido importar')}
    <p>${esc(mensaje)}</p>
    <button type="button" class="btn primario ancho" data-accion="cerrar-hoja">Vale</button>`);
}

registrar({ 'importar-android': () => window.MiLibretaAndroid.elegirCopia() });

// ---------- Ajustes preparados ----------
// Ajustes de saldo que el dueño pidió hacer por él: se aplican una sola vez al abrir la app
// en su móvil, se enseñan y se pueden deshacer. Importes en céntimos.

const AJUSTES_PREPARADOS = [
  {
    id: '2026-12-23-pockets-revolut',
    soloApp: true,
    texto: 'tus pockets de Revolut',
    sobres: { fijos: 9200, ahorro: 3000, emergencias: 21500 },
  },
];

function aplicarAjustesPreparados() {
  for (const a of AJUSTES_PREPARADOS) {
    const hechos = db.estado.avisos.ajustesHechos ?? [];
    if (hechos.includes(a.id) || (a.soloApp && !window.MiLibretaAndroid)) continue;
    const cambios = Object.entries(a.sobres)
      .map(([sobre, valor]) => ({ sobre, dif: valor - db.estado.sobres[sobre] }))
      .filter((c) => c.dif);
    for (const { sobre, dif } of cambios) db.estado.sobres[sobre] += dif;
    db.estado.avisos.ajustesHechos = [...hechos, a.id];
    const registro = { fecha: new Date().toISOString(), cambios, origen: a.id };
    if (cambios.length) db.estado.ajustesSaldo.push(registro);
    guardar();
    if (!cambios.length) continue;
    const dlg = abrirHoja(`
      ${cabeceraHoja('✅ Ajuste hecho')}
      <p>He puesto tus sobres igual que ${esc(a.texto)}:</p>
      <ul class="lista-simple">
        ${cambios.map(({ sobre, dif }) => {
          const s = SOBRES.find((x) => x.id === sobre);
          return `<li><span>${s.emoji} ${s.nombre}</span><strong>${euros(db.estado.sobres[sobre])} <small>(${dif > 0 ? '+' : '−'}${euros(Math.abs(dif))})</small></strong></li>`;
        }).join('')}
      </ul>
      <button type="button" class="btn primario ancho" data-accion="cerrar-hoja">Perfecto</button>
      <button type="button" class="btn secundario ancho" id="aj-deshacer">Deshacer</button>`);
    dlg.querySelector('#aj-deshacer').addEventListener('click', () => {
      for (const { sobre, dif } of cambios) db.estado.sobres[sobre] -= dif;
      db.estado.ajustesSaldo = db.estado.ajustesSaldo.filter((r) => r !== registro);
      guardar();
      cerrarHoja();
      toast('Ajuste deshecho');
    });
  }
}

// ---------- Actualizaciones ----------
// La app de Android (y la web instalada) pueden quedarse abiertas días. Al volver a ella,
// si se ha publicado una versión nueva, se recarga sola (nunca con una hoja abierta).

let versionCargada = null;

async function versionPublicada() {
  try {
    const res = await fetch('service-worker.js', { cache: 'no-store' });
    return (await res.text()).match(/VERSION = '([^']+)'/)?.[1] ?? null;
  } catch {
    return null; // sin conexión
  }
}

async function buscarActualizacion() {
  if (!versionCargada) return;
  const v = await versionPublicada();
  if (v && v !== versionCargada && !document.getElementById('hoja').open) location.reload();
}

/** Accesos directos de Android (mantener pulsado el icono): abren una hoja directamente. */
const ACCIONES_URL = { 'nuevo-gasto': () => gastos.abrirGasto(), 'nuevo-ingreso': () => abrirIngreso() };
function accionDesdeUrl() {
  const accion = ACCIONES_URL[location.hash.slice(1)];
  if (!accion) return false;
  history.replaceState(null, '', '#inicio');
  pintar();
  accion();
  return true;
}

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

  // Atajos de teclado (útiles en el ordenador): G = gasto, I = ingreso.
  document.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || document.getElementById('hoja').open) return;
    if (e.target.closest('input, select, textarea, [contenteditable]')) return;
    const tecla = e.key.toLowerCase();
    if (tecla === 'g') { e.preventDefault(); gastos.abrirGasto(); }
    if (tecla === 'i') { e.preventDefault(); abrirIngreso(); }
  });

  // Cerrar la hoja tocando fuera.
  const hoja = document.getElementById('hoja');
  hoja.addEventListener('click', (e) => { if (e.target === hoja) cerrarHoja(); });

  // Cifra grande de Inicio.
  document.addEventListener('change', (e) => {
    if (e.target.id !== 'aj-cifra') return;
    db.estado.ajustes.cifraPrincipal = e.target.value;
    guardar();
    toast('Inicio actualizado ✓');
  });

  // Importar copia desde el navegador (en la app de Android la elige la propia app).
  document.addEventListener('change', async (e) => {
    if (e.target.id !== 'importar' || !e.target.files[0]) return;
    try {
      confirmarImportacion(await leerCopia(e.target.files[0]));
    } catch (err) {
      errorImportacion(err.message);
    }
    e.target.value = '';
  });
  // La app de Android llama a esto con el texto del archivo elegido o abierto desde WhatsApp.
  window.miLibretaRecibirCopia = (texto) => {
    try {
      confirmarImportacion(leerTextoCopia(texto));
    } catch (err) {
      errorImportacion(err.message);
    }
  };

  window.addEventListener('hashchange', () => {
    if (accionDesdeUrl()) return;
    cerrarHoja();
    pintar();
    window.scrollTo(0, 0);
  });
  document.addEventListener('datos-cambiados', pintar);
  document.addEventListener('repintar', pintar);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') { revisar(); if (!hoja.open) pintar(); buscarActualizacion(); }
    else recordatorios.comprobar();
  });
  versionPublicada().then((v) => { versionCargada = v; });
  setInterval(() => document.visibilityState === 'visible' && buscarActualizacion(), 15 * 60_000);

  // Cada minuto: cuentas atrás de deseos, cambio de día, recordatorios.
  setInterval(() => {
    revisar();
    const v = vistaActual();
    if (!hoja.open && (v === 'inicio' || v === 'deseos')) pintar();
  }, 60_000);

  revisar();
  pintar();
  aplicarAjustesPreparados();
  accionDesdeUrl();
  pedirAlmacenamientoPersistente();

  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('service-worker.js').catch((err) => console.warn('Sin modo offline:', err));
  }
}

iniciar();

// Acceso para depurar desde la consola del navegador.
window.miLibreta = { db };
