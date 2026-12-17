---
name: Smart Logistics
description: Tablero de despacho para personal logístico por jornada con reputación verificada
colors:
  concrete: "#e4e8ed"
  concrete-bright: "#eef1f4"
  concrete-sunken: "#dadfe5"
  concrete-line: "#cbd2da"
  concrete-line-strong: "#a9b3bf"
  ink: "#0e1a2b"
  ink-night-2: "#16263c"
  ink-night-3: "#20334d"
  ink-secondary: "#3f4a5a"
  ink-tertiary: "#556070"
  night-text: "#eef2f6"
  night-text-secondary: "#a9b4c4"
  night-text-tertiary: "#8fa0b6"
  safety-orange: "#ea580c"
  safety-orange-hover: "#f26b1d"
  safety-orange-press: "#c2410c"
  rust-text: "#9a3412"
  status-ok: "#1a6b43"
  status-ok-bg: "#d7ebdf"
  status-warn: "#8a5a00"
  status-warn-bg: "#f5e6c4"
  status-danger: "#b42318"
  status-danger-bg: "#f6dad6"
  status-info: "#1d5fb8"
  status-info-bg: "#d9e5f5"
typography:
  display:
    fontFamily: "Archivo, Archivo Fallback, system-ui, sans-serif"
    fontSize: "clamp(2.75rem, 1.55rem + 4.8vw, 5.75rem)"
    fontWeight: 800
    lineHeight: 0.98
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Archivo, Archivo Fallback, system-ui, sans-serif"
    fontSize: "clamp(1.875rem, 1.35rem + 2.1vw, 3.25rem)"
    fontWeight: 800
    lineHeight: 1.08
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Archivo, Archivo Fallback, system-ui, sans-serif"
    fontSize: "1.375rem"
    fontWeight: 750
    lineHeight: 1.08
    letterSpacing: "-0.01em"
  brand:
    fontFamily: "Archivo, Archivo Fallback, system-ui, sans-serif"
    fontSize: "1.25rem"
    fontWeight: 800
    lineHeight: 1
  body:
    fontFamily: "Archivo, Archivo Fallback, system-ui, sans-serif"
    fontSize: "1rem"
    fontWeight: 400
    lineHeight: 1.55
  small:
    fontFamily: "Archivo, Archivo Fallback, system-ui, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Archivo, Archivo Fallback, system-ui, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 650
    lineHeight: 1.2
  data:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontSize: "0.8125rem"
    fontWeight: 400
    lineHeight: 1.4
  demo:
    fontFamily: "IBM Plex Mono, ui-monospace, monospace"
    fontSize: "0.6875rem"
    fontWeight: 500
    lineHeight: 1.3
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
    padding: "3px 8px"
  chip-route:
    backgroundColor: "{colors.safety-orange}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "3px 8px"
  input:
    backgroundColor: "{colors.concrete-sunken}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "0 16px"
    height: "48px"
  card:
    backgroundColor: "{colors.concrete}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "24px"
  segmented-active:
    backgroundColor: "{colors.concrete-bright}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    height: "40px"
---

# Design System: Smart Logistics

## Overview

**Creative North Star: "El tablero de despacho"**

Smart Logistics se ve como el tablero de una operación logística: corredores entre ciudades, jornadas con cupos, paradas cumplidas. Se trabaja sobre concreto frío, el piso de una bodega, con tinta navy. Los controles que se tocan salen del concreto en relieve (neumorfismo) y se hunden al presionarlos. El movimiento vive en bandas navy: la red de corredores de Colombia se dibuja, los pulsos naranjas viajan con una estela corta y un tramo se enciende cada pocos segundos. Encima flota el vidrio líquido, que deja ver la ruta deformada detrás.

La personalidad es industrial, audaz y precisa. Los titulares hablan como rótulos de bodega (Archivo condensado). Los datos hablan como una guía de despacho (IBM Plex Mono con cifras tabulares). El naranja de seguridad marca solo la acción principal y lo que está en ruta ahora. La identidad anterior (navy con azul de Tailwind, gradientes, emojis como íconos) quedó descartada, igual que el fondo crema de la primera versión de este sistema. El logotipo definitivo llegará después y el sistema le reserva un hueco fijo.

**Key Characteristics:**
- Concreto frío para trabajar, bandas navy donde hay movimiento.
- Vidrio líquido sobre todo lo que se mueve: barra superior, tarjetas del mapa, barra lateral de los paneles.
- Neumorfismo solo en controles que se tocan sobre concreto.
- Un solo acento, naranja de seguridad, siempre con texto en tinta.
- Titulares condensados; datos en monoespaciada tabular, nunca como adorno.
- La ruta con paradas como firma de los paneles.

## Colors

