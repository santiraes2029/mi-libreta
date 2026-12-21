// Guardar y cargar los datos en localStorage, y copia de seguridad en .json.

import { claveDia } from './utils.js';

const CLAVE = 'mi-libreta';
export const VERSION = 2;
const LISTAS = ['ingresos', 'gastos', 'fijos', 'deseos', 'metas', 'regalos', 'ajustesSaldo'];

export function estadoInicial() {
  return {
    version: VERSION,
    inicio: new Date().toISOString(), // primer uso: punto de partida de la racha
    ajustes: {
      porcentajes: { fijos: 50, ahorro: 20, emergencias: 10, libre: 20 },
      moneda: 'EUR',
      recordatorios: { activos: true, diario: '21:00', semanal: 0 /* 0 = domingo */ },
      regalos: { presupuesto: 0, gastadoAntes: 0 }, // gastadoAntes: lo gastado antes de apuntar, sin detalle
      colchon: { minimo: null }, // lo mínimo que necesitas al mes; null = suma de los gastos fijos
      bancos: { fijos: 'Revolut', emergencias: 'Revolut', libre: 'Santander', ahorro: 'Revolut' }, // dónde está el dinero de cada sobre
      cifraPrincipal: 'Santander', // la cifra grande de Inicio: el nombre de un banco o 'libre' (disponible para gastar)
      bancoCobro: 'Santander', // el banco donde te entra el dinero (desde ahí se reparte a los demás)
    },
    sobres: { fijos: 0, ahorro: 0, emergencias: 0, libre: 0 },
    ingresos: [], // { id, fecha, importe, nota, reparto: { fijos, ahorro, emergencias, libre }, aMetas: { metaId: céntimos } }
    ajustesSaldo: [], // { fecha, cambios: [{ sobre, dif }] } — al cuadrar con el banco
    gastos: [], //   { id, fecha, importe, sobre, nota, impulsivo, fijoId }
    fijos: [], //    { id, nombre, importe, diaDelMes, ultimoCobro: "AAAA-MM" }
    deseos: [], //   { id, nombre, precio, fechaAlta, estado, fechaDecision }
    metas: [], //    { id, nombre, emoji, objetivo, ahorrado, porcentaje (del Ahorro), tipo: 'meta' | 'inversion' }
    regalos: [], //  { id, persona, idea, ocasion, fecha, presupuesto, estado: 'pendiente' | 'comprado', importe, gastoId, fechaCompra }
    avisos: { ultimoDiario: null, ultimoSemanal: null, ultimaCopia: null, fijos: {} }, // fijos: { fijoId: 'AAAA-MM' ya avisado }
  };
}

/** Completa con valores por defecto lo que falte y migra versiones antiguas. */
function normalizar(datos) {
  if (!datos || typeof datos !== 'object' || typeof datos.sobres !== 'object') {
    throw new Error('El archivo no parece una copia de Mi Libreta.');
  }
  const base = estadoInicial();
  const a = datos.ajustes ?? {};
  const e = {
    ...base,
    ...datos,
    ajustes: {
      ...base.ajustes,
      ...a,
      porcentajes: { ...base.ajustes.porcentajes, ...a.porcentajes },
      recordatorios: { ...base.ajustes.recordatorios, ...a.recordatorios },
      regalos: { ...base.ajustes.regalos, ...a.regalos },
      colchon: { ...base.ajustes.colchon, ...a.colchon },
      bancos: { ...base.ajustes.bancos, ...a.bancos },
    },
    sobres: { ...base.sobres, ...datos.sobres },
    avisos: { ...base.avisos, ...datos.avisos },
  };
  for (const k of LISTAS) if (!Array.isArray(e[k])) e[k] = [];
  e.metas = e.metas.map((m) => ({ porcentaje: 0, tipo: 'meta', ...m }));

  // v2: Libre pasa a Santander (la tarjeta del día a día) y lo apartado a Revolut,
  // salvo que ya se hubiera cambiado el reparto a mano.
  if ((Number(datos.version) || 1) < 2) {
    const b = e.ajustes.bancos;
    const repartoAntiguo = b.fijos === 'Santander' && b.emergencias === 'Santander' && b.libre === 'Revolut' && b.ahorro === 'Revolut';
    if (repartoAntiguo) e.ajustes.bancos = { ...base.ajustes.bancos };
  }
  e.version = VERSION;
  return e;
}

function cargar() {
  const crudo = localStorage.getItem(CLAVE);
  if (!crudo) return estadoInicial();
  try {
    return normalizar(JSON.parse(crudo));
  } catch (err) {
    // No machacamos datos dañados: se apartan por si se pueden recuperar.
    console.error('Datos dañados, se guardan aparte', err);
    localStorage.setItem(`${CLAVE}-danado-${Date.now()}`, crudo);
    return estadoInicial();
  }
}

export const db = { estado: cargar() };

/** Guarda y avisa a la interfaz de que hay que repintar. */
export function guardar() {
  try {
    localStorage.setItem(CLAVE, JSON.stringify(db.estado));
  } catch (err) {
    alert('No se han podido guardar los datos (¿almacenamiento lleno?). Exporta una copia de seguridad.');
    console.error(err);
  }
  document.dispatchEvent(new CustomEvent('datos-cambiados'));
}

/** Pide al navegador que no borre los datos aunque falte espacio. */
export function pedirAlmacenamientoPersistente() {
  navigator.storage?.persist?.().catch(() => {});
}

// ---------- Copia de seguridad ----------

export async function exportar() {
  const nombre = `mi-libreta-${claveDia()}.json`;
  // En la app de Android: se guarda directamente en Descargas/MiLibreta.
  if (window.MiLibretaAndroid) {
    const donde = window.MiLibretaAndroid.guardarArchivo(nombre, JSON.stringify(db.estado, null, 2));
    if (!donde) {
      alert('No se ha podido guardar la copia.');
      return false;
    }
    db.estado.avisos.ultimaCopia = new Date().toISOString();
    guardar();
    alert(`Copia guardada en ${donde}`);
    return true;
  }
  const archivo = new File([JSON.stringify(db.estado, null, 2)], nombre, { type: 'application/json' });
  const tactil = matchMedia('(pointer: coarse)').matches;
  let hecho = false;
  // En el móvil, el menú de compartir permite guardarlo en Archivos/Drive o enviarlo.
  if (tactil && navigator.canShare?.({ files: [archivo] })) {
    try {
      await navigator.share({ files: [archivo], title: 'Copia de Mi Libreta' });
      hecho = true;
    } catch (err) {
      if (err.name === 'AbortError') return false;
    }
  }
  if (!hecho) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(archivo);
    a.download = nombre;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }
  db.estado.avisos.ultimaCopia = new Date().toISOString();
  guardar();
  return true;
}

/** Valida el texto de una copia. Devuelve el estado listo para usar (no lo aplica). */
export function leerTextoCopia(texto) {
  let datos;
  try {
    datos = JSON.parse(String(texto ?? '').replace(/^\uFEFF/, ''));
  } catch {
    throw new Error('El archivo no es un .json válido. ¿Es la copia que exportaste de Mi Libreta?');
  }
  return normalizar(datos);
}

/** Lee un .json elegido en un <input type="file">. */
export async function leerCopia(archivo) {
  return leerTextoCopia(await archivo.text());
}

export function reemplazarEstado(nuevo) {
  db.estado = nuevo;
  guardar();
}

export function borrarTodo() {
  db.estado = estadoInicial();
  guardar();
}
