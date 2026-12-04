// Empresa · Pantalla de validación: se muestra mientras el superadmin no
// aprueba la empresa, o si la rechazó o la suspendió. Una empresa aprobada
// pasa directo a su panel.

(async () => {
  const ESTADOS = {
    PENDIENTE: {
      icono: "clock",
      titulo: "Tu empresa está en revisión",
      texto: "Recibimos el registro de tu empresa. Nuestro equipo lo está validando; mientras tanto no puedes publicar convocatorias ni ver candidatos."
    },
    RECHAZADA: {
      icono: "circle-x",
      titulo: "Tu registro no fue aprobado",
      texto: "Revisamos los datos de tu empresa y no pudimos habilitarla. Si crees que se trata de un error, comunícate con el equipo de Smart Logistics."
    },
    SUSPENDIDA: {
      icono: "ban",
      titulo: "Tu empresa está suspendida",
      texto: "La cuenta de tu empresa fue suspendida temporalmente. Tus convocatorias no son visibles y no puedes operar hasta que se reactive."
    }
  };

  document.querySelector("#review-refresh").addEventListener("click", () => window.location.reload());

  const ctx = await SL.iniciarPanel("EMPRESA", { permitirNoAprobada: true });
  const { empresa } = ctx;
  if (empresa.estado_validacion === "APROBADA") {
    window.location.replace("inicio.html");
    return;
  }

  const estado = ESTADOS[empresa.estado_validacion] || ESTADOS.PENDIENTE;
  document.querySelector("#review-icon").innerHTML = SL.icono(estado.icono);
  document.querySelector("#review-title").textContent = estado.titulo;
  document.querySelector("#review-text").textContent = estado.texto;
  document.querySelector("#review-steps").hidden = empresa.estado_validacion !== "PENDIENTE";

  if (empresa.motivo_validacion) {
    document.querySelector("#review-reason-text").textContent = empresa.motivo_validacion;
    document.querySelector("#review-reason").hidden = false;
  }

  SL.llenarCampos({
    razon_social: empresa.razon_social,
    sector: empresa.sector,
    ubicacion: [empresa.ciudad, empresa.pais].filter(Boolean).join(", ") || "—",
    correo: empresa.correo || ctx.user.email,
    registrada: SL.fecha(empresa.created_at)
  });
  document.querySelector(".review-box").setAttribute("aria-busy", "false");
})();
