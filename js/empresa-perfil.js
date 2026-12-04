// Empresa · Perfil (RF-12): datos públicos, edición por el titular, logo y
// verificación documental. Las reglas (titular, NIT, 30 días de la Cámara de
// Comercio, bloqueo tras verificar) las valida la base de datos.

const SECTORES = [
  "Eventos y espectáculos",
  "Logística y almacenamiento",
  "Transporte y reparto",
  "Montajes y producción",
  "Otro"
];

const DOCUMENTOS = [
  { tipo: "RUT", nombre: "RUT", ayuda: "Registro Único Tributario expedido por la DIAN." },
  { tipo: "CAMARA_COMERCIO", nombre: "Certificado de Cámara de Comercio", ayuda: "Certificado de existencia y representación legal con máximo 30 días de expedido." },
  { tipo: "CEDULA_REPRESENTANTE", nombre: "Cédula del representante legal", ayuda: "Copia legible por ambas caras." }
];

const ESTADOS_DOC = {
  FALTA: { clave: "missing", label: "Falta cargar" },
  PENDIENTE: { clave: "review", label: "En revisión" },
  APROBADO: { clave: "approved", label: "Aprobado" },
  RECHAZADO: { clave: "rejected", label: "Rechazado" }
};

const TIPOS_ARCHIVO = { "application/pdf": "pdf", "image/jpeg": "jpg", "image/png": "png" };

