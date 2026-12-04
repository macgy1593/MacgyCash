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

const STORAGE_PREFIX = "macgycash_v17_";
const ACTIVE_SESSION_KEY = "macgycash_v17_active_session";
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

function crearEstadoBaseConHistorial() {
    return {
        fechaJornadaActiva: "2026-12-04",
        saldoAlSalir: 415,
        deudas: [
            {
                id: 1796402150080,
                orden: 1,
                nombre: "Convenio Guadalupana",
                tipoInstrumento: "prestamo",
                categoria: "Préstamo",
                vence: "2026-12-19",
                saldoTotal: 38575.45,
                saldoInicial: 38575.45,
                exigido: 835.35,
                plazoMeses: 48,
                cuotasPagadas: 0,
                cuotasAtrasadas: 0,
                cuotasPorVencer: 0,
                estado: "pendiente",
                nota: "Préstamo 48 cuotas • Cuota mes Q835.35 • Saldo total Q38,575.45"
            },
            {
                id: 1796402577875,
                orden: 2,
                nombre: "Tigo",
                tipoInstrumento: "prestamo",
                categoria: "Mensual",
                vence: "2026-12-02",
                saldoTotal: 340,
                saldoInicial: 340,
                exigido: 340,
                plazoMeses: 1,
                cuotasPagadas: 0,
                cuotasAtrasadas: 0,
                cuotasPorVencer: 1,
                estado: "pendiente",
                nota: "Pago mes Q340.00"
            }
        ],
        ahorros: [
            {
                id: 1796401853750,
                nombre: "Cumple Dominic",
                metaMonto: 500,
                ahorradoActual: 10,
                aporteSugerido: 0,
                fechaMeta: "",
                creadoEn: "2026-12-04"
            }
        ],
        movimientos: [
            {
                id: 1796401853751,
                tipo: "gasto",
                concepto: "Ahorro inicial: Cumple Dominic",
                monto: 10,
                categoria: "Ahorro",
                fecha: "2026-12-04",
                hora: "10:30 a.m."
            },
            {
                id: 1796401810044,
                tipo: "gasto",
                concepto: "Gasesosa",
                monto: 5,
                categoria: "Comida",
                fecha: "2026-12-04",
                hora: "10:30 a.m."
            },
            {
                id: 1796363215705,
                tipo: "gasto",
                concepto: "Ahorro inicial: Hormiga Diario",
                monto: 10,
                categoria: "Ahorro",
                fecha: "2026-12-03",
                hora: "11:46 p.m."
            },
            {
                id: 1796362992911,
                tipo: "ingreso",
                concepto: "Viajes",
                monto: 49,
                categoria: "Ingreso Manual",
                fecha: "2026-12-03",
                hora: "11:43 p.m."
            },
            {
                id: 1796362933693,
                tipo: "ingreso",
                concepto: "Viajes",
                monto: 423,
                categoria: "Ingreso Manual",
                fecha: "2026-12-03",
                hora: "11:42 p.m."
            },
            {
                id: 1796362821447,
                tipo: "ingreso",
                concepto: "Bac",
                monto: 55,
                categoria: "Ingreso Manual",
                fecha: "2026-12-03",
                hora: "11:40 p.m."
            },
            {
                id: 1796362751061,
                tipo: "gasto",
                concepto: "Pan",
                monto: 5,
                categoria: "Gasto Operativo",
                fecha: "2026-12-03",
                hora: "11:39 p.m."
            },
            {
                id: 1796362740713,
                tipo: "gasto",
                concepto: "Cigarros",
                monto: 20.8,
                categoria: "Gasto Operativo",
                fecha: "2026-12-03",
                hora: "11:39 p.m."
            },
            {
                id: 1796362725937,
                tipo: "gasto",
                concepto: "Deposito Bac",
                monto: 25,
                categoria: "Gasto Operativo",
                fecha: "2026-12-03",
                hora: "11:38 p.m."
            },
            {
                id: 1796362713274,
                tipo: "gasto",
                concepto: "Indraiver",
                monto: 55,
                categoria: "Gasto Operativo",
                fecha: "2026-12-03",
                hora: "11:38 p.m."
            },
            {
                id: 1796362694815,
                tipo: "gasto",
                concepto: "Gasesosa",
                monto: 16,
                categoria: "Gasto Operativo",
                fecha: "2026-12-03",
                hora: "11:38 p.m."
            },
            {
                id: 1796362655199,
                tipo: "gasto",
                concepto: "Comida del Dia",
                monto: 100,
                categoria: "Hormiga",
                fecha: "2026-12-03",
                hora: "11:37 p.m."
            },
            {
                id: 1796362637566,
                tipo: "gasto",
                concepto: "⛽️ Gasolina",
                monto: 100,
                categoria: "Hormiga",
                fecha: "2026-12-03",
                hora: "11:37 p.m."
            },
            {
                id: 1796362635859,
                tipo: "gasto",
                concepto: "⛽️ Gasolina",
                monto: 100,
                categoria: "Hormiga",
                fecha: "2026-12-03",
                hora: "11:37 p.m."
            }
        ],
        cortesDiarios: [],
        chipsFrecuentes: [
            {
                id: "chip_1796402046511",
                tipo: "gasto",
                concepto: "Gasolina",
                monto: 100,
                categoria: "Gasolina"
            }
        ]
    };
}

let estadoApp = crearEstadoBaseConHistorial();

function storageKeyUsuario(uid) {
    return `${STORAGE_PREFIX}${uid}`;
}

