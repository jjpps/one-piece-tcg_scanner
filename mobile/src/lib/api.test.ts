// Roda com: node --experimental-strip-types src/lib/api.test.ts
import assert from 'node:assert/strict';
import { terminou, urlBase } from './api.ts';

assert.equal(urlBase(' 192.168.0.10 ', ' 5000 '), 'http://192.168.0.10:5000/api');

const parado = { total: 5, current: 5, processing: false, anyErrors: false, errorCount: 0 };
const rodando = { ...parado, current: 2, processing: true };

assert.equal(terminou(rodando, true, 1), false); // processando: nunca termina
assert.equal(terminou(parado, false, 1), false); // status antigo logo após o POST: espera
assert.equal(terminou(parado, false, 3), false);
assert.equal(terminou(parado, false, 4), true); // processou rápido demais para ser visto
assert.equal(terminou(parado, true, 1), true); // viu processando e parou: terminou

console.log('api.test.ts: ok');