(async () => {
  const ctx = await SL.iniciarPanel("EMPRESA");
  const esTitular = ctx.coordinador.rol === "TITULAR";
  let empresa = ctx.empresa;
  let documentos = [];

  const toggle = document.querySelector("#profile-edit-toggle");
  const seccionEdicion = document.querySelector("#company-edit");
  const formEdicion = document.querySelector("#company-edit-form");
  const errorEdicion = document.querySelector("#edit-error");
  const descripcion = document.querySelector("#edit-descripcion");
  const errorDocs = document.querySelector("#docs-error");

  function aviso(titulo, texto) {
    document.querySelector("#profile-notice-title").textContent = titulo;
    document.querySelector("#profile-notice-text").textContent = texto;
    const nodo = document.querySelector("#profile-notice");
    nodo.hidden = false;
    nodo.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  // ---------- Datos públicos ----------
  function pintarPerfil() {
    const ubicacion = [empresa.ciudad, empresa.pais].filter(Boolean).join(", ") || "Sin ubicación";
    const valoracion = empresa.valoracion > 0 ? SL.calificacion(empresa.valoracion) : "—";
    document.querySelector("#company-verified").hidden = !empresa.verificada;
    document.querySelector("#company-verification").hidden = !empresa.verificada;
    document.querySelector("#company-rating").setAttribute("aria-label", `Calificación: ${valoracion} de 5`);
    SL.llenarCampos({
      razon_social: empresa.razon_social,
      sector: empresa.sector,
      ubicacion,
      descripcion: empresa.descripcion || "Completa la descripción de tu empresa para que los trabajadores te conozcan.",
      valoracion,
      correo: empresa.correo || ctx.user.email,
      telefono: empresa.telefono || "Sin teléfono",
      direccion: empresa.direccion || "Sin dirección",
      nit: empresa.nit || "Sin NIT"
    });

    const sitio = document.querySelector("#company-website");
    sitio.replaceChildren();
    if (empresa.sitio_web) {
      const enlace = document.createElement("a");
      enlace.href = empresa.sitio_web;
      enlace.target = "_blank";
      enlace.rel = "noopener noreferrer";
      enlace.textContent = empresa.sitio_web.replace(/^https?:\/\//, "");
      sitio.append(enlace);
    } else {
      sitio.textContent = "Sin sitio web";
    }

    const logo = document.querySelector("#company-logo");
    if (empresa.logo_url) {
      const img = document.createElement("img");
      img.src = empresa.logo_url;
      img.alt = "";
      logo.replaceChildren(img);
      logo.classList.add("company-logo--image");
    }
  }

  // ---------- Edición del perfil (titular) ----------
  function llenarFormulario() {
    const sector = document.querySelector("#edit-sector");
    const opciones = SECTORES.includes(empresa.sector) || !empresa.sector ? SECTORES : [empresa.sector, ...SECTORES];
    sector.replaceChildren(...opciones.map((opcion) => new Option(opcion, opcion, false, opcion === empresa.sector)));
    ["razon_social", "nit", "ciudad", "telefono", "correo", "direccion", "sitio_web", "descripcion"].forEach((campo) => {
      document.querySelector(`#edit-${campo}`).value = empresa[campo] || "";
    });
    document.querySelector("#edit-descripcion-count").textContent = String(descripcion.value.length);
    document.querySelector("#edit-razon_social").disabled = empresa.verificada;
    document.querySelector("#edit-nit").disabled = empresa.verificada;
    document.querySelector("#edit-locked-hint").hidden = !empresa.verificada;
    errorEdicion.hidden = true;
  }

  function abrirEdicion(abrir) {
    seccionEdicion.hidden = !abrir;
    toggle.setAttribute("aria-expanded", String(abrir));
    if (abrir) {
      llenarFormulario();
      seccionEdicion.scrollIntoView({ block: "start", behavior: "smooth" });
      document.querySelector(empresa.verificada ? "#edit-sector" : "#edit-razon_social").focus();
    }
  }

  if (esTitular) {
    toggle.hidden = false;
    toggle.addEventListener("click", () => abrirEdicion(seccionEdicion.hidden));
    document.querySelector("#edit-cancel").addEventListener("click", () => abrirEdicion(false));
    descripcion.addEventListener("input", () => {
      document.querySelector("#edit-descripcion-count").textContent = String(descripcion.value.length);
    });

    formEdicion.addEventListener("submit", async (event) => {
      event.preventDefault();
      errorEdicion.hidden = true;
      const valor = (campo) => document.querySelector(`#edit-${campo}`).value.trim();
      const faltan = ["razon_social", "sector", "ciudad", "telefono", "correo"].filter((campo) => !valor(campo));
      if (faltan.length) {
        errorEdicion.textContent = "Completa la razón social, el sector, la ciudad, el teléfono y el correo.";
        errorEdicion.hidden = false;
        return;
      }
      const boton = formEdicion.querySelector('[type="submit"]');
      boton.disabled = true;
      const { error } = await sb.rpc("actualizar_perfil_empresa", {
        p_razon_social: valor("razon_social"),
        p_nit: valor("nit") || null,
        p_sector: valor("sector"),
        p_ciudad: valor("ciudad"),
        p_telefono: valor("telefono"),
        p_correo: valor("correo"),
        p_direccion: valor("direccion") || null,
        p_sitio_web: valor("sitio_web") || null,
        p_descripcion: valor("descripcion") || null
      });
      boton.disabled = false;
      if (error) {
        errorEdicion.textContent = SL.mensajeError(error);
        errorEdicion.hidden = false;
        return;
      }
      empresa = await sb.from("empresa").select("*").eq("id", empresa.id).single().then(SL.datos);
      pintarPerfil();
      document.querySelector(".sidebar__identity strong").textContent = empresa.razon_social;
      abrirEdicion(false);
      aviso("Perfil actualizado", "Los cambios ya son visibles para los auxiliares logísticos.");
    });

    // Logo
    const botonLogo = document.querySelector("#company-logo-change");
    const archivoLogo = document.querySelector("#company-logo-input");
    botonLogo.hidden = false;
    botonLogo.addEventListener("click", () => archivoLogo.click());
    archivoLogo.addEventListener("change", async () => {
      const archivo = archivoLogo.files[0];
      archivoLogo.value = "";
      if (!archivo) return;
      if (!["image/png", "image/jpeg", "image/webp"].includes(archivo.type)) {
        aviso("Formato no válido", "El logo debe ser PNG, JPG o WEBP.");
        return;
      }
      if (archivo.size > 2 * 1024 * 1024) {
        aviso("Archivo muy grande", "El logo puede pesar máximo 2 MB.");
        return;
      }
      botonLogo.disabled = true;
      botonLogo.textContent = "Subiendo…";
      try {
        const extension = archivo.type.split("/")[1].replace("jpeg", "jpg");
        const ruta = `${empresa.id}/logo-${Date.now()}.${extension}`;
        const { error } = await sb.storage.from("logos").upload(ruta, archivo, { contentType: archivo.type });
        if (error) throw error;
        const { data: { publicUrl } } = sb.storage.from("logos").getPublicUrl(ruta);
        SL.datos(await sb.rpc("actualizar_logo_empresa", { p_url: publicUrl }));
        empresa.logo_url = publicUrl;
        pintarPerfil();
        aviso("Logo actualizado", "Tu nuevo logo ya aparece en el perfil de la empresa.");
      } catch (error) {
        console.error(error);
        aviso("No se pudo cambiar el logo", SL.mensajeError(error));
      } finally {
        botonLogo.disabled = false;
        botonLogo.textContent = "Cambiar logo";
      }
    });
  }

  // ---------- Verificación documental ----------
  function pintarDocumentos() {
    const aprobados = documentos.filter((doc) => doc.estado === "APROBADO").length;
    document.querySelector("#docs-progress").textContent = empresa.verificada
      ? "Empresa verificada"
      : `${aprobados} de 3 aprobados`;
    document.querySelector("#docs-progress").classList.toggle("company-docs__progress--done", empresa.verificada);
    document.querySelector("#docs-bar").style.width = `${(aprobados / 3) * 100}%`;
    document.querySelector("#docs-note").hidden = esTitular;

    document.querySelector("#docs-list").innerHTML = DOCUMENTOS.map((definicion) => {
      const doc = documentos.find((item) => item.tipo === definicion.tipo);
      const estado = ESTADOS_DOC[doc ? doc.estado : "FALTA"];
      const detalle = doc
        ? `${SL.escapeHTML(doc.nombre_archivo)}, cargado el ${SL.fecha(doc.subido_en)}${doc.fecha_expedicion ? `, expedido el ${SL.fecha(doc.fecha_expedicion)}` : ""}`
        : SL.escapeHTML(definicion.ayuda);
      const motivo = doc && doc.estado === "RECHAZADO" && doc.motivo_rechazo
        ? `<p class="doc-item__reason"><strong>Motivo del rechazo:</strong> ${SL.escapeHTML(doc.motivo_rechazo)}</p>`
        : "";
      const acciones = [];
      if (doc) acciones.push(`<button type="button" class="doc-btn" data-ver="${doc.tipo}">Ver</button>`);
      if (esTitular) {
        if (definicion.tipo === "CAMARA_COMERCIO") {
          acciones.push(`<label class="doc-date">Expedido el <input type="date" data-fecha="${definicion.tipo}" max="${SL.ahoraColombia().slice(0, 10)}"></label>`);
        }
        acciones.push(`<button type="button" class="doc-btn doc-btn--primary" data-cargar="${definicion.tipo}">${doc ? "Reemplazar" : "Cargar"}</button>`);
        acciones.push(`<input type="file" accept="application/pdf,image/jpeg,image/png" data-archivo="${definicion.tipo}" hidden>`);
      }
      return `
        <li class="doc-item doc-item--${estado.clave}">
          <span class="doc-item__icon" aria-hidden="true">${SL.icono({ missing: "file", review: "clock", approved: "circle-check", rejected: "triangle-alert" }[estado.clave])}</span>
          <div class="doc-item__body">
            <strong>${definicion.nombre} <span class="doc-tag doc-tag--${estado.clave}">${estado.label}</span></strong>
            <span>${detalle}</span>
            ${motivo}
          </div>
          <div class="doc-item__actions">${acciones.join("")}</div>
        </li>`;
    }).join("");
  }

  async function cargarDocumentos() {
    documentos = await sb.from("documento_empresa").select("*").eq("id_empresa", empresa.id).then(SL.datos);
    pintarDocumentos();
  }

  function errorDocumentos(texto) {
    errorDocs.textContent = texto || "";
    errorDocs.hidden = !texto;
  }

  async function subirDocumento(tipo, archivo, fechaExpedicion) {
    const extension = TIPOS_ARCHIVO[archivo.type];
    const ruta = `${empresa.id}/${tipo}-${Date.now()}.${extension}`;
    const { error: errorSubida } = await sb.storage.from("documentos-empresa").upload(ruta, archivo, { contentType: archivo.type });
    if (errorSubida) throw errorSubida;
    const { error } = await sb.rpc("registrar_documento_empresa", {
      p_tipo: tipo,
      p_ruta: ruta,
      p_nombre_archivo: archivo.name,
      p_tamano_bytes: archivo.size,
      p_fecha_expedicion: fechaExpedicion || null
    });
    if (error) {
      // Si la base de datos lo rechaza, el archivo no queda huérfano
      await sb.storage.from("documentos-empresa").remove([ruta]);
      throw error;
    }
  }

  document.querySelector("#docs-list").addEventListener("click", async (event) => {
    const ver = event.target.closest("[data-ver]");
    if (ver) {
      const doc = documentos.find((item) => item.tipo === ver.dataset.ver);
      // Enlace firmado de 5 minutos (el bucket es privado)
      const { data, error } = await sb.storage.from("documentos-empresa").createSignedUrl(doc.ruta, 300);
      if (error) {
        errorDocumentos(SL.mensajeError(error));
        return;
      }
      window.open(data.signedUrl, "_blank", "noopener");
      return;
    }

    const cargar = event.target.closest("[data-cargar]");
    if (!cargar) return;
    errorDocumentos("");
    const tipo = cargar.dataset.cargar;
    const actual = documentos.find((item) => item.tipo === tipo);
    if (tipo === "CAMARA_COMERCIO" && !document.querySelector(`[data-fecha="${tipo}"]`).value) {
      errorDocumentos("Indica primero la fecha de expedición del certificado de Cámara de Comercio.");
      document.querySelector(`[data-fecha="${tipo}"]`).focus();
      return;
    }
    if (actual && actual.estado === "APROBADO" && !window.confirm(
      "Este documento ya está aprobado. Si lo reemplazas volverá a revisión y la empresa perderá el sello de verificada hasta que se apruebe de nuevo. ¿Continuar?")) {
      return;
    }
    document.querySelector(`[data-archivo="${tipo}"]`).click();
  });

  document.querySelector("#docs-list").addEventListener("change", async (event) => {
    const input = event.target.closest("[data-archivo]");
    if (!input) return;
    const tipo = input.dataset.archivo;
    const archivo = input.files[0];
    input.value = "";
    if (!archivo) return;
    if (!TIPOS_ARCHIVO[archivo.type]) {
      errorDocumentos("Formato no válido: carga el documento en PDF, JPG o PNG.");
      return;
    }
    if (archivo.size > 10 * 1024 * 1024) {
      errorDocumentos("El documento supera el tamaño máximo de 10 MB.");
      return;
    }
    const boton = document.querySelector(`[data-cargar="${tipo}"]`);
    boton.disabled = true;
    boton.textContent = "Subiendo…";
    try {
      const fecha = tipo === "CAMARA_COMERCIO" ? document.querySelector(`[data-fecha="${tipo}"]`).value : null;
      await subirDocumento(tipo, archivo, fecha);
      empresa = await sb.from("empresa").select("*").eq("id", empresa.id).single().then(SL.datos);
      pintarPerfil();
      await cargarDocumentos();
      aviso("Documento cargado", "Quedó en revisión. Te avisaremos cuando Smart Logistics lo apruebe o si hay que corregirlo.");
    } catch (error) {
      console.error(error);
      errorDocumentos(SL.mensajeError(error));
      pintarDocumentos();
    }
  });

  // ---------- Carga inicial ----------
  pintarPerfil();
  try {
    const [publicadas, contratados] = await Promise.all([
      Empresa.convocatorias(empresa.id),
      Empresa.seleccionados(empresa.id),
      cargarDocumentos()
    ]);
    SL.llenarCampos({
      publicadas: String(publicadas.length),
      contratados: String(contratados),
      activas: String(publicadas.filter((posting) => SL.estadoConvocatoria(posting).clave === "active").length)
    });

    document.querySelector("#company-postings").innerHTML = publicadas.length
      ? publicadas.slice(0, 5).map((posting) => {
        const state = SL.estadoConvocatoria(posting);
        return `
          <li>
            <div><strong>${SL.escapeHTML(posting.titulo)}</strong><span>${SL.fecha(posting.fecha)}, ${SL.escapeHTML(posting.ubicacion)}</span></div>
            <span class="status-pill status-pill--${state.clave} company-status company-status--${state.clave}">${state.label}</span>
          </li>`;
      }).join("")
      : '<li class="sl-empty">Aún no publicas convocatorias.</li>';
  } catch (error) {
    console.error("No fue posible cargar el perfil de la empresa.", error);
    SL.mostrarErrorGlobal(SL.mensajeError(error));
  }
})();
