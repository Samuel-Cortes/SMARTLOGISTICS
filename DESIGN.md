---
name: Smart Logistics
description: Tablero de despacho para personal logístico por jornada con reputación verificada
colors:
  paper: "#f6f4ef"
  paper-surface: "#fbfaf7"
  paper-sunken: "#eeeae2"
  paper-line: "#dcd6cb"
  paper-line-strong: "#c4bcae"
  ink: "#0e1a2b"
  ink-night-2: "#16263c"
  ink-night-3: "#20334d"
  ink-secondary: "#4a5463"
  ink-tertiary: "#5c6573"
  night-text: "#f3efe6"
  night-text-secondary: "#a9b4c4"
  night-text-tertiary: "#8fa0b6"
  safety-orange: "#ea580c"
  safety-orange-hover: "#f26b1d"
  safety-orange-press: "#c2410c"
  rust-text: "#9a3412"
  status-ok: "#1a6b43"
  status-ok-bg: "#e3f1e8"
  status-warn: "#8a5a00"
  status-warn-bg: "#fbefd3"
  status-danger: "#b42318"
  status-danger-bg: "#fbe4e1"
  status-info: "#1d5fb8"
  status-info-bg: "#e3ecf8"
typography:
  display:
    fontFamily: "Archivo, Arial, system-ui, sans-serif"
    fontSize: "clamp(2.75rem, 1.55rem + 4.8vw, 5.75rem)"
    fontWeight: 800
    lineHeight: 0.98
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Archivo, Arial, system-ui, sans-serif"
    fontSize: "clamp(1.875rem, 1.35rem + 2.1vw, 3.25rem)"
    fontWeight: 800
    lineHeight: 1.08
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Archivo, Arial, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 750
    lineHeight: 1.08
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Archivo, Arial, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
  label:
    fontFamily: "Archivo, Arial, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 650
    lineHeight: 1.2
  data:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.4
rounded:
  sm: "4px"
  md: "8px"
  lg: "16px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
  2xl: "48px"
  3xl: "64px"
components:
  button-primary:
    backgroundColor: "{colors.safety-orange}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 24px"
    height: "48px"
  button-primary-hover:
    backgroundColor: "{colors.safety-orange-hover}"
  button-primary-active:
    backgroundColor: "{colors.safety-orange-press}"
  button-secondary:
    backgroundColor: "transparent"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 24px"
    height: "48px"
  chip-ok:
    backgroundColor: "{colors.status-ok-bg}"
    textColor: "{colors.status-ok}"
    rounded: "{rounded.sm}"
    padding: "2px 8px"
  chip-route:
    backgroundColor: "{colors.safety-orange}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "2px 8px"
  input:
    backgroundColor: "{colors.paper-surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "0 16px"
    height: "48px"
  card:
    backgroundColor: "{colors.paper-surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "24px"
---

# Design System: Smart Logistics

## Overview

**Creative North Star: "El tablero de despacho"**

Smart Logistics se ve como el tablero de una operación logística real: rutas entre ciudades, jornadas con cupos, paradas cumplidas. El trabajo diario ocurre sobre papel cálido con tinta navy, en superficies sobrias y densas que se escanean de un vistazo. El movimiento vive en bandas navy: ahí la red de corredores de Colombia se dibuja y los pulsos naranjas viajan entre ciudades, y encima flotan tarjetas de vidrio líquido que dejan ver la ruta deformada detrás.

La personalidad es industrial y precisa, no decorativa. Los titulares hablan como rótulos de bodega (Archivo condensado); los datos hablan como una guía de despacho (IBM Plex Mono con cifras tabulares). El naranja de seguridad marca solo dos cosas: la acción principal y lo que está en ruta ahora. La identidad anterior (navy con azul de Tailwind, gradientes, emojis como íconos) quedó descartada; el logotipo definitivo llegará después y el sistema le reserva un hueco fijo.

**Key Characteristics:**
- Papel cálido para trabajar, bandas navy donde hay movimiento.
- Un solo acento, naranja de seguridad, siempre con texto en tinta.
- Titulares condensados; datos en monoespaciada tabular, nunca como adorno.
- Vidrio líquido solo sobre algo que deformar: el mapa en movimiento o una fotografía.
- La ruta con paradas como firma de los paneles.

## Colors

Papel y tinta como base, una banda nocturna para el movimiento y un único acento de seguridad; los estados tienen su propio par texto/fondo.

