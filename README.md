# 💰 Mi Libreta — App personal de ahorro

App sencilla para controlar mi dinero, frenar los gastos impulsivos y ahorrar poco a poco.
Funciona en **móvil y ordenador** (web instalable / PWA) y guarda los datos **en el propio dispositivo**.

---

## 🎯 Objetivo

Soy impulsivo con el dinero: en cuanto lo tengo, me lo gasto. Esta app me ayuda a:

1. **Repartir el dinero nada más cobrarlo**, antes de poder gastarlo.
2. **Saber en todo momento cuánto puedo gastar de verdad.**
3. **Pensármelo dos veces** antes de un capricho.
4. **Ver cómo crecen mis ahorros.**

Regla principal: **simple, rápida y sin fricción.** Si apuntar un gasto lleva más de 5 segundos, no lo voy a hacer.

---

## ✅ Funciones (versión 1)

### 1. Pantalla principal
- Muestra en grande el saldo de la **cuenta principal (Santander)**, con su desglose, y debajo **"Para gastar (Revolut)"**. En Ajustes se puede cambiar por "Disponible para gastar" u otro banco.
- Debajo, el saldo de cada sobre y un botón grande **"+ Gasto"**.

- **🛟 Colchón:** cuántos meses aguantarías sin ingresos con lo que hay en los sobres Fijos + Emergencias, según lo mínimo que necesitas al mes (o la suma de tus gastos fijos).

- **🏦 Bancos:** cada sobre está en una cuenta real, que se elige en Ajustes → Bancos (por defecto Libre en Santander, la tarjeta del día a día; Fijos, Emergencias y Ahorro en Revolut). Inicio muestra el total por banco y **"Cuadrar"** se hace sobre a sobre: escribes lo que hay de verdad en cada uno (en Revolut, cada pocket; en Santander, el saldo) y la app pone exactamente esas cantidades.

- **Widgets** (debajo de la cifra principal):
  - 💸 **Hoy puedes gastar**: lo que había en Libre al empezar el día ÷ días que quedan del mes, menos lo gastado hoy.
  - 📅 **Gasto del mes**: lo gastado de Libre frente a lo que va de mes (verde / ámbar / rojo).
  - 🎯 **Meta principal** (el Setup): % conseguido y fecha estimada.
- **Accesos directos de Android** (mantener pulsado el icono): + Gasto, + Ingreso, Resumen y Regalos.

- **📲 Transferencias:** el dinero entra en el banco de cobro (Ajustes → Bancos → "El dinero me entra en"). Tras repartir un ingreso, la app dice cuánto pasar a cada banco ("Pasa 70 € de Santander a Revolut"). Al cuadrar, si el total coincide pero está en el banco equivocado, propone la transferencia en vez de tocar los sobres.

### 2. Ingresos y reparto en sobres
Al añadir un ingreso, la app pide repartirlo en 4 sobres (los porcentajes se pueden cambiar):

| Sobre | Para qué | % sugerido |
|---|---|---|
| 🏠 Fijos | Alquiler, facturas, transporte, suscripciones | 50 % |
| 🐷 Ahorro | Metas de ahorro (se aparta **primero**) | 20 % |
| 🚨 Emergencias | Imprevistos | 10 % |
| 🎉 Libre | Lo que puedo gastar sin culpa | 20 % |

- **↩️ Devoluciones:** en "+ Ingreso", la casilla "Es una devolución" (un Bizum de alguien que te devuelve algo que pagaste tú) manda el dinero entero a Libre, sin repartir.

### 3. Registro rápido de gastos
- Importe + sobre/categoría → guardar. Máximo 2 toques.
- Nota opcional.
- Lista de gastos del mes, con opción de editar o borrar.

### 4. Gastos fijos recurrentes
- Defino una vez mis gastos mensuales (alquiler, móvil, Netflix…).
- Cada mes se descuentan solos del sobre **Fijos**.

- **Aviso antes del cobro:** uno o dos días antes de cada gasto fijo, Inicio avisa ("Claude se cobra pasado mañana: 20 €, ten el dinero en Revolut") hasta que pulsas "Ya lo tengo".

### 5. Lista de deseos (freno a los impulsos) ⏳
- Si quiero algo que no estaba planeado, lo añado aquí con su precio.
- Tiene que esperar **48 horas** antes de poder marcarlo como "comprado".
- Al añadirlo, la app muestra: *"Esto equivale a X días de tu meta de ahorro"*.
- Si pasadas las 48 h ya no lo quiero → **"Lo he descartado"** y suma a mi contador de dinero no gastado.

