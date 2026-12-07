import { CameraView, useCameraPermissions } from 'expo-camera';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { Accelerometer } from 'expo-sensors';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  Button,
  Image,
  LayoutChangeEvent,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import {
  INTERVALO_AUTO_S,
  INTERVALO_MAX_S,
  INTERVALO_MIN_S,
  LIMITE_INCLINACAO_GRAUS,
  Tamanho,
  Vetor,
  LEITURAS_PARADO,
  inclinacaoGraus,
  maiorTamanho43,
  molduraNaPreview,
  parado,
  passoAuto,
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

type Modo = 'unica' | 'auto';

// Fora do componente para sobreviver à ida à grade (a câmera é desmontada).
// ponytail: só em memória; persistir (AsyncStorage) se incomodar recalibrar/reconfigurar a cada abertura do app
let referencia: Vetor | undefined;
let config: { modo: Modo; intervalo: number } = { modo: 'unica', intervalo: INTERVALO_AUTO_S };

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
  const [modo, setModoEstado] = useState<Modo>(config.modo);
  const [intervalo, setIntervaloEstado] = useState(config.intervalo);
  const [configAberta, setConfigAberta] = useState(false);

  const setModo = (m: Modo) => {
    config = { ...config, modo: m };
    setModoEstado(m);
  };
  const setIntervalo = (s: number) => {
    const v = Math.min(INTERVALO_MAX_S, Math.max(INTERVALO_MIN_S, s));
    config = { ...config, intervalo: v };
    setIntervaloEstado(v);
  };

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

  // Captura automática: a cada segundo um passo da contagem; o disparo usa o estado mais recente via ref.
  const [auto, setAuto] = useState(false);
  const [restante, setRestante] = useState(intervalo);
  const disparo = useRef({ pronto: false, fn: () => {} });

  useEffect(() => {
    if (!auto) return;
    let r = intervalo;
    setRestante(r);
    const id = setInterval(() => {
      const p = passoAuto(r, disparo.current.pronto, intervalo);
      r = p.restante;
      setRestante(r);
      if (p.disparar) disparo.current.fn();
    }, 1000);
    return () => clearInterval(id); // também para ao sair da tela (ex.: "Ver lote")
  }, [auto, intervalo]);

  // Tela acesa enquanto a automática roda; desliga ao parar ou ao sair da câmera.
  useEffect(() => {
    if (!auto) return;
    activateKeepAwakeAsync('captura-auto');
    return () => {
      deactivateKeepAwake('captura-auto');
    };
  }, [auto]);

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
      setAuto(false); // não fica disparando em loop se algo está quebrado
      Alert.alert('Falha na captura', String(e));
    } finally {
      setTirando(false);
    }
  };
  disparo.current = { pronto: !!moldura && reto && firme && !tirando, fn: tirar };

  const pronto = reto && firme;
  const modoAuto = modo === 'auto' && !refazendo; // ao refazer, sempre captura única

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
        <View style={styles.selo}>
          <Text style={styles.seloTexto}>
            {refazendo ? 'Refazendo' : `${quantidade} ${quantidade === 1 ? 'captura' : 'capturas'}`}
          </Text>
        </View>
        <TouchableOpacity
          style={styles.engrenagem}
          onPress={() => {
            setAuto(false);
            setConfigAberta(true);
          }}
        >
          <Text style={styles.engrenagemTexto}>⚙</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.painel}>
        <View style={styles.status}>
          <Text style={[styles.chip, { color: reto ? '#2ecc71' : '#e74c3c' }]}>
            {inclinacao.toFixed(1)}° {reto ? 'reto' : `máx. ${LIMITE_INCLINACAO_GRAUS}°`}
          </Text>
          <Text style={[styles.chip, { color: firme ? '#2ecc71' : '#f1c40f' }]}>
            {firme ? 'parado' : 'segure firme'}
          </Text>
          <TouchableOpacity onPress={calibrar}>
            <Text style={[styles.chip, styles.link]}>calibrar</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.acao}>
          {modoAuto ? (
            <>
              <TouchableOpacity
                style={[styles.botaoGrande, auto ? styles.parar : styles.iniciar]}
                onPress={() => setAuto(!auto)}
              >
                <Text style={styles.botaoGrandeTexto}>{auto ? 'Parar captura automática' : 'Iniciar captura automática'}</Text>
              </TouchableOpacity>
              <Text style={styles.pequeno}>
                {auto
                  ? restante > 0
                    ? `Próxima em ${restante}s`
                    : 'Aguardando ficar reto e parado…'
                  : `Uma foto a cada ${intervalo} s`}
              </Text>
            </>
          ) : (
            <>
              <TouchableOpacity
                style={[styles.disparo, (!pronto || tirando) && styles.disparoOff]}
                disabled={!pronto || tirando}
                onPress={tirar}
              />
              <Text style={styles.pequeno}>{tirando ? 'Salvando…' : 'Captura única'}</Text>
            </>
          )}
        </View>

        <View style={styles.rodape}>
          <TouchableOpacity style={styles.botaoLote} onPress={onGrade}>
            <Text style={styles.botaoLoteTexto}>{refazendo ? 'Cancelar' : `Ver lote (${quantidade})`}</Text>
          </TouchableOpacity>
          {ultima && (
            <View style={styles.ultima}>
              <Image source={{ uri: ultima.uri }} style={styles.miniatura} />
              <Text style={styles.pequeno}>
                {ultima.width}×{ultima.height}
              </Text>
            </View>
          )}
        </View>
        <Text style={styles.minusculo}>Resolução: {tamanho ?? 'padrão da câmera'}</Text>
      </View>

      <Modal visible={configAberta} transparent animationType="fade" onRequestClose={() => setConfigAberta(false)}>
        <View style={styles.fundoModal}>
          <View style={styles.cartao}>
            <Text style={styles.titulo}>Configurações</Text>

            <Text style={styles.rotulo}>Modo de captura</Text>
            <View style={styles.segmentos}>
              {(['unica', 'auto'] as const).map((m) => (
                <TouchableOpacity
                  key={m}
                  style={[styles.segmento, modo === m && styles.segmentoAtivo]}
                  onPress={() => setModo(m)}
                >
                  <Text style={[styles.segmentoTexto, modo === m && styles.segmentoTextoAtivo]}>
                    {m === 'unica' ? 'Única' : 'Automática'}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={[styles.rotulo, modo !== 'auto' && styles.desativado]}>Intervalo da automática</Text>
            <View style={[styles.stepper, modo !== 'auto' && styles.desativado]}>
              <TouchableOpacity style={styles.passo} onPress={() => setIntervalo(intervalo - 1)}>
                <Text style={styles.passoTexto}>−</Text>
              </TouchableOpacity>
              <Text style={styles.valor}>{intervalo} s</Text>
              <TouchableOpacity style={styles.passo} onPress={() => setIntervalo(intervalo + 1)}>
                <Text style={styles.passoTexto}>+</Text>
              </TouchableOpacity>
            </View>
            <Text style={styles.minusculo}>
              De {INTERVALO_MIN_S} a {INTERVALO_MAX_S} s
            </Text>

            <Button title="Fechar" onPress={() => setConfigAberta(false)} />
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  tela: { flex: 1, backgroundColor: '#000' },
  centro: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000', gap: 12, padding: 24 },
  previewBox: { width: '100%', aspectRatio: 3 / 4, marginTop: 40, overflow: 'hidden' },
  sombra: { position: 'absolute', backgroundColor: 'rgba(0,0,0,0.55)' },
  moldura: { position: 'absolute', borderWidth: 3, borderRadius: 6 },
  selo: {
    position: 'absolute',
    top: 10,
    left: 10,
    backgroundColor: 'rgba(0,0,0,0.6)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 5,
  },
  seloTexto: { color: '#fff', fontSize: 13, fontWeight: '600' },
  engrenagem: {
    position: 'absolute',
    top: 8,
    right: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  engrenagemTexto: { color: '#fff', fontSize: 22 },
  painel: { flex: 1, alignItems: 'center', justifyContent: 'space-evenly', paddingHorizontal: 16 },
  status: { flexDirection: 'row', gap: 16, alignItems: 'center' },
  chip: { fontSize: 14, fontWeight: '600' },
  link: { color: '#5dade2', textDecorationLine: 'underline' },
  acao: { alignItems: 'center', gap: 6 },
  botaoGrande: { paddingVertical: 14, paddingHorizontal: 28, borderRadius: 30 },
  iniciar: { backgroundColor: '#2e86de' },
  parar: { backgroundColor: '#e74c3c' },
  botaoGrandeTexto: { color: '#fff', fontSize: 16, fontWeight: '700' },
  disparo: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#fff', borderWidth: 4, borderColor: '#888' },
  disparoOff: { opacity: 0.3 },
  rodape: { flexDirection: 'row', alignItems: 'center', gap: 16 },
  botaoLote: { borderWidth: 1, borderColor: '#888', borderRadius: 20, paddingVertical: 8, paddingHorizontal: 18 },
  botaoLoteTexto: { color: '#fff', fontSize: 14 },
  ultima: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  miniatura: { width: 36, height: 50, borderRadius: 3 },
  texto: { color: '#fff', fontSize: 16 },
  pequeno: { color: '#ccc', fontSize: 12 },
  minusculo: { color: '#777', fontSize: 11 },
  fundoModal: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', alignItems: 'center', justifyContent: 'center', padding: 24 },
  cartao: { width: '100%', backgroundColor: '#1c1c1e', borderRadius: 16, padding: 20, gap: 10 },
  titulo: { color: '#fff', fontSize: 20, fontWeight: '700', marginBottom: 4 },
  rotulo: { color: '#ccc', fontSize: 13, marginTop: 8 },
  desativado: { opacity: 0.35 },
  segmentos: { flexDirection: 'row', gap: 8 },
  segmento: { flex: 1, paddingVertical: 12, borderRadius: 10, borderWidth: 1, borderColor: '#555', alignItems: 'center' },
  segmentoAtivo: { backgroundColor: '#2e86de', borderColor: '#2e86de' },
  segmentoTexto: { color: '#ccc', fontSize: 15 },
  segmentoTextoAtivo: { color: '#fff', fontWeight: '700' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 24 },
  passo: { width: 48, height: 48, borderRadius: 24, borderWidth: 1, borderColor: '#555', alignItems: 'center', justifyContent: 'center' },
  passoTexto: { color: '#fff', fontSize: 26 },
  valor: { color: '#fff', fontSize: 22, fontWeight: '700', minWidth: 70, textAlign: 'center' },
});
