# Spec: Captura móvel

## Objetivo

Padronizar a foto da carta que entra no sistema. A identificação (recorte com OpenCV + OCR do código) já é precisa, mas as fotos chegam com ângulos e cortes diferentes. Um app móvel em `mobile/` guia a captura para que toda foto chegue no mesmo enquadramento.

Termos: **Captura** e **Lote de capturas** (ver `GLOSSARY.md`).

## Fora de escopo

- Nenhuma alteração no backend. O app usa `POST /upload` e `GET /status` como estão.
- Sem detecção automática de bordas ao vivo, sem disparo automático, sem edição de imagem.
- Sem persistência do lote em disco, sem autenticação, sem publicação em loja (só APK debug).
- Sem código de métrica: o ganho é medido à mão (ver "Validação").

## Decisões

| Tema | Decisão |
|---|---|
| Local e stack | pasta `mobile/`, Expo (React Native), APK debug instalado no celular do usuário |
| Bibliotecas | `expo-camera`, `expo-sensors`, `expo-image-manipulator`, `expo-screen-orientation`, `@react-native-async-storage/async-storage` |
| Posição | carta deitada numa mesa, celular por cima, retrato travado |
| Moldura | retângulo fixo na proporção 63×88 mm sobre o vídeo ao vivo |
| Inclinação | disparo bloqueado enquanto a inclinação passar de 5° em relação à mesa |
| Imagem | recorte da moldura em resolução nativa, JPEG qualidade 0,9, sem redimensionar |
| Nome do arquivo | `cap_AAAAMMDD_HHMMSS_NNN.jpg`, único por captura (o backend sobrescreve nomes iguais) |
| Fluxo | tirar todas as fotos, conferir numa grade (apagar ou refazer), "Enviar tudo" |
| Lote | só em memória; perdido se o app fechar |
| Conexão | campos IP e porta, salvos no aparelho; o app monta `http://IP:porta` |
| HTTP | cleartext liberado apenas no build de debug |

## Contrato com o backend (já existente)

- As rotas ficam sob o prefixo `/api` (`http://IP:5000/api/...`), o mesmo que o frontend Angular usa.
- `POST /upload`: multipart, campo `images` repetido, extensões `.png`/`.jpg`/`.jpeg`. Resposta: `uploaded`, `errors`, `total_uploaded`. Dispara o processamento ao final.
- `GET /status`: `total`, `current`, `processing`, `anyErrors`, `errorCount`. O estado é global, não por upload, e não diz quais arquivos falharam.
- Um novo `POST /upload` durante um processamento zera o contador da execução em curso.

## Telas e comportamento

**1. Conexão**
- Dois campos, IP e porta, preenchidos com o último valor salvo.
- Botão "Testar" chama `GET /status`; sucesso libera a câmera, falha mostra o erro.

**2. Câmera**
- Vídeo ao vivo com a moldura sobreposta e o resto escurecido.
- Indicador de inclinação (verde dentro de 5°, vermelho fora); botão de disparar desabilitado no vermelho.
- Contador de capturas do lote e atalho para a grade.
- Ao disparar: foto na resolução nativa, recorte pela moldura, JPEG 0,9, nome único, entra no lote.

**3. Grade de conferência**
- Miniaturas do lote. Cada uma pode ser apagada ou refeita; "refazer" abre a câmera e substitui aquela captura no mesmo lugar.
- Botão "Enviar tudo".

**4. Envio**
- Antes de enviar, consulta `GET /status`. Se `processing` for `true`, bloqueia o botão com a mensagem "backend ainda processando o envio anterior".
- Um único `POST /upload` com todo o lote.
  - Falha de rede: o lote permanece intacto; o reenvio é seguro porque os nomes são estáveis.
  - Sucesso: as capturas aceitas saem do lote. As listadas em `errors` (extensão ou nome inválido) ficam no lote e o app mostra o motivo.
- Depois do POST, consulta `GET /status` em intervalo e mostra `current/total`. Quando `processing` virar `false`, mostra o `errorCount` final.
- Correção do que falhou no reconhecimento é feita na tela de revisão do Angular, como hoje.

## Estrutura de `mobile/`

```
mobile/
  app.json              # orientação retrato, permissão de câmera, cleartext no debug
  App.tsx               # navegação entre as 4 telas
  src/
    screens/            # Conexao, Camera, Grade, Envio
    lib/
      captura.ts        # cálculo do recorte e nome único
      api.ts            # status() e upload()
      lote.ts           # estado do lote em memória
```

Sem camadas além disso. `captura.ts` concentra a única lógica não trivial (recorte e inclinação) e leva um teste.

## Etapas de entrega

1. **Esqueleto Expo e build debug.** Projeto em `mobile/`, tela vazia rodando no celular via APK debug. Valida a cadeia de build antes de qualquer lógica.
2. **Câmera com moldura e bloqueio por inclinação.** Parte de maior risco técnico, e a mais importante para a qualidade da foto. Marco com resultado visível: tirar uma captura recortada e ver o arquivo.
3. **Lote e grade de conferência**, com apagar e refazer.
4. **Conexão e envio**: tela de IP e porta, checagem de `/status`, `POST /upload`, acompanhamento do progresso.
5. **Validação com cartas reais** e ajuste fino de moldura e limite de inclinação.

## Riscos

- **Recorte pela moldura:** a imagem da câmera tem outra proporção que a tela. O cálculo do recorte precisa converter as coordenadas da moldura na tela para pixels da foto. É o ponto mais fácil de errar e o primeiro a testar.
- **Limite de 5°:** pode ser rígido demais na prática. Deixar como constante única em `captura.ts` para ajustar na etapa 5.
- **Cleartext:** sem TLS, o Android bloqueia HTTP por padrão. Tem que estar habilitado no build de debug, senão o envio falha em silêncio.
- **Lote grande em um POST:** 50 capturas de cerca de 1 MB são 50 MB numa requisição. Aceitável numa rede local; se der timeout, dividir em partes.

## Validação

Escolher cerca de 30 cartas e fotografar cada uma duas vezes: pelo upload de arquivo, como hoje, e pelo app. Contar quantas o backend identifica sem cair em `ocr_failed` na revisão e comparar. Sem código de métrica.
