// Empresa · Equipo: coordinadores de la empresa, invitaciones por enlace y
// gestión del equipo (solo el titular invita, desactiva, reactiva y transfiere
// la titularidad). Las reglas las valida la base de datos.

(async () => {
  const ctx = await SL.iniciarPanel("EMPRESA");
  const esTitular = ctx.coordinador.rol === "TITULAR";

  const listaMiembros = document.querySelector("#team-members");
  const listaInvitaciones = document.querySelector("#team-invitations");
  const formInvitar = document.querySelector("#team-invite-form");
  const errorInvitar = document.querySelector("#team-invite-error");
  const dialogoInvitacion = document.querySelector("#invite-dialog");
  const dialogoConfirmar = document.querySelector("#confirm-dialog");
  const formConfirmar = document.querySelector("#confirm-form");
  const errorConfirmar = document.querySelector("#confirm-error");
  const botonConfirmar = document.querySelector("#confirm-submit");
  let miembros = [];
  let invitaciones = [];
  let accionPendiente = null;

  SL.llenarCampos({ razon_social: ctx.empresa.razon_social });
  document.querySelector("#team-my-role").textContent = esTitular ? "Eres el titular" : "Eres coordinador";
  document.querySelector("#team-invite").hidden = !esTitular;

  function aviso(titulo, texto) {
    document.querySelector("#team-notice-title").textContent = titulo;
    document.querySelector("#team-notice-text").textContent = texto;
    document.querySelector("#team-notice").hidden = false;
  }

  // ---------- Listados ----------
  function pintarMiembros() {
    listaMiembros.innerHTML = miembros.map((miembro) => {
      const soyYo = miembro.id === ctx.uid;
      const etiqueta = !miembro.activo
        ? '<span class="team-tag team-tag--off">Desactivado</span>'
        : miembro.rol === "TITULAR" ? '<span class="team-tag team-tag--owner">Titular</span>' : '<span class="team-tag">Coordinador</span>';
      const acciones = [];
      if (esTitular && !soyYo) {
        if (miembro.activo) {
          acciones.push(`<button type="button" class="team-action" data-accion="transferir" data-id="${miembro.id}">Hacer titular</button>`);
          acciones.push(`<button type="button" class="team-action team-action--danger" data-accion="desactivar" data-id="${miembro.id}">Desactivar</button>`);
        } else {
          acciones.push(`<button type="button" class="team-action" data-accion="reactivar" data-id="${miembro.id}">Reactivar</button>`);
        }
      }
      const avatar = document.createElement("span");
      SL.pintarAvatar(avatar, miembro);
      return `
        <li class="team-item${miembro.activo ? "" : " team-item--off"}">
          <span class="team-avatar candidate-avatar--${SL.colorAvatar(miembro.id)}" aria-hidden="true">${avatar.innerHTML}</span>
          <div class="team-item__body">
            <strong>${SL.escapeHTML(SL.nombreCompleto(miembro))}${soyYo ? ' <span class="team-you">(tú)</span>' : ""} ${etiqueta}</strong>
            <span>${SL.escapeHTML(miembro.cargo)}, ${SL.escapeHTML(miembro.email || "sin correo")}</span>
            <span>En el equipo desde el ${SL.fecha(miembro.created_at)}</span>
          </div>
          ${acciones.length ? `<div class="team-item__actions">${acciones.join("")}</div>` : ""}
        </li>`;
    }).join("") || '<li class="sl-empty">No hay coordinadores.</li>';
  }

  function pintarInvitaciones() {
    listaInvitaciones.innerHTML = invitaciones.map((invitacion) => `
      <li class="team-item">
        <span class="team-avatar team-avatar--pending" aria-hidden="true">${SL.icono("mail")}</span>
        <div class="team-item__body">
          <strong>${SL.escapeHTML(invitacion.email)}</strong>
          <span>${SL.escapeHTML(invitacion.cargo)}, invitada por ${SL.escapeHTML(invitacion.invitada_por || "el titular")}</span>
          <span>Vence el ${SL.fecha(invitacion.expira_en)}</span>
        </div>
        ${esTitular ? `<div class="team-item__actions"><button type="button" class="team-action team-action--danger" data-accion="revocar" data-id="${invitacion.id}">Revocar</button></div>` : ""}
      </li>`).join("")
      || `<li class="sl-empty">No hay invitaciones pendientes.${esTitular ? " Invita a un coordinador con el formulario de arriba." : ""}</li>`;
  }

  async function cargar() {
    try {
      [miembros, invitaciones] = await Promise.all([
        sb.rpc("equipo_empresa").then(SL.datos),
        sb.rpc("invitaciones_empresa").then(SL.datos)
      ]);
      pintarMiembros();
      pintarInvitaciones();
    } catch (error) {
      console.error("No fue posible cargar el equipo.", error);
      SL.mostrarErrorGlobal(SL.mensajeError(error));
    }
  }

  // ---------- Invitar ----------
  function enlaceInvitacion(token) {
    return `${new URL("../auth/registro-coordinador.html", window.location.href).href}#t=${token}`;
  }

  formInvitar.addEventListener("submit", async (event) => {
    event.preventDefault();
    errorInvitar.hidden = true;
    const email = document.querySelector("#invite-email").value.trim();
    const cargo = document.querySelector("#invite-cargo").value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      errorInvitar.textContent = "Ingresa un correo válido, por ejemplo nombre@empresa.com.";
      errorInvitar.hidden = false;
      return;
    }
    const boton = formInvitar.querySelector('[type="submit"]');
    boton.disabled = true;
    const { data, error } = await sb.rpc("invitar_coordinador", { p_email: email, p_cargo: cargo || null });
    boton.disabled = false;
    if (error) {
      errorInvitar.textContent = SL.mensajeError(error);
      errorInvitar.hidden = false;
      return;
    }

    const enlace = enlaceInvitacion(data.token);
    document.querySelector("#invite-dialog-email").textContent = data.email;
    document.querySelector("#invite-link").value = enlace;
    document.querySelector("#invite-copy-status").textContent = "";
    const asunto = `Invitación al equipo de ${ctx.empresa.razon_social} en Smart Logistics`;
    const cuerpo = `Hola,\n\n${SL.nombreCompleto(ctx.perfil)} te invitó a unirte como coordinador de ${ctx.empresa.razon_social} en Smart Logistics.\n\nCrea tu cuenta con este correo (${data.email}) desde el siguiente enlace. Es de un solo uso y vence el ${SL.fecha(data.expira_en)}:\n\n${enlace}\n`;
    document.querySelector("#invite-mail").href =
      `mailto:${encodeURIComponent(data.email)}?subject=${encodeURIComponent(asunto)}&body=${encodeURIComponent(cuerpo)}`;
    formInvitar.reset();
    dialogoInvitacion.showModal();
    await cargar();
  });

  document.querySelector("#invite-copy").addEventListener("click", async () => {
    const campo = document.querySelector("#invite-link");
    const estado = document.querySelector("#invite-copy-status");
    try {
      await navigator.clipboard.writeText(campo.value);
      estado.textContent = "Enlace copiado.";
    } catch (error) {
      campo.select();
      estado.textContent = "Selecciona el enlace y cópialo con Ctrl+C.";
    }
  });

  document.querySelectorAll("[data-close-invite]").forEach((boton) => {
    boton.addEventListener("click", () => dialogoInvitacion.close());
  });
  // Al cerrar, el enlace se borra de la página
  dialogoInvitacion.addEventListener("close", () => {
    document.querySelector("#invite-link").value = "";
    document.querySelector("#invite-mail").href = "#";
  });

  // ---------- Acciones del titular ----------
  const ACCIONES = {
    desactivar: {
      titulo: "Desactivar coordinador",
      texto: (m) => `${SL.nombreCompleto(m)} dejará de tener acceso al panel de la empresa. Su historial (convocatorias creadas, decisiones) se conserva y puedes reactivarlo cuando quieras.`,
      boton: "Desactivar", peligro: true,
      ejecutar: (m) => sb.rpc("cambiar_estado_coordinador", { p_coordinador: m.id, p_activo: false }),
      exito: (m) => [`${SL.nombreCompleto(m)} fue desactivado`, "Ya no puede ingresar al panel de la empresa."]
    },
    reactivar: {
      titulo: "Reactivar coordinador",
      texto: (m) => `${SL.nombreCompleto(m)} volverá a tener acceso al panel de la empresa.`,
      boton: "Reactivar", peligro: false,
      ejecutar: (m) => sb.rpc("cambiar_estado_coordinador", { p_coordinador: m.id, p_activo: true }),
      exito: (m) => [`${SL.nombreCompleto(m)} fue reactivado`, "Ya puede ingresar de nuevo al panel."]
    },
    transferir: {
      titulo: "Transferir la titularidad",
      texto: (m) => `${SL.nombreCompleto(m)} será el nuevo titular: podrá invitar y gestionar el equipo. Tú quedarás como coordinador.`,
      boton: "Transferir", peligro: true,
      ejecutar: (m) => sb.rpc("transferir_titularidad", { p_coordinador: m.id }),
      exito: (m) => ["Titularidad transferida", `${SL.nombreCompleto(m)} es ahora el titular de la empresa.`],
      recargar: true
    },
    revocar: {
      titulo: "Revocar invitación",
      texto: (i) => `El enlace enviado a ${i.email} dejará de funcionar.`,
      boton: "Revocar", peligro: true,
      ejecutar: (i) => sb.rpc("revocar_invitacion", { p_invitacion: i.id }),
      exito: (i) => ["Invitación revocada", `El enlace para ${i.email} ya no funciona.`]
    }
  };

  document.querySelector("#equipo").addEventListener("click", (event) => {
    const boton = event.target.closest("[data-accion]");
    if (!boton) return;
    const accion = ACCIONES[boton.dataset.accion];
    const objetivo = boton.dataset.accion === "revocar"
      ? invitaciones.find((item) => String(item.id) === boton.dataset.id)
      : miembros.find((item) => item.id === boton.dataset.id);
    if (!accion || !objetivo) return;
    accionPendiente = { accion, objetivo };
    document.querySelector("#confirm-dialog-title").textContent = accion.titulo;
    document.querySelector("#confirm-dialog-text").textContent = accion.texto(objetivo);
    botonConfirmar.textContent = accion.boton;
    botonConfirmar.className = `sl-btn ${accion.peligro ? "sl-btn--danger" : "sl-btn--primary"}`;
    errorConfirmar.hidden = true;
    dialogoConfirmar.showModal();
  });

  document.querySelectorAll("[data-close-confirm]").forEach((boton) => {
    boton.addEventListener("click", () => dialogoConfirmar.close());
  });

  formConfirmar.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!accionPendiente) return;
    const { accion, objetivo } = accionPendiente;
    botonConfirmar.disabled = true;
    const { error } = await accion.ejecutar(objetivo);
    botonConfirmar.disabled = false;
    if (error) {
      errorConfirmar.textContent = SL.mensajeError(error);
      errorConfirmar.hidden = false;
      return;
    }
    dialogoConfirmar.close();
    accionPendiente = null;
    if (accion.recargar) {
      // Cambió el rol de quien tiene la sesión: se recarga la página completa
      window.location.reload();
      return;
    }
    aviso(...accion.exito(objetivo));
    await cargar();
  });

  await cargar();
})();
