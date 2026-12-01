import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Button, ScrollView, StyleSheet, Text, View } from 'react-native';
import { RespostaUpload, Status, consultarStatus, enviarCapturas, terminou } from '../lib/api';
import { Captura } from '../lib/lote';

type Fase = 'checando' | 'bloqueado' | 'pronto' | 'enviando' | 'processando' | 'fim' | 'erro';

type Props = {
  base: string;
  itens: Captura[];
  onAceitas: (nomes: string[]) => void;
  onVoltar: () => void;
};

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

export default function Envio({ base, itens, onAceitas, onVoltar }: Props) {
  const [fase, setFase] = useState<Fase>('checando');
  const [mensagem, setMensagem] = useState('');
  const [status, setStatus] = useState<Status | null>(null);
  const [resposta, setResposta] = useState<RespostaUpload | null>(null);
  const vivo = useRef(true);

  useEffect(() => {
    vivo.current = true;
    return () => {
      vivo.current = false;
    };
  }, []);

  const checar = async () => {
    setFase('checando');
    try {
      const s = await consultarStatus(base);
      if (!vivo.current) return;
      if (s.processing) {
        setStatus(s);
        setFase('bloqueado');
      } else {
        setFase('pronto');
      }
    } catch (e) {
      if (!vivo.current) return;
      setMensagem(String(e));
      setFase('erro');
    }
  };

  useEffect(() => {
    checar();
  }, []);

  const enviar = async () => {
    setFase('enviando');
    try {
      const r = await enviarCapturas(base, itens);
      if (!vivo.current) return;
      setResposta(r);
      onAceitas(r.uploaded); // as aceitas passam a ser do backend; as rejeitadas continuam no lote
      if (r.uploaded.length === 0) {
        setFase('fim');
        return;
      }
      setFase('processando');
      let viu = false;
      for (let tentativas = 1; vivo.current; tentativas++) {
        await esperar(1000);
        const s = await consultarStatus(base);
        if (!vivo.current) return;
        setStatus(s);
        viu = viu || s.processing;
        if (terminou(s, viu, tentativas)) break;
      }
      if (vivo.current) setFase('fim');
    } catch (e) {
      if (!vivo.current) return;
      // falha de rede: o lote continua intacto e o reenvio é seguro (nomes estáveis)
      setMensagem(String(e));
      setFase('erro');
    }
  };

  return (
    <View style={styles.tela}>
      <Text style={styles.titulo}>Enviar {itens.length} captura(s)</Text>
      <Text style={styles.pequeno}>{base}</Text>

      {fase === 'checando' && <ActivityIndicator size="large" />}

      {fase === 'bloqueado' && (
        <>
          <Text style={styles.aviso}>
            O backend ainda está processando o envio anterior ({status?.current}/{status?.total}). Aguarde terminar.
          </Text>
          <Button title="Verificar de novo" onPress={checar} />
        </>
      )}

      {fase === 'pronto' && <Button title={`Enviar ${itens.length}`} onPress={enviar} disabled={itens.length === 0} />}

      {fase === 'enviando' && (
        <>
          <ActivityIndicator size="large" />
          <Text style={styles.texto}>Enviando…</Text>
        </>
      )}

      {fase === 'processando' && (
        <>
          <ActivityIndicator size="large" />
          <Text style={styles.texto}>
            Processando {status?.current ?? 0}/{status?.total ?? resposta?.total_uploaded ?? 0}
          </Text>
        </>
      )}

      {fase === 'fim' && (
        <ScrollView>
          <Text style={styles.ok}>Aceitas pelo backend: {resposta?.total_uploaded ?? 0}</Text>
          {status && (
            <Text style={status.errorCount ? styles.aviso : styles.texto}>
              Processadas: {status.current}/{status.total} · Com erro: {status.errorCount}
              {status.errorCount ? '\nCorrija na tela de revisão do sistema.' : ''}
            </Text>
          )}
          {resposta && resposta.errors.length > 0 && (
            <Text style={styles.erro}>
              Rejeitadas (continuam no lote):{'\n'}
              {resposta.errors.join('\n')}
            </Text>
          )}
        </ScrollView>
      )}

      {fase === 'erro' && (
        <>
          <Text style={styles.erro}>Falha: {mensagem}</Text>
          <Text style={styles.pequeno}>O lote continua intacto. Tente de novo.</Text>
          <Button title="Tentar de novo" onPress={checar} />
        </>
      )}

      <Button title="Voltar" onPress={onVoltar} disabled={fase === 'enviando'} />
    </View>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: '#111', padding: 24, justifyContent: 'center', gap: 14 },
  titulo: { color: '#fff', fontSize: 20, textAlign: 'center' },
  pequeno: { color: '#888', fontSize: 12, textAlign: 'center' },
  texto: { color: '#fff', fontSize: 16, textAlign: 'center' },
  ok: { color: '#2ecc71', fontSize: 16, textAlign: 'center', marginBottom: 8 },
  aviso: { color: '#f1c40f', fontSize: 16, textAlign: 'center' },
  erro: { color: '#e74c3c', fontSize: 14, marginTop: 8 },
});
