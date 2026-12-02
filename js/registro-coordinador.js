// Registro de coordinador por invitación. El enlace trae el token en el
// fragmento (#t=…), que el navegador nunca envía a ningún servidor. La base
// de datos vuelve a validar el token y el correo al crear la cuenta.

(async () => {
  const titulo = document.querySelector("#invite-title");
  const subtitulo = document.querySelector("#invite-subtitle");
  const form = document.querySelector("#invite-form");
  const volver = document.querySelector("#invite-back");

  function invalida(mensaje) {
    titulo.textContent = "Invitación no disponible";
    subtitulo.textContent = mensaje;
    form.hidden = true;
    volver.hidden = false;
  }

  const token = new URLSearchParams(window.location.hash.slice(1)).get("t") || "";
  if (!/^[0-9a-f]{48}$/.test(token)) {
    invalida("El enlace está incompleto. Ábrelo tal como te lo enviaron o pide al titular de la empresa una nueva invitación.");
    return;
  }

  // Si hay otra sesión abierta en este navegador, se cierra para no mezclar cuentas
  const { data: { session } } = await sb.auth.getSession();
  if (session) await sb.auth.signOut();

  const { data: invitacion, error } = await sb.rpc("consultar_invitacion", { p_token: token });
  if (error) {
    console.error(error);
    invalida(SL.mensajeError(error));
    return;
  }
  if (!invitacion) {
    invalida("La invitación ya se usó, fue revocada o venció. Pide al titular de la empresa una nueva.");
    return;
  }

  titulo.textContent = `Únete a ${invitacion.empresa}`;
  subtitulo.textContent = `Te invitaron como ${invitacion.cargo}. Crea tu cuenta para entrar al panel de la empresa.`;
  document.querySelector("#invite-notice").textContent =
    `La invitación es solo para ${invitacion.email} y vence el ${SL.fecha(invitacion.expira_en)}.`;
  document.querySelector("#email").value = invitacion.email;
  document.querySelector("#invitacion").value = token;
  form.hidden = false;
  document.querySelector("#nombres").focus();
})();
