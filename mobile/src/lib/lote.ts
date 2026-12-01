import { nomeCaptura } from './captura.ts';

export type DadosFoto = { uri: string; width: number; height: number };
export type Captura = DadosFoto & { id: number; nome: string };
// `proximo` só cresce: o número de uma captura apagada nunca é reaproveitado, então os nomes não se repetem
export type Lote = { itens: Captura[]; proximo: number };

export const loteVazio: Lote = { itens: [], proximo: 1 };

function nova(lote: Lote, foto: DadosFoto, quando: Date): Captura {
  return { ...foto, id: lote.proximo, nome: nomeCaptura(quando, lote.proximo) };
}

export function adicionar(lote: Lote, foto: DadosFoto, quando = new Date()): Lote {
  return { itens: [...lote.itens, nova(lote, foto, quando)], proximo: lote.proximo + 1 };
}

export function remover(lote: Lote, id: number): Lote {
  return { ...lote, itens: lote.itens.filter((c) => c.id !== id) };
}

/** Tira do lote as capturas que o backend aceitou (pelo nome); as rejeitadas ficam. */
export function removerEnviadas(lote: Lote, nomesAceitos: string[]): Lote {
  const aceitos = new Set(nomesAceitos);
  return { ...lote, itens: lote.itens.filter((c) => !aceitos.has(c.nome)) };
}

/** Troca a captura `id` por uma nova (novo número e nome), na mesma posição. */
export function substituir(lote: Lote, id: number, foto: DadosFoto, quando = new Date()): Lote {
  const itens = lote.itens.map((c) => (c.id === id ? nova(lote, foto, quando) : c));
  return { itens, proximo: lote.proximo + 1 };
}
