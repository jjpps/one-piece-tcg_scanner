// Roda com: node --experimental-strip-types src/lib/lote.test.ts
import assert from 'node:assert/strict';
import { adicionar, loteVazio, remover, removerEnviadas, substituir } from './lote.ts';

const quando = new Date(2026, 10, 27, 15, 30, 12);
const foto = (n: string) => ({ uri: `file:///${n}.jpg`, width: 100, height: 140 });

let l = adicionar(adicionar(adicionar(loteVazio, foto('a'), quando), foto('b'), quando), foto('c'), quando);
assert.deepEqual(l.itens.map((c) => c.id), [1, 2, 3]);

// apagar não reaproveita número: a próxima captura é a 4, nunca outra 2
l = remover(l, 2);
assert.deepEqual(l.itens.map((c) => c.id), [1, 3]);
l = adicionar(l, foto('d'), quando);
assert.deepEqual(l.itens.map((c) => c.id), [1, 3, 4]);

// refazer: mesma posição, novo id e nome, o antigo some
const antes = l.itens[1];
l = substituir(l, 3, foto('e'), quando);
assert.equal(l.itens.length, 3);
assert.equal(l.itens[1].uri, 'file:///e.jpg');
assert.equal(l.itens[1].id, 5);
assert.notEqual(l.itens[1].nome, antes.nome);

// nunca há dois nomes iguais, mesmo no mesmo segundo
assert.equal(new Set(l.itens.map((c) => c.nome)).size, l.itens.length);

// remover um id inexistente não altera nada
assert.deepEqual(remover(l, 999).itens, l.itens);

// envio: só saem as aceitas pelo backend; a rejeitada continua no lote
const cheio = adicionar(adicionar(adicionar(loteVazio, foto('x'), quando), foto('y'), quando), foto('z'), quando);
const [x, y, z] = cheio.itens;
const restou = removerEnviadas(cheio, [x.nome, z.nome]);
assert.deepEqual(restou.itens.map((c) => c.nome), [y.nome]);
assert.equal(restou.proximo, cheio.proximo); // não reaproveita números
assert.equal(removerEnviadas(cheio, []).itens.length, 3);

console.log('lote.test.ts: ok');
