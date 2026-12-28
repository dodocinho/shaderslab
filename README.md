## Reaprendendo shaders

Dessa vez com three.js

![Shine on You](./public/output.gif)

# Shaders Lab

Laboratório de shaders de câmera em React Three Fiber + GLSL.

```sh
npm ci
npm run dev
npm run build
node tests/check-flow.mjs
```

Em Linux com EGL/GLESv2 disponível, `python tests/check-shaders-egl.py` compila, vincula e testa os cinco fragment shaders de fluxo com imagens sintéticas.

## Optical Flow, Mapa de calor, Advecção e Viscosidade

Os quatro modos compartilham um pipeline de render targets em resolução proporcional à câmera (até 480 pixels por eixo maior). As texturas de captura alternam a cada novo frame de vídeo. A fonte padrão é Luminosidade. Contorno aplica Sobel como alternativa. A visualização dos vetores interpola e suaviza o deslocamento antes de calcular a cor. Lucas–Kanade local estima deslocamentos no plano da imagem; R/G codificam velocidade com sinal e B guarda a magnitude normalizada. No modo Optical Flow, a cor indica direção e o brilho intensidade. No modo Mapa de calor, a magnitude injeta energia em dois buffers de temperatura alternados, com difusão de quatro vizinhos e resfriamento exponencial. No modo Advecção, o campo de velocidade transporta a temperatura pelo método semi-Lagrangiano antes da difusão, injeção e resfriamento. A temperatura usa dois canais de 8 bits para guardar aproximadamente 16 bits. Os controles estão no Leva e a seleção por ícones usa o mesmo estado do dropdown.

No modo Viscosidade, um fragment shader separado multiplica a velocidade de advecção por `mix(mobilidadeFria, mobilidadeQuente, pow(smoothstep(Tsolido, Tliquido, T), curva))`. A faixa de fusão, as duas mobilidades e a curva são ajustáveis em tempo real. O aporte de calor não depende da mobilidade, permitindo reaquecer regiões frias. Mobilidade fria zero bloqueia o transporte para destinos frios até que aqueçam; difusão e resfriamento continuam ativos. A Advecção original não é alterada. Não há ainda campo de velocidade persistente, conservação de massa ou solidificação física: trata-se de resistência térmica ao transporte.

Esta é uma primeira aproximação de movimento e calor, não um solver completo de Navier–Stokes. Lucas–Kanade local não é ideal para grandes deslocamentos ou regiões sem textura. Ao trocar de modo, os buffers são reinicializados, mas os ajustes permanecem durante a sessão. Advecção é o modo inicial. A opção de espelhamento horizontal, ativa por padrão, inverte a visualização de todos os shaders, incluindo a direção representada pelas cores do Optical Flow. A câmera é processada no dispositivo; nenhum frame é enviado ao servidor.

O código-fonte também é mantido no repositório dodocinho/shaderslab.

## Diagnóstico de GPU

O botão GPU mostra o contexto ativo, o renderer informado pelo navegador, a versão do GLSL, os erros de criação/compilação e a perda de contexto, sem enviar dados. O modo leve limita o DPR a 1; reiniciar o render recria a câmera e o contexto sem alterar os controles. O renderer pode ser mascarado por proteção de privacidade.

### Compatibilidade de vídeo e GPU

A câmera usa um elemento de vídeo explícito, com autoplay mudo, feedback de reprodução e atualização manual da textura quando o relógio de vídeo avança. O OrbitControls mantém o alvo no plano de vídeo. O painel GPU permite mostrar a câmera sem shader e exibe dimensões, readyState, tempo e contadores de captura. A viscosidade utiliza grade de até 256px e simulação de até 30 Hz, com difusão aproximada de quatro vizinhos (não bilinear); o modo leve limita qualquer simulação a 192px.
