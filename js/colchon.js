// Colchón: cuántos meses de gastos mínimos cubres con lo apartado (sobres Fijos + Emergencias),
// por si un mes no entra dinero.

import { db, guardar } from './storage.js';
import {
  euros, aCentimos, aTextoImporte, suma, abrirHoja, cerrarHoja, cabeceraHoja, campoImporte, errorHoja,
  toast, registrar, plural,
} from './utils.js';

/** Lo mínimo que necesitas al mes: lo que pusiste tú o, si no, la suma de tus gastos fijos. */
export function minimoMensual() {
  const propio = db.estado.ajustes.colchon?.minimo;
  return propio > 0 ? propio : suma(db.estado.fijos);
}

export function colchon() {
  const reserva = Math.max(0, db.estado.sobres.fijos) + Math.max(0, db.estado.sobres.emergencias);
  const minimo = minimoMensual();
  const meses = minimo > 0 ? Math.floor(reserva / minimo) : null;
  return { reserva, minimo, meses };
}

export function htmlColchon(estilo = '') {
  const { reserva, minimo, meses } = colchon();
  if (meses === null) {
    return `
      <button class="tarjeta colchon" data-accion="ajustar-colchon" style="${estilo}">
        <span class="colchon-icono">🛟</span>
        <span><strong>¿Cuántos meses aguantarías sin ingresos?</strong>
        <small>Dime lo mínimo que necesitas al mes y te lo calculo.</small></span>
      </button>`;
  }
  const nivel = meses < 2 ? 'bajo' : meses < 6 ? 'medio' : 'alto';
  const hasta = new Date();
  hasta.setMonth(hasta.getMonth() + meses);
  const fecha = hasta.toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  return `
    <button class="tarjeta colchon ${nivel}" data-accion="ajustar-colchon" style="${estilo}" aria-label="Colchón: ajustar lo mínimo al mes">
      <span class="colchon-icono">🛟</span>
      <span>
        <strong>${meses < 1 ? 'Cubres menos de 1 mes' : `Cubres ${plural(meses, 'mes', 'meses')}`}${meses >= 1 ? ` <small>(hasta ${fecha})</small>` : ''}</strong>
        <small>${euros(reserva)} en Fijos + Emergencias · necesitas ${euros(minimo)} al mes</small>
      </span>
    </button>`;
}

function abrirAjuste() {
  const propio = db.estado.ajustes.colchon?.minimo;
  const fijos = suma(db.estado.fijos);
  const dlg = abrirHoja(`
    ${cabeceraHoja('🛟 Tu colchón')}
    <p class="ayuda">Cuenta el dinero de tus sobres 🏠 Fijos y 🚨 Emergencias y lo divide entre lo mínimo que necesitas al mes. Así sabes cuántos meses aguantarías aunque no entrara nada.</p>
    <label class="etiqueta">¿Cuánto necesitas como mínimo al mes?
      <small>Lo que pagas sí o sí: suscripciones, abono de transporte…${fijos ? ` Tus gastos fijos apuntados suman ${euros(fijos)}.` : ''}</small>
      ${campoImporte('c-minimo', propio > 0 ? aTextoImporte(propio) : fijos ? aTextoImporte(fijos) : '', 'Mínimo al mes')}
    </label>
    <p class="error" data-error></p>
    <button type="button" class="btn primario ancho" id="c-ok">Guardar</button>
  `);
  const campo = dlg.querySelector('#c-minimo');
  campo.focus();
  campo.select();
  const ok = () => {
    const c = aCentimos(campo.value);
    if (!(c > 0)) return errorHoja('Escribe cuánto necesitas al mes.', campo);
    db.estado.ajustes.colchon = { minimo: c };
    guardar();
    cerrarHoja();
    const { meses } = colchon();
    toast(meses >= 1 ? `🛟 Cubres ${plural(meses, 'mes', 'meses')}` : '🛟 Guardado. Ve llenando Emergencias poco a poco.');
  };
  dlg.querySelector('#c-ok').addEventListener('click', ok);
  campo.addEventListener('keydown', (e) => e.key === 'Enter' && ok());
}

registrar({ 'ajustar-colchon': () => abrirAjuste() });
