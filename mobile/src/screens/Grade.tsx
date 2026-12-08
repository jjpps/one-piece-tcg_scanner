import { Button, Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Captura } from '../lib/lote';

type Props = {
  itens: Captura[];
  onVoltar: () => void;
  onApagar: (id: number) => void;
  onRefazer: (id: number) => void;
  onEnviar: () => void;
};

export default function Grade({ itens, onVoltar, onApagar, onRefazer, onEnviar }: Props) {
  return (
    <View style={styles.tela}>
      <Text style={styles.titulo}>Conferência ({itens.length})</Text>
      <ScrollView contentContainerStyle={styles.grade}>
        {itens.length === 0 && <Text style={styles.vazio}>Nenhuma captura no lote.</Text>}
        {itens.map((c) => (
          <View key={c.id} style={styles.item}>
            <Image source={{ uri: c.uri }} style={styles.foto} />
            <Text style={styles.nome} numberOfLines={1}>
              {c.nome}
            </Text>
            <View style={styles.acoes}>
              <Button title="Refazer" onPress={() => onRefazer(c.id)} />
              <Button title="Apagar" color="#e74c3c" onPress={() => onApagar(c.id)} />
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={styles.rodape}>
        <Button title="Voltar à câmera" onPress={onVoltar} />
        <Button title="Enviar tudo" disabled={itens.length === 0} onPress={onEnviar} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: '#111', paddingTop: 48 },
  titulo: { color: '#fff', fontSize: 20, textAlign: 'center', marginBottom: 12 },
  grade: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-around', paddingHorizontal: 8 },
  vazio: { color: '#aaa', marginTop: 40 },
  item: { width: '46%', marginBottom: 16, alignItems: 'center' },
  foto: { width: '100%', aspectRatio: 63 / 88, borderRadius: 4, backgroundColor: '#222' },
  nome: { color: '#aaa', fontSize: 10, marginVertical: 4 },
  acoes: { flexDirection: 'row', gap: 8 },
  rodape: { flexDirection: 'row', justifyContent: 'space-around', padding: 12, borderTopWidth: 1, borderTopColor: '#333' },
});
