import Stripe from 'stripe';
import { leerLibro } from './almacen.js';
import { enviarCorreo } from './correo.js';
import { personalizar } from './personalizar.js';

let cliente;
export const deps = {
  env: process.env,
  stripe: () => (cliente ??= new Stripe(process.env.STRIPE_SECRET_KEY ?? '', { maxNetworkRetries: 1 })),
  leerLibro, personalizar, enviarCorreo,
};
