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

Em Linux com EGL/GLESv2 disponível, `python tests/check-shaders-egl.py` compila, vincula e testa os quatro fragment shaders de fluxo com imagens sintéticas.

## Optical Flow, Mapa de calor e Advecção

Os três modos compartilham um pipeline de render targets em resolução proporcional à câmera (até 480 pixels por eixo maior). As texturas de captura alternam a cada novo frame de vídeo. Por padrão, Sobel extrai o contorno da luminância antes da estimativa; a luminância direta permanece disponível para comparação. Lucas–Kanade local estima deslocamentos no plano da imagem; R/G codificam velocidade com sinal e B guarda a magnitude normalizada. No modo Optical Flow, a cor indica direção e o brilho intensidade. No modo Mapa de calor, a magnitude injeta energia em dois buffers de temperatura alternados, com difusão de quatro vizinhos e resfriamento exponencial. No modo Advecção, o campo de velocidade transporta a temperatura pelo método semi-Lagrangiano antes da difusão, injeção e resfriamento. A temperatura usa dois canais de 8 bits para guardar aproximadamente 16 bits. Os controles estão no Leva e a seleção por ícones usa o mesmo estado do dropdown.

Esta é uma primeira aproximação de movimento e calor, não um solver completo de Navier–Stokes. Lucas–Kanade local não é ideal para grandes deslocamentos ou regiões sem textura. Ao trocar de modo, os buffers são reinicializados, mas os ajustes permanecem durante a sessão. Advecção é o modo inicial. A opção de espelhamento horizontal, ativa por padrão, inverte a visualização de todos os shaders, incluindo a direção representada pelas cores do Optical Flow. A câmera é processada no dispositivo; nenhum frame é enviado ao servidor.

O código-fonte também é mantido no repositório dodocinho/shaderslab.