function normalizarEstado(parsed = {}) {
    const base = crearEstadoBaseConHistorial();
    const tieneMovs = Array.isArray(parsed.movimientos) && parsed.movimientos.length > 0;
    const tieneDeudas = Array.isArray(parsed.deudas) && parsed.deudas.length > 0;
    const tieneAhorros = Array.isArray(parsed.ahorros) && parsed.ahorros.length > 0;
    const tieneChips = Array.isArray(parsed.chipsFrecuentes) && parsed.chipsFrecuentes.length > 0;

    return {
        fechaJornadaActiva: parsed.fechaJornadaActiva || hoyISO(),
        saldoAlSalir: Number(parsed.saldoAlSalir ?? parsed.fondoInicialHoy ?? base.saldoAlSalir),
        deudas: tieneDeudas ? parsed.deudas : (parsed.deudas ? [] : base.deudas),
        ahorros: tieneAhorros ? parsed.ahorros : (parsed.ahorros ? [] : base.ahorros),
        movimientos: tieneMovs ? parsed.movimientos : (parsed.movimientos ? [] : base.movimientos),
        cortesDiarios: Array.isArray(parsed.cortesDiarios) ? parsed.cortesDiarios : [],
        chipsFrecuentes: tieneChips ? parsed.chipsFrecuentes : (parsed.chipsFrecuentes ? [] : base.chipsFrecuentes)
    };
}

