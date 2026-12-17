# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

- **Trabajador logístico (primario).** Presta servicios por jornada: montaje, operación de almacén, logística de eventos y reparto de última milla. Usa la plataforma desde el celular, entre turnos o en el sitio de la operación, con poco tiempo y a menudo con una sola mano libre. Su trabajo: conseguir jornadas de forma continua y acreditar su experiencia.
- **Coordinador de empresa (primario).** Publica convocatorias, compara candidatos, selecciona personal y evalúa el servicio al cierre de la jornada, desde el escritorio y con pantalla amplia.
- **Empresa contratante (secundario).** Agrupa a uno o varios coordinadores; quiere reducir el riesgo operativo del personal que contrata.
- **Superadministrador.** Verifica empresas y documentos de forma manual y modera convocatorias.

## Product Purpose

Conectar a trabajadores logísticos con empresas que necesitan personal por jornada, convirtiendo una experiencia laboral dispersa en una reputación verificable. Sale bien cuando el trabajador puede demostrar su trayectoria y la empresa elige con criterio objetivo, no por el contacto de siempre.

## Positioning

Hoy la vinculación se hace por llamada o por grupos de WhatsApp, sin registro de quién fue convocado, quién confirmó ni quién asistió. Smart Logistics deja esa evidencia: convocatorias, postulaciones, historial, certificaciones y calificaciones en un solo lugar, con empresas verificadas.

## Operating Context

- Cuenta de doble modo: el mismo usuario alterna entre modo trabajador y modo empresa sin cerrar sesión.
- Flujo central: la empresa publica una convocatoria → el trabajador se postula → la empresa selecciona → la jornada se realiza → la empresa califica y el historial del trabajador crece.
- Contexto colombiano: ciudades, departamentos y tarifas en pesos colombianos.

## Capabilities and Constraints

- Sitio estático HTML, CSS y JavaScript vanilla, con Supabase como backend (auth, base de datos, almacenamiento) y publicado en GitHub Pages.
- Layout solo con Flexbox y CSS Grid (convención del repositorio).
- Política de seguridad de contenido (CSP) por página: las fuentes vienen de Google Fonts y los scripts de cdn.jsdelivr.net.
- El rediseño visual en curso no cambia funcionalidad: se conservan los IDs, atributos `data-*` y la estructura que usa el JS.

## Brand Commitments

- Nombre: Smart Logistics.
- Identidad visual anterior descartada por decisión del usuario (2026-12-02); el isotipo definitivo se incorporó el 2026-12-17 con la paleta del sistema (`assets/brand/`).
- Idioma: español de Colombia.
- Exclusiones obligatorias (decisión del usuario, 2026-12-02): ninguna pantalla puede mostrar señales de interfaz hecha con IA. Flechas en los botones; puntos medios entre palabras; antetítulos; fondos crema; una sola palabra del titular en cursiva; íconos de destellos; todo metido en tarjetas; la palabra «silencioso»; secciones numeradas; puntos verdes parpadeando; resplandores borrosos detrás del hero; la fuente Instrument Serif; bordes izquierdos de color; tres tarjetas con íconos en fila; píldoras encima del titular; la palabra «real»; estadísticas inventadas; frases de dos palabras; secciones que aparecen con fundido al hacer scroll.

## Evidence on Hand

- No hay fotografías propias, testimonios ni clientes reales.
- Las cifras de la landing (4.800+ trabajadores, 320+ empresas, 12.000+ servicios) no son reales y se quitan: no se muestran estadísticas inventadas.
- Los perfiles, convocatorias y tarifas que aparecen en la landing son ilustrativos. Por decisión del usuario (2026-12-03) no llevan etiqueta «Ejemplo»: usan nombres comunes y ninguna cifra agregada.

## Product Principles

1. La reputación se gana con evidencia: todo dato del trabajador viene de jornadas, certificaciones o calificaciones registradas.
2. El celular del trabajador manda: flujos cortos, botones amplios, textos breves.
3. El coordinador decide comparando: la información para elegir debe poder escanearse de un vistazo.
4. Confianza antes que adorno: empresas verificadas y estados claros por encima de la decoración.

## Accessibility & Inclusion

- El proyecto ya incluye un panel de opciones de accesibilidad (botón ♿) y aviso de cookies; el rediseño debe conservarlos.
- Uso en exteriores y con una mano: contraste alto, áreas táctiles de al menos 44 px.
