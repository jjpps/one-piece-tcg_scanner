import type { Captura } from './lote.ts';

export type Status = { total: number; current: number; processing: boolean; anyErrors: boolean; errorCount: number };
export type RespostaUpload = { uploaded: string[]; errors: string[]; total_uploaded: number };

/** O backend serve as rotas sob /api (mesmo prefixo do frontend Angular). */
export const urlBase = (ip: string, porta: string) => `http://${ip.trim()}:${porta.trim()}/api`;

async function comTimeout(url: string, init: RequestInit, ms: number) {
  const controle = new AbortController();
  const timer = setTimeout(() => controle.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controle.signal });
  } finally {
    clearTimeout(timer);
  }
}

export async function consultarStatus(base: string): Promise<Status> {
  const r = await comTimeout(`${base}/status`, {}, 5000);
  if (!r.ok) throw new Error(`/status respondeu HTTP ${r.status}`);
  return r.json();
}

/**
 * Um único POST com todas as capturas. Usa XMLHttpRequest, não fetch: o fetch global do Expo não aceita
 * anexos { uri, name, type } ("Unsupported FormDataPart implementation"), e o XHR do React Native aceita.
 * Não definir Content-Type: o XHR monta o multipart com o boundary.
 */
export function enviarCapturas(base: string, itens: Captura[]): Promise<RespostaUpload> {
  const form = new FormData();
  for (const c of itens) {
    form.append('images', { uri: c.uri, name: c.nome, type: 'image/jpeg' } as unknown as Blob);
  }
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${base}/upload`);
    // ponytail: 120 s cobre um lote de dezenas de capturas em rede local; dividir em partes se estourar
    xhr.timeout = 120000;
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) return reject(new Error(`/upload respondeu HTTP ${xhr.status}`));
      try {
        resolve(JSON.parse(xhr.responseText));
      } catch {
        reject(new Error('/upload devolveu uma resposta que não é JSON'));
      }
    };
    xhr.onerror = () => reject(new Error('falha de rede no envio'));
    xhr.ontimeout = () => reject(new Error('o envio demorou demais (timeout)'));
    xhr.send(form);
  });
}

/**
 * O /status guarda o resultado da execução anterior, então logo após o POST ele ainda pode mostrar
 * `processing: false` antigo. Só dá por terminado se já vimos `processing: true`, ou depois de
 * algumas consultas (processamento rápido demais para ser visto).
 */
export function terminou(s: Status, viuProcessando: boolean, tentativas: number): boolean {
  if (s.processing) return false;
  return viuProcessando || tentativas >= 4;
}