### 6. Metas de ahorro
- Crear metas con nombre, importe objetivo y emoji (ej. 🚨 Fondo de emergencia 1.500 €, ✈️ Viaje 600 €).
- Barra de progreso y botón para aportar dinero desde el sobre Ahorro.
- **Reparto automático:** cada meta puede recibir un % del Ahorro de cada ingreso (entre todas, máximo 100 %; lo no asignado se queda en el sobre Ahorro). Una meta nunca recibe más de lo que le falta.
- **Fecha estimada:** según lo ahorrado en los últimos 30 días, "la tendrás en diciembre de 2028".
- **Inversión:** meta sin objetivo final que acumula lo que vas aportando para pasarlo al bróker.

### 6 bis. Regalos 🎁
- Lista de regalos por persona y ocasión (🎄 Navidad, 👑 Reyes, 🎂 cumpleaños…) con idea, fecha y presupuesto.
- Presupuesto total de regalos y **"ya gastado antes"**: lo gastado antes de empezar a apuntar se pone de una vez, sin detallar cada compra.
- Al marcar un regalo como comprado se elige de qué sobre sale, o "ya lo había pagado" (no toca los sobres).
- Avisa de cuánto queda y de si, con lo que falta por comprar, te vas a pasar.

### 7. Resumen semanal
- Cuánto gasté y en qué.
- Cuánto ahorré.
- Racha de días sin compras impulsivas 🔥.

### 8. Recordatorios
- Aviso diario: *"¿Has gastado algo hoy?"*
- Aviso semanal: *"Revisa tu semana"*.
- Funcionan con notificaciones del navegador; si el dispositivo no las permite, se muestran al abrir la app.

### 9. Copia de seguridad
- Exportar e importar los datos en un archivo `.json`, para no perderlos y poder pasarlos del ordenador al móvil.

---

## 🛠️ Tecnología

Lo más simple posible, sin servidor ni base de datos externa:

- **HTML + CSS + JavaScript** (sin frameworks obligatorios; se puede usar Vite si ayuda).
- **PWA**: `manifest.json` + `service-worker.js`, para instalarla en el móvil y usarla sin conexión.
- **Almacenamiento**: `localStorage` (o IndexedDB si hace falta).
- **Diseño responsive**: pensado primero para móvil y adaptado a ordenador.
- **Hosting gratuito**: GitHub Pages o Netlify. Es una web estática, así que no consume límites de servidor.

---

## 📁 Estructura propuesta

```
mi-libreta/
├── index.html
├── manifest.json
├── service-worker.js
├── css/
│   └── styles.css
├── js/
│   ├── app.js          # arranque, navegación, pantalla principal y ajustes
│   ├── storage.js      # guardar/cargar datos, copia de seguridad
│   ├── utils.js        # dinero, fechas y piezas de interfaz comunes
│   ├── sobres.js       # ingresos y reparto
│   ├── gastos.js       # registro de gastos y fijos
│   ├── deseos.js       # lista de deseos con espera de 48 h
│   ├── metas.js        # metas de ahorro
│   ├── regalos.js      # regalos con presupuesto
│   ├── resumen.js      # resumen semanal y rachas
│   └── recordatorios.js
├── icons/            # icon.svg + PNG 192/512, maskable, apple-touch-icon y accesos directos
├── descargas/        # mi-libreta.apk
└── android/          # app de Android con los widgets
```

---

## 🗂️ Modelo de datos

Todo se guarda en `localStorage` (clave `mi-libreta`). **Los importes van en céntimos** (enteros) para evitar errores de redondeo: `1250` = 12,50 €.

```js
{
  version: 1,
  inicio: "2026-12-07T…",            // primer uso: punto de partida de la racha
  ajustes: {
    porcentajes: { fijos: 50, ahorro: 20, emergencias: 10, libre: 20 },
    moneda: "EUR",
    recordatorios: { activos: true, diario: "21:00", semanal: 0 /* domingo */ },
    regalos: { presupuesto, gastadoAntes },
    colchon: { minimo },              // lo mínimo al mes; null = suma de los gastos fijos
    bancos: { fijos: "Revolut", emergencias: "Revolut", libre: "Santander", ahorro: "Revolut" },
    cifraPrincipal: "Santander"       // cifra grande de Inicio: un banco o "libre"
  },
  sobres:   { fijos: 0, ahorro: 0, emergencias: 0, libre: 0 },
  ingresos: [{ id, fecha, importe, nota, reparto: { fijos, ahorro, emergencias, libre }, aMetas: { metaId: céntimos } }],
  gastos:   [{ id, fecha, importe, sobre, nota, impulsivo, fijoId }],
  fijos:    [{ id, nombre, importe, diaDelMes, ultimoCobro: "AAAA-MM" }],
  deseos:   [{ id, nombre, precio, fechaAlta, estado: "esperando" | "comprado" | "descartado", fechaDecision }],
  metas:    [{ id, nombre, emoji, objetivo /* null si es inversión */, ahorrado, porcentaje, tipo: "meta" | "inversion" }],
  regalos:  [{ id, persona, idea, ocasion, fecha, presupuesto, estado: "pendiente" | "comprado", importe, gastoId, fechaCompra }],
  ajustesSaldo: [{ fecha, cambios: [{ sobre, dif }] }],   // historial de "Cuadrar con el banco"
  avisos:   { ultimoDiario, ultimoSemanal, ultimaCopia }
}
```

