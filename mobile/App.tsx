import { StatusBar } from 'expo-status-bar';
import { useState } from 'react';
import { adicionar, loteVazio, remover, removerEnviadas, substituir } from './src/lib/lote';
import Camera from './src/screens/Camera';
import Conexao from './src/screens/Conexao';
import Envio from './src/screens/Envio';
import Grade from './src/screens/Grade';

export default function App() {
  const [lote, setLote] = useState(loteVazio);
  const [tela, setTela] = useState<'conexao' | 'camera' | 'grade' | 'envio'>('conexao');
  const [base, setBase] = useState('');
  const [refazendo, setRefazendo] = useState<number | null>(null); // id da captura a substituir

  return (
    <>
      {tela === 'conexao' && (
        <Conexao
          onConectado={(b) => {
            setBase(b);
            setTela('camera');
          }}
        />
      )}
      {tela === 'camera' && (
        <Camera
          quantidade={lote.itens.length}
          ultima={lote.itens[lote.itens.length - 1]}
          refazendo={refazendo !== null}
          onCapturar={(foto) => {
            if (refazendo !== null) {
              setLote((l) => substituir(l, refazendo, foto));
              setRefazendo(null);
              setTela('grade');
            } else {
              setLote((l) => adicionar(l, foto));
            }
          }}
          onGrade={() => {
            setRefazendo(null);
            setTela('grade');
          }}
        />
      )}
      {tela === 'grade' && (
        <Grade
          itens={lote.itens}
          onVoltar={() => setTela('camera')}
          onApagar={(id) => setLote((l) => remover(l, id))}
          onRefazer={(id) => {
            setRefazendo(id);
            setTela('camera');
          }}
          onEnviar={() => setTela('envio')}
        />
      )}
      {tela === 'envio' && (
        <Envio
          base={base}
          itens={lote.itens}
          onAceitas={(nomes) => setLote((l) => removerEnviadas(l, nomes))}
          onVoltar={() => setTela('grade')}
        />
      )}
      <StatusBar style="light" />
    </>
  );
}
