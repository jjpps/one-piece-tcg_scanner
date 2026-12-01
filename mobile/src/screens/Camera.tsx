import { CameraView, useCameraPermissions } from 'expo-camera';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Accelerometer } from 'expo-sensors';
import { useEffect, useRef, useState } from 'react';
import { Alert, Button, Image, LayoutChangeEvent, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import {
  LIMITE_INCLINACAO_GRAUS,
  Tamanho,
  Vetor,
  LEITURAS_PARADO,
  inclinacaoGraus,
  maiorTamanho43,
  molduraNaPreview,
  parado,
  recorteNaFoto,
} from '../lib/captura';
import { Captura, DadosFoto } from '../lib/lote';

type Props = {
  quantidade: number;
  ultima?: Captura;
  refazendo: boolean;
  onCapturar: (foto: DadosFoto) => void;
  onGrade: () => void;
};

// Fora do componente para sobreviver à ida à grade (a câmera é desmontada).
// ponytail: só em memória; persistir (AsyncStorage) se incomodar recalibrar a cada abertura do app
let referencia: Vetor | undefined;

export default function Camera({ quantidade, ultima, refazendo, onCapturar, onGrade }: Props) {
  const [permissao, pedirPermissao] = useCameraPermissions();
  const camera = useRef<CameraView>(null);
  const [preview, setPreview] = useState<Tamanho | null>(null);
  const [inclinacao, setInclinacao] = useState(90);
  const [tirando, setTirando] = useState(false);
  const [firme, setFirme] = useState(false);
  const [tamanho, setTamanho] = useState<string | undefined>(undefined);
  const ultimaLeitura = useRef<Vetor | undefined>(undefined);
  const recentes = useRef<Vetor[]>([]);

  useEffect(() => {
    Accelerometer.setUpdateInterval(100);
    const sub = Accelerometer.addListener((d) => {
      ultimaLeitura.current = d;
      setInclinacao(inclinacaoGraus(d, referencia));
      recentes.current = [...recentes.current, d].slice(-LEITURAS_PARADO);
      setFirme(parado(recentes.current));
    });
    return () => sub.remove();
  }, []);

  // Sem escolher, a câmera pode usar uma resolução menor que a máxima; pega a maior 4:3.
  const aoFicarPronta = async () => {
    try {
      const lista = await camera.current?.getAvailablePictureSizesAsync();
      setTamanho(lista ? maiorTamanho43(lista) : undefined);
    } catch {
      /* mantém o padrão da câmera */
    }
  };

  const calibrar = () => {
    referencia = ultimaLeitura.current;
  };

  if (!permissao) return <View style={styles.centro} />;
  if (!permissao.granted) {
    return (
      <View style={styles.centro}>
        <Text style={styles.texto}>O app precisa da câmera para fotografar as cartas.</Text>
        <Button title="Permitir câmera" onPress={pedirPermissao} />
      </View>
    );
  }

  const reto = inclinacao <= LIMITE_INCLINACAO_GRAUS;
  const moldura = preview ? molduraNaPreview(preview) : null;

  const aoMedir = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setPreview({ width, height });
  };

  const tirar = async () => {
    if (!camera.current || !preview || !moldura || !reto || !firme || tirando) return;
    setTirando(true);
    try {
      // o toque no botão balança o celular; espera a mão assentar antes de disparar
      await new Promise((r) => setTimeout(r, 400));
      const foto = await camera.current.takePictureAsync({ quality: 1 });
      // lê a foto já com a orientação aplicada para ter as dimensões reais
      const inteira = await ImageManipulator.manipulate(foto.uri).renderAsync();
      const r = recorteNaFoto(moldura, preview, { width: inteira.width, height: inteira.height });
      const recorte = await ImageManipulator.manipulate(inteira)
        .crop({ originX: r.x, originY: r.y, width: r.width, height: r.height })
        .renderAsync();
      const salvo = await recorte.saveAsync({ format: SaveFormat.JPEG, compress: 0.9 });
      onCapturar({ uri: salvo.uri, width: salvo.width, height: salvo.height });
    } catch (e) {
      Alert.alert('Falha na captura', String(e));
    } finally {
      setTirando(false);
    }
  };

  return (
    <View style={styles.tela}>
      {/* 4:3 faz o preview ocupar exatamente a área da foto */}
      <View style={styles.previewBox} onLayout={aoMedir}>
        <CameraView
          ref={camera}
          style={StyleSheet.absoluteFill}
          facing="back"
          ratio="4:3"
          pictureSize={tamanho}
          onCameraReady={aoFicarPronta}
        />
        {moldura && (
          <>
            <View style={[styles.sombra, { top: 0, left: 0, right: 0, height: moldura.y }]} />
            <View style={[styles.sombra, { top: moldura.y + moldura.height, left: 0, right: 0, bottom: 0 }]} />
            <View style={[styles.sombra, { top: moldura.y, left: 0, width: moldura.x, height: moldura.height }]} />
            <View style={[styles.sombra, { top: moldura.y, left: moldura.x + moldura.width, right: 0, height: moldura.height }]} />
            <View
              style={[
                styles.moldura,
                { left: moldura.x, top: moldura.y, width: moldura.width, height: moldura.height },
                { borderColor: reto ? '#2ecc71' : '#e74c3c' },
              ]}
            />
          </>
        )}
      </View>

      <View style={styles.painel}>
        <Text style={[styles.texto, { color: reto ? '#2ecc71' : '#e74c3c' }]}>
          Inclinação: {inclinacao.toFixed(1)}° {reto ? '(ok)' : `(máx. ${LIMITE_INCLINACAO_GRAUS}°)`}
        </Text>
        <Text style={[styles.texto, { color: firme ? '#2ecc71' : '#f1c40f' }]}>
          {firme ? 'Parado (ok)' : 'Segure firme…'}
        </Text>
        <Button title="Calibrar (celular reto agora)" onPress={calibrar} />
        <TouchableOpacity
          style={[styles.disparo, (!reto || !firme || tirando) && styles.disparoOff]}
          disabled={!reto || !firme || tirando}
          onPress={tirar}
        />
        <Text style={styles.pequeno}>Resolução: {tamanho ?? 'padrão da câmera'}</Text>
        <Text style={styles.texto}>{refazendo ? 'Refazendo uma captura' : `Capturas: ${quantidade}`}</Text>
        <Button title={refazendo ? 'Cancelar' : 'Ver lote'} onPress={onGrade} />
        {ultima && (
          <View style={styles.ultima}>
            <Image source={{ uri: ultima.uri }} style={styles.miniatura} />
            <Text style={styles.pequeno}>
              {ultima.nome}
              {'\n'}
              {ultima.width}×{ultima.height}
            </Text>
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: '#000' },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000', gap: 12, padding: 24 },
  previewBox: { width: '100%', aspectRatio: 3 / 4, marginTop: 40, overflow: 'hidden' },
  sombra: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.55)' },
  moldura: { position: 'absolute', borderWidth: 3, borderRadius: 6 },
  painel: { flex: 1, alignItems: 'center', justifyContent: 'space-evenly' },
  texto: { color: '#fff', fontSize: 16 },
  pequeno: { color: '#ccc', fontSize: 12 },
  disparo: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#fff', borderWidth: 4, borderColor: '#888' },
  disparoOff: { opacity: 0.3 },
  ultima: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  miniatura: { width: 44, height: 62, borderRadius: 3 },
});
