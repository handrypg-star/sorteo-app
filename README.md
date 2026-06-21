# 🎟️ Sorteo Pro

Plataforma profesional de sorteos con tickets ponderados, importación desde Excel/CSV, exportación a Excel/CSV/PDF, animación de sorteo tipo "carrete de tickets", historial persistente y estadísticas visuales.

Construida en **HTML5 + CSS3 + JavaScript Vanilla (ES6+)**, sin frameworks, lista para desplegar como sitio estático en **Vercel**.

---

## 1. Estructura del proyecto

```text
sorteo-app/
│
├── index.html              # Marcado principal y vistas (Dashboard, Participantes, Sorteo, Historial, Estadísticas)
├── css/
│   └── style.css            # Sistema de diseño (tokens), layout, componentes, modo claro/oscuro, responsive
│
├── js/
│   ├── app.js                # Controlador principal: estado, navegación, eventos y render de vistas
│   ├── excel.js               # Importación (.xlsx/.xls/.csv) y exportación (Excel/CSV/PDF)
│   ├── raffle.js               # Algoritmo de probabilidad ponderada + animación + confeti
│   ├── storage.js              # Capa de persistencia (LocalStorage)
│   └── charts.js                # Gráficos estadísticos con Chart.js
│
├── assets/                  # Carpeta reservada para recursos estáticos adicionales
├── package.json
├── vercel.json
└── README.md
```

Librerías usadas (todas vía CDN, sin `node_modules` necesarios para producción):

