export const LIMITE_INCLINACAO_GRAUS = 5; // ponytail: constante única, ajustar na etapa de validação
export const ASPECTO_CARTA = 63 / 88; // largura / altura

export type Retangulo = { x: number; y: number; width: number; height: number };
export type Tamanho = { width: number; height: number };

/** Maior retângulo na proporção da carta, centralizado, deixando `margem` (fração) livre em cada lado. */
export function molduraNaPreview(preview: Tamanho, margem = 0.08): Retangulo {
  const maxW = preview.width * (1 - 2 * margem);
  const maxH = preview.height * (1 - 2 * margem);
  const height = Math.min(maxH, maxW / ASPECTO_CARTA);
  const width = height * ASPECTO_CARTA;
  return { x: (preview.width - width) / 2, y: (preview.height - height) / 2, width, height };
}

/** Converte a moldura (coordenadas do preview) em pixels da foto, inteiros e dentro dos limites. */
export function recorteNaFoto(moldura: Retangulo, preview: Tamanho, foto: Tamanho): Retangulo {
  const sx = foto.width / preview.width;
  const sy = foto.height / preview.height;
  const x = Math.max(0, Math.round(moldura.x * sx));
  const y = Math.max(0, Math.round(moldura.y * sy));
  return {
    x,
    y,
    width: Math.min(foto.width - x, Math.round(moldura.width * sx)),
    height: Math.min(foto.height - y, Math.round(moldura.height * sy)),
  };
}

export type Vetor = { x: number; y: number; z: number };

/**
 * Ângulo entre a gravidade medida e a posição de referência. Sem `ref`, a referência é o celular
 * deitado (eixo z, de frente ou de costas = 0). Com `ref` (vetor medido ao calibrar), mede o desvio
 * daquela posição, o que absorve o desvio do sensor e o ressalto da câmera.
 */
export function inclinacaoGraus(g: Vetor, ref?: Vetor): number {
  const r = ref ?? { x: 0, y: 0, z: g.z < 0 ? -1 : 1 };
  const norma = Math.hypot(g.x, g.y, g.z) * Math.hypot(r.x, r.y, r.z);
  if (norma === 0) return 90;
  const cos = (g.x * r.x + g.y * r.y + g.z * r.z) / norma;
  return (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
}

export const LIMITE_MOVIMENTO_G = 0.04; // ponytail: chute inicial; ajustar na validação se travar demais ou deixar tremer
export const LEITURAS_PARADO = 5; // 5 leituras a cada 100 ms = meio segundo sem balançar

/** Celular parado: nenhuma variação entre leituras consecutivas (em g) passa do limite. */
export function parado(leituras: Vetor[], limite = LIMITE_MOVIMENTO_G): boolean {
  if (leituras.length < LEITURAS_PARADO) return false;
  for (let i = 1; i < leituras.length; i++) {
    const a = leituras[i - 1];
    const b = leituras[i];
    if (Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z) > limite) return false;
  }
  return true;
}

/** Entre os tamanhos "LxA" que a câmera oferece, o de maior resolução na proporção 4:3 (paisagem). */
export function maiorTamanho43(tamanhos: string[]): string | undefined {
  let melhor: { texto: string; area: number } | undefined;
  for (const texto of tamanhos) {
    const m = /^(\d+)x(\d+)$/.exec(texto.trim());
    if (!m) continue;
    const [l, a] = [Number(m[1]), Number(m[2])];
    if (Math.abs(l / a - 4 / 3) > 0.01) continue;
    if (!melhor || l * a > melhor.area) melhor = { texto: texto.trim(), area: l * a };
  }
  return melhor?.texto;
}

export const INTERVALO_AUTO_S = 10;

/**
 * Um passo (1 s) da captura automática. Quando a contagem chega a 0 só dispara se o celular estiver
 * reto e parado; senão espera em 0 e dispara assim que ficar pronto (não pula a captura).
 */
export const INTERVALO_MIN_S = 3; // disparo + recorte levam ~1 s; abaixo disso a contagem não fecha
export const INTERVALO_MAX_S = 60;

export function passoAuto(
  restante: number,
  pronto: boolean,
  intervalo = INTERVALO_AUTO_S,
): { restante: number; disparar: boolean } {
  const r = Math.max(0, restante - 1);
  if (r === 0 && pronto) return { restante: intervalo, disparar: true };
  return { restante: r, disparar: false };
}

/** cap_AAAAMMDD_HHMMSS_NNN.jpg, único por captura. */
export function nomeCaptura(data: Date, n: number): string {
  const p = (v: number, t = 2) => String(v).padStart(t, '0');
  const dia = `${data.getFullYear()}${p(data.getMonth() + 1)}${p(data.getDate())}`;
  const hora = `${p(data.getHours())}${p(data.getMinutes())}${p(data.getSeconds())}`;
  return `cap_${dia}_${hora}_${p(n, 3)}.jpg`;
}
