import AsyncStorage from '@react-native-async-storage/async-storage';

export type Conexao = { ip: string; porta: string };
const CHAVE = 'conexao';
export const padrao: Conexao = { ip: '', porta: '5000' };

export async function carregarConexao(): Promise<Conexao> {
  try {
    const bruto = await AsyncStorage.getItem(CHAVE);
    return bruto ? { ...padrao, ...JSON.parse(bruto) } : padrao;
  } catch {
    return padrao; // sem armazenamento, só perde o preenchimento automático
  }
}

export async function salvarConexao(c: Conexao): Promise<void> {
  try {
    await AsyncStorage.setItem(CHAVE, JSON.stringify(c));
  } catch {
    /* não impede o uso */
  }
}
