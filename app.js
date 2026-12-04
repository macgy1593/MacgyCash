// app.js
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import {
    getFirestore,
    doc,
    setDoc,
    onSnapshot,
    enableIndexedDbPersistence
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";
import {
    getAuth,
    createUserWithEmailAndPassword,
    signInWithEmailAndPassword,
    signOut,
    onAuthStateChanged,
    updateProfile
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
import { firebaseConfig, FIRESTORE_ENABLED } from "./firebase-config.js?v=4";

const STORAGE_PREFIX = "macgycash_v13_";
const ACTIVE_SESSION_KEY = "macgycash_v13_active_session";
const META_DIARIA_INDRIVE = 125.00;

export const DEUDAS_INICIALES = [];
export const CHIPS_INICIALES = [];

let app = null;
let db = null;
let auth = null;
let docRef = null;
let dirDocRef = null;
let unsubscribeDoc = null;
let vistaActiva = "hoy";
let deudaSeleccionadaId = null;
let usuarioActual = null;
let cerrandoSesionManual = false;

function crearEstadoLimpio() {
    return {
        fechaJornadaActiva: hoyISO(),
        fondoInicialHoy: 0,
        deudas: [],
        ahorros: [],
        movimientos: [],
        cortesDiarios: [],
        chipsFrecuentes: []
    };
}

let estadoApp = crearEstadoLimpio();

function storageKeyUsuario(uid) {
    return `${STORAGE_PREFIX}${uid}`;
}

function leerEstadoLocalUsuario(uid) {
    try {
        const raw = localStorage.getItem(storageKeyUsuario(uid));
        if (!raw) return crearEstadoLimpio();
        const parsed = JSON.parse(raw);
        return {
            fechaJornadaActiva: parsed.fechaJornadaActiva || hoyISO(),
            fondoInicialHoy: Number(parsed.fondoInicialHoy || 0),
            deudas: Array.isArray(parsed.deudas) ? parsed.deudas : [],
            ahorros: Array.isArray(parsed.ahorros) ? parsed.ahorros : [],
            movimientos: Array.isArray(parsed.movimientos) ? parsed.movimientos : [],
            cortesDiarios: Array.isArray(parsed.cortesDiarios) ? parsed.cortesDiarios : [],
            chipsFrecuentes: Array.isArray(parsed.chipsFrecuentes) ? parsed.chipsFrecuentes : []
        };
    } catch {
        return crearEstadoLimpio();
    }
}

function guardarSesionActiva(perfil) {
    if (perfil) {
        localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(perfil));
    } else {
        localStorage.removeItem(ACTIVE_SESSION_KEY);
    }
}

function leerSesionActiva() {
    try {
        return JSON.parse(localStorage.getItem(ACTIVE_SESSION_KEY) || "null");
    } catch {
        return null;
    }
}

export function hoyISO() {
    const ahora = new Date();
    const y = ahora.getFullYear();
    const m = String(ahora.getMonth() + 1).padStart(2, "0");
    const d = String(ahora.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
}

export function mesActualYYYYMM() {
    return hoyISO().slice(0, 7);
}

export function formatoQ(num) {
    return "Q" + Number(num || 0).toLocaleString("en-US", {
        minimumFractionDigits: 2,
        maximumFractionDigits: 2
    });
}

function diasHastaFecha(fechaStr) {
    if (!fechaStr) return null;
    const hoy = new Date(`${hoyISO()}T00:00:00`);
    const objetivo = new Date(`${fechaStr}T00:00:00`);
    if (isNaN(objetivo.getTime())) return null;
    return Math.round((objetivo - hoy) / (1000 * 60 * 60 * 24));
}

function etiquetaRecordatorio(fechaStr) {
    const diff = diasHastaFecha(fechaStr);
    if (diff === null) return { texto: "Sin fecha", clase: "text-slate-400" };
    if (diff < 0) return { texto: `Vencido hace ${Math.abs(diff)}d (${fechaStr})`, clase: "text-[#ff7b78] font-bold" };
    if (diff === 0) return { texto: `¡Vence HOY! (${fechaStr})`, clase: "text-amber-300 font-extrabold" };
    if (diff <= 3) return { texto: `En ${diff}d (${fechaStr})`, clase: "text-amber-300 font-bold" };
    return { texto: `Vence ${fechaStr}`, clase: "text-slate-300" };
}

export function descargarRecordatorioICS(titulo, fechaISOstr, montoTexto = "") {
    if (!fechaISOstr) {
        alert("Este registro no tiene una fecha asignada.");
        return;
    }
    const limpia = fechaISOstr.replaceAll("-", "");
    const uid = `macgycash-${Date.now()}@local`;
    const desc = montoTexto ? `Recordatorio MacgyCash: ${titulo} (${montoTexto})` : `Recordatorio MacgyCash: ${titulo}`;
    const ics = [
        "BEGIN:VCALENDAR",
        "VERSION:2.0",
        "PRODID:-//MacgyCash//Recordatorios//ES",
        "BEGIN:VEVENT",
        `UID:${uid}`,
        `DTSTAMP:${limpia}T090000Z`,
        `DTSTART;VALUE=DATE:${limpia}`,
        `SUMMARY:${titulo}${montoTexto ? ` - ${montoTexto}` : ""}`,
        `DESCRIPTION:${desc}`,
        "END:VCALENDAR"
    ].join("\r\n");

    const blob = new Blob([ics], { type: "text/calendar;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `recordatorio_${fechaISOstr}.ics`;
    a.click();
    URL.revokeObjectURL(url);
}

function mostrarPantallaAuth(visible) {
    const authScreen = document.getElementById("pantallaAuth");
    const appShell = document.getElementById("appShell");
    if (authScreen) authScreen.classList.toggle("hidden", !visible);
    if (appShell) appShell.classList.toggle("hidden", visible);
}

function mostrarMensajeAuth(texto, esError = true) {
    let el = document.getElementById("authMensaje");
    if (!el) {
        const authScreen = document.getElementById("pantallaAuth");
        if (authScreen) {
            el = document.createElement("div");
            el.id = "authMensaje";
            authScreen.querySelector("form, div")?.appendChild(el);
        }
    }
    if (!el) {
        if (texto) alert(texto);
        return;
    }
    el.textContent = texto || "";
    el.className = `text-xs rounded-xl px-3 py-2 mt-2 ${!texto
        ? "hidden"
        : esError
            ? "bg-red-500/20 border border-red-500/40 text-red-200"
            : "bg-emerald-500/20 border border-emerald-500/40 text-emerald-200"
        }`;
}

function actualizarBadgeUsuario() {
    const badge = document.getElementById("usuarioActualBadge");
    if (!badge) return;
    if (!usuarioActual) {
        badge.textContent = "Sin sesión";
        return;
    }
    const etiqueta = usuarioActual.nombre || usuarioActual.email || "Usuario";
    badge.textContent = usuarioActual.modo === "firebase" ? `${etiqueta} (Firebase)` : `${etiqueta} (Local)`;
}

function limpiarSuscripcionFirestore() {
    if (typeof unsubscribeDoc === "function") {
        unsubscribeDoc();
        unsubscribeDoc = null;
    }
    docRef = null;
    dirDocRef = null;
}

async function sincronizarEnFirestore(esCreacionInicial = false) {
    if (!FIRESTORE_ENABLED || !db || !usuarioActual || usuarioActual.modo !== "firebase") return;

    docRef = doc(db, "macgycash_users", usuarioActual.uid);
    dirDocRef = doc(db, "macgycash_directory", usuarioActual.uid);

    const payloadUsuario = {
        uid: usuarioActual.uid,
        email: usuarioActual.email,
        nombre: usuarioActual.nombre || usuarioActual.email,
        modo: "firebase",
        ...estadoApp,
        actualizadoEn: new Date().toISOString(),
        ...(esCreacionInicial ? { creadoEn: new Date().toISOString() } : {})
    };

    const payloadDirectorio = {
        uid: usuarioActual.uid,
        nombre: usuarioActual.nombre || usuarioActual.email,
        email: usuarioActual.email,
        ultimoAcceso: new Date().toISOString(),
        saldoEnMano: Number(calcularSaldoEnMano().toFixed(2)),
        balanceDiario: Number(calcularBalanceDiario().toFixed(2)),
        balanceMensual: Number(calcularBalanceMensual().toFixed(2)),
        saldoLargoPlazo: Number(calcularBalanceLargoPlazo().toFixed(2)),
        totalAhorrado: Number(calcularTotalAhorrado().toFixed(2)),
        totalDeudasRegistradas: estadoApp.deudas.length,
        totalMovimientosRegistrados: estadoApp.movimientos.length
    };

    await setDoc(docRef, payloadUsuario, { merge: true });
    await setDoc(dirDocRef, payloadDirectorio, { merge: true });
}

async function activarSesionUsuario(perfil, esNuevoRegistro = false) {
    cerrandoSesionManual = false;
    limpiarSuscripcionFirestore();
    usuarioActual = perfil;
    guardarSesionActiva(perfil);
    actualizarBadgeUsuario();
    mostrarPantallaAuth(false);

    estadoApp = leerEstadoLocalUsuario(perfil.uid);
    verificarCambioDeDia();
    localStorage.setItem(storageKeyUsuario(perfil.uid), JSON.stringify(estadoApp));
    cambiarVista("hoy");
    renderizarTodo();

    if (FIRESTORE_ENABLED && db && perfil.modo === "firebase") {
        try {
            docRef = doc(db, "macgycash_users", perfil.uid);
            dirDocRef = doc(db, "macgycash_directory", perfil.uid);

            await sincronizarEnFirestore(esNuevoRegistro);

            unsubscribeDoc = onSnapshot(
                docRef,
                (snap) => {
                    if (snap.exists()) {
                        const data = snap.data();
                        estadoApp = {
                            fechaJornadaActiva: data.fechaJornadaActiva || hoyISO(),
                            fondoInicialHoy: Number(data.fondoInicialHoy || 0),
                            deudas: Array.isArray(data.deudas) ? data.deudas : [],
                            ahorros: Array.isArray(data.ahorros) ? data.ahorros : [],
                            movimientos: Array.isArray(data.movimientos) ? data.movimientos : [],
                            cortesDiarios: Array.isArray(data.cortesDiarios) ? data.cortesDiarios : [],
                            chipsFrecuentes: Array.isArray(data.chipsFrecuentes) ? data.chipsFrecuentes : []
                        };
                        verificarCambioDeDia();
                        localStorage.setItem(storageKeyUsuario(perfil.uid), JSON.stringify(estadoApp));
                        renderizarTodo();
                    }
                    actualizarIndicadorSync("Firebase Activo", "emerald");
                },
                (error) => {
                    console.error("Error de lectura en Firestore:", error);
                    actualizarIndicadorSync("Error Reglas Firestore", "amber");
                }
            );
        } catch (e) {
            console.error("Error conectando con Firestore:", e);
            actualizarIndicadorSync("Error Sync Firebase", "amber");
        }
    }
}

export async function iniciarSesionFamiliar({ email, password, nombre = "" }) {
    const correo = (email || "").trim().toLowerCase();
    const clave = password || "";
    if (!correo || clave.length < 6) {
        mostrarMensajeAuth("Ingresa un correo válido y tu contraseña (mínimo 6 caracteres).");
        return;
    }
    if (!FIRESTORE_ENABLED || !auth || !db) {
        mostrarMensajeAuth("Firebase no está inicializado. Revisa firebase-config.js.");
        return;
    }

    mostrarMensajeAuth("Iniciando sesión en Firebase...", false);
    try {
        const cred = await signInWithEmailAndPassword(auth, correo, clave);
        const u = cred.user;
        await activarSesionUsuario({
            uid: u.uid,
            email: u.email,
            nombre: u.displayName || nombre.trim() || u.email.split("@")[0],
            modo: "firebase"
        });
        mostrarMensajeAuth("");
    } catch (err) {
        console.error("Error login Firebase:", err);
        const mensajes = {
            "auth/invalid-credential": "Correo o contraseña incorrectos. Si es usuario nuevo, crea la cuenta.",
            "auth/user-not-found": "No existe una cuenta con ese correo en Firebase.",
            "auth/wrong-password": "Contraseña incorrecta.",
            "auth/invalid-email": "El formato del correo no es válido.",
            "auth/operation-not-allowed": "Activa 'Correo electrónico / contraseña' en Firebase Auth → Sign-in method."
        };
        mostrarMensajeAuth(mensajes[err.code] || `Error al iniciar sesión (${err.code || err.message}).`);
    }
}

export async function registrarUsuarioFamiliar({ nombre, email, password }) {
    const nom = (nombre || "").trim();
    const correo = (email || "").trim().toLowerCase();
    const clave = password || "";

    if (!correo || !correo.includes("@")) {
        mostrarMensajeAuth("Ingresa un correo electrónico válido.");
        return;
    }
    if (clave.length < 6) {
        mostrarMensajeAuth("Firebase requiere una contraseña de mínimo 6 caracteres.");
        return;
    }
    if (!FIRESTORE_ENABLED || !auth || !db) {
        mostrarMensajeAuth("Firebase no está inicializado. Revisa firebase-config.js.");
        return;
    }

    mostrarMensajeAuth("Creando usuario en Firebase...", false);
    try {
        const cred = await createUserWithEmailAndPassword(auth, correo, clave);
        const displayName = nom || correo.split("@")[0];
        await updateProfile(cred.user, { displayName }).catch(() => { });

        const perfil = {
            uid: cred.user.uid,
            email: cred.user.email,
            nombre: displayName,
            modo: "firebase"
        };

        usuarioActual = perfil;
        estadoApp = crearEstadoLimpio();
        await sincronizarEnFirestore(true);
        await activarSesionUsuario(perfil, true);
        mostrarMensajeAuth("");
    } catch (err) {
        console.error("Error registro Firebase:", err);
        const mensajes = {
            "auth/email-already-in-use": "Ese correo ya está registrado en Firebase. Usa 'Iniciar Sesión'.",
            "auth/invalid-email": "El formato del correo electrónico no es válido.",
            "auth/weak-password": "La contraseña es muy débil (mínimo 6 caracteres).",
            "auth/operation-not-allowed": "Activa 'Correo electrónico / contraseña' en Firebase Auth → Sign-in method.",
            "auth/network-request-failed": "Error de red al conectar con Firebase."
        };
        mostrarMensajeAuth(mensajes[err.code] || `Error al registrar (${err.code || err.message}).`);
    }
}

export async function cerrarSesionFamiliar() {
    cerrandoSesionManual = true;
    limpiarSuscripcionFirestore();
    guardarSesionActiva(null);

    if (FIRESTORE_ENABLED && auth) {
        await signOut(auth).catch(() => { });
    }

    usuarioActual = null;
    estadoApp = crearEstadoLimpio();
    actualizarBadgeUsuario();
    mostrarPantallaAuth(true);
}

function enlazarEventosAuthAutomaticos() {
    const authScreen = document.getElementById("pantallaAuth");
    if (!authScreen) return;

    const buscarCampos = () => {
        const emailInput =
            document.getElementById("authEmail") ||
            document.getElementById("loginEmail") ||
            document.getElementById("emailAuth") ||
            authScreen.querySelector('input[type="email"]');

        const passInput =
            document.getElementById("authPassword") ||
            document.getElementById("loginPassword") ||
            document.getElementById("passwordAuth") ||
            authScreen.querySelector('input[type="password"]');

        const nombreInput =
            document.getElementById("authNombre") ||
            document.getElementById("registerNombre") ||
            document.getElementById("nombreAuth") ||
            authScreen.querySelector('input[type="text"]');

        return {
            email: emailInput ? emailInput.value : "",
            password: passInput ? passInput.value : "",
            nombre: nombreInput ? nombreInput.value : ""
        };
    };

    authScreen.querySelectorAll("form").forEach((form) => {
        form.addEventListener("submit", async (e) => {
            e.preventDefault();
            const datos = buscarCampos();
            const textoBtn = (e.submitter?.textContent || form.textContent || "").toLowerCase();
            if (textoBtn.includes("crear") || textoBtn.includes("registrar") || textoBtn.includes("registro")) {
                await registrarUsuarioFamiliar(datos);
            } else {
                await iniciarSesionFamiliar(datos);
            }
        });
    });

    authScreen.querySelectorAll("button").forEach((btn) => {
        if (btn.type === "submit") return;
        const txt = (btn.textContent || "").toLowerCase();
        if (txt.includes("crear cuenta") || txt.includes("registrar")) {
            btn.addEventListener("click", async (e) => {
                e.preventDefault();
                await registrarUsuarioFamiliar(buscarCampos());
            });
        } else if (txt.includes("iniciar sesión") || txt.includes("iniciar sesion") || txt.includes("ingresar")) {
            btn.addEventListener("click", async (e) => {
                e.preventDefault();
                await iniciarSesionFamiliar(buscarCampos());
            });
        }
    });
}

function verificarCambioDeDia() {
    const hoy = hoyISO();
    if (!estadoApp.fechaJornadaActiva) {
        estadoApp.fechaJornadaActiva = hoy;
        return false;
    }
    if (estadoApp.fechaJornadaActiva !== hoy) {
        const fechaAnterior = estadoApp.fechaJornadaActiva;
        const movsAnteriores = estadoApp.movimientos.filter(m => m.fecha === fechaAnterior);
        const ingAnt = movsAnteriores.filter(m => m.tipo === "ingreso").reduce((s, m) => s + m.monto, 0);
        const gasAnt = movsAnteriores.filter(m => m.tipo === "gasto").reduce((s, m) => s + m.monto, 0);
        const gananciaNetaAnterior = ingAnt - gasAnt;

        if (!estadoApp.cortesDiarios.some(c => c.fecha === fechaAnterior)) {
            estadoApp.cortesDiarios.unshift({
                fecha: fechaAnterior,
                cerradoEn: "Automático (nuevo día)",
                ingresosHoy: ingAnt,
                gastosHoy: gasAnt,
                netHoy: gananciaNetaAnterior,
                fondoInicialDia: estadoApp.fondoInicialHoy || 0,
                gananciaGuardada: gananciaNetaAnterior
            });
        }

        estadoApp.fechaJornadaActiva = hoy;
        estadoApp.fondoInicialHoy = 0;
        return true;
    }
    return false;
}

export function establecerFondoInicialDia(monto) {
    const num = Number(monto);
    if (isNaN(num) || num < 0) return;
    estadoApp.fechaJornadaActiva = hoyISO();
    estadoApp.fondoInicialHoy = Number(num.toFixed(2));
    persistirEstado();
}

export function iniciarNuevaJornadaHoy(fondoInicial = 0) {
    const hoy = hoyISO();
    const movsHoy = estadoApp.movimientos.filter(m => m.fecha === hoy);
    const ingHoy = movsHoy.filter(m => m.tipo === "ingreso").reduce((s, m) => s + m.monto, 0);
    const gasHoy = movsHoy.filter(m => m.tipo === "gasto").reduce((s, m) => s + m.monto, 0);
    const netoHoy = ingHoy - gasHoy;

    if (movsHoy.length > 0 || (estadoApp.fondoInicialHoy || 0) > 0) {
        estadoApp.cortesDiarios.unshift({
            fecha: hoy,
            cerradoEn: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
            ingresosHoy: ingHoy,
            gastosHoy: gasHoy,
            netHoy: netoHoy,
            fondoInicialDia: estadoApp.fondoInicialHoy || 0,
            gananciaGuardada: calcularGananciaAcumuladaAnoche()
        });
    }

    estadoApp.movimientos = estadoApp.movimientos.filter(m => m.fecha !== hoy);
    estadoApp.fechaJornadaActiva = hoy;
    estadoApp.fondoInicialHoy = Math.max(0, Number(fondoInicial) || 0);
    persistirEstado();
}

export function seleccionarDeuda(idDeuda) {
    deudaSeleccionadaId = deudaSeleccionadaId === idDeuda ? null : idDeuda;
    renderizarTodo();
}

export function cambiarVista(nuevaVista) {
    vistaActiva = nuevaVista;
    const vistas = {
        hoy: document.getElementById("vistaHoy"),
        todo: document.getElementById("vistaTodo"),
        largas: document.getElementById("vistaLargas"),
        ahorros: document.getElementById("vistaAhorros")
    };
    const tabs = {
        hoy: document.getElementById("tabBtnHoy"),
        todo: document.getElementById("tabBtnTodo"),
        largas: document.getElementById("tabBtnLargas"),
        ahorros: document.getElementById("tabBtnAhorros")
    };
    const coloresActivos = {
        hoy: "bg-[#7B2FF7] text-white font-bold shadow",
        todo: "bg-[#1565C0] text-white font-bold shadow",
        largas: "bg-indigo-600 text-white font-bold shadow",
        ahorros: "bg-emerald-600 text-white font-bold shadow"
    };

    Object.keys(vistas).forEach((key) => {
        if (!vistas[key] || !tabs[key]) return;
        if (key === vistaActiva) {
            vistas[key].classList.remove("hidden");
            tabs[key].className = `flex-1 py-2 px-1 flex flex-col items-center justify-center rounded-xl transition ${coloresActivos[key]}`;
        } else {
            vistas[key].classList.add("hidden");
            tabs[key].className = "flex-1 py-2 px-1 flex flex-col items-center justify-center text-slate-400 hover:text-white rounded-xl font-medium transition";
        }
    });

    window.scrollTo({ top: 0, behavior: "smooth" });
}

async function persistirEstado() {
    if (!usuarioActual) return;
    localStorage.setItem(storageKeyUsuario(usuarioActual.uid), JSON.stringify(estadoApp));
    renderizarTodo();

    if (FIRESTORE_ENABLED && db && usuarioActual.modo === "firebase") {
        try {
            await sincronizarEnFirestore(false);
            actualizarIndicadorSync("Firebase Activo", "emerald");
        } catch (err) {
            console.error("Error guardando en Firestore:", err);
            actualizarIndicadorSync("Error Sync Firebase", "amber");
        }
    }
}

function actualizarIndicadorSync(texto, color) {
    const badge = document.getElementById("syncBadge");
    if (!badge) return;
    const estilos = {
        emerald: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
        amber: "bg-amber-500/20 text-amber-300 border-amber-500/40",
        slate: "bg-white/10 text-blue-100 border-white/20"
    };
    badge.className = `text-[11px] px-2.5 py-1 rounded-full font-semibold border ${estilos[color] || estilos.slate}`;
    badge.textContent = texto;
}

export async function iniciarSync() {
    enlazarEventosAuthAutomaticos();

    const sesionGuardada = leerSesionActiva();
    if (sesionGuardada && sesionGuardada.uid && sesionGuardada.modo === "firebase") {
        await activarSesionUsuario(sesionGuardada);
    } else {
        mostrarPantallaAuth(true);
    }

    if (FIRESTORE_ENABLED) {
        try {
            app = initializeApp(firebaseConfig);
            db = getFirestore(app);
            auth = getAuth(app);
            await enableIndexedDbPersistence(db).catch(() => { });

            onAuthStateChanged(auth, async (user) => {
                if (cerrandoSesionManual) return;
                if (user) {
                    await activarSesionUsuario({
                        uid: user.uid,
                        email: user.email,
                        nombre: user.displayName || user.email.split("@")[0],
                        modo: "firebase"
                    });
                } else if (!leerSesionActiva()) {
                    mostrarPantallaAuth(true);
                    actualizarIndicadorSync("Listo", "slate");
                }
            });
        } catch (e) {
            console.error("Error iniciando Firebase:", e);
            mostrarMensajeAuth("Error al inicializar Firebase. Revisa firebase-config.js.");
        }
    } else {
        mostrarMensajeAuth("FIRESTORE_ENABLED está en false. Actívalo en firebase-config.js.");
    }
}

document.addEventListener("DOMContentLoaded", () => {
    iniciarSync();
});

export function registrarMovimiento({ tipo, concepto, monto, categoria = "General" }) {
    const numMonto = Number(monto);
    if (!concepto || isNaN(numMonto) || numMonto <= 0) return;

    estadoApp.fechaJornadaActiva = hoyISO();
    estadoApp.movimientos.unshift({
        id: Date.now(),
        tipo,
        concepto: concepto.trim(),
        monto: numMonto,
        categoria,
        fecha: hoyISO(),
        hora: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    });
    persistirEstado();
}

export function deshacerUltimoMovimiento() {
    if (estadoApp.movimientos.length === 0) return;
    const eliminado = estadoApp.movimientos.shift();

    if (eliminado.concepto && eliminado.concepto.startsWith("Pago mes: ")) {
        const nombreDeuda = eliminado.concepto.replace("Pago mes: ", "");
        const deuda = estadoApp.deudas.find(d => d.nombre === nombreDeuda);
        if (deuda) {
            deuda.estado = "pendiente";
            deuda.saldoTotal = Number((deuda.saldoTotal + eliminado.monto).toFixed(2));
            if (deuda.tipoInstrumento === "prestamo" && deuda.plazoMeses > 1 && deuda.cuotasPagadas > 0) {
                deuda.cuotasPagadas = Math.max(0, deuda.cuotasPagadas - 1);
            }
        }
    }
    persistirEstado();
}

export function usarChipFrecuente(chipId) {
    const chip = estadoApp.chipsFrecuentes.find(c => c.id === chipId);
    if (!chip) return;
    registrarMovimiento({
        tipo: chip.tipo,
        concepto: chip.concepto,
        monto: chip.monto,
        categoria: chip.categoria
    });
}

export function agregarChipFrecuente({ tipo, concepto, monto, categoria }) {
    const numMonto = Number(monto);
    if (!concepto || isNaN(numMonto) || numMonto <= 0) return;

    estadoApp.chipsFrecuentes.push({
        id: `chip_${Date.now()}`,
        tipo,
        concepto: concepto.trim(),
        monto: numMonto,
        categoria: categoria || (tipo === "ingreso" ? "Ingreso Extra" : "Hormiga")
    });
    persistirEstado();
}

export function eliminarChipFrecuente(chipId) {
    estadoApp.chipsFrecuentes = estadoApp.chipsFrecuentes.filter(c => c.id !== chipId);
    persistirEstado();
}

export function agregarDeudaOCompromiso({
    nombre,
    tipoInstrumento = "prestamo",
    plazoMeses,
    cuotaMensual,
    saldoTotal,
    cuotasPagadas,
    cuotasAtrasadas,
    cuotasPorVencer,
    fechaVencimiento,
    nota
}) {
    const esTarjeta = tipoInstrumento === "tarjeta";
    const meses = esTarjeta ? 1 : Math.max(1, parseInt(plazoMeses, 10) || 1);
    const cuota = Number(cuotaMensual) || 0;
    const esPrestamoLargo = !esTarjeta && meses > 1;

    const saldo = esTarjeta
        ? (Number(saldoTotal) > 0 ? Number(saldoTotal) : cuota)
        : esPrestamoLargo
            ? (Number(saldoTotal) > 0 ? Number(saldoTotal) : Number((cuota * meses).toFixed(2)))
            : (Number(saldoTotal) > 0 ? Number(saldoTotal) : cuota);

    if (!nombre || (saldo <= 0 && cuota <= 0)) return;

    const cuotaEfectiva = cuota > 0 ? cuota : saldo;
    const saldoEfectivo = saldo > 0 ? saldo : cuotaEfectiva;
    const pagadas = esPrestamoLargo ? Math.max(0, parseInt(cuotasPagadas, 10) || 0) : 0;
    const atrasadas = esPrestamoLargo ? Math.max(0, parseInt(cuotasAtrasadas, 10) || 0) : 0;
    const porVencer = esPrestamoLargo ? Math.max(0, parseInt(cuotasPorVencer, 10) || 0) : 1;

    const nuevoId = Date.now();
    estadoApp.deudas.push({
        id: nuevoId,
        orden: estadoApp.deudas.length + 1,
        nombre: nombre.trim(),
        tipoInstrumento: esTarjeta ? "tarjeta" : "prestamo",
        categoria: esTarjeta ? "Tarjeta" : (esPrestamoLargo ? "Préstamo" : "Mensual"),
        vence: fechaVencimiento || hoyISO(),
        saldoTotal: Number(saldoEfectivo.toFixed(2)),
        saldoInicial: Number(saldoEfectivo.toFixed(2)),
        exigido: Number(cuotaEfectiva.toFixed(2)),
        plazoMeses: meses,
        cuotasPagadas: pagadas,
        cuotasAtrasadas: atrasadas,
        cuotasPorVencer: porVencer,
        estado: "pendiente",
        nota: (nota || (esTarjeta
            ? `Tarjeta • Pago mínimo mes ${formatoQ(cuotaEfectiva)} • Saldo total ${formatoQ(saldoEfectivo)}`
            : esPrestamoLargo
                ? `Préstamo ${meses} cuotas • Cuota mes ${formatoQ(cuotaEfectiva)} • Saldo total ${formatoQ(saldoEfectivo)}`
                : `Pago mes ${formatoQ(cuotaEfectiva)}`)).trim()
    });

    deudaSeleccionadaId = nuevoId;
    persistirEstado();
}

export function ajustarCuotaDeuda(idDeuda, campo, delta) {
    const deuda = estadoApp.deudas.find(d => d.id === idDeuda);
    if (!deuda || deuda.tipoInstrumento === "tarjeta") return;
    const actual = Number(deuda[campo] || 0);
    const nuevoValor = Math.max(0, Math.min(deuda.plazoMeses, actual + delta));
    deuda[campo] = nuevoValor;

    if (campo === "cuotasPagadas" && delta > 0) {
        deuda.saldoTotal = Math.max(0, Number((deuda.saldoTotal - deuda.exigido).toFixed(2)));
    } else if (campo === "cuotasPagadas" && delta < 0) {
        deuda.saldoTotal = Number((deuda.saldoTotal + deuda.exigido).toFixed(2));
    }

    persistirEstado();
}

export function eliminarDeudaLarga(idDeuda) {
    const deuda = estadoApp.deudas.find(d => d.id === idDeuda);
    if (!deuda) return;
    if (confirm(`¿Eliminar "${deuda.nombre}"?`)) {
        estadoApp.deudas = estadoApp.deudas.filter(d => d.id !== idDeuda);
        if (deudaSeleccionadaId === idDeuda) deudaSeleccionadaId = null;
        persistirEstado();
    }
}

export function pagarCompromiso(idDeuda) {
    const deuda = estadoApp.deudas.find(d => d.id === idDeuda);
    if (!deuda || deuda.estado === "pagado") return;

    const montoMes = Number(deuda.exigido || 0);
    const saldoActual = calcularSaldoEnMano();
    if (saldoActual < montoMes) {
        const ok = confirm(
            `Tu disponible actual (${formatoQ(saldoActual)}) es menor a ${formatoQ(montoMes)}. ¿Registrar pago de todas formas?`
        );
        if (!ok) return;
    }

    deuda.estado = "pagado";
    deuda.saldoTotal = Math.max(0, Number((deuda.saldoTotal - montoMes).toFixed(2)));

    if (deuda.tipoInstrumento === "prestamo" && deuda.plazoMeses > 1) {
        deuda.cuotasPagadas = Math.min(deuda.plazoMeses, (deuda.cuotasPagadas || 0) + 1);
        if ((deuda.cuotasPorVencer || 0) > 0) {
            deuda.cuotasPorVencer = Math.max(0, deuda.cuotasPorVencer - 1);
        } else if ((deuda.cuotasAtrasadas || 0) > 0) {
            deuda.cuotasAtrasadas = Math.max(0, deuda.cuotasAtrasadas - 1);
        }
    }

    estadoApp.movimientos.unshift({
        id: Date.now(),
        tipo: "gasto",
        concepto: `Pago mes: ${deuda.nombre}`,
        monto: montoMes,
        categoria: deuda.categoria,
        fecha: hoyISO(),
        hora: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    });
    persistirEstado();
}

export function deshacerPago(idDeuda) {
    const deuda = estadoApp.deudas.find(d => d.id === idDeuda);
    if (!deuda) return;
    const montoMes = Number(deuda.exigido || 0);
    deuda.estado = "pendiente";
    deuda.saldoTotal = Number((deuda.saldoTotal + montoMes).toFixed(2));
    if (deuda.tipoInstrumento === "prestamo" && deuda.plazoMeses > 1 && deuda.cuotasPagadas > 0) {
        deuda.cuotasPagadas = Math.max(0, deuda.cuotasPagadas - 1);
    }
    const idx = estadoApp.movimientos.findIndex(m => m.concepto === `Pago mes: ${deuda.nombre}`);
    if (idx !== -1) estadoApp.movimientos.splice(idx, 1);
    persistirEstado();
}

export function crearPlanAhorro({ nombre, metaMonto, ahorroInicial = 0, aporteSugerido = 0, fechaMeta = "" }) {
    const meta = Number(metaMonto) || 0;
    const inicial = Math.max(0, Number(ahorroInicial) || 0);
    const aporte = Math.max(0, Number(aporteSugerido) || 0);
    if (!nombre || meta <= 0) return;

    estadoApp.ahorros.unshift({
        id: Date.now(),
        nombre: nombre.trim(),
        metaMonto: Number(meta.toFixed(2)),
        ahorradoActual: Number(inicial.toFixed(2)),
        aporteSugerido: Number(aporte.toFixed(2)),
        fechaMeta: fechaMeta || "",
        creadoEn: hoyISO()
    });

    if (inicial > 0) {
        estadoApp.movimientos.unshift({
            id: Date.now() + 1,
            tipo: "gasto",
            concepto: `Ahorro inicial: ${nombre.trim()}`,
            monto: inicial,
            categoria: "Ahorro",
            fecha: hoyISO(),
            hora: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
        });
    }

    persistirEstado();
}

export function abonarAhorro(idPlan, montoAbono) {
    const plan = estadoApp.ahorros.find(a => a.id === idPlan);
    const monto = Number(montoAbono);
    if (!plan || isNaN(monto) || monto <= 0) return;

    plan.ahorradoActual = Number((plan.ahorradoActual + monto).toFixed(2));
    estadoApp.movimientos.unshift({
        id: Date.now(),
        tipo: "gasto",
        concepto: `Abono ahorro: ${plan.nombre}`,
        monto,
        categoria: "Ahorro",
        fecha: hoyISO(),
        hora: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })
    });
    persistirEstado();
}

export function eliminarPlanAhorro(idPlan) {
    const plan = estadoApp.ahorros.find(a => a.id === idPlan);
    if (!plan) return;
    if (confirm(`¿Eliminar el plan de ahorro "${plan.nombre}"?`)) {
        estadoApp.ahorros = estadoApp.ahorros.filter(a => a.id !== idPlan);
        persistirEstado();
    }
}

export function calcularTotalAhorrado() {
    return estadoApp.ahorros.reduce((s, a) => s + Number(a.ahorradoActual || 0), 0);
}

export function calcularGananciaAcumuladaAnoche() {
    const hoy = hoyISO();
    return estadoApp.movimientos
        .filter(m => m.fecha !== hoy)
        .reduce((acc, m) => (m.tipo === "ingreso" ? acc + m.monto : acc - m.monto), 0);
}

export function calcularSaldoEnMano() {
    const fondoHoy = Number(estadoApp.fondoInicialHoy || 0);
    const netoMovimientos = estadoApp.movimientos.reduce(
        (acc, m) => (m.tipo === "ingreso" ? acc + m.monto : acc - m.monto),
        0
    );
    return fondoHoy + netoMovimientos;
}

export function calcularBalanceDiario() {
    const hoy = hoyISO();
    return estadoApp.movimientos
        .filter(m => m.fecha === hoy)
        .reduce((acc, m) => (m.tipo === "ingreso" ? acc + m.monto : acc - m.monto), 0);
}

export function calcularBalanceMensual() {
    const mes = mesActualYYYYMM();
    const ingresosMes = estadoApp.movimientos
        .filter(m => String(m.fecha || "").startsWith(mes) && m.tipo === "ingreso")
        .reduce((s, m) => s + m.monto, 0);

    const gastosMovMes = estadoApp.movimientos
        .filter(m => String(m.fecha || "").startsWith(mes) && m.tipo === "gasto")
        .reduce((s, m) => s + m.monto, 0);

    const cuotasMesPendientes = estadoApp.deudas
        .filter(d => d.estado === "pendiente")
        .reduce((s, d) => s + Number(d.exigido || 0), 0);

    return ingresosMes - (gastosMovMes + cuotasMesPendientes);
}

export function calcularBalanceLargoPlazo() {
    return estadoApp.deudas
        .filter(d => d.tipoInstrumento === "tarjeta" || Number(d.plazoMeses || 1) > 1)
        .reduce((s, d) => s + Number(d.saldoTotal || 0), 0);
}

export function calcularGastosHoy() {
    const hoy = hoyISO();
    return estadoApp.movimientos
        .filter(m => m.fecha === hoy && m.tipo === "gasto")
        .reduce((acc, m) => acc + m.monto, 0);
}

export function cerrarDia() {
    const fecha = hoyISO();
    const movsHoy = estadoApp.movimientos.filter(m => m.fecha === fecha);
    const ingresosHoy = movsHoy.filter(m => m.tipo === "ingreso").reduce((s, m) => s + m.monto, 0);
    const gastosHoy = movsHoy.filter(m => m.tipo === "gasto").reduce((s, m) => s + m.monto, 0);
    const netHoy = ingresosHoy - gastosHoy;
    const indriveHoy = movsHoy.filter(m => m.categoria === "InDrive").reduce((s, m) => s + m.monto, 0);
    const acumuladoAnterior = calcularGananciaAcumuladaAnoche();

    const corte = {
        fecha,
        cerradoEn: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        fondoInicialDia: estadoApp.fondoInicialHoy || 0,
        ingresosHoy,
        gastosHoy,
        netHoy,
        gananciaGuardada: acumuladoAnterior + netHoy,
        indriveHoy,
        cumplioMetaInDrive: indriveHoy >= META_DIARIA_INDRIVE,
        saldoEnManoAlCierre: calcularSaldoEnMano()
    };

    const existenteIdx = estadoApp.cortesDiarios.findIndex(c => c.fecha === fecha);
    if (existenteIdx !== -1) {
        estadoApp.cortesDiarios[existenteIdx] = corte;
    } else {
        estadoApp.cortesDiarios.unshift(corte);
    }

    persistirEstado();
    alert(
        `Corte Diario (${fecha})\n` +
        `• Fondo inicial al salir: ${formatoQ(estadoApp.fondoInicialHoy || 0)}\n` +
        `• Ingresos hoy: ${formatoQ(ingresosHoy)}\n` +
        `• Gastos hoy: ${formatoQ(gastosHoy)}\n` +
        `• Ganancia neta de hoy: ${formatoQ(netHoy)}\n` +
        `• Ganancia acumulada total: ${formatoQ(corte.gananciaGuardada)}`
    );
}
// --- Helpers para inDrive, porcentajes por categoría e historial diario ---

function esMovimientoInDrive(m) {
    if (!m || m.tipo !== "ingreso") return false;
    const cat = String(m.categoria || "").toLowerCase();
    const con = String(m.concepto || "").toLowerCase();
    return cat.includes("indrive") || cat.includes("indraiver") || con.includes("indrive") || con.includes("indraiver") || con.includes("viaje");
}

export function sumarIngresoInDriveRapido(monto = 25, concepto = "Viaje inDrive") {
    registrarMovimiento({
        tipo: "ingreso",
        concepto,
        monto,
        categoria: "InDrive"
    });
}

function calcularPorcentajesGastos(movimientosLista) {
    const gastos = movimientosLista.filter(m => m.tipo === "gasto");
    const totalGastos = gastos.reduce((s, m) => s + Number(m.monto || 0), 0);

    const mapa = {};
    gastos.forEach(g => {
        const cat = (g.categoria || "Sin categoría").trim();
        mapa[cat] = (mapa[cat] || 0) + Number(g.monto || 0);
    });

    const items = Object.entries(mapa)
        .map(([categoria, monto]) => ({
            categoria,
            monto,
            pct: totalGastos > 0 ? Number(((monto / totalGastos) * 100).toFixed(1)) : 0
        }))
        .sort((a, b) => b.monto - a.monto);

    return { totalGastos, items };
}

function construirHistorialPorDias() {
    const grupos = {};

    estadoApp.movimientos.forEach(m => {
        const f = m.fecha || hoyISO();
        if (!grupos[f]) {
            grupos[f] = {
                fecha: f,
                ingresos: 0,
                gastos: 0,
                neto: 0,
                indrive: 0,
                movimientos: []
            };
        }
        const monto = Number(m.monto || 0);
        if (m.tipo === "ingreso") {
            grupos[f].ingresos += monto;
            grupos[f].neto += monto;
            if (esMovimientoInDrive(m)) grupos[f].indrive += monto;
        } else if (m.tipo === "gasto") {
            grupos[f].gastos += monto;
            grupos[f].neto -= monto;
        }
        grupos[f].movimientos.push(m);
    });

    return Object.values(grupos).sort((a, b) => b.fecha.localeCompare(a.fecha));
}

function renderizarPanelHoyExtendido() {
    const hoy = hoyISO();
    const mes = mesActualYYYYMM();

    // 1. Barra inDrive (incluye categoría InDrive o ingresos de viajes/indrive)
    const movsHoy = estadoApp.movimientos.filter(m => m.fecha === hoy);
    const indriveHoy = movsHoy.filter(esMovimientoInDrive).reduce((s, m) => s + Number(m.monto || 0), 0);
    const pctInDrive = Math.min(100, Math.round((indriveHoy / META_DIARIA_INDRIVE) * 100));

    const barraInDrive = document.getElementById("barraMetaInDrive");
    const txtInDrive = document.getElementById("textoMetaInDrive");
    if (barraInDrive) barraInDrive.style.width = `${pctInDrive}%`;
    if (txtInDrive) txtInDrive.textContent = `${formatoQ(indriveHoy)} / ${formatoQ(META_DIARIA_INDRIVE)} (${pctInDrive}%)`;

    // 2. Acumulado de ganancias por día e histórico
    const dias = construirHistorialPorDias();
    const diasAnteriores = dias.filter(d => d.fecha !== hoy);
    const totalIngresosHist = estadoApp.movimientos.filter(m => m.tipo === "ingreso").reduce((s, m) => s + Number(m.monto || 0), 0);
    const totalGastosHist = estadoApp.movimientos.filter(m => m.tipo === "gasto").reduce((s, m) => s + Number(m.monto || 0), 0);
    const gananciaNetaHist = totalIngresosHist - totalGastosHist;
    const promedioPorDia = dias.length > 0 ? gananciaNetaHist / dias.length : 0;

    const elGanHoy = document.getElementById("kpiGananciaHoy");
    const elPromDia = document.getElementById("kpiPromedioGananciaDia");
    const elGanHist = document.getElementById("kpiGananciaAcumuladaTotal");

    const gananciaHoy = calcularBalanceDiario();
    if (elGanHoy) {
        elGanHoy.textContent = (gananciaHoy >= 0 ? "+" : "") + formatoQ(gananciaHoy);
        elGanHoy.className = `text-sm font-extrabold ${gananciaHoy >= 0 ? "text-emerald-400" : "text-[#ff7b78]"}`;
    }
    if (elPromDia) {
        elPromDia.textContent = (promedioPorDia >= 0 ? "+" : "") + formatoQ(promedioPorDia);
        elPromDia.className = `text-sm font-extrabold ${promedioPorDia >= 0 ? "text-blue-300" : "text-[#ff7b78]"}`;
    }
    if (elGanHist) {
        elGanHist.textContent = (gananciaNetaHist >= 0 ? "+" : "") + formatoQ(gananciaNetaHist);
        elGanHist.className = `text-sm font-extrabold ${gananciaNetaHist >= 0 ? "text-purple-300" : "text-[#ff7b78]"}`;
    }

    // 3. Dashboard de gastos en porcentaje (Hoy y Acumulado del Mes)
    const movsMes = estadoApp.movimientos.filter(m => String(m.fecha || "").startsWith(mes));
    const statsHoy = calcularPorcentajesGastos(movsHoy);
    const statsMes = calcularPorcentajesGastos(movsMes);

    const contDashHoy = document.getElementById("dashboardGastosHoy");
    if (contDashHoy) {
        if (statsHoy.items.length === 0) {
            contDashHoy.innerHTML = `<p class="text-xs text-slate-500">Sin gastos registrados hoy (${hoy}).</p>`;
        } else {
            contDashHoy.innerHTML = statsHoy.items.map(it => `
        <div class="space-y-1">
          <div class="flex justify-between text-xs">
            <span class="font-bold text-white">${it.categoria}</span>
            <span class="text-slate-300">${formatoQ(it.monto)} <strong class="text-amber-300">(${it.pct}%)</strong></span>
          </div>
          <div class="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
            <div style="width: ${it.pct}%" class="bg-[#E53935] h-full"></div>
          </div>
        </div>
      `).join("");
        }
    }

    const contDashMes = document.getElementById("dashboardGastosMes");
    if (contDashMes) {
        if (statsMes.items.length === 0) {
            contDashMes.innerHTML = `<p class="text-xs text-slate-500">Sin gastos acumulados en ${mes}.</p>`;
        } else {
            contDashMes.innerHTML = `
        <div class="flex justify-between text-[11px] text-slate-400 mb-2">
          <span>Total mes (${mes}):</span>
          <strong class="text-white">${formatoQ(statsMes.totalGastos)}</strong>
        </div>
        <div class="space-y-2">
          ${statsMes.items.map(it => `
            <div class="space-y-1">
              <div class="flex justify-between text-xs">
                <span class="font-bold text-white">${it.categoria}</span>
                <span class="text-slate-300">${formatoQ(it.monto)} <strong class="text-emerald-300">(${it.pct}%)</strong></span>
              </div>
              <div class="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
                <div style="width: ${it.pct}%" class="bg-[#7B2FF7] h-full"></div>
              </div>
            </div>
          `).join("")}
        </div>
      `;
        }
    }

    // 4. Historial de días anteriores
    const contHistorial = document.getElementById("historialDiasAnteriores");
    if (contHistorial) {
        if (diasAnteriores.length === 0) {
            contHistorial.innerHTML = `<p class="text-xs text-slate-500">Aún no hay días anteriores registrados.</p>`;
        } else {
            contHistorial.innerHTML = diasAnteriores.map(d => `
        <details class="bg-slate-900/95 border border-slate-800 rounded-2xl p-3">
          <summary class="cursor-pointer list-none flex items-center justify-between gap-2">
            <div>
              <p class="text-xs font-extrabold text-white">${d.fecha}</p>
              <p class="text-[11px] text-slate-400">
                Ingresos: <span class="text-emerald-400 font-semibold">${formatoQ(d.ingresos)}</span> •
                Gastos: <span class="text-[#ff7b78] font-semibold">${formatoQ(d.gastos)}</span>
              </p>
            </div>
            <div class="text-right">
              <span class="text-xs font-extrabold ${d.neto >= 0 ? "text-emerald-400" : "text-[#ff7b78]"}">
                ${d.neto >= 0 ? "+" : ""}${formatoQ(d.neto)}
              </span>
              <p class="text-[10px] text-purple-300">Ver ${d.movimientos.length} mov. ▼</p>
            </div>
          </summary>
          <div class="mt-3 pt-2.5 border-t border-slate-800 space-y-1.5">
            ${d.movimientos.map(m => `
              <div class="flex items-center justify-between text-[11px] bg-slate-950/70 px-2.5 py-1.5 rounded-lg">
                <span class="text-slate-200 truncate pr-2">${m.hora || ""} • ${m.concepto} <em class="text-slate-500">(${m.categoria})</em></span>
                <span class="font-bold shrink-0 ${m.tipo === "ingreso" ? "text-emerald-400" : "text-[#ff7b78]"}">
                  ${m.tipo === "ingreso" ? "+" : "-"}${formatoQ(m.monto)}
                </span>
              </div>
            `).join("")}
          </div>
        </details>
      `).join("");
        }
    }
}
export function resetearPlanDiciembre() {
    if (!usuarioActual) return;
    if (confirm(`¿Limpiar todos los datos de ${usuarioActual.nombre} y volver a empezar desde 0?`)) {
        estadoApp = crearEstadoLimpio();
        deudaSeleccionadaId = null;
        persistirEstado();
    }
}

function tarjetaMovimientoHTML(m) {
    return `
    <div class="flex items-center justify-between bg-slate-900/90 border border-slate-800 rounded-xl p-3">
      <div class="min-w-0 pr-2">
        <p class="text-xs font-bold text-white truncate">${m.concepto}</p>
        <p class="text-[11px] text-slate-400">${m.fecha} • ${m.hora} • ${m.categoria}</p>
      </div>
      <span class="text-sm font-extrabold shrink-0 ${m.tipo === "ingreso" ? "text-emerald-400" : "text-[#E53935]"}">
        ${m.tipo === "ingreso" ? "+" : "-"}${formatoQ(m.monto)}
      </span>
    </div>
  `;
}

function pintarTresBalancesEnTodosLados() {
    const bDiario = calcularBalanceDiario();
    const bMensual = calcularBalanceMensual();
    const bLargo = calcularBalanceLargoPlazo();
    const fmtSigno = (val) => (val >= 0 ? "+" : "") + formatoQ(val);

    document.querySelectorAll("[data-bal-diario]").forEach(el => {
        el.textContent = fmtSigno(bDiario);
        el.className = `text-sm font-extrabold ${bDiario >= 0 ? "text-emerald-400" : "text-[#ff7b78]"}`;
    });

    document.querySelectorAll("[data-bal-mensual]").forEach(el => {
        el.textContent = fmtSigno(bMensual);
        el.className = `text-sm font-extrabold ${bMensual >= 0 ? "text-blue-300" : "text-[#ff7b78]"}`;
    });

    document.querySelectorAll("[data-bal-largo]").forEach(el => {
        el.textContent = formatoQ(bLargo);
        el.className = "text-sm font-extrabold text-indigo-300";
    });
}

export function renderizarTodo() {
    const fechaBadge = document.getElementById("fechaActualBadge");
    if (fechaBadge) {
        fechaBadge.textContent = new Date().toLocaleDateString("es-GT", {
            weekday: "short", day: "numeric", month: "short"
        });
    }

    pintarTresBalancesEnTodosLados();

    const fondoHoy = Number(estadoApp.fondoInicialHoy || 0);
    const gananciaAnoche = calcularGananciaAcumuladaAnoche();
    const saldoMano = calcularSaldoEnMano();
    const gastosHoy = calcularGastosHoy();

    const elFondoHoy = document.getElementById("kpiFondoInicialHoy");
    if (elFondoHoy) elFondoHoy.textContent = formatoQ(fondoHoy);

    const elGananciaAnoche = document.getElementById("kpiGananciaAnoche");
    if (elGananciaAnoche) {
        elGananciaAnoche.textContent = (gananciaAnoche >= 0 ? "+" : "") + formatoQ(gananciaAnoche);
        elGananciaAnoche.className = `text-sm font-extrabold ${gananciaAnoche >= 0 ? "text-emerald-400" : "text-[#ff7b78]"}`;
    }

    const elSaldo = document.getElementById("kpiSaldoMano");
    if (elSaldo) {
        elSaldo.textContent = formatoQ(saldoMano);
        elSaldo.className = `text-2xl font-extrabold mt-0.5 ${saldoMano >= 0 ? "text-white" : "text-[#E53935]"}`;
    }

    const elGastosHoy = document.getElementById("kpiGastosHoy");
    if (elGastosHoy) elGastosHoy.textContent = formatoQ(gastosHoy);

    const alertasRecordatorio = [];
    estadoApp.deudas.filter(d => d.estado === "pendiente" && d.vence).forEach(d => {
        const diff = diasHastaFecha(d.vence);
        if (diff !== null && diff <= 5) {
            alertasRecordatorio.push({
                titulo: `${d.nombre} (${formatoQ(d.exigido)})`,
                info: etiquetaRecordatorio(d.vence)
            });
        }
    });
    estadoApp.ahorros.filter(a => a.fechaMeta).forEach(a => {
        const diff = diasHastaFecha(a.fechaMeta);
        if (diff !== null && diff <= 5) {
            alertasRecordatorio.push({
                titulo: `Meta ahorro: ${a.nombre}`,
                info: etiquetaRecordatorio(a.fechaMeta)
            });
        }
    });

    const bannerRecordatorios = document.getElementById("bannerRecordatorios");
    const listaRecordatorios = document.getElementById("listaRecordatorios");
    if (bannerRecordatorios && listaRecordatorios) {
        if (alertasRecordatorio.length === 0) {
            bannerRecordatorios.classList.add("hidden");
        } else {
            bannerRecordatorios.classList.remove("hidden");
            listaRecordatorios.innerHTML = alertasRecordatorio.map(r => `
        <div class="flex items-center justify-between gap-2 bg-slate-950/70 border border-amber-500/30 rounded-xl px-3 py-2 text-xs">
          <span class="font-bold text-white truncate">${r.titulo}</span>
          <span class="${r.info.clase} shrink-0">${r.info.texto}</span>
        </div>
      `).join("");
        }
    }

    const siguiente = estadoApp.deudas.find(d => d.estado === "pendiente");
    const elMetaDesc = document.getElementById("kpiProximaMetaDesc");
    if (siguiente && elMetaDesc) {
        const falta = Math.max(0, siguiente.exigido - saldoMano);
        elMetaDesc.textContent = falta === 0
            ? `¡Listo para pago mes de ${siguiente.nombre} (${formatoQ(siguiente.exigido)})!`
            : `Próximo pago mes: ${siguiente.nombre} (${formatoQ(siguiente.exigido)} • Faltan ${formatoQ(falta)})`;
    } else if (elMetaDesc) {
        elMetaDesc.textContent = estadoApp.deudas.length === 0
            ? "Sin compromisos registrados aún. Agrega los tuyos desde 0."
            : "¡Todos los compromisos del mes cubiertos!";
    }

    const contIngresos = document.getElementById("chipsIngresos");
    const contGastos = document.getElementById("chipsGastos");

    if (contIngresos) {
        const ingresosChips = estadoApp.chipsFrecuentes.filter(c => c.tipo === "ingreso");
        contIngresos.innerHTML = ingresosChips.length === 0
            ? `<span class="text-[11px] text-slate-500">Sin atajos de ingreso. Toca "+ Nuevo Atajo" para crear el tuyo.</span>`
            : ingresosChips.map(c => `
        <div class="relative inline-flex items-center">
          <button type="button" data-chip-usar="${c.id}"
            class="bg-[#7B2FF7]/25 active:scale-95 hover:bg-[#7B2FF7]/40 border border-[#7B2FF7]/60 text-purple-100 rounded-xl px-3.5 py-2.5 text-left transition flex items-center gap-2 pr-8">
            <span class="text-xs font-extrabold">+${formatoQ(c.monto)}</span>
            <span class="text-xs text-purple-100 truncate max-w-[140px]">${c.concepto}</span>
          </button>
          <button type="button" data-chip-del="${c.id}" title="Eliminar atajo"
            class="absolute right-1.5 text-xs text-slate-300 hover:text-red-400 p-1">✕</button>
        </div>
      `).join("");
    }

    if (contGastos) {
        const gastosChips = estadoApp.chipsFrecuentes.filter(c => c.tipo === "gasto");
        contGastos.innerHTML = gastosChips.length === 0
            ? `<span class="text-[11px] text-slate-500">Sin atajos de gasto. Toca "+ Nuevo Atajo" para crear el tuyo.</span>`
            : gastosChips.map(c => `
        <div class="relative inline-flex items-center">
          <button type="button" data-chip-usar="${c.id}"
            class="bg-[#E53935]/20 active:scale-95 hover:bg-[#E53935]/35 border border-[#E53935]/50 text-red-100 rounded-xl px-3.5 py-2.5 text-left transition flex items-center gap-2 pr-8">
            <span class="text-xs font-extrabold text-[#ff7b78]">-${formatoQ(c.monto)}</span>
            <span class="text-xs text-slate-100 truncate max-w-[130px]">${c.concepto}</span>
          </button>
          <button type="button" data-chip-del="${c.id}" title="Eliminar atajo"
            class="absolute right-1.5 text-xs text-slate-300 hover:text-red-300 p-1">✕</button>
        </div>
      `).join("");
    }

    const indriveHoy = estadoApp.movimientos
        .filter(m => m.fecha === hoyISO() && m.categoria === "InDrive")
        .reduce((s, m) => s + m.monto, 0);
    const pctInDrive = Math.min(100, Math.round((indriveHoy / META_DIARIA_INDRIVE) * 100));
    const barraInDrive = document.getElementById("barraMetaInDrive");
    const txtInDrive = document.getElementById("textoMetaInDrive");
    if (barraInDrive) barraInDrive.style.width = `${pctInDrive}%`;
    if (txtInDrive) txtInDrive.textContent = `${formatoQ(indriveHoy)} / ${formatoQ(META_DIARIA_INDRIVE)} (${pctInDrive}%)`;

    const movsHoy = estadoApp.movimientos.filter(m => m.fecha === hoyISO());
    const contMovHoy = document.getElementById("listaMovimientosHoy");
    if (contMovHoy) {
        contMovHoy.innerHTML = movsHoy.length === 0
            ? `<div class="text-center text-xs text-slate-500 py-8">Hoy aún no tienes movimientos.<br>Registra uno arriba para empezar.</div>`
            : movsHoy.map(tarjetaMovimientoHTML).join("");
    }

    const cuotasMesPendientes = estadoApp.deudas
        .filter(d => d.estado === "pendiente")
        .reduce((acc, d) => acc + Number(d.exigido || 0), 0);
    const elCrit = document.getElementById("kpiPendienteCritico");
    if (elCrit) elCrit.textContent = formatoQ(cuotasMesPendientes);

    const listaDeudasMobile = document.getElementById("listaDeudasMobile");
    if (listaDeudasMobile) {
        if (estadoApp.deudas.length === 0) {
            listaDeudasMobile.innerHTML = `<div class="text-center text-xs text-slate-500 py-8">No has agregado préstamos, pagos o tarjetas aún.<br>Usa "+ Nuevo Registro" arriba para armar tu lista desde 0.</div>`;
        } else {
            let pagadosCount = 0;
            listaDeudasMobile.innerHTML = estadoApp.deudas.map((d, index) => {
                if (d.estado === "pagado") pagadosCount++;
                const abierta = deudaSeleccionadaId === d.id;
                const esTarjeta = d.tipoInstrumento === "tarjeta";
                const totalCuotas = Math.max(1, Number(d.plazoMeses || 1));
                const pagadas = Number(d.cuotasPagadas || 0);
                const atrasadas = Number(d.cuotasAtrasadas || 0);
                const porVencer = Number(d.cuotasPorVencer || 0);
                const restantes = Math.max(0, totalCuotas - pagadas - atrasadas - porVencer);
                const rec = etiquetaRecordatorio(d.vence);

                return `
          <div class="bg-slate-900/95 border ${abierta ? "border-[#7B2FF7] ring-1 ring-[#7B2FF7]/50" : "border-slate-800"} rounded-2xl p-3.5 transition ${d.estado === "pagado" ? "opacity-60" : ""}">
            <div class="flex items-center justify-between gap-3">
              <button type="button" data-select-deuda="${d.id}" class="flex-1 text-left min-w-0">
                <div class="flex flex-wrap items-center gap-1.5">
                  <span class="text-xs font-extrabold text-slate-400">#${index + 1}</span>
                  <span class="text-[10px] font-bold px-2 py-0.5 rounded-full ${esTarjeta ? "bg-purple-500/20 text-purple-300" : "bg-blue-500/20 text-blue-300"}">
                    ${esTarjeta ? "Tarjeta Crédito" : (totalCuotas > 1 ? `Préstamo ${totalCuotas}m` : "Pago 1 mes")}
                  </span>
                  <span class="text-[11px] ${rec.clase}">${rec.texto}</span>
                  <span class="text-[10px] text-purple-300 ml-auto">${abierta ? "▲ Ocultar" : "▼ Detalle"}</span>
                </div>
                <p class="text-sm font-extrabold text-white mt-1 truncate">${d.nombre}</p>
                <p class="text-[11px] text-slate-400 truncate">
                  ${esTarjeta ? "Mínimo mes" : "Cuota mes"}: <strong class="text-emerald-300">${formatoQ(d.exigido)}</strong>
                  ${(totalCuotas > 1 || esTarjeta) ? ` • Saldo total: <strong class="text-indigo-300">${formatoQ(d.saldoTotal)}</strong>` : ""}
                </p>
              </button>

              <div class="text-right shrink-0">
                <p class="text-[10px] text-slate-400">${esTarjeta ? "Mínimo" : "Mes"}</p>
                <p class="text-sm font-extrabold text-white mb-1.5">${formatoQ(d.exigido)}</p>
                ${d.estado === "pendiente"
                        ? `<button type="button" data-pagar="${d.id}" class="bg-emerald-600 active:scale-95 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition">Pagar</button>`
                        : `<button type="button" data-deshacer="${d.id}" class="bg-slate-700 hover:bg-slate-600 text-slate-300 text-xs px-3 py-1.5 rounded-lg transition">Pagado ✓</button>`
                    }
              </div>
            </div>

            ${abierta ? `
              <div class="mt-3 pt-3 border-t border-slate-800 space-y-2.5 text-xs">
                <div class="grid grid-cols-2 gap-2 bg-slate-950/70 rounded-xl p-2.5 border border-slate-800/80">
                  <div>
                    <p class="text-[10px] text-slate-400 uppercase">${esTarjeta ? "Pago Mínimo (Mes)" : "Cuota de Este Mes"}</p>
                    <p class="text-sm font-extrabold text-emerald-400">${formatoQ(d.exigido)}</p>
                  </div>
                  <div>
                    <p class="text-[10px] text-slate-400 uppercase">${esTarjeta ? "Saldo Total Tarjeta" : "Saldo Deuda Total"}</p>
                    <p class="text-sm font-extrabold text-indigo-300">${formatoQ(d.saldoTotal)}</p>
                  </div>
                  <div>
                    <p class="text-[10px] text-slate-400 uppercase">Tipo</p>
                    <p class="font-bold text-white">${esTarjeta ? "Tarjeta de Crédito" : `Préstamo (${totalCuotas} ${totalCuotas === 1 ? "mes" : "cuotas"})`}</p>
                  </div>
                  <div>
                    <p class="text-[10px] text-slate-400 uppercase">Fecha Recordatorio</p>
                    <p class="font-bold text-amber-300">${d.vence || "No definida"}</p>
                  </div>
                </div>

                <p class="text-[11px] text-slate-300"><strong class="text-slate-400">Nota:</strong> ${d.nota}</p>

                ${!esTarjeta && totalCuotas > 1 ? `
                  <div class="grid grid-cols-4 gap-1.5 text-center pt-1">
                    <div class="bg-emerald-500/10 border border-emerald-500/30 rounded-lg py-1.5">
                      <p class="text-[9px] text-emerald-300">Pagadas</p>
                      <p class="font-extrabold text-emerald-400">${pagadas}</p>
                    </div>
                    <div class="bg-[#E53935]/15 border border-[#E53935]/40 rounded-lg py-1.5">
                      <p class="text-[9px] text-red-300">Atrasadas</p>
                      <p class="font-extrabold text-[#ff7b78]">${atrasadas}</p>
                    </div>
                    <div class="bg-amber-500/15 border border-amber-500/35 rounded-lg py-1.5">
                      <p class="text-[9px] text-amber-300">Por Vencer</p>
                      <p class="font-extrabold text-amber-300">${porVencer}</p>
                    </div>
                    <div class="bg-slate-800 border border-slate-700 rounded-lg py-1.5">
                      <p class="text-[9px] text-slate-400">Restantes</p>
                      <p class="font-extrabold text-slate-200">${restantes}</p>
                    </div>
                  </div>
                ` : ""}

                <div class="flex items-center justify-between pt-1">
                  <button type="button" data-ics-deuda="${d.id}"
                    class="text-[11px] bg-blue-500/20 hover:bg-blue-500/30 border border-blue-400/40 text-blue-200 font-semibold px-2.5 py-1 rounded-lg">
                    📅 Recordatorio Calendario (.ics)
                  </button>
                  <button type="button" data-del-deuda="${d.id}" class="text-[11px] text-red-400 hover:underline">
                    Eliminar registro
                  </button>
                </div>
              </div>
            ` : ""}
          </div>
        `;
            }).join("");

            const badgeProg = document.getElementById("progresoPagosBadge");
            if (badgeProg) badgeProg.textContent = `${pagadosCount} / ${estadoApp.deudas.length} pagados`;
        }
    }

    const contMovTodos = document.getElementById("listaMovimientosTodos");
    if (contMovTodos) {
        contMovTodos.innerHTML = estadoApp.movimientos.length === 0
            ? `<div class="text-center text-xs text-slate-500 py-8">Sin movimientos registrados todavía.</div>`
            : estadoApp.movimientos.map(tarjetaMovimientoHTML).join("");
    }

    const prestamosLargos = estadoApp.deudas.filter(d => d.tipoInstrumento !== "tarjeta" && Number(d.plazoMeses || 1) > 1);
    const tarjetasCredito = estadoApp.deudas.filter(d => d.tipoInstrumento === "tarjeta");

    const saldoPrestamos = prestamosLargos.reduce((s, d) => s + Number(d.saldoTotal || 0), 0);
    const saldoTarjetas = tarjetasCredito.reduce((s, d) => s + Number(d.saldoTotal || 0), 0);
    const totalDeudasLargas = saldoPrestamos + saldoTarjetas;
    const totalCuotasMesLargas = [...prestamosLargos, ...tarjetasCredito].reduce((s, d) => s + Number(d.exigido || 0), 0);

    const elTotalLargas = document.getElementById("kpiTotalDeudasLargas");
    if (elTotalLargas) elTotalLargas.textContent = formatoQ(totalDeudasLargas);

    const elCuotasMesLargas = document.getElementById("kpiCuotasMesLargas");
    if (elCuotasMesLargas) elCuotasMesLargas.textContent = formatoQ(totalCuotasMesLargas);

    const elSubSaldoPrestamos = document.getElementById("subSaldoPrestamos");
    const elSubSaldoTarjetas = document.getElementById("subSaldoTarjetas");
    if (elSubSaldoPrestamos) elSubSaldoPrestamos.textContent = formatoQ(saldoPrestamos);
    if (elSubSaldoTarjetas) elSubSaldoTarjetas.textContent = formatoQ(saldoTarjetas);

    const listaPrestamos = document.getElementById("listaPrestamosLargos");
    if (listaPrestamos) {
        if (prestamosLargos.length === 0) {
            listaPrestamos.innerHTML = `<div class="text-center text-xs text-slate-500 py-6">No hay préstamos a más de 1 mes registrados.</div>`;
        } else {
            listaPrestamos.innerHTML = prestamosLargos.map(d => {
                const total = Math.max(2, Number(d.plazoMeses || 2));
                const pagadas = Math.min(total, Number(d.cuotasPagadas || 0));
                const atrasadas = Math.min(Math.max(0, total - pagadas), Number(d.cuotasAtrasadas || 0));
                const porVencer = Math.min(Math.max(0, total - pagadas - atrasadas), Number(d.cuotasPorVencer || 0));
                const restantes = Math.max(0, total - pagadas - atrasadas - porVencer);

                const pctPagadas = ((pagadas / total) * 100).toFixed(1);
                const pctAtrasadas = ((atrasadas / total) * 100).toFixed(1);
                const pctPorVencer = ((porVencer / total) * 100).toFixed(1);
                const pctAvanceReal = Math.round((pagadas / total) * 100);
                const rec = etiquetaRecordatorio(d.vence);

                return `
          <div class="bg-slate-900/95 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-indigo-500/20 text-indigo-300">Préstamo ${total} cuotas</span>
                  <span class="text-[11px] ${rec.clase}">${rec.texto}</span>
                </div>
                <p class="text-base font-extrabold text-white mt-1 truncate">${d.nombre}</p>
                <p class="text-[11px] text-slate-400">${d.nota}</p>
              </div>
              <div class="text-right shrink-0">
                <p class="text-[10px] uppercase text-slate-400">Saldo Total</p>
                <p class="text-lg font-extrabold text-indigo-300">${formatoQ(d.saldoTotal)}</p>
                <p class="text-[11px] text-emerald-300">Cuota mes: <b>${formatoQ(d.exigido)}</b></p>
              </div>
            </div>

            <div class="grid grid-cols-4 gap-1.5 text-center">
              <div class="bg-emerald-500/10 border border-emerald-500/30 rounded-xl py-2 px-1">
                <p class="text-[10px] text-emerald-300 font-semibold">Pagadas</p>
                <p class="text-sm font-extrabold text-emerald-400">${pagadas}</p>
              </div>
              <div class="bg-[#E53935]/15 border border-[#E53935]/40 rounded-xl py-2 px-1">
                <p class="text-[10px] text-red-300 font-semibold">Atrasadas</p>
                <p class="text-sm font-extrabold text-[#ff7b78]">${atrasadas}</p>
              </div>
              <div class="bg-amber-500/15 border border-amber-500/35 rounded-xl py-2 px-1">
                <p class="text-[10px] text-amber-300 font-semibold">Por Vencer</p>
                <p class="text-sm font-extrabold text-amber-300">${porVencer}</p>
              </div>
              <div class="bg-slate-800/80 border border-slate-700 rounded-xl py-2 px-1">
                <p class="text-[10px] text-slate-400 font-semibold">Restantes</p>
                <p class="text-sm font-extrabold text-slate-200">${restantes}</p>
              </div>
            </div>

            <div>
              <div class="flex justify-between text-[11px] mb-1">
                <span class="text-slate-300">Progreso: <b>${pagadas} de ${total}</b> cuotas (${pctAvanceReal}%)</span>
                <span class="text-indigo-300 font-semibold">Saldo: ${formatoQ(d.saldoTotal)}</span>
              </div>
              <div class="w-full h-3 bg-slate-800 rounded-full overflow-hidden flex border border-slate-700">
                <div style="width: ${pctPagadas}%" class="bg-emerald-500 h-full transition-all"></div>
                <div style="width: ${pctAtrasadas}%" class="bg-[#E53935] h-full transition-all"></div>
                <div style="width: ${pctPorVencer}%" class="bg-amber-400 h-full transition-all"></div>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
              <div class="flex flex-wrap items-center gap-1.5 text-[11px]">
                <button type="button" data-cuota-adj="${d.id}|cuotasPagadas|1"
                  class="bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/40 text-emerald-200 font-bold px-2.5 py-1 rounded-lg">
                  +1 Pagada
                </button>
                <button type="button" data-cuota-adj="${d.id}|cuotasAtrasadas|-1"
                  class="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 px-2 py-1 rounded-lg">
                  -1 Atrasada
                </button>
                <button type="button" data-cuota-adj="${d.id}|cuotasAtrasadas|1"
                  class="bg-red-500/15 hover:bg-red-500/30 border border-red-500/30 text-red-200 px-2 py-1 rounded-lg">
                  +1 Atrasada
                </button>
              </div>
              <button type="button" data-del-deuda="${d.id}" class="text-[11px] text-slate-500 hover:text-red-400 px-2 py-1">
                Eliminar
              </button>
            </div>
          </div>
        `;
            }).join("");
        }
    }

    const listaTarjetas = document.getElementById("listaTarjetasLargas");
    if (listaTarjetas) {
        if (tarjetasCredito.length === 0) {
            listaTarjetas.innerHTML = `<div class="text-center text-xs text-slate-500 py-6">No hay tarjetas de crédito registradas aún.</div>`;
        } else {
            listaTarjetas.innerHTML = tarjetasCredito.map(d => {
                const rec = etiquetaRecordatorio(d.vence);
                return `
          <div class="bg-slate-900/95 border border-purple-500/35 rounded-2xl p-4 space-y-3">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="flex flex-wrap items-center gap-2">
                  <span class="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-purple-500/20 text-purple-300">Tarjeta de Crédito</span>
                  <span class="text-[11px] ${rec.clase}">${rec.texto}</span>
                </div>
                <p class="text-base font-extrabold text-white mt-1 truncate">${d.nombre}</p>
                <p class="text-[11px] text-slate-400">${d.nota}</p>
              </div>
              <div class="text-right shrink-0">
                <p class="text-[10px] uppercase text-slate-400">Saldo Total</p>
                <p class="text-lg font-extrabold text-indigo-300">${formatoQ(d.saldoTotal)}</p>
                <p class="text-[11px] text-emerald-300">Mínimo mes: <b>${formatoQ(d.exigido)}</b></p>
              </div>
            </div>

            <div class="grid grid-cols-2 gap-2 text-xs bg-slate-950/70 rounded-xl p-2.5 border border-slate-800">
              <div>
                <p class="text-[10px] text-slate-400 uppercase">En Balance Mes</p>
                <p class="font-extrabold text-emerald-400">${formatoQ(d.exigido)} (mínimo)</p>
              </div>
              <div>
                <p class="text-[10px] text-slate-400 uppercase">En Largo Plazo</p>
                <p class="font-extrabold text-indigo-300">${formatoQ(d.saldoTotal)} (total)</p>
              </div>
            </div>

            <div class="flex items-center justify-between pt-1">
              <button type="button" data-ics-deuda="${d.id}"
                class="text-[11px] bg-blue-500/20 hover:bg-blue-500/30 border border-blue-400/40 text-blue-200 font-semibold px-2.5 py-1 rounded-lg">
                📅 Recordatorio (.ics)
              </button>
              <button type="button" data-del-deuda="${d.id}" class="text-[11px] text-slate-500 hover:text-red-400 px-2 py-1">
                Eliminar
              </button>
            </div>
          </div>
        `;
            }).join("");
        }
    }

    const totalAhorrado = calcularTotalAhorrado();
    const totalMetasAhorro = estadoApp.ahorros.reduce((s, a) => s + Number(a.metaMonto || 0), 0);
    const elTotAhorro = document.getElementById("kpiTotalAhorrado");
    const elTotMetas = document.getElementById("kpiTotalMetasAhorro");
    if (elTotAhorro) elTotAhorro.textContent = formatoQ(totalAhorrado);
    if (elTotMetas) elTotMetas.textContent = formatoQ(totalMetasAhorro);

    const listaAhorros = document.getElementById("listaPlanesAhorro");
    if (listaAhorros) {
        if (estadoApp.ahorros.length === 0) {
            listaAhorros.innerHTML = `<div class="text-center text-xs text-slate-500 py-8">Aún no tienes planes de ahorro.<br>Toca "+ Nuevo Plan de Ahorro" para crear tu primera meta.</div>`;
        } else {
            listaAhorros.innerHTML = estadoApp.ahorros.map(a => {
                const meta = Math.max(1, Number(a.metaMonto || 1));
                const actual = Number(a.ahorradoActual || 0);
                const pct = Math.min(100, Math.round((actual / meta) * 100));
                const aporteDefault = Number(a.aporteSugerido || 50);
                const rec = a.fechaMeta ? etiquetaRecordatorio(a.fechaMeta) : null;

                return `
          <div class="bg-slate-900/95 border border-slate-800 rounded-2xl p-4 space-y-3">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <p class="text-base font-extrabold text-white truncate">${a.nombre}</p>
                ${rec ? `<p class="text-[11px] ${rec.clase} mt-0.5">Meta: ${rec.texto}</p>` : `<p class="text-[11px] text-slate-400 mt-0.5">Meta abierta</p>`}
              </div>
              <div class="text-right shrink-0">
                <p class="text-lg font-extrabold text-emerald-400">${formatoQ(actual)}</p>
                <p class="text-[11px] text-slate-400">de ${formatoQ(meta)}</p>
              </div>
            </div>

            <div>
              <div class="flex justify-between text-[11px] mb-1">
                <span class="text-slate-300 font-semibold">Avance: ${pct}%</span>
                <span class="text-emerald-300">Faltan ${formatoQ(Math.max(0, meta - actual))}</span>
              </div>
              <div class="w-full h-3 bg-slate-800 rounded-full overflow-hidden border border-slate-700">
                <div style="width: ${pct}%" class="bg-emerald-500 h-full transition-all"></div>
              </div>
            </div>

            <div class="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-800">
              <div class="flex items-center gap-1.5">
                <button type="button" data-abonar-ahorro="${a.id}|${aporteDefault}"
                  class="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition">
                  + Abonar ${formatoQ(aporteDefault)}
                </button>
                ${a.fechaMeta ? `
                  <button type="button" data-ics-ahorro="${a.id}"
                    class="text-[11px] bg-blue-500/20 hover:bg-blue-500/30 border border-blue-400/40 text-blue-200 px-2.5 py-1.5 rounded-lg">
                    📅 Recordar
                  </button>
                ` : ""}
              </div>
              <button type="button" data-del-ahorro="${a.id}" class="text-[11px] text-slate-500 hover:text-red-400 px-2 py-1">
                Eliminar
              </button>
            </div>
          </div>
        `;
            }).join("");
        }
    }
}