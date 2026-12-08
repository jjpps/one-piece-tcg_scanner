// Roda com: node --experimental-strip-types src/lib/captura.test.ts
import assert from 'node:assert/strict';
import {
  ASPECTO_CARTA,
  INTERVALO_AUTO_S,
  inclinacaoGraus,
  maiorTamanho43,
  molduraNaPreview,
  parado,
  nomeCaptura,
  passoAuto,
  recorteNaFoto,
} from './captura.ts';

// moldura: proporção da carta, centralizada, dentro do preview
const preview = { width: 300, height: 400 };
const m = molduraNaPreview(preview);
assert.ok(Math.abs(m.width / m.height - ASPECTO_CARTA) < 1e-9);
assert.ok(Math.abs(m.x * 2 + m.width - preview.width) < 1e-9);
assert.ok(Math.abs(m.y * 2 + m.height - preview.height) < 1e-9);
assert.ok(m.x >= 0 && m.y >= 0);

// recorte: foto 3x maior que o preview => recorte 3x maior, inteiro e dentro da foto
const foto = { width: 900, height: 1200 };
const r = recorteNaFoto(m, preview, foto);
assert.ok(Number.isInteger(r.x) && Number.isInteger(r.width));
assert.ok(Math.abs(r.width - m.width * 3) <= 1 && Math.abs(r.height - m.height * 3) <= 1);
assert.ok(r.x + r.width <= foto.width && r.y + r.height <= foto.height);
// moldura colada na borda não estoura a foto
const borda = recorteNaFoto({ x: 0, y: 0, width: 300, height: 400 }, preview, foto);
assert.deepEqual(borda, { x: 0, y: 0, width: 900, height: 1200 });

// inclinação: deitado (z=±1) = 0°, em pé (z=0) = 90°, 5° de verdade
assert.equal(inclinacaoGraus({ x: 0, y: 0, z: 1 }), 0);
assert.equal(inclinacaoGraus({ x: 0, y: 0, z: -1 }), 0);
assert.ok(Math.abs(inclinacaoGraus({ x: 0, y: 1, z: 0 }) - 90) < 1e-9);
const cinco = (5 * Math.PI) / 180;
assert.ok(Math.abs(inclinacaoGraus({ x: 0, y: Math.sin(cinco), z: Math.cos(cinco) }) - 5) < 1e-9);

// calibração: celular com 6,3° de desvio vira a nova referência (0°); inclinar 5° a partir dela = 5°
const rad = (g: number) => (g * Math.PI) / 180;
const torto = { x: 0, y: Math.sin(rad(6.3)), z: Math.cos(rad(6.3)) };
assert.ok(Math.abs(inclinacaoGraus(torto) - 6.3) < 1e-9); // sem calibrar, 6,3°
assert.ok(inclinacaoGraus(torto, torto) < 1e-6); // calibrado, 0°
const alem = { x: 0, y: Math.sin(rad(11.3)), z: Math.cos(rad(11.3)) };
assert.ok(Math.abs(inclinacaoGraus(alem, torto) - 5) < 1e-9);
assert.ok(Math.abs(inclinacaoGraus({ x: 0, y: 0, z: 1 }, torto) - 6.3) < 1e-9); // voltar ao zero do sensor também desvia

// parado: leituras estáveis passam; um tranco ou poucas leituras não
const quieto = { x: 0, y: 0.01, z: 1 };
const leituras = Array.from({ length: 5 }, () => quieto);
assert.equal(parado(leituras), true);
assert.equal(parado(leituras.slice(0, 4)), false); // ainda sem histórico suficiente
assert.equal(parado([...leituras.slice(0, 2), { x: 0.1, y: 0.01, z: 1 }, ...leituras.slice(0, 2)]), false);

// resolução: pega a maior 4:3, ignora 16:9 e texto inválido
assert.equal(maiorTamanho43(['1920x1080', '4000x3000', '2592x1944', '4080x2296', 'x']), '4000x3000');
assert.equal(maiorTamanho43(['1920x1080']), undefined);
assert.equal(maiorTamanho43([]), undefined);

// captura automática: 10 passos até disparar, e reinicia a contagem
let est = { restante: INTERVALO_AUTO_S, disparar: false };
let disparos = 0;
for (let i = 0; i < INTERVALO_AUTO_S; i++) {
  est = passoAuto(est.restante, true);
  if (est.disparar) disparos++;
}
assert.equal(disparos, 1);
assert.equal(est.restante, INTERVALO_AUTO_S);
// no 9º passo ainda não dispara
assert.equal(passoAuto(2, true).disparar, false);
assert.equal(passoAuto(1, true).disparar, true);
// celular torto ou balançando: espera em 0 sem disparar e sem pular a captura
assert.deepEqual(passoAuto(1, false), { restante: 0, disparar: false });
assert.deepEqual(passoAuto(0, false), { restante: 0, disparar: false });
// ficou pronto depois de esperar: dispara no passo seguinte e reinicia
assert.deepEqual(passoAuto(0, true), { restante: INTERVALO_AUTO_S, disparar: true });

// intervalo configurável: reinicia com o valor escolhido
assert.deepEqual(passoAuto(1, true, 4), { restante: 4, disparar: true });
assert.deepEqual(passoAuto(5, true, 4), { restante: 4, disparar: false });

// nome único e ordenável
assert.equal(nomeCaptura(new Date(2026, 10, 27, 15, 30, 12), 1), 'cap_20261127_153012_001.jpg');
assert.notEqual(nomeCaptura(new Date(2026, 10, 27, 15, 30, 12), 1), nomeCaptura(new Date(2026, 10, 27, 15, 30, 12), 2));

console.log('captura.test.ts: ok');
