import { deps } from './_lib/dependencias.js';
import { baja, bajaGet } from './_lib/panel.js';

export const GET = bajaGet;
export const POST = baja(deps);