function leerEstadoLocalUsuario(uid) {
    try {
        const raw = localStorage.getItem(storageKeyUsuario(uid));
        if (!raw) return crearEstadoBaseConHistorial();
        return normalizarEstado(JSON.parse(raw));
    } catch {
        return crearEstadoBaseConHistorial();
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
    const el = document.getElementById("authMensaje");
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

function esMovimientoInDrive(m) {
    if (!m || m.tipo !== "ingreso") return false;
    const cat = String(m.categoria || "").toLowerCase();
    const con = String(m.concepto || "").toLowerCase();
    return (
        cat.includes("indrive") ||
        cat.includes("indraiver") ||
        con.includes("indrive") ||
        con.includes("indraiver") ||
        con.includes("viaje")
    );
}

function obtenerDiasOrdenados() {
    const mapa = {};
    estadoApp.movimientos.forEach((m) => {
        const f = m.fecha || hoyISO();
        if (!mapa[f]) {
            mapa[f] = { fecha: f, ingresos: 0, gastos: 0, neto: 0, indrive: 0, movimientos: [] };
        }
        const monto = Number(m.monto || 0);
        if (m.tipo === "ingreso") {
            mapa[f].ingresos += monto;
            mapa[f].neto += monto;
            if (esMovimientoInDrive(m)) mapa[f].indrive += monto;
        } else if (m.tipo === "gasto") {
            mapa[f].gastos += monto;
            mapa[f].neto -= monto;
        }
        mapa[f].movimientos.push(m);
    });

    estadoApp.cortesDiarios.forEach((c) => {
        if (c.fecha && !mapa[c.fecha]) {
            mapa[c.fecha] = {
                fecha: c.fecha,
                ingresos: Number(c.ingresosHoy || 0),
                gastos: Number(c.gastosHoy || 0),
                neto: Number(c.netHoy ?? c.gananciaGuardada ?? 0),
                indrive: Number(c.indriveHoy || 0),
                movimientos: []
            };
        }
    });

    return Object.values(mapa).sort((a, b) => a.fecha.localeCompare(b.fecha));
}

export function calcularTotalFinalDiaAnterior() {
    const hoy = hoyISO();
    const diasPrevios = obtenerDiasOrdenados().filter((d) => d.fecha < hoy);
    if (diasPrevios.length === 0) return 0;
    return Number(diasPrevios[diasPrevios.length - 1].neto || 0);
}

export function calcularSaldoRestanteDiaAnterior() {
    const totalAnterior = calcularTotalFinalDiaAnterior();
    const saldoSalida = Number(estadoApp.saldoAlSalir || 0);
    return Number((totalAnterior - saldoSalida).toFixed(2));
}

export function calcularTotalAcumuladoDias() {
    return obtenerDiasOrdenados().reduce((acc, d) => acc + Number(d.neto || 0), 0);
}

export function calcularSaldoEnMano() {
    const salida = Number(estadoApp.saldoAlSalir || 0);
    const netoMovimientos = estadoApp.movimientos.reduce(
        (acc, m) => (m.tipo === "ingreso" ? acc + Number(m.monto || 0) : acc - Number(m.monto || 0)),
        0
    );
    return salida + netoMovimientos;
}

export function calcularBalanceHoy() {
    const hoy = hoyISO();
    return estadoApp.movimientos
        .filter((m) => m.fecha === hoy)
        .reduce((acc, m) => (m.tipo === "ingreso" ? acc + Number(m.monto || 0) : acc - Number(m.monto || 0)), 0);
}

export function calcularBalanceMes() {
    const mes = mesActualYYYYMM();
    const ingresosMes = estadoApp.movimientos
        .filter((m) => String(m.fecha || "").startsWith(mes) && m.tipo === "ingreso")
        .reduce((s, m) => s + Number(m.monto || 0), 0);

    const gastosMovMes = estadoApp.movimientos
        .filter((m) => String(m.fecha || "").startsWith(mes) && m.tipo === "gasto")
        .reduce((s, m) => s + Number(m.monto || 0), 0);

    const cuotasMesPendientes = estadoApp.deudas
        .filter((d) => d.estado === "pendiente")
        .reduce((s, d) => s + Number(d.exigido || 0), 0);

    return ingresosMes - (gastosMovMes + cuotasMesPendientes);
}

export function calcularBalanceLargoPlazo() {
    return estadoApp.deudas
        .filter((d) => d.tipoInstrumento === "tarjeta" || Number(d.plazoMeses || 1) > 1)
        .reduce((s, d) => s + Number(d.saldoTotal || 0), 0);
}

export function calcularGastosHoy() {
    const hoy = hoyISO();
    return estadoApp.movimientos
        .filter((m) => m.fecha === hoy && m.tipo === "gasto")
        .reduce((acc, m) => acc + Number(m.monto || 0), 0);
}

export function calcularTotalAhorrado() {
    return estadoApp.ahorros.reduce((s, a) => s + Number(a.ahorradoActual || 0), 0);
}

function calcularPorcentajeGastosSobreIngresos(movimientosLista) {
    const totalIngresos = movimientosLista
        .filter((m) => m.tipo === "ingreso")
        .reduce((s, m) => s + Number(m.monto || 0), 0);

    const gastos = movimientosLista.filter((m) => m.tipo === "gasto");
    const totalGastos = gastos.reduce((s, m) => s + Number(m.monto || 0), 0);

    const porCategoria = {};
    gastos.forEach((g) => {
        const cat = (g.categoria || "Sin categoría").trim();
        porCategoria[cat] = (porCategoria[cat] || 0) + Number(g.monto || 0);
    });

    const items = Object.entries(porCategoria)
        .map(([categoria, monto]) => ({
            categoria,
            monto,
            pctSobreIngresos: totalIngresos > 0 ? Number(((monto / totalIngresos) * 100).toFixed(1)) : 0
        }))
        .sort((a, b) => b.monto - a.monto);

    return { totalIngresos, totalGastos, items };
}

async function sincronizarEnFirestore(esCreacionInicial = false) {
    if (!FIRESTORE_ENABLED || !db || !usuarioActual || usuarioActual.modo !== "firebase") return;

    docRef = doc(db, "macgycash_users", usuarioActual.uid);
    dirDocRef = doc(db, "macgycash_directory", usuarioActual.uid);

    const limpioEstado = normalizarEstado(estadoApp);

    const payloadUsuario = {
        uid: String(usuarioActual.uid),
        email: String(usuarioActual.email || ""),
        nombre: String(usuarioActual.nombre || usuarioActual.email || "Usuario"),
        modo: "firebase",
        fechaJornadaActiva: limpioEstado.fechaJornadaActiva,
        saldoAlSalir: Number(limpioEstado.saldoAlSalir || 0),
        deudas: limpioEstado.deudas,
        ahorros: limpioEstado.ahorros,
        movimientos: limpioEstado.movimientos,
        cortesDiarios: limpioEstado.cortesDiarios,
        chipsFrecuentes: limpioEstado.chipsFrecuentes,
        actualizadoEn: new Date().toISOString(),
        ...(esCreacionInicial ? { creadoEn: new Date().toISOString() } : {})
    };

    const payloadDirectorio = {
        uid: String(usuarioActual.uid),
        nombre: String(usuarioActual.nombre || usuarioActual.email || "Usuario"),
        email: String(usuarioActual.email || ""),
        ultimoAcceso: new Date().toISOString(),
        saldoEnMano: Number(calcularSaldoEnMano().toFixed(2)),
        balanceHoy: Number(calcularBalanceHoy().toFixed(2)),
        balanceMes: Number(calcularBalanceMes().toFixed(2)),
        balanceLargoPlazo: Number(calcularBalanceLargoPlazo().toFixed(2)),
        totalAcumuladoDias: Number(calcularTotalAcumuladoDias().toFixed(2)),
        totalAhorrado: Number(calcularTotalAhorrado().toFixed(2)),
        totalDeudasRegistradas: limpioEstado.deudas.length,
        totalMovimientosRegistrados: limpioEstado.movimientos.length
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
                        estadoApp = normalizarEstado(snap.data());
                        verificarCambioDeDia();
                        localStorage.setItem(storageKeyUsuario(perfil.uid), JSON.stringify(estadoApp));
                        renderizarTodo();
                    }
                    actualizarIndicadorSync("Firebase Activo", "emerald");
                },
                (error) => {
                    console.error("Error de lectura en Firestore:", error);
                    actualizarIndicadorSync("Error Sync Firebase", "amber");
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
        estadoApp = crearEstadoBaseConHistorial();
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
    estadoApp = crearEstadoBaseConHistorial();
    actualizarBadgeUsuario();
    mostrarPantallaAuth(true);
}

function verificarCambioDeDia() {
    const hoy = hoyISO();
    if (!estadoApp.fechaJornadaActiva) {
        estadoApp.fechaJornadaActiva = hoy;
        return false;
    }
    if (estadoApp.fechaJornadaActiva !== hoy) {
        const fechaAnterior = estadoApp.fechaJornadaActiva;
        const movsAnteriores = estadoApp.movimientos.filter((m) => m.fecha === fechaAnterior);
        const ingAnt = movsAnteriores.filter((m) => m.tipo === "ingreso").reduce((s, m) => s + Number(m.monto || 0), 0);
        const gasAnt = movsAnteriores.filter((m) => m.tipo === "gasto").reduce((s, m) => s + Number(m.monto || 0), 0);
        const netoAnterior = ingAnt - gasAnt;

        if (!estadoApp.cortesDiarios.some((c) => c.fecha === fechaAnterior)) {
            estadoApp.cortesDiarios.unshift({
                fecha: fechaAnterior,
                cerradoEn: "Automático (nuevo día)",
                ingresosHoy: ingAnt,
                gastosHoy: gasAnt,
                netHoy: netoAnterior,
                saldoAlSalir: estadoApp.saldoAlSalir || 0,
                gananciaGuardada: netoAnterior
            });
        }

        estadoApp.fechaJornadaActiva = hoy;
        return true;
    }
    return false;
}

export function establecerSaldoAlSalir(monto) {
    const num = Number(monto);
    if (isNaN(num) || num < 0) return;
    estadoApp.fechaJornadaActiva = hoyISO();
    estadoApp.saldoAlSalir = Number(num.toFixed(2));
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
    document.querySelectorAll("#syncBadge").forEach((badge) => {
        const estilos = {
            emerald: "bg-emerald-500/20 text-emerald-300 border-emerald-500/40",
            amber: "bg-amber-500/20 text-amber-300 border-amber-500/40",
            slate: "bg-white/10 text-blue-100 border-white/20"
        };
        badge.className = `text-[11px] px-2.5 py-1 rounded-full font-semibold border ${estilos[color] || estilos.slate}`;
        badge.textContent = texto;
    });
}

export async function iniciarSync() {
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
    }
}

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
        const deuda = estadoApp.deudas.find((d) => d.nombre === nombreDeuda);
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
    const chip = estadoApp.chipsFrecuentes.find((c) => c.id === chipId);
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
    estadoApp.chipsFrecuentes = estadoApp.chipsFrecuentes.filter((c) => c.id !== chipId);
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

    const saldoBruto = esTarjeta
        ? (Number(saldoTotal) > 0 ? Number(saldoTotal) : cuota)
        : esPrestamoLargo
            ? (Number(saldoTotal) > 0 ? Number(saldoTotal) : Number((cuota * meses).toFixed(2)))
            : (Number(saldoTotal) > 0 ? Number(saldoTotal) : cuota);

    if (!nombre || (saldoBruto <= 0 && cuota <= 0)) return;

    const cuotaEfectiva = cuota > 0 ? cuota : saldoBruto;
    const pagadas = esPrestamoLargo ? Math.max(0, Math.min(meses, parseInt(cuotasPagadas, 10) || 0)) : 0;
    const atrasadas = esPrestamoLargo ? Math.max(0, Math.min(meses - pagadas, parseInt(cuotasAtrasadas, 10) || 0)) : 0;
    const porVencer = esPrestamoLargo
        ? (parseInt(cuotasPorVencer, 10) >= 0 && cuotasPorVencer !== "" && cuotasPorVencer !== undefined
            ? Math.max(0, Math.min(meses - pagadas - atrasadas, parseInt(cuotasPorVencer, 10) || 0))
            : Math.max(0, meses - pagadas - atrasadas))
        : 1;

    const descuentoPagadas = esPrestamoLargo ? pagadas * cuotaEfectiva : 0;
    const saldoEfectivo = Math.max(0, Number((saldoBruto - descuentoPagadas).toFixed(2)));

    const nuevoId = Date.now();
    estadoApp.deudas.push({
        id: nuevoId,
        orden: estadoApp.deudas.length + 1,
        nombre: nombre.trim(),
        tipoInstrumento: esTarjeta ? "tarjeta" : "prestamo",
        categoria: esTarjeta ? "Tarjeta" : (esPrestamoLargo ? "Préstamo" : "Mensual"),
        vence: fechaVencimiento || hoyISO(),
        saldoTotal: saldoEfectivo,
        saldoInicial: Number(saldoBruto.toFixed(2)),
        exigido: Number(cuotaEfectiva.toFixed(2)),
        plazoMeses: meses,
        cuotasPagadas: pagadas,
        cuotasAtrasadas: atrasadas,
        cuotasPorVencer: porVencer,
        estado: "pendiente",
        nota: (nota || (esTarjeta
            ? `Tarjeta • Pago mínimo mes ${formatoQ(cuotaEfectiva)} • Saldo total ${formatoQ(saldoEfectivo)}`
            : esPrestamoLargo
                ? `Préstamo ${meses} cuotas • ${pagadas} pagadas, ${atrasadas} vencidas • Cuota mes ${formatoQ(cuotaEfectiva)}`
                : `Pago mes ${formatoQ(cuotaEfectiva)}`)).trim()
    });

    deudaSeleccionadaId = nuevoId;
    persistirEstado();
}

