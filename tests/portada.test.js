import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { LIBROS } from '../api/_lib/catalogo.js';

const url = (f) => new URL(`../${f}`, import.meta.url), lee = (f) => readFileSync(url(f), 'utf8');
const PREFIJO = { constitucion: 'con-', 'ley-39-2015': 'l39-', 'ley-40-2015': 'l40-', trebep: 'tre-', igualdad: 'igu-' };
const portada = lee('index.html'), guion = lee('portada.js');

test('las cifras y páginas de «Qué te llevas» y de la suma son las de cada ficha', () => {
  const [trozo] = guion.match(/var PRACTICA=[\s\S]*?\n {2}\};/);
  const DENTRO = new Function(`${trozo} return DENTRO;`)();
  assert.deepEqual(Object.keys(DENTRO).sort(), Object.keys(LIBROS).sort());
  for (const [slug, paginas] of Object.entries(DENTRO)) {
    const ficha = lee(`${slug}.html`), n = (r) => Number(ficha.match(r)[1].replace(/\D/g, ''));
    for (const [img] of paginas) for (const f of [img, `${img}-g`]) assert.ok(existsSync(url(`assets/libros/${f}.webp`)), f);
    assert.ok(paginas.every(([img]) => img.startsWith(PREFIJO[slug])), `${slug}: página de otro libro`);
    const articulos = slug === 'igualdad' ? n(/Los (\d+) artículos de Igualdad/) + n(/los (\d+) de Violencia de Género/) : n(/Los (\d+) artículos/);
    const trucos = n(/Más de (\d+) trucos/), preguntas = n(/<b>(\d+) preguntas de test/), hojas = n(/<b>Un PDF de ([\d.]+) páginas<\/b>/);
    assert.deepEqual(paginas.map((p) => p[1]), [`${articulos}`, `+${trucos}`, `+${n(/Más de (\d+) frases cambiadas/)}`, `${preguntas}`], slug);
    assert.ok(portada.includes(`value="${slug}" data-paginas="${hojas}" data-trucos="${trucos}" data-preguntas="${preguntas}"`), slug);
    assert.ok(portada.includes(`data-libro-ver="${slug}"`), slug);
  }
});

test('la portada enseña el valor antes que el formulario, y la casilla legal sale sin marcar', () => {
  const orden = ['class="heroe"', 'id="reto"', 'id="trae"', 'id="actualizado"', 'id="pack"', 'id="muestra"', 'id="dudas"'].map((x) => portada.indexOf(x));
  assert.ok(orden.every((p, i) => p > 0 && (!i || p > orden[i - 1])));
  for (const f of ['portada.css', 'portada.js']) assert.ok(portada.includes(`/${f}"`) && existsSync(url(f)), f);
  const casilla = portada.match(/<input[^>]*name="acepta"[^>]*>/g);
  assert.equal(casilla?.length, 1);
  assert.doesNotMatch(casilla[0], /checked/);
});

