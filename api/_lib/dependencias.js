import Stripe from 'stripe';
import { borrarAvisos, crearJson, guardarAviso, guardarDeNuevo, guardarJson, leerAviso, leerAvisos, leerJson, leerLibro, listarJson } from './almacen.js';
import { enviarCorreo } from './correo.js';
import { consultarVercel } from './metricas.js';
import { personalizar } from './personalizar.js';

let cliente;
export const deps = {
  env: process.env,
  stripe: () => (cliente ??= new Stripe(process.env.STRIPE_SECRET_KEY ?? '', { maxNetworkRetries: 1 })),
  leerLibro, guardarAviso, personalizar, enviarCorreo,
  leerAviso, leerAvisos, guardarDeNuevo, borrarAvisos, leerJson, listarJson, guardarJson, crearJson, consultarMetricas: consultarVercel,
  esperar: (ms) => new Promise((r) => setTimeout(r, ms)),
};
