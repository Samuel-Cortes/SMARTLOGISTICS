// Conexión con el backend en Supabase: base de datos PostgreSQL, autenticación
// y almacenamiento de fotografías. La clave publicable está pensada para vivir
// en el navegador: los datos los protegen las políticas RLS y las funciones de
// la base de datos (ver supabase/migrations).

const SUPABASE_URL = "https://tlnptbnaowykaanhvitq.supabase.co";
const SUPABASE_KEY = "sb_publishable_Zk8jlur1ztImRyJFIrjRgQ_VWKHuEI1";

// El panel de superadmin (<html data-zona="admin">) guarda su sesión aparte y
// solo en la pestaña: se cierra al cerrar la pestaña y no se mezcla con una
// sesión de trabajador o empresa abierta en el mismo navegador.
const ZONA_ADMIN = document.documentElement.dataset.zona === "admin";

window.sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, ZONA_ADMIN
  ? { auth: { storage: window.sessionStorage, storageKey: "smart-logistics:admin-auth", detectSessionInUrl: false } }
  : undefined);