### Reglas acordadas

- **Disponible para gastar** = saldo del sobre 🎉 Libre.
- **Racha 🔥** = días desde el último gasto marcado como *🙈 capricho* (o desde el primer uso).
- **"Equivale a X días de tu meta"** = precio ÷ (lo apartado al sobre Ahorro en los últimos 30 días ÷ 30).
- **Sobres en negativo**: se permiten y se muestran en rojo; no bloquean.
- **Gastos fijos**: al crearlos, si su día de este mes ya pasó se dan por pagados y empiezan el mes siguiente. Si la app pasa tiempo sin abrirse, al abrirla cobra los meses pendientes (nunca dos veces el mismo mes).
- **Recordatorios**: sin servidor, una web no puede avisar a una hora fija con la app cerrada. Con permiso, llega notificación si la app está abierta o en segundo plano; además, el aviso aparece en la pantalla principal al abrirla. Si hoy ya apuntaste un gasto, el aviso diario no sale.

---

## 🚀 Cómo arrancarla

No hay nada que instalar ni compilar: son archivos estáticos. Hace falta un servidor (no vale abrir `index.html` con doble clic, porque los módulos JS y el modo offline lo necesitan):

```bash
npx serve .
# o bien: python3 -m http.server 8000
```

### Publicarla gratis en GitHub Pages

1. Sube el contenido de esta carpeta a un repositorio de GitHub.
2. En el repositorio: **Settings → Pages → Deploy from a branch → `main` / root**.
3. En unos minutos estará en `https://TU-USUARIO.github.io/NOMBRE-REPO/`.

Ábrela en el móvil y elige **"Añadir a pantalla de inicio"** (en iPhone, desde Safari → Compartir).

> Al cambiar algún archivo, sube `VERSION` en `service-worker.js` para que los móviles descarguen la versión nueva.

### Pasar los datos del ordenador al móvil

Ajustes → **Exportar copia** en un dispositivo → **Importar copia** en el otro (sustituye los datos).

---

## 📱 App de Android (widgets en la pantalla de inicio)

Una web no puede poner widgets en la pantalla de inicio de Android, así que hay una app mínima en `android/`:

- **Abre la web** (`https://santiraes2029.github.io/mi-libreta/`) dentro de la app: los cambios de la web llegan solos, sin reinstalar.
- Añade **3 widgets**: 💸 Para hoy, 📅 Gasto del mes y 🎯 Tu meta. La web le manda sus cifras (`MiLibretaAndroid.actualizarWidgets`) cada vez que cambian; el widget recalcula "Para hoy" y el mes al cambiar de día (cada 30 min).
- **Copia de seguridad** dentro de la app: se guarda en `Descargas/MiLibreta` (`MiLibretaAndroid.guardarArchivo`).
- La app guarda sus datos **aparte de Chrome**: al pasar a la app, exporta una copia desde la web e impórtala en la app.
- Descarga: `descargas/mi-libreta.apk` (también desde Ajustes, abriendo la web en Android).

### Compilar el APK

Necesita JDK 17+, el SDK de Android (platform 35, build-tools 35) y Gradle 8.13+.

```bash
cd android
echo "sdk.dir=/ruta/al/android-sdk" > local.properties
gradle assembleRelease
```

La firma se lee de `android/keystore.properties` + `android/mi-libreta.jks`, que **no se suben al repositorio**. Hay que conservar esa clave: para instalar una versión nueva encima de la anterior, el APK debe ir firmado con la misma. Sin ella, habría que desinstalar (exportando antes los datos) e instalar de nuevo.

---

## 🧭 Próximas versiones (más adelante)

- Mini lecciones semanales de educación financiera (regla 50/30/20, fondo de emergencia, interés compuesto…).
- Gráficos de gasto por categoría.
- Sincronización entre dispositivos.

---

## 🤖 Instrucciones para Claude Code

> Construye esta app siguiendo este README. Empieza por la versión 1, función a función, en el orden en que aparecen.
> Prioriza que sea **simple, rápida en el móvil y fácil de usar**. Interfaz en español y moneda en euros.
> Antes de programar, confirma la estructura de archivos y el modelo de datos.
