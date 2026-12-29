import { timingSafeEqual } from 'node:crypto';
import { LIBROS } from './catalogo.js';
import { correoDeCambioBoe } from './correo.js';
import { baseDe, json } from './rutas.js';

export const ESTADO_BOE = 'vigilante-boe/estado.json';
const API_BOE = 'https://www.boe.es/datosabiertos/api/legislacion-consolidada/id';
const TIMEOUT_BOE = 8000;
const PRESUPUESTO_BOE_MS = 45000;
const DESTINO_BOE = 'parrilla38apps@gmail.com';
const PRIVADO = { 'Cache-Control': 'private, no-store', 'X-Robots-Tag': 'noindex' };
const MODIFICADORA = /MODIFICA|DEROGA|AÑADE|REFORMA|SUSTITUYE|DECLARA|ACTUALIZA/i;

const iguales = (a, b) => {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length > 0 && x.length === y.length && timingSafeEqual(x, y);
};

/** Lista única de normas BOE vigiladas a partir de los libros publicados. */
export function leyesVigiladas(libros = LIBROS) {
  const mapa = new Map();
  for (const libro of Object.values(libros)) {
    for (const boeId of libro.boe ?? []) {
      const grupo = mapa.get(boeId) ?? { boeId, libros: [] };
      grupo.libros.push({ slug: libro.slug, titulo: libro.titulo });
      mapa.set(boeId, grupo);
    }
  }
  return [...mapa.values()];
}

/** Extrae los metadatos relevantes de la respuesta oficial del BOE. */
export function parsearMetadatosBoe(datos, boeId) {
  const m = datos?.data?.metadatos ?? datos?.data ?? datos;
  const fechaActualizacion = typeof m?.fecha_actualizacion === 'string' ? m.fecha_actualizacion.trim() : '';
  if (!fechaActualizacion) throw new Error(`BOE sin fecha_actualizacion para ${boeId}`);
  const titulo = typeof m?.titulo === 'string' && m.titulo.trim() ? m.titulo.trim() : boeId;
  const est = m?.estado_consolidacion;
  const estadoConsolidacion = typeof est === 'string' ? est.trim() : typeof est?.texto === 'string' ? est.texto.trim() : '';
  const vigenciaAgotada = m?.vigencia_agotada === 'S' || m?.vigencia_agotada === true ? 'S' : 'N';
  return { boeId, titulo, fechaActualizacion, estadoConsolidacion, vigenciaAgotada };
}

/** Extrae las referencias de normas modificadoras más recientes desde /analisis. */
export function extraerNormasModificadoras(datos, limite = 5) {
  const bloque = datos?.data?.analisis?.referencias?.posteriores ?? datos?.data?.referencias?.posteriores ?? datos?.referencias?.posteriores ?? null;
  const crudo = bloque?.referencia ?? bloque;
  const lista = Array.isArray(crudo) ? crudo : crudo && typeof crudo === 'object' ? [crudo] : [];
  const limpias = lista.map((item) => {
    const idNorma = typeof item?.id_norma === 'string' ? item.id_norma.trim() : typeof item?.id === 'string' ? item.id.trim() : '';
    const rel = item?.relacion;
    const relacion = typeof rel === 'string' ? rel.trim() : typeof rel?.texto === 'string' ? rel.texto.trim() : '';
    const texto = typeof item?.texto === 'string' ? item.texto.replace(/\s+/g, ' ').trim() : '';
    return { idNorma, relacion, texto };
  }).filter((x) => x.idNorma || x.texto);

  const modificadoras = limpias.filter((x) => MODIFICADORA.test(x.relacion) || MODIFICADORA.test(x.texto));
  const elegidas = (modificadoras.length ? modificadoras : limpias).sort((a, b) => b.idNorma.localeCompare(a.idNorma));
  const vistas = new Set(), resultado = [];
  for (const x of elegidas) {
    const linea = (x.idNorma ? (x.texto ? `${x.idNorma}: ${x.texto}` : `${x.idNorma}${x.relacion ? ` (${x.relacion})` : ''}`) : (x.texto || x.relacion)).slice(0, 240);
    if (!linea || vistas.has(linea)) continue;
    vistas.add(linea);
    resultado.push(linea);
    if (resultado.length >= limite) break;
  }
  return resultado;
}

/** Clave de idempotencia determinista por norma y fecha de actualización del BOE. */
export const claveDeCambioBoe = (boeId, fechaActualizacion) => `boe-${boeId}-${String(fechaActualizacion).replace(/[^A-Za-z0-9_-]/g, '')}`;

export async function consultarMetadatosBoe(boeId, pedir = fetch) {
  const r = await pedir(`${API_BOE}/${encodeURIComponent(boeId)}/metadatos`, {
    headers: { Accept: 'application/json' },
    signal: AbortSignal.timeout(TIMEOUT_BOE),
  });
  if (!r.ok) throw new Error(`BOE metadatos respondió ${r.status} para ${boeId}`);
  return parsearMetadatosBoe(await r.json(), boeId);
}

export async function consultarNormasModificadoras(boeId, pedir = fetch) {
  try {
    const r = await pedir(`${API_BOE}/${encodeURIComponent(boeId)}/analisis`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(TIMEOUT_BOE),
    });
    if (!r.ok) return [];
    return extraerNormasModificadoras(await r.json());
  } catch {
    return [];
  }
}

