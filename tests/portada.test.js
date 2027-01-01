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
    const trucos = n(/Más de (\d+) trucos/), preguntas = n(/<b>(\d+) preguntas de test/), hojas = n(/<p class="incluye">([\d.]+) páginas/);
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
