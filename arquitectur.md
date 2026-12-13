# Arquitectura do jogo

Este documento descreve a arquitetura atual do protótipo Corrida 3D e a comunicação entre os módulos de renderização, simulação e interface.

## Visão geral

```text
index.html
    └── src/main.js
        ├── importa src/style.css
        └── cria Game(#app)
            ├── GameScene (Three.js)
            │   ├── spline e geometria da pista
            │   ├── cenário e minimapa
            │   └── EffectComposer
            ├── VehiclePhysics (Cannon-es)
            │   ├── recebe spline e barreiras da GameScene
            │   └── devolve estado físico do veículo
            ├── modelo GLB e efeitos do carro
            ├── controlos, HUD, câmara e áudio
            └── ciclo de atualização e renderização
```

## Módulos

### `index.html` e `src/main.js`

`index.html` define a página, metadados e o elemento `#app`. `src/main.js` importa os estilos, confirma que o elemento existe e instancia `Game`. A aplicação falha explicitamente se o contentor principal não estiver presente.

### `src/style.css`

Define o preenchimento do ecrã, as fontes, a paleta e a disposição do HUD. O canvas ocupa a janela inteira; o HUD sobrepõe-se ao canvas, e apenas os controlos interativos — como o botão de áudio — recebem eventos de ponteiro.

### `src/game/Game.js`

É o coordenador da aplicação. Cria `GameScene` e `VehiclePhysics`, fornecendo à física a spline da pista e a lista de barreiras da cena. Também:

- mantém os estados do teclado e trata aceleração, travagem e direção;
- carrega o GLB do carro e mantém o grupo visual sincronizado com o chassis físico;
- cria o HUD, minimapa, chuva e partículas de spray;
- atualiza a câmara de perseguição, a câmara elevada e a vista frontal;
- controla o áudio sintetizado através da Web Audio API;
- atualiza velocidade, distância, volta e indicadores da interface;
- executa o ciclo de atualização através de `renderer.setAnimationLoop`.

O GLB é colocado dentro de um grupo visual separado. A vibração de arranque modifica apenas esse grupo, preservando a posição e a orientação do corpo Cannon-es.

### `src/game/Scene.js`

`GameScene` constrói a cena Three.js e exporta `createTrackCurve()`, a fonte partilhada do traçado fechado. A spline é usada para:

- gerar a superfície da estrada, as bermas e as marcações;
- posicionar os guardrails e produzir a lista de colisores estáticos;
- distribuir os elementos ambientais ao longo do circuito;
- converter posições e distância percorrida para coordenadas do minimapa.

A cena também configura o ambiente de reflexos com `PMREMGenerator`, mapas procedurais de superfície, iluminação, nevoeiro, cenário industrial e as instâncias repetidas. O método `render()` entrega a imagem ao compositor; `resize()` atualiza as dimensões da câmara e do renderer.

### `src/game/Physics.js`

`VehiclePhysics` é responsável exclusivamente pela simulação Cannon-es. Recebe a spline para determinar a posição e orientação iniciais do carro, e os colisores estáticos fornecidos pela cena. Cria o mundo, o solo, o chassis e um `CANNON.RaycastVehicle` com quatro rodas.

Em cada atualização, acumula o tempo e avança o mundo em passos fixos de 1/60 s, limitados a três passos por chamada. A aplicação dos controlos e as assistências de condução incluem:

- tração traseira e limites de velocidade para a frente e para trás;
- resposta progressiva do motor e travão-motor;
- direção interpolada com limite de taxa dependente da velocidade;
- aderência traseira variável para permitir drift controlável;
- recuperação lateral e limite de guinada para reduzir rotações abruptas.

O método `update()` devolve posição, orientação, velocidade, direção e os indicadores de derrapagem. `Game.js` usa esse estado para posicionar o modelo e atualizar a interface e os efeitos.

### `src/game/EffectComposer.js`

`createEffectComposer(renderer, scene, camera)` configura a cadeia de pós-processamento:

1. `RenderPass` renderiza a cena;
2. `UnrealBloomPass` aplica bloom subtil às fontes luminosas;
3. `OutputPass` produz a imagem final.

O tone mapping ACES é configurado no renderer em `Scene.js`, e não como um passe separado do compositor.

### `src/assets/glb/cyberpunk_car.glb`

Modelo visual carregado de forma assíncrona pelo `GLTFLoader` em `Game.js`. Enquanto o carregamento não termina, é apresentado um modelo provisório. Se o carregamento falhar, o erro é registado e apresentado na interface.

## Fluxo por frame

1. `Game.update()` calcula o intervalo de tempo desde o frame anterior e lê as teclas pressionadas.
2. `VehiclePhysics.update()` avança a simulação em passos fixos e devolve o estado físico atual.
3. `Game` sincroniza posição e orientação do grupo do carro com o chassis; os efeitos de vibração permanecem no subgrupo visual.
4. Chuva, spray, câmara, áudio e HUD são atualizados com o novo estado.
5. `GameScene.render()` renderiza através do `EffectComposer`.

## Responsabilidades e dependências

- A física não cria nem posiciona malhas Three.js; recebe apenas dados geométricos simples dos colisores.
- A cena é a fonte de verdade para o traçado: minimapa, pista e barreiras visuais derivam da mesma spline.
- `Game.js` integra os módulos e traduz o estado da física para apresentação e controlos.
- O estado do carro visual não substitui nem altera a simulação Cannon-es.

## Extensões futuras

O HUD inclui marcadores rivais e valores demonstrativos de posição, mas ainda não existe simulação de adversários, classificação competitiva ou validação de voltas por checkpoints. Novos sistemas de jogo devem preservar a separação entre a cena, a simulação física e a coordenação/interface.