export function formatearEstadoBoe(guardado, libros = LIBROS) {
  const leyes = guardado?.leyes ?? {};
  return {
    ultimaComprobacion: guardado?.ultimaComprobacion ?? null,
    leyes: leyesVigiladas(libros).map(({ boeId, libros: afectados }) => {
      const g = leyes[boeId] ?? null;
      return {
        boeId,
        libros: afectados,
        enlaceBoe: `https://www.boe.es/buscar/act.php?id=${boeId}`,
        titulo: g?.titulo ?? null,
        fechaActualizacion: g?.fechaActualizacion ?? null,
        estadoConsolidacion: g?.estadoConsolidacion ?? null,
        vigenciaAgotada: g?.vigenciaAgotada ?? null,
        comprobado: g?.comprobado ?? null,
        ultimoCambio: g?.ultimoCambio ?? null,
        normasModificadoras: Array.isArray(g?.normasModificadoras) ? g.normasModificadoras : [],
      };
    }),
  };
}

export async function estadoBoeDelPanel({ leerJson }) {
  const r = await leerJson(ESTADO_BOE);
  return formatearEstadoBoe(r?.datos ?? null);
}

async function guardarEstadoBoe({ leerJson, crearJson, guardarDeNuevo }, estado, anterior) {
  if (anterior?.version) {
    await guardarDeNuevo(ESTADO_BOE, estado, anterior.version);
    return;
  }
  if (await crearJson(ESTADO_BOE, estado)) return;
  const actual = await leerJson(ESTADO_BOE);
  if (actual?.version) await guardarDeNuevo(ESTADO_BOE, estado, actual.version);
  else throw new Error('No se ha podido guardar el estado del vigilante del BOE');
}

/** Comprueba todas las leyes publicadas contra la API oficial del BOE y avisa por correo si alguna cambia. */
export async function vigilarBoe(d, { base = 'https://www.parrillaopos.es' } = {}) {
  const { env = {}, leerJson, enviarCorreo, pedir = fetch, ahora = Date.now } = d;
  const ahoraIso = new Date(ahora()).toISOString();
  const anterior = await leerJson(ESTADO_BOE);
  const nuevoEstado = {
    ultimaComprobacion: ahoraIso,
    leyes: structuredClone(anterior?.datos?.leyes ?? {}),
  };
  const vigiladas = leyesVigiladas();
  const destino = env.AVISO_BOE_CORREO || DESTINO_BOE;
  const limite = Date.now() + (d.presupuestoMs ?? PRESUPUESTO_BOE_MS);
  let inicializadas = 0;
  const cambios = [], errores = [];

  for (const { boeId, libros } of vigiladas) {
    if (Date.now() > limite) {
      errores.push({ boeId, fase: 'tiempo', error: 'Presupuesto de tiempo agotado' });
      break;
    }
    let meta;
    try {
      meta = await consultarMetadatosBoe(boeId, pedir);
    } catch (e) {
      errores.push({ boeId, fase: 'metadatos', error: e?.message ?? String(e) });
      continue;
    }

    const prev = nuevoEstado.leyes[boeId];
    if (!prev || !prev.fechaActualizacion) {
      nuevoEstado.leyes[boeId] = { ...meta, comprobado: ahoraIso, ultimoCambio: null, normasModificadoras: [] };
      inicializadas++;
      continue;
    }

    if (prev.fechaActualizacion === meta.fechaActualizacion) {
      nuevoEstado.leyes[boeId] = {
        ...prev,
        titulo: meta.titulo,
        estadoConsolidacion: meta.estadoConsolidacion,
        vigenciaAgotada: meta.vigenciaAgotada,
        comprobado: ahoraIso,
      };
      continue;
    }

    const normasModificadoras = await consultarNormasModificadoras(boeId, pedir);
    const cambio = {
      boeId,
      titulo: meta.titulo,
      fechaAnterior: prev.fechaActualizacion,
      fechaActual: meta.fechaActualizacion,
      normasModificadoras,
      libros,
      enlaceBoe: `https://www.boe.es/buscar/act.php?id=${boeId}`,
    };

    try {
      const correo = correoDeCambioBoe({ cambio, base });
      await enviarCorreo({ para: destino, ...correo, clave: claveDeCambioBoe(boeId, meta.fechaActualizacion) }, env);
    } catch (e) {
      // Si el correo falla, no se actualiza fechaActualizacion: así reintenta al día siguiente sin perder la alerta.
      errores.push({ boeId, fase: 'correo', error: e?.message ?? String(e) });
      continue;
    }

    nuevoEstado.leyes[boeId] = { ...meta, comprobado: ahoraIso, ultimoCambio: ahoraIso, normasModificadoras };
    cambios.push({
      boeId,
      titulo: meta.titulo,
      fechaAnterior: prev.fechaActualizacion,
      fechaActual: meta.fechaActualizacion,
      libros: libros.map((l) => l.slug),
      normasModificadoras,
    });
  }

  await guardarEstadoBoe(d, nuevoEstado, anterior);
  return {
    comprobado: ahoraIso,
    total: vigiladas.length,
    inicializadas,
    cambios,
    errores,
    boe: formatearEstadoBoe(nuevoEstado),
  };
}

/** GET/POST /api/vigilar-boe: endpoint para Vercel Cron con autorización estricta por CRON_SECRET. */
export const rutaVigilarBoe = (d) => async (peticion) => {
  const secreto = d.env?.CRON_SECRET;
  if (typeof secreto !== 'string' || secreto.length < 16) return json({ error: 'Vigilante no configurado.' }, 503, PRIVADO);
  const auth = peticion.headers.get('authorization') ?? '';
  const m = /^Bearer\s+(.+)$/.exec(auth);
  if (!m || !iguales(m[1], secreto)) return json({ error: 'No autorizado.' }, 401, PRIVADO);
  try {
    const res = await vigilarBoe(d, { base: baseDe(d.env, peticion) });
    return json(res, 200, PRIVADO);
  } catch (e) {
    console.error('vigilar-boe', e?.message ?? e);
    return json({ error: 'No se ha podido completar la comprobación del BOE.' }, 502, PRIVADO);
  }
};