export function ajustarCuotaDeuda(idDeuda, campo, delta) {
    const deuda = estadoApp.deudas.find((d) => d.id === idDeuda);
    if (!deuda || deuda.tipoInstrumento === "tarjeta") return;
    const total = Math.max(1, Number(deuda.plazoMeses || 1));
    const cuotaMes = Number(deuda.exigido || 0);
    const actual = Number(deuda[campo] || 0);
    const nuevoValor = Math.max(0, Math.min(total, actual + delta));
    const cambioReal = nuevoValor - actual;
    if (cambioReal === 0) return;

    deuda[campo] = nuevoValor;

    if (campo === "cuotasPagadas") {
        deuda.saldoTotal = Math.max(0, Number((deuda.saldoTotal - cambioReal * cuotaMes).toFixed(2)));
        if (cambioReal > 0 && Number(deuda.cuotasPorVencer || 0) > 0) {
            deuda.cuotasPorVencer = Math.max(0, Number(deuda.cuotasPorVencer) - cambioReal);
        }
    }
    persistirEstado();
}

export function eliminarDeudaLarga(idDeuda) {
    const deuda = estadoApp.deudas.find((d) => d.id === idDeuda);
    if (!deuda) return;
    if (confirm(`¿Eliminar "${deuda.nombre}"?`)) {
        estadoApp.deudas = estadoApp.deudas.filter((d) => d.id !== idDeuda);
        if (deudaSeleccionadaId === idDeuda) deudaSeleccionadaId = null;
        persistirEstado();
    }
}