test('la plataforma se ve desde arriba, va después de la tienda y cada enlace lleva a su formulario con el origen', () => {
  assert.ok(portada.includes('href="#plataforma"') && portada.indexOf('href="#plataforma"') < portada.indexOf('class="heroe"'));
  assert.ok(portada.indexOf('id="plataforma"') > portada.indexOf('id="pack"'));
  const paginas = readdirSync(url('.')).filter((f) => f.endsWith('.html'));
  const enlaces = paginas.flatMap((f) => [...lee(f).matchAll(/<a[^>]*href="(https:\/\/www\.coposita\.es\/proximamente[^"]*)"[^>]*>/g)].map((m) => [f, m[0], m[1]]));
  assert.ok(enlaces.length >= 8);
  for (const [f, etiqueta, href] of enlaces) {
    assert.ok(href.endsWith('#proximamente'), `${f}: no va al formulario`);
    // Sin tienda.js nadie añade el origen: tiene que venir ya escrito
    assert.ok((etiqueta.includes('data-espera=') && lee(f).includes('src="/tienda.js"')) || new URL(href).searchParams.get('ref'), `${f}: sin origen`);
  }
  // El origen se añade antes del ancla; si fuera detrás, Coposita no lo vería
  const [pone] = lee('tienda.js').match(/var u=new URL\(a\.href\);u\.searchParams\.set\('ref','parrillaopos-'\+REF\);a\.href=u\.href;/);
  const a = { href: 'https://www.coposita.es/proximamente#proximamente' };
  new Function('a', 'REF', pone)(a, 'tt');
  assert.equal(a.href, 'https://www.coposita.es/proximamente?ref=parrillaopos-tt#proximamente');
});

test('cada página que vende ofrece la muestra de su ley, la garantía justo antes de la casilla y la duda del BOE la primera', () => {
  const MUESTRA = { constitucion: 'muestra', 'ley-39-2015': 'muestra-ley-39', 'ley-40-2015': 'muestra-ley-40', trebep: 'muestra-trebep', igualdad: 'muestra-igualdad' };
  assert.deepEqual(Object.keys(MUESTRA).sort(), Object.keys(LIBROS).sort());
  const regalos = {};
  new Function('window', lee('assets/regalos/regalos.js'))(regalos);
  for (const [f, s] of [['index', portada], ...Object.keys(MUESTRA).map((x) => [x, lee(`${x}.html`)])]) {
    assert.match(s, /te devuelvo el dinero\.<\/p>\s*<label class="acepto[^>]*><input type="checkbox" name="acepta">/, f);
    assert.match(s, /<summary>¿Por qué pagar si la ley es gratis en el BOE\?<\/summary>.*<\/details>\s*<details><summary>¿Me sirve para mi oposición\?/, f);
    assert.equal(s.match(/<details[^>]*><summary>([^<]*)/g).filter((x) => !x.includes('código'))[0], '<details><summary>¿Por qué pagar si la ley es gratis en el BOE?', f);
    if (f === 'index') {
      assert.match(s, /Mira antes <a href="#muestra">12 páginas gratis<\/a>/);
      assert.match(s, /Descarga <a href="#muestra">12 páginas gratis<\/a>/);
      continue;
    }
    assert.equal(regalos.REGALOS[MUESTRA[f]].paginas, 12);
    assert.equal(s.split(`<a href="/regalo/${MUESTRA[f]}" data-evento="${MUESTRA[f].replaceAll('-', '_')}">12 páginas gratis</a>`).length - 1, 3, f);
    // Lo que se ve sin opiniones, y guardado al lado lo que vuelve con la primera
    assert.ok(s.includes(`data-opiniones="${f}"`), f);
    assert.match(s, /data-opiniones="[^"]+">\s*<h2>Pruébalo antes de comprar<\/h2>[\s\S]*?<template>\s*<h2>Qué dicen quienes lo han comprado<\/h2>\s*<p class="resumen"><\/p>\s*<p class="nota">Solo puede opinar/, f);
  }
});

test('sin opiniones se queda la invitación a probar; con alguna de ese libro vuelve la sección normal', async () => {
  // Lo justo de un navegador para ejecutar opiniones.js: apunta qué se pone en la caja y en el resumen
  const prueba = async (libros) => {
    const nodo = () => ({ setAttribute() {}, append() {}, after() {}, addEventListener() {}, replaceChildren(...x) { this.dentro = x; } });
    const resumen = nodo(), caja = { ...nodo(), getAttribute: () => 'trebep', querySelector: (q) => (q === 'template' ? { content: { cloneNode: () => 'sección normal' } } : resumen) };
    const document = { querySelector: () => caja, createElement: nodo, createTextNode: (x) => x };
    new Function('document', 'fetch', lee('opiniones.js'))(document, async () => ({ json: async () => ({ libros }) }));
    await new Promise((r) => setTimeout(r, 5));
    return [caja.dentro?.[0], resumen.dentro?.[1]];
  };
  const una = [{ estrellas: 4, texto: 'Prueba', nombre: '', fecha: '2027-01-02' }];
  assert.deepEqual(await prueba({}), [undefined, undefined]);
  assert.deepEqual(await prueba({ constitucion: una }), [undefined, undefined]);
  assert.deepEqual(await prueba({ trebep: una }), ['sección normal', ' · 1 opinión']);
});