### Primary
- **Naranja de seguridad** (#ea580c): botón principal, chip «en ruta», nodo actual de una ruta, pulsos del mapa, tramo encendido. Siempre con texto en tinta (4,9:1); con blanco no alcanza contraste. Hover (#f26b1d), presionado (#c2410c).
- **Óxido** (#9a3412): la única forma de naranja como texto sobre papel (6,6:1), para enlaces o cifras que deban leerse en naranja.

### Neutral
- **Papel** (#f6f4ef): fondo de todas las pantallas de trabajo.
- **Superficie** (#fbfaf7): tarjetas, campos y tablas sobre el papel.
- **Papel hundido** (#eeeae2): chips neutros, hover de filas.
- **Línea** (#dcd6cb) y **línea fuerte** (#c4bcae): divisores, bordes de tarjeta y de campo, tramos pendientes.
- **Tinta** (#0e1a2b): texto principal (15,9:1 sobre papel) y fondo de las bandas nocturnas.
- **Tinta 2** (#4a5463) y **tinta 3** (#5c6573): texto secundario (7:1) y terciario (5,4:1).
- **Noche 2 / noche 3** (#16263c / #20334d): superficies y avatares dentro de una banda navy.
- **Texto nocturno** (#f3efe6), **secundario** (#a9b4c4) y **terciario** (#8fa0b6): texto sobre navy; el secundario sale del tono de la banda, no de un gris.

### Tertiary
- **Cumplido** (#1a6b43 sobre #e3f1e8), **Atención** (#8a5a00 sobre #fbefd3), **Problema** (#b42318 sobre #fbe4e1), **Información** (#1d5fb8 sobre #e3ecf8): solo para estados. Ningún estado usa el naranja.

### Named Rules
**The One Signal Rule.** El naranja marca la acción principal y lo que está en ruta ahora; nada más. Si dos cosas compiten en naranja en la misma pantalla, una sobra.

**The Ink-On-Orange Rule.** Sobre naranja el texto es tinta (#0e1a2b), nunca blanco.

## Typography

**Display Font:** Archivo, eje de ancho 62–125 (con Arial ajustada como respaldo)
**Body Font:** Archivo a ancho 100
**Label/Mono Font:** IBM Plex Mono (400, 500, 600)

**Character:** Archivo condensado da la voz de rótulo de bodega a los titulares; la misma familia a ancho normal se lee tranquila en el texto. Plex Mono pone las cifras en columna, como una guía de despacho.

### Hierarchy
- **Display** (800, clamp 2,75–5,75rem, 0,98, ancho 72): el titular del primer pantallazo.
- **Headline** (800, clamp 1,875–3,25rem, 1,08, ancho 72): títulos de sección y de pantalla.
- **Title** (750, 1,375rem, 1,08, ancho 82): títulos de tarjeta, de bloque y de convocatoria.
- **Body** (400, 1rem, 1,55): texto corrido, máximo 58–65ch; la entrada (lead) va a 1,1875rem en tinta 2.
- **Label** (650, 0,75rem): chips, encabezados de tabla, etiquetas de ruta.
- **Data** (Plex Mono 400–600, 0,8125rem, cifras tabulares y cero con barra): IDs (SL-0412), fechas, horas, tarifas, cupos, códigos de ciudad.

### Named Rules
**The Manifest Rule.** La monoespaciada es solo para datos que se comparan o se copian: códigos, fechas, montos, cupos. Nunca para titulares ni para dar un aire «técnico».

## Layout

Contenedor de 1240px con margen lateral fluido (16–48px). El primer pantallazo de las páginas públicas ocupa la pantalla completa en una banda navy: texto a la izquierda en 5 de 12 columnas, mapa a la derecha en 7; bajo 1080px se apila y bajo 760px el mapa queda detrás de las tarjetas apiladas. Las secciones en papel respiran 64–128px arriba y abajo. Los paneles usan barra lateral de 232px en tinta y contenido en papel con 32px de margen interior (16px en el teléfono, donde la barra lateral se oculta). Ritmo de espacio en base 4: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96.

## Elevation & Depth

La profundidad es híbrida: en papel, superficies planas con borde de 1px y una sombra corta con desplazamiento; en navy, vidrio. Las sombras son de tinta, nunca negras puras ni halos de color.

### Shadow Vocabulary
- **Reposo** (`0 1px 2px rgba(14,26,43,.06), 0 1px 1px rgba(14,26,43,.04)`): tarjetas y tablas en papel.
- **Elevada** (`0 2px 4px rgba(14,26,43,.05), 0 10px 24px -10px rgba(14,26,43,.22)`): tarjeta enlazada al pasar el puntero.
- **Flotante** (`0 4px 8px rgba(14,26,43,.08), 0 28px 56px -20px rgba(14,26,43,.38)`): marcos y overlays grandes.

### Named Rules
**The Glass Needs Weather Rule.** El vidrio líquido solo se usa sobre algo que se mueve o tiene textura (el mapa de rutas, una fotografía, contenido que pasa por debajo al hacer scroll). Sobre papel liso es una tarjeta sólida.

## Shapes

Esquinas cortas y honestas: 4px en chips y campos, 8px en botones y tarjetas, 16px solo en vidrio, overlays y marcos. Bordes de 1px en papel; los tramos pendientes de una ruta son discontinuos, los cumplidos sólidos. Los nodos de ruta y los avatares son los únicos círculos.

## Components

### Buttons
- **Shape:** esquinas suaves (8px), alto 48px (40px en la variante pequeña de escritorio).
- **Primary:** naranja de seguridad con texto en tinta, Archivo 700 a ancho 88, 24px de margen lateral.
- **Hover / Focus:** hover al naranja claro; la flecha final se desplaza 3px. Al presionar, escala 0,97 en 140ms con ease-out (cubic-bezier(.23,1,.32,1)). Foco: anillo naranja de 2px separado 3px.
- **Secondary / Ghost:** contorno de 1,5px en línea fuerte que pasa a tinta en hover; el ghost sin borde con fondo tinta al 7% en hover.

### Chips
- **Style:** fondo y texto del par de estado, 4px de radio, 0,75rem a 650, punto de 6px a la izquierda.
- **State:** abierta (información), en ruta (naranja con tinta), completa (cumplido), faltan cupos (atención), cancelada (problema), borrador (neutro). Cambian de estado con una transición de color de 240ms.

### Cards / Containers
- **Corner Style:** 8px.
- **Background:** superficie (#fbfaf7) sobre papel.
- **Shadow Strategy:** reposo; la tarjeta enlazada sube 2px con la sombra elevada.
- **Border:** 1px en línea; pasa a línea fuerte en hover.
- **Internal Padding:** 24px.

### Inputs / Fields
- **Style:** superficie, borde de 1px en línea fuerte, 4px de radio, alto 48px, texto a 16px (evita el zoom en iOS); select con chevron propio.
- **Focus:** borde naranja y halo naranja al 28% de 3px; el cursor de texto es naranja.
- **Error / Disabled:** borde y mensaje en rojo de problema con ícono, bajo el campo; el mensaje nombra el problema y cómo resolverlo.

### Navigation
- **Style:** en público, enlaces en texto nocturno secundario que pasan a texto nocturno en hover, más el botón principal. En los paneles, barra lateral en tinta con ítems de 40px; el activo lleva fondo crema al 10% e ícono naranja.
- **Mobile:** en público quedan la marca y el botón principal; en los paneles la barra lateral se oculta.

### Ruta de convocatoria (firma)
El ciclo de una convocatoria dibujado como ruta con cinco paradas: Publicada → Postulaciones → Selección → Jornada → Calificación. Paradas cumplidas en tinta con tramo sólido; la actual en naranja con un pulso que se expande cada 2,4s; las pendientes huecas con tramo discontinuo. Versión completa con etiquetas en tarjetas; versión compacta de 140px (solo nodos, etiquetas ocultas visualmente) en filas de tabla. En el teléfono la ruta se vuelve vertical.

### Mapa de rutas (motion graphic)
Red de corredores entre 12 ciudades de Colombia (códigos BOG, MDE, CLO, BAQ…) sobre una cuadrícula de latitudes. Los tramos se dibujan al cargar con un desfase de 70ms; después un tramo a la vez se enciende en naranja cada 2,8s y los pulsos viajan por los corredores. Se pausa fuera de pantalla, con la pestaña oculta y con el botón «Pausar animación»; con movimiento reducido queda quieto en un fotograma final.

### Vidrio líquido
Tinte navy al 42% con desenfoque de 16px, saturación 170% y brillo 1,08; borde interior de 1px, reflejo superior, canto con brillo desigual y un reflejo radial que sigue al puntero. En Chromium se suma una distorsión SVG real del fondo. Variante clara (papel al 72%, desenfoque 14px) para la barra superior de los paneles. Con transparencia reducida o sin soporte, se vuelve opaco.

### Marca
Hueco fijo de 32px (radio 8px) más el nombre en Archivo 800 a ancho 75. Mientras no llegue el logotipo, el hueco muestra una marca provisional de dos nodos y una ruta en tinta sobre naranja; el logo entra definiendo una sola variable y nada se mueve.

## Do's and Don'ts

### Do:
- **Do** usar papel (#f6f4ef) y tinta (#0e1a2b) para toda pantalla de trabajo, y reservar las bandas navy para el movimiento.
- **Do** escribir toda cifra comparable (IDs, fechas, tarifas, cupos) en IBM Plex Mono tabular.
- **Do** marcar con la etiqueta «Ejemplo» cualquier perfil, convocatoria o cifra ilustrativa.
- **Do** animar solo transform, opacity, filter y backdrop-filter, con ease-out y menos de 300ms en la interfaz (las entradas del primer pantallazo pueden durar 700ms).
- **Do** usar los íconos del sprite Lucide (trazo 1,85, redondeado) para todo ícono.
- **Do** dar a cada animación continua una forma de pausarla y un estado quieto con movimiento reducido.

### Don't:
- **Don't** usar gradientes decorativos, violeta, ni el azul de Tailwind (#155dfc) de la identidad anterior.
- **Don't** usar emojis ni glifos Unicode (★ ✓ ←) como íconos.
- **Don't** poner texto blanco sobre el naranja de seguridad.
- **Don't** poner vidrio sobre papel liso.
- **Don't** poner etiquetas o «eyebrows» encima de los titulares.
- **Don't** animar al hacer scroll dentro de los paneles; allí el movimiento es solo respuesta a una acción o cambio de estado.