| Librería | Uso |
|---|---|
| [SheetJS (xlsx)](https://sheetjs.com/) | Leer y generar archivos Excel/CSV |
| [SweetAlert2](https://sweetalert2.github.io/) | Confirmaciones y alertas amigables |
| [Chart.js](https://www.chartjs.org/) | Gráficos de la vista Estadísticas |
| [jsPDF + jsPDF-AutoTable](https://github.com/parallax/jsPDF) | Exportación a PDF |
| [Lucide Icons](https://lucide.dev/) | Iconografía moderna |

---

## 2. Instalación y uso local

No requiere build ni instalación de dependencias para funcionar: es HTML/CSS/JS plano.

**Opción A — Abrir directamente:**
1. Descarga o clona la carpeta `sorteo-app/`.
2. Abre `index.html` con doble clic en tu navegador.

> Nota: por restricciones de seguridad de algunos navegadores con `file://`, se recomienda servirlo con un servidor local (Opción B) para evitar problemas al importar archivos.

**Opción B — Servidor local (recomendado):**
```bash
cd sorteo-app
npm install -g serve      # solo la primera vez
npm run dev               # equivale a: npx serve . -l 3000
```
Luego abre `http://localhost:3000` en tu navegador.

---

## 3. Subir el proyecto a GitHub

```bash
cd sorteo-app
git init
git add .
git commit -m "Sorteo Pro: plataforma de sorteos con tickets ponderados"
git branch -M main
git remote add origin https://github.com/TU_USUARIO/sorteo-pro.git
git push -u origin main
```

Reemplaza `TU_USUARIO` por tu usuario de GitHub. Si el repositorio remoto aún no existe, créalo primero desde [github.com/new](https://github.com/new) (sin README, para evitar conflictos al hacer push).

---

## 4. Desplegar en Vercel

**Opción A — Desde el dashboard de Vercel:**
1. Entra a [vercel.com/new](https://vercel.com/new) e inicia sesión.
2. Importa el repositorio de GitHub que acabas de crear.
3. Framework Preset: selecciona **"Other"** (proyecto estático, sin build).
4. Build Command: déjalo vacío. Output Directory: `.` (raíz).
5. Haz clic en **Deploy**.

**Opción B — Desde la terminal (Vercel CLI):**
```bash
npm install -g vercel
cd sorteo-app
vercel login
vercel --prod
```

El archivo `vercel.json` incluido ya configura cabeceras de seguridad y cacheo óptimo para los archivos estáticos de `css/` y `js/`, por lo que no se requiere configuración adicional.

---

## 5. Formato del archivo de importación

El importador acepta `.xlsx`, `.xls` y `.csv` con (al menos) estas columnas, con o sin fila de cabecera:

```text
Nombre,Tickets
Juan Perez,5
Maria Lopez,2
Carlos Diaz,10
```

Opcionalmente se admite una tercera columna `Observaciones`. Puedes descargar una plantilla de ejemplo directamente desde el modal **"Importar"** dentro de la aplicación.

Durante la importación se valida automáticamente:
- Nombres vacíos (se omiten).
- Tickets vacíos, no numéricos, en cero o negativos (se omiten).
- Tickets no enteros (se redondean).
- Nombres duplicados (se informan, pero se importan igualmente).

---

## 6. Explicación del algoritmo de probabilidades

El sorteo usa un algoritmo de **selección ponderada por suma acumulada + búsqueda binaria**, pensado para mantenerse eficiente incluso con miles de participantes.

**Paso 1 — Índice acumulado.** Se recorre la lista de participantes una sola vez (`O(n)`) construyendo un arreglo donde cada posición contiene la suma de tickets desde el primer participante hasta ese punto:

```text
Participantes:  Juan(1)  Maria(2)  Carlos(10)
Acumulado:        1         3          13
```

**Paso 2 — Número aleatorio dentro del total.** Se genera un número aleatorio entre `0` y el total de tickets (`13` en el ejemplo). Cada participante "ocupa" un tramo de esa recta numérica proporcional a su cantidad de tickets:

```text
[ 0 ───── 1) Juan        → 1 unidad de ancho  (1/13 ≈ 7.7%)
[ 1 ───── 3) Maria       → 2 unidades de ancho (2/13 ≈ 15.4%)
[ 3 ──── 13) Carlos      → 10 unidades de ancho (10/13 ≈ 76.9%)
```

**Paso 3 — Búsqueda binaria.** En lugar de recorrer la lista linealmente (`O(n)`) para saber en qué tramo cayó el número aleatorio, se usa búsqueda binaria sobre el arreglo acumulado (`O(log n)`), encontrando el primer índice cuyo acumulado es mayor o igual al número generado.

**Resultado:** Carlos, con 10 tickets, tiene exactamente 10 veces más probabilidad de resultar ganador que Juan, que tiene 1 ticket — sin sesgos ni aproximaciones, y de forma eficiente para listas grandes.

> Importante: el ganador se determina **antes** de iniciar la animación del carrete. La animación es puramente visual/representativa; nunca influye en el resultado, evitando cualquier percepción de manipulación del sorteo.

---

## 7. Buenas prácticas utilizadas

- **Separación de responsabilidades**: cada módulo (`storage`, `excel`, `raffle`, `charts`, `app`) tiene una única razón para cambiar.
- **Una sola fuente de la verdad**: todo el estado de la sesión vive en `App.state`; el DOM siempre se re-renderiza a partir de él, nunca se edita "a mano" de forma dispersa.
- **Persistencia centralizada**: ningún otro módulo llama a `localStorage` directamente; todo pasa por `storage.js`, con lectura/escritura segura (`try/catch`) ante datos corruptos.
- **Validación defensiva**: tanto en el formulario manual como en la importación masiva se valida nombre, tickets (vacíos, negativos, cero, no numéricos) y archivos no soportados.
- **Accesibilidad**: foco visible (`:focus-visible`), `prefers-reduced-motion` respetado, contraste adecuado en ambos temas.
- **Rendimiento**: el sorteo usa un algoritmo `O(n + log n)` apto para miles de participantes; los gráficos se destruyen y recrean (no se acumulan instancias de Chart.js).
- **Seguridad básica de XSS**: todo nombre/observación insertado en el DOM pasa por `escapeHtml()` antes de inyectarse como HTML.
- **Responsive real**: probado en tres puntos de quiebre (móvil, tablet, escritorio) con sidebar colapsable.
- **Código comentado y modular**: cada archivo documenta su propósito y cada función compleja explica su porqué, no solo su qué.

---

## 8. Mejoras futuras recomendadas

- **Backend real** (Node/Express, Supabase o Firebase) para sincronizar participantes entre dispositivos, en vez de depender solo de LocalStorage del navegador.
- **Autenticación de organizador** para proteger el panel si se despliega públicamente.
- **Múltiples sorteos simultáneos** (por categorías o premios), con historial separado por evento.
- **Modo "varios ganadores por sorteo"** (1º, 2º, 3º premio) sin repetir participantes.
- **Verificación pública del resultado**: publicar un hash/semilla del sorteo para que los participantes puedan auditar que fue justo.
- **Internacionalización (i18n)** para soportar más idiomas además de español.
- **Tests automatizados** (Jest) para el algoritmo de probabilidades y las validaciones de importación.
- **PWA**: soporte offline e instalación en escritorio/móvil.

---

Hecho con HTML, CSS y JavaScript puro. Sin frameworks. Listo para producción. 🏆