export function pagarCompromiso(idDeuda) {
    const deuda = estadoApp.deudas.find((d) => d.id === idDeuda);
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
    const deuda = estadoApp.deudas.find((d) => d.id === idDeuda);
    if (!deuda) return;
    const montoMes = Number(deuda.exigido || 0);
    deuda.estado = "pendiente";
    deuda.saldoTotal = Number((deuda.saldoTotal + montoMes).toFixed(2));
    if (deuda.tipoInstrumento === "prestamo" && deuda.plazoMeses > 1 && deuda.cuotasPagadas > 0) {
        deuda.cuotasPagadas = Math.max(0, deuda.cuotasPagadas - 1);
    }
    const idx = estadoApp.movimientos.findIndex((m) => m.concepto === `Pago mes: ${deuda.nombre}`);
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
    const plan = estadoApp.ahorros.find((a) => a.id === idPlan);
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
    const plan = estadoApp.ahorros.find((a) => a.id === idPlan);
    if (!plan) return;
    if (confirm(`¿Eliminar el plan de ahorro "${plan.nombre}"?`)) {
        estadoApp.ahorros = estadoApp.ahorros.filter((a) => a.id !== idPlan);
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

function pintarBalancesEnSuPestana() {
    const bHoy = calcularBalanceHoy();
    const bMes = calcularBalanceMes();
    const bLargo = calcularBalanceLargoPlazo();
    const fmtSigno = (val) => (val >= 0 ? "+" : "") + formatoQ(val);

    document.querySelectorAll("[data-bal-hoy]").forEach((el) => {
        el.textContent = fmtSigno(bHoy);
        el.className = `text-sm font-extrabold ${bHoy >= 0 ? "text-emerald-400" : "text-[#ff7b78]"}`;
    });

    document.querySelectorAll("[data-bal-mes]").forEach((el) => {
        el.textContent = fmtSigno(bMes);
        el.className = `text-sm font-extrabold ${bMes >= 0 ? "text-blue-300" : "text-[#ff7b78]"}`;
    });

    document.querySelectorAll("[data-bal-largo]").forEach((el) => {
        el.textContent = formatoQ(bLargo);
        el.className = "text-sm font-extrabold text-indigo-300";
    });
}

export function renderizarTodo() {
    const fechaBadge = document.getElementById("fechaActualBadge");
    if (fechaBadge) {
        fechaBadge.textContent = new Date().toLocaleDateString("es-GT", {
            weekday: "short",
            day: "numeric",
            month: "short"
        });
    }

    pintarBalancesEnSuPestana();

    const hoy = hoyISO();
    const mes = mesActualYYYYMM();

    const saldoAlSalir = Number(estadoApp.saldoAlSalir || 0);
    const totalFinalDiaAnterior = calcularTotalFinalDiaAnterior();
    const restanteDiaAnterior = calcularSaldoRestanteDiaAnterior();
    const totalAcumuladoDias = calcularTotalAcumuladoDias();
    const saldoMano = calcularSaldoEnMano();
    const gastosHoy = calcularGastosHoy();

    const elSaldoAlSalir = document.getElementById("kpiSaldoAlSalir");
    if (elSaldoAlSalir) elSaldoAlSalir.textContent = formatoQ(saldoAlSalir);

    const elRestanteDiaAnt = document.getElementById("kpiRestanteDiaAnterior");
    if (elRestanteDiaAnt) {
        elRestanteDiaAnt.textContent = `${formatoQ(restanteDiaAnterior)} (Ant. ${formatoQ(totalFinalDiaAnterior)} - Salida ${formatoQ(saldoAlSalir)})`;
    }

    const elAcumDias = document.getElementById("kpiTotalAcumuladoDias");
    if (elAcumDias) elAcumDias.textContent = formatoQ(totalAcumuladoDias);

    const elSaldo = document.getElementById("kpiSaldoMano");
    if (elSaldo) {
        elSaldo.textContent = formatoQ(saldoMano);
        elSaldo.className = `text-2xl font-extrabold mt-0.5 ${saldoMano >= 0 ? "text-white" : "text-[#E53935]"}`;
    }

    const elGastosHoy = document.getElementById("kpiGastosHoy");
    if (elGastosHoy) elGastosHoy.textContent = formatoQ(gastosHoy);

    // Próxima deuda y cuánto falta para pagarla
    const siguiente = estadoApp.deudas.find((d) => d.estado === "pendiente");
    const elMetaDesc = document.getElementById("kpiProximaMetaDesc");
    if (elMetaDesc) {
        if (siguiente) {
            const falta = Math.max(0, Number(siguiente.exigido || 0) - saldoMano);
            elMetaDesc.textContent =
                falta === 0
                    ? `¡Listo para pago mes de ${siguiente.nombre} (${formatoQ(siguiente.exigido)})!`
                    : `Próxima deuda: ${siguiente.nombre} (${formatoQ(siguiente.exigido)} • Faltan ${formatoQ(falta)})`;
        } else {
            elMetaDesc.textContent =
                estadoApp.deudas.length === 0
                    ? "Sin compromisos registrados aún."
                    : "¡Todos los compromisos del mes cubiertos!";
        }
    }

    // Recordatorios
    const alertasRecordatorio = [];
    estadoApp.deudas.filter((d) => d.estado === "pendiente" && d.vence).forEach((d) => {
        const diff = diasHastaFecha(d.vence);
        if (diff !== null && diff <= 5) {
            alertasRecordatorio.push({
                titulo: `${d.nombre} (${formatoQ(d.exigido)})`,
                info: etiquetaRecordatorio(d.vence)
            });
        }
    });
    estadoApp.ahorros.filter((a) => a.fechaMeta).forEach((a) => {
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
            listaRecordatorios.innerHTML = alertasRecordatorio
                .map(
                    (r) => `
        <div class="flex items-center justify-between gap-2 bg-slate-950/70 border border-amber-500/30 rounded-xl px-3 py-2 text-xs">
          <span class="font-bold text-white truncate">${r.titulo}</span>
          <span class="${r.info.clase} shrink-0">${r.info.texto}</span>
        </div>
      `
                )
                .join("");
        }
    }

    // Chips frecuentes
    const contIngresos = document.getElementById("chipsIngresos");
    const contGastos = document.getElementById("chipsGastos");

    if (contIngresos) {
        const ingresosChips = estadoApp.chipsFrecuentes.filter((c) => c.tipo === "ingreso");
        contIngresos.innerHTML =
            ingresosChips.length === 0
                ? `<span class="text-[11px] text-slate-500">Sin atajos de ingreso. Toca "+ Nuevo Atajo" para crear el tuyo.</span>`
                : ingresosChips
                    .map(
                        (c) => `
        <div class="relative inline-flex items-center">
          <button type="button" data-chip-usar="${c.id}"
            class="bg-[#7B2FF7]/25 active:scale-95 hover:bg-[#7B2FF7]/40 border border-[#7B2FF7]/60 text-purple-100 rounded-xl px-3.5 py-2.5 text-left transition flex items-center gap-2 pr-8">
            <span class="text-xs font-extrabold">+${formatoQ(c.monto)}</span>
            <span class="text-xs text-purple-100 truncate max-w-[140px]">${c.concepto}</span>
          </button>
          <button type="button" data-chip-del="${c.id}" title="Eliminar atajo"
            class="absolute right-1.5 text-xs text-slate-300 hover:text-red-400 p-1">✕</button>
        </div>
      `
                    )
                    .join("");
    }

    if (contGastos) {
        const gastosChips = estadoApp.chipsFrecuentes.filter((c) => c.tipo === "gasto");
        contGastos.innerHTML =
            gastosChips.length === 0
                ? `<span class="text-[11px] text-slate-500">Sin atajos de gasto. Toca "+ Nuevo Atajo" para crear el tuyo.</span>`
                : gastosChips
                    .map(
                        (c) => `
        <div class="relative inline-flex items-center">
          <button type="button" data-chip-usar="${c.id}"
            class="bg-[#E53935]/20 active:scale-95 hover:bg-[#E53935]/35 border border-[#E53935]/50 text-red-100 rounded-xl px-3.5 py-2.5 text-left transition flex items-center gap-2 pr-8">
            <span class="text-xs font-extrabold text-[#ff7b78]">-${formatoQ(c.monto)}</span>
            <span class="text-xs text-slate-100 truncate max-w-[130px]">${c.concepto}</span>
          </button>
          <button type="button" data-chip-del="${c.id}" title="Eliminar atajo"
            class="absolute right-1.5 text-xs text-slate-300 hover:text-red-300 p-1">✕</button>
        </div>
      `
                    )
                    .join("");
    }

    // Barra meta diaria inDrive
    const movsHoy = estadoApp.movimientos.filter((m) => m.fecha === hoy);
    const indriveHoy = movsHoy.filter(esMovimientoInDrive).reduce((s, m) => s + Number(m.monto || 0), 0);
    const pctInDrive = Math.min(100, Math.round((indriveHoy / META_DIARIA_INDRIVE) * 100));
    const barraInDrive = document.getElementById("barraMetaInDrive");
    const txtInDrive = document.getElementById("textoMetaInDrive");
    if (barraInDrive) barraInDrive.style.width = `${pctInDrive}%`;
    if (txtInDrive) txtInDrive.textContent = `${formatoQ(indriveHoy)} / ${formatoQ(META_DIARIA_INDRIVE)} (${pctInDrive}%)`;

    // Movimientos de hoy
    const contMovHoy = document.getElementById("listaMovimientosHoy");
    if (contMovHoy) {
        contMovHoy.innerHTML =
            movsHoy.length === 0
                ? `<div class="text-center text-xs text-slate-500 py-8">Hoy aún no tienes movimientos.<br>Registra uno arriba para empezar.</div>`
                : movsHoy.map(tarjetaMovimientoHTML).join("");
    }

    // Pagos / Tarjetas en pestaña MES
    const cuotasMesPendientes = estadoApp.deudas
        .filter((d) => d.estado === "pendiente")
        .reduce((acc, d) => acc + Number(d.exigido || 0), 0);
    const elCrit = document.getElementById("kpiPendienteCritico");
    if (elCrit) elCrit.textContent = formatoQ(cuotasMesPendientes);

    const listaDeudasMobile = document.getElementById("listaDeudasMobile");
    if (listaDeudasMobile) {
        if (estadoApp.deudas.length === 0) {
            listaDeudasMobile.innerHTML = `<div class="text-center text-xs text-slate-500 py-8">No has agregado préstamos, pagos o tarjetas aún.</div>`;
        } else {
            let pagadosCount = 0;
            listaDeudasMobile.innerHTML = estadoApp.deudas
                .map((d, index) => {
                    if (d.estado === "pagado") pagadosCount++;
                    const abierta = deudaSeleccionadaId === d.id;
                    const esTarjeta = d.tipoInstrumento === "tarjeta";
                    const totalCuotas = Math.max(1, Number(d.plazoMeses || 1));
                    const pagadas = Math.min(totalCuotas, Number(d.cuotasPagadas || 0));
                    const atrasadas = Math.min(Math.max(0, totalCuotas - pagadas), Number(d.cuotasAtrasadas || 0));
                    const porVencer = Math.min(Math.max(0, totalCuotas - pagadas - atrasadas), Number(d.cuotasPorVencer || 0));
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
                  <span class="text-[10px] text-purple-300 ml-auto">${abierta ? "▲ Ocultar" : "▼ Detallado"}</span>
                </div>
                <p class="text-sm font-extrabold text-white mt-1 truncate">${d.nombre}</p>
                <p class="text-[11px] text-slate-400 truncate">
                  ${esTarjeta ? "Mínimo mes" : "Cuota mes"}: <strong class="text-emerald-300">${formatoQ(d.exigido)}</strong>
                  ${(totalCuotas > 1 || esTarjeta) ? ` • Saldo restante: <strong class="text-indigo-300">${formatoQ(d.saldoTotal)}</strong>` : ""}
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
                    <p class="text-[10px] text-slate-400 uppercase">${esTarjeta ? "Saldo Total Tarjeta" : "Saldo Deuda Restante"}</p>
                    <p class="text-sm font-extrabold text-indigo-300">${formatoQ(d.saldoTotal)}</p>
                  </div>
                  <div>
                    <p class="text-[10px] text-slate-400 uppercase">Tipo / Plazo</p>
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
                      <p class="text-[9px] text-red-300">Vencidas</p>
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

                  <div class="flex flex-wrap items-center gap-1.5 text-[11px] pt-1">
                    <button type="button" data-cuota-adj="${d.id}|cuotasPagadas|1"
                      class="bg-emerald-600/25 hover:bg-emerald-600/40 border border-emerald-500/40 text-emerald-200 font-bold px-2.5 py-1 rounded-lg">
                      +1 Pagada (-${formatoQ(d.exigido)})
                    </button>
                    <button type="button" data-cuota-adj="${d.id}|cuotasAtrasadas|1"
                      class="bg-red-500/15 hover:bg-red-500/30 border border-red-500/30 text-red-200 px-2.5 py-1 rounded-lg">
                      +1 Vencida
                    </button>
                    <button type="button" data-cuota-adj="${d.id}|cuotasAtrasadas|-1"
                      class="bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-300 px-2.5 py-1 rounded-lg">
                      -1 Vencida
                    </button>
                  </div>
                ` : ""}

                <div class="flex items-center justify-between pt-1">
                  <button type="button" data-ics-deuda="${d.id}"
                    class="text-[11px] bg-blue-500/20 hover:bg-blue-500/30 border border-blue-400/40 text-blue-200 font-semibold px-2.5 py-1 rounded-lg">
                    📅 Recordatorio (.ics)
                  </button>
                  <button type="button" data-del-deuda="${d.id}" class="text-[11px] text-red-400 hover:underline">
                    Eliminar registro
                  </button>
                </div>
              </div>
            ` : ""}
          </div>
        `;
                })
                .join("");

            const badgeProg = document.getElementById("progresoPagosBadge");
            if (badgeProg) badgeProg.textContent = `${pagadosCount} / ${estadoApp.deudas.length} pagados`;
        }
    }

    const contMovTodos = document.getElementById("listaMovimientosTodos");
    if (contMovTodos) {
        contMovTodos.innerHTML =
            estadoApp.movimientos.length === 0
                ? `<div class="text-center text-xs text-slate-500 py-8">Sin movimientos registrados todavía.</div>`
                : estadoApp.movimientos.map(tarjetaMovimientoHTML).join("");
    }

    const prestamosLargos = estadoApp.deudas.filter((d) => d.tipoInstrumento !== "tarjeta" && Number(d.plazoMeses || 1) > 1);
    const tarjetasCredito = estadoApp.deudas.filter((d) => d.tipoInstrumento === "tarjeta");
    const saldoPrestamos = prestamosLargos.reduce((s, d) => s + Number(d.saldoTotal || 0), 0);
    const saldoTarjetas = tarjetasCredito.reduce((s, d) => s + Number(d.saldoTotal || 0), 0);

    const elTotalLargas = document.getElementById("kpiTotalDeudasLargas");
    if (elTotalLargas) elTotalLargas.textContent = formatoQ(saldoPrestamos + saldoTarjetas);

    const listaPrestamos = document.getElementById("listaPrestamosLargos");
    if (listaPrestamos) {
        listaPrestamos.innerHTML =
            prestamosLargos.length === 0
                ? `<div class="text-center text-xs text-slate-500 py-6">No hay préstamos a más de 1 mes registrados.</div>`
                : prestamosLargos
                    .map(
                        (d) =>
                            `<div class="bg-slate-900/95 border border-slate-800 rounded-2xl p-4"><p class="text-sm font-extrabold text-white">${d.nombre}</p><p class="text-xs text-indigo-300">Saldo restante: ${formatoQ(d.saldoTotal)} • Cuota mes: ${formatoQ(d.exigido)}</p></div>`
                    )
                    .join("");
    }

    const listaTarjetas = document.getElementById("listaTarjetasLargas");
    if (listaTarjetas) {
        listaTarjetas.innerHTML =
            tarjetasCredito.length === 0
                ? `<div class="text-center text-xs text-slate-500 py-6">No hay tarjetas de crédito registradas aún.</div>`
                : tarjetasCredito
                    .map(
                        (d) =>
                            `<div class="bg-slate-900/95 border border-purple-500/35 rounded-2xl p-4"><p class="text-sm font-extrabold text-white">${d.nombre}</p><p class="text-xs text-indigo-300">Saldo total: ${formatoQ(d.saldoTotal)} • Mínimo mes: ${formatoQ(d.exigido)}</p></div>`
                    )
                    .join("");
    }

    const dias = obtenerDiasOrdenados();
    const totalIngresosHist = estadoApp.movimientos.filter((m) => m.tipo === "ingreso").reduce((s, m) => s + Number(m.monto || 0), 0);
    const totalGastosHist = estadoApp.movimientos.filter((m) => m.tipo === "gasto").reduce((s, m) => s + Number(m.monto || 0), 0);
    const gananciaNetaHist = totalIngresosHist - totalGastosHist;
    const promedioPorDia = dias.length > 0 ? gananciaNetaHist / dias.length : 0;

    const elGanHoy = document.getElementById("kpiGananciaHoy");
    const elPromDia = document.getElementById("kpiPromedioGananciaDia");
    const elGanHist = document.getElementById("kpiGananciaAcumuladaTotal");

    if (elGanHoy) elGanHoy.textContent = (calcularBalanceHoy() >= 0 ? "+" : "") + formatoQ(calcularBalanceHoy());
    if (elPromDia) elPromDia.textContent = (promedioPorDia >= 0 ? "+" : "") + formatoQ(promedioPorDia);
    if (elGanHist) elGanHist.textContent = (gananciaNetaHist >= 0 ? "+" : "") + formatoQ(gananciaNetaHist);

    const statsHoy = calcularPorcentajeGastosSobreIngresos(movsHoy);
    const contConsolidadoDia = document.getElementById("consolidadoGastosDia");
    if (contConsolidadoDia) {
        if (statsHoy.items.length === 0) {
            contConsolidadoDia.innerHTML = `<p class="text-xs text-slate-500">Sin gastos hoy (${hoy}).</p>`;
        } else {
            contConsolidadoDia.innerHTML = `
        <p class="text-[11px] text-slate-400 mb-2">Ingresos hoy: <strong class="text-emerald-400">${formatoQ(statsHoy.totalIngresos)}</strong> • Gastos hoy: <strong class="text-[#ff7b78]">${formatoQ(statsHoy.totalGastos)}</strong></p>
        ${statsHoy.items
                    .map(
                        (it) => `
          <div class="flex items-center justify-between text-xs bg-slate-950/60 px-3 py-2 rounded-xl border border-slate-800/80">
            <span class="font-bold text-white">${it.categoria}</span>
            <span class="text-slate-300">${formatoQ(it.monto)} <strong class="text-amber-300">(${it.pctSobreIngresos}% de ingresos)</strong></span>
          </div>
        `
                    )
                    .join("")}
      `;
        }
    }

    const movsMes = estadoApp.movimientos.filter((m) => String(m.fecha || "").startsWith(mes));
    const statsMes = calcularPorcentajeGastosSobreIngresos(movsMes);
    const contAcumuladoMes = document.getElementById("acumuladoGastosMes");
    if (contAcumuladoMes) {
        if (statsMes.items.length === 0) {
            contAcumuladoMes.innerHTML = `<p class="text-xs text-slate-500">Sin gastos acumulados en ${mes}.</p>`;
        } else {
            contAcumuladoMes.innerHTML = `
        <p class="text-[11px] text-slate-400 mb-2">Ingresos mes: <strong class="text-emerald-400">${formatoQ(statsMes.totalIngresos)}</strong> • Gastos mes: <strong class="text-[#ff7b78]">${formatoQ(statsMes.totalGastos)}</strong></p>
        ${statsMes.items
                    .map(
                        (it) => `
          <div class="flex items-center justify-between text-xs bg-slate-950/60 px-3 py-2 rounded-xl border border-slate-800/80">
            <span class="font-bold text-white">${it.categoria}</span>
            <span class="text-slate-300">${formatoQ(it.monto)} <strong class="text-purple-300">(${it.pctSobreIngresos}% de ingresos)</strong></span>
          </div>
        `
                    )
                    .join("")}
      `;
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
        listaAhorros.innerHTML =
            estadoApp.ahorros.length === 0
                ? `<div class="text-center text-xs text-slate-500 py-8">Aún no tienes planes de ahorro.</div>`
                : estadoApp.ahorros
                    .map((a) => {
                        const meta = Math.max(1, Number(a.metaMonto || 1));
                        const actual = Number(a.ahorradoActual || 0);
                        const pct = Math.min(100, Math.round((actual / meta) * 100));
                        return `<div class="bg-slate-900/95 border border-slate-800 rounded-2xl p-4"><p class="text-sm font-extrabold text-white">${a.nombre}</p><p class="text-xs text-emerald-400">${formatoQ(actual)} / ${formatoQ(meta)} (${pct}%)</p></div>`;
                    })
                    .join("");
    }
}