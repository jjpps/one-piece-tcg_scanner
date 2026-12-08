import { useEffect, useState } from 'react';
import { ActivityIndicator, Button, StyleSheet, Text, TextInput, View } from 'react-native';
import { consultarStatus, urlBase } from '../lib/api';
import { carregarConexao, salvarConexao } from '../lib/conexao';

export default function Conexao({ onConectado }: { onConectado: (base: string) => void }) {
  const [ip, setIp] = useState('');
  const [porta, setPorta] = useState('5000');
  const [testando, setTestando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);

  useEffect(() => {
    carregarConexao().then((c) => {
      setIp(c.ip);
      setPorta(c.porta);
    });
  }, []);

  const conectar = async () => {
    if (!ip.trim() || !porta.trim()) {
      setErro('Informe o IP e a porta.');
      return;
    }
    setTestando(true);
    setErro(null);
    const base = urlBase(ip, porta);
    try {
      await consultarStatus(base);
      await salvarConexao({ ip: ip.trim(), porta: porta.trim() });
      onConectado(base);
    } catch (e) {
      setErro(`Não consegui falar com ${base}. Confira o IP, a porta e se o celular está na mesma rede.\n(${String(e)})`);
    } finally {
      setTestando(false);
    }
  };

  return (
    <View style={styles.tela}>
      <Text style={styles.titulo}>Backend</Text>
      <Text style={styles.rotulo}>IP do computador</Text>
      <TextInput
        style={styles.campo}
        value={ip}
        onChangeText={(t) => setIp(t.replace(/,/g, '.').replace(/[^0-9.]/g, ''))}
        placeholder="192.168.0.10"
        placeholderTextColor="#666"
        keyboardType="decimal-pad"
        autoCapitalize="none"
        autoCorrect={false}
      />
      <Text style={styles.rotulo}>Porta</Text>
      <TextInput style={styles.campo} value={porta}
        onChangeText={(t) => setPorta(t.replace(/\D/g, ''))}
        keyboardType="number-pad"
      />
      {testando ? <ActivityIndicator size="large" /> : <Button title="Conectar" onPress={conectar} />}
      {erro && <Text style={styles.erro}>{erro}</Text>}
    </View>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: '#111', padding: 24, justifyContent: 'center', gap: 10 },
  titulo: { color: '#fff', fontSize: 22, marginBottom: 8 },
  rotulo: { color: '#aaa', fontSize: 13 },
  campo: { backgroundColor: '#222', color: '#fff', borderRadius: 6, padding: 12, fontSize: 18 },
  erro: { color: '#e74c3c', marginTop: 8 },
});