Concreto y tinta como base, una banda nocturna para el movimiento y un único acento de seguridad; los estados tienen su propio par texto/fondo.

### Primary
- **Naranja de seguridad** (#ea580c): botón principal, chip «en selección», nodo actual de una ruta, pulsos y estelas del mapa, tramo encendido, interruptor activo. Siempre con texto en tinta (4,9:1). Hover (#f26b1d), presionado (#c2410c).
- **Óxido** (#9a3412): la única forma de naranja como texto sobre concreto (5,9:1).

### Neutral
- **Concreto** (#e4e8ed): fondo de todas las pantallas de trabajo y de las superficies en relieve.
- **Concreto claro** (#eef1f4): la cara iluminada de un control activo (segmento elegido, perilla del interruptor).
- **Concreto hundido** (#dadfe5): campos, pistas de interruptor, contenedores de segmentos, chips neutros.
- **Línea** (#cbd2da) y **línea fuerte** (#a9b3bf): divisores, filas de tabla, tramos pendientes.
- **Tinta** (#0e1a2b): texto principal (14,2:1 sobre concreto) y fondo de las bandas nocturnas.
- **Tinta 2** (#3f4a5a) y **tinta 3** (#556070): texto secundario (7,3:1) y terciario (5,2:1).
- **Noche 2 y noche 3** (#16263c y #20334d): superficies y avatares dentro de una banda navy.
- **Texto nocturno** (#eef2f6), **secundario** (#a9b4c4) y **terciario** (#8fa0b6): texto sobre navy, en tonos fríos de la misma banda.

### Tertiary
- **Cumplido** (#1a6b43 sobre #d7ebdf), **Atención** (#8a5a00 sobre #f5e6c4), **Problema** (#b42318 sobre #f6dad6), **Aviso** (#1d5fb8 sobre #d9e5f5): solo para estados. Ningún estado usa el naranja.

### Named Rules
**The One Signal Rule.** El naranja marca la acción principal y lo que está en ruta ahora; nada más.

**The Ink-On-Orange Rule.** Sobre naranja el texto es tinta (#0e1a2b), nunca blanco.

**The Cold Floor Rule.** Ningún fondo es crema, beige ni papel cálido. Los claros son concreto frío.

## Typography

**Display Font:** Archivo, eje de ancho 62–125 (con Archivo Fallback, Arial ajustada, para no mover el layout al cargar)
**Body Font:** Archivo a ancho 100
**Label/Mono Font:** IBM Plex Mono (400, 500, 600)

**Character:** Archivo condensado da la voz de rótulo de bodega a los titulares; la misma familia a ancho normal se lee tranquila en el texto. Plex Mono pone las cifras en columna, como una guía de despacho.

### Hierarchy
- **Display** (800, clamp 2,75–5,75rem, 0,98, ancho 72): el titular del primer pantallazo, sin ninguna palabra destacada.
- **Headline** (800, clamp 1,875–3,25rem, 1,08, ancho 72): títulos de sección y de pantalla, escritos como frase completa.
- **Title** (750, 1,375rem, 1,08, ancho 82): títulos de tarjeta, de bloque y de convocatoria.
- **Body** (400, 1rem, 1,55): texto corrido, máximo 58–65ch; la entrada va a 1,1875rem en tinta 2.
- **Small** (400, 0,875rem): metadatos, navegación, mensajes de campo.
- **Label** (650, 0,75rem): chips y encabezados de tabla.
- **Data** (Plex Mono, 0,8125rem, cifras tabulares y cero con barra): códigos, fechas, horas, tarifas, cupos, códigos de ciudad.
- **Demo** (Plex Mono 500, 0,6875rem, borde discontinuo): la etiqueta «Ejemplo» en datos ilustrativos.

### Named Rules
**The Manifest Rule.** La monoespaciada es solo para datos que se comparan o se copian. Nunca para titulares ni para dar un aire «técnico».

**The Full Sentence Rule.** Títulos y textos se escriben como frases completas con sustantivo y verbo. Nada de fragmentos de dos palabras ni palabras sueltas destacadas en cursiva o en color.

## Layout

Contenedor de 1240px con margen lateral fluido (16–48px). Barra superior de vidrio oscuro flotante, separada 12px del borde. El primer pantallazo ocupa la pantalla en una banda navy: texto a la izquierda en 5 de 12 columnas, mapa a la derecha en 7, con las tarjetas de vidrio ancladas a nodos de ciudad sin tapar etiquetas; bajo 1080px se apila y bajo 760px el mapa queda detrás de las tarjetas apiladas. Las secciones en concreto se ordenan en bloques de 4 + 8 columnas separados por una línea, no en cajas. Los paneles usan barra lateral de vidrio de 240px sobre el mapa y un área de trabajo en concreto con 32px de margen interior (16px en el teléfono, sin barra lateral). Ritmo de espacio en base 4: 4, 8, 12, 16, 20, 24, 32, 40, 48, 64, 80, 96.

## Elevation & Depth

Tres materiales con reglas propias. En concreto, el relieve neumórfico: luz blanca arriba a la izquierda y sombra fría abajo a la derecha, con desplazamiento y desenfoque. En navy, vidrio líquido. Las sombras de tinta quedan para marcos y overlays grandes.

### Shadow Vocabulary
- **Relieve** (`-6px -6px 14px rgba(255,255,255,.9), 6px 6px 14px rgba(150,162,178,.55)`): tarjeta destacada, tira de paleta.
- **Relieve corto** (`-3px -3px 7px rgba(255,255,255,.9), 3px 3px 7px rgba(150,162,178,.55)`): botones de ícono, segmento activo, perilla del interruptor.
- **Hundido** (`inset 3px 3px 7px rgba(150,162,178,.55), inset -3px -3px 7px rgba(255,255,255,.9)`): campos, búsqueda, pista del interruptor, contenedor de segmentos.
- **Presionado** (`inset 2px 2px 5px rgba(150,162,178,.55), inset -2px -2px 5px rgba(255,255,255,.9)`): botón de ícono activo o presionado.
- **Vidrio** (`inset 0 1px 0 rgba(255,255,255,.3), inset 0 0 0 1px rgba(238,242,246,.22), 0 30px 60px -24px rgba(0,0,0,.6)`): todo panel de vidrio sobre navy.

### Named Rules
**The Glass Needs Weather Rule.** El vidrio va sobre algo que se mueve o tiene textura: el mapa de rutas, una fotografía o contenido que pasa por debajo al hacer scroll. Sobre una superficie quieta es una tarjeta en relieve.

**The Touch Only Rule.** El neumorfismo es para lo que se toca: interruptores, segmentos, botones de ícono, campos y la tarjeta destacada. Nunca para texto largo ni sobre navy.

## Shapes

Esquinas cortas: 4px en chips, 8px en botones, campos y segmentos, 16px en vidrio, tarjetas en relieve y marcos. Los nodos de ruta, los avatares y la perilla del interruptor son los únicos círculos. Los tramos pendientes de una ruta son discontinuos; los cumplidos, sólidos.

## Components

### Buttons
- **Shape:** esquinas de 8px, alto 48px (40px en la variante pequeña de escritorio). Sin flechas ni íconos decorativos al final.
- **Primary:** naranja de seguridad con texto en tinta, Archivo 700 a ancho 88, 24px de margen lateral; el texto es verbo + objeto («Publicar una convocatoria»).
- **Hover / Focus:** hover al naranja claro. Al presionar, escala 0,97 en 140ms con ease-out (cubic-bezier(.23,1,.32,1)). Foco: anillo naranja de 2px separado 3px.
- **Secondary / Ghost / Glass:** contorno de 1,5px en línea fuerte que pasa a tinta en hover; ghost sin borde; sobre navy, botón de vidrio con desenfoque de 12px y borde claro.
- **Icon (neumórfico):** 44×44px en relieve corto; al presionarlo o activarlo se hunde y el ícono pasa a óxido.

### Chips
- **Style:** fondo y texto del par de estado, 4px de radio, 0,75rem a 650. Sin puntos de color ni animación.
- **State:** abierta (aviso), en selección (naranja con tinta), completa (cumplido), faltan cupos (atención), cancelada (problema), borrador y por calificar (neutro). Cambian con una transición de color de 240ms.

### Cards / Containers
- **Corner Style:** 16px.
- **Background:** el mismo concreto del fondo; la forma la da el relieve.
- **Shadow Strategy:** relieve; la tarjeta enlazada sube 2px y amplía el relieve.
- **Border:** 1px blanco al 55% para el canto iluminado.
- **Internal Padding:** 24px.
- **Uso:** solo para la convocatoria destacada y piezas que se pueden abrir. Listas, especificaciones y secciones se ordenan con líneas y columnas, no con tarjetas.

### Inputs / Fields
- **Style:** concreto hundido, 8px de radio, alto 48px, texto a 16px (evita el zoom en iOS); select con chevron propio.
- **Focus:** borde naranja y halo naranja al 28% de 3px sobre el hundido; el cursor de texto es naranja.
- **Error / Disabled:** borde y mensaje en rojo de problema con ícono, bajo el campo; el mensaje nombra el problema y cómo resolverlo.

### Navigation
- **Public:** barra superior de vidrio oscuro denso (tinta al 84%) que flota sobre todo; enlaces en texto nocturno con fondo al 8% en hover, más el botón principal. En el teléfono quedan la marca y el botón.
- **Panels:** barra lateral de vidrio sobre el mapa tenue; ítems de 44px; el activo lleva fondo claro al 12% e ícono naranja. Barra superior del área de trabajo en vidrio claro con búsqueda hundida y botones de ícono en relieve.

### Segmentos e interruptor (neumórficos)
Segmentos dentro de un contenedor hundido; el elegido sale en relieve con concreto claro. El interruptor es una pista hundida con perilla en relieve que se desplaza 22px en 240ms; activo, la pista se vuelve naranja.

### Ruta de convocatoria (firma)
El ciclo de una convocatoria como ruta de cinco paradas: Publicada, Postulaciones, Selección, Jornada, Calificación. Paradas cumplidas en tinta con tramo sólido; la actual en naranja con un anillo fijo; las pendientes huecas con tramo discontinuo. Versión completa con etiquetas en tarjetas; compacta de 140px (solo nodos, etiquetas ocultas visualmente) en filas de tabla; vertical en el teléfono.

### Mapa de rutas (motion graphic)
Red de corredores entre 12 ciudades de Colombia sobre una cuadrícula de latitudes. Los tramos se dibujan al cargar con 70ms de desfase; cada 2,8s se enciende un tramo en naranja y un indicador de vidrio dice qué corredor se sigue; los pulsos viajan con una estela corta sincronizada. Variante tenue sin etiquetas para fondos de sección. Se pausa fuera de pantalla, con la pestaña oculta y con el botón «Pausar la animación»; con movimiento reducido queda quieto.

### Vidrio líquido
Tinte navy al 30% con desenfoque de 14px, saturación 180% y brillo 1,1; borde interior, reflejo superior, canto con brillo desigual y un reflejo que sigue al puntero. En Chromium se suma una distorsión SVG real del fondo. Variantes: barra superior densa (tinta al 84%) y vidrio claro para la barra del área de trabajo. Con transparencia reducida o sin soporte, se vuelve opaco.

### Marca
Isotipo de 36px (`--brand-mark-size`) más el nombre en Archivo 800 a ancho 75. El isotipo es plano, sin gradientes: aro y barra alta en el color del texto (tinta sobre concreto, claro sobre navy), barra baja al 55% y cola siempre en naranja. Vive en el sprite como `#i-isotipo`; los archivos sueltos están en `assets/brand/`. El favicon lo lleva sobre una placa navy y a 16px pierde las barras.

## Do's and Don'ts

### Do:
- **Do** usar concreto (#e4e8ed) y tinta (#0e1a2b) para toda pantalla de trabajo, y bandas navy donde hay movimiento.
- **Do** poner vidrio sobre el mapa en movimiento, una foto o contenido que pasa por debajo.
- **Do** usar neumorfismo en controles que se tocan sobre concreto.
- **Do** escribir toda cifra comparable (códigos, fechas, tarifas, cupos) en IBM Plex Mono tabular.
- **Do** usar nombres comunes y cifras de una sola jornada en perfiles y convocatorias ilustrativos; nunca totales de la plataforma.
- **Do** separar datos con su propio elemento, ícono o coma.
- **Do** animar solo transform, opacity, filter y backdrop-filter, con ease-out y menos de 300ms en la interfaz (la entrada del primer pantallazo puede durar 700ms).
- **Do** dar a cada animación continua una forma de pausarla y un estado quieto con movimiento reducido.

### Don't:
Señales de interfaz hecha con IA, prohibidas por decisión del usuario (2026-12-02):
- **Don't** poner flechas (→) en los botones.
- **Don't** separar palabras o datos con puntos medios (·).
- **Don't** poner antetítulos, etiquetas o píldoras encima de los titulares.
- **Don't** usar fondos crema, beige o papel cálido.
- **Don't** destacar una sola palabra del titular en cursiva o en color.
- **Don't** usar íconos de destellos (✨) ni emojis o glifos Unicode como íconos.
- **Don't** meter todo en tarjetas, ni armar filas de tres tarjetas con ícono.
- **Don't** usar las palabras «silencioso» ni «real» en el texto.
- **Don't** numerar secciones (01, 02, 03).
- **Don't** usar puntos verdes ni pulsos que parpadean para indicar «en vivo».
- **Don't** poner resplandores borrosos detrás del hero ni halos en los pulsos.
- **Don't** usar la fuente Instrument Serif.
- **Don't** usar bordes izquierdos de color en tarjetas o avisos.
- **Don't** mostrar estadísticas inventadas.
- **Don't** escribir frases de dos palabras como título o eslogan.
- **Don't** hacer aparecer secciones con fundido al hacer scroll.

Además:
- **Don't** usar gradientes decorativos, violeta, ni el azul de Tailwind (#155dfc) de la identidad anterior.
- **Don't** poner texto blanco sobre el naranja de seguridad.
- **Don't** usar neumorfismo sobre navy ni vidrio sobre una superficie quieta.
