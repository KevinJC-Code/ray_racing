# Corrida 3D

## Objetivo do projeto

Este projeto é um protótipo de corrida 3D executado no navegador, num circuito industrial fechado com asfalto molhado, nevoeiro, chuva e uma câmara de perseguição.

O jogador pode acelerar, travar, fazer marcha-atrás e virar. O jogo também apresenta um HUD com velocidade, mudança, volta, posição e um mapa ilustrativo da pista.

## Direção visual e ideia do jogo

A visão é combinar a corrida de carros com uma atmosfera sombria e cinematográfica inspirada em *INSIDE*: cenários industriais e isolados, paleta de cores fria, neblina, chuva, luzes pontuais e sensação de mistério. A imagem partilhada como referência mostra uma estrada molhada à noite, cercada por estruturas industriais, com a corrida apresentada através de um HUD discreto.

A inspiração é visual e atmosférica; o projeto continua a ser um jogo de corrida, com identidade e conteúdo próprios.

## Tecnologias utilizadas

- **JavaScript (ES modules)** — lógica do jogo e interação.
- **Three.js** — criação e renderização da cena 3D no navegador.
- **Cannon-es** — suspensão, aderência, travagem e colisões com as barreiras em passos fixos.
- **EffectComposer** — composição cinematográfica com bloom e saída de cor ACES.
- **Vite** — servidor de desenvolvimento e processo de build.
- **HTML e CSS** — ponto de entrada da aplicação e apresentação do HUD.
- **Web Audio API** — sons sintetizados do motor, mudanças de marcha e travagem.
- **GLB / glTF** — formato do modelo 3D do carro carregado pelo `GLTFLoader` do Three.js.

## Estrutura atual de pastas

```text
rayracing/
├── index.html                 # Documento HTML e ponto de entrada da aplicação
├── package.json               # Dependências e comandos do projeto
├── package-lock.json          # Versões resolvidas das dependências
├── README.md                  # Esta documentação
├── src/
│   ├── main.js                # Inicialização da aplicação
│   ├── style.css              # Estilos da página e do HUD
│   ├── game/
│   │   ├── Game.js            # Controlos, HUD, áudio e coordenação do jogo
│   │   ├── Scene.js           # Spline fechada, estrada, barreiras e cenário industrial
│   │   ├── Physics.js         # Veículo Cannon-es, suspensão e colisões
│   │   └── EffectComposer.js  # Bloom subtil e configuração de saída ACES
│   └── assets/
│       └── glb/
│           └── cyberpunk_car.glb  # Modelo 3D do carro
├── dist/                      # Ficheiros gerados pelo build do Vite
└── node_modules/              # Dependências instaladas
```

`dist/` e `node_modules/` são diretórios de saída/instalação, não o código-fonte principal do jogo.

## Estado atual

O jogo renderiza um circuito fechado com asfalto refletor, guardrails, blocos de betão, fábricas, pórticos, torres de vigia, chuva e spray de água. Os controlos são **W / ↑** para acelerar, **S / ↓** para travar ou recuar, **A / D** ou **← / →** para virar e **C** para alternar a câmara. O áudio pode ser ativado através do botão no HUD.

O modelo 3D acompanha o corpo rígido e a suspensão Cannon-es em passos fixos. O minimapa e a distância são derivados da spline real da pista.

Os indicadores de posição e o mapa são elementos visuais demonstrativos; ainda não existe uma competição completa com adversários nem um sistema de corrida com várias viaturas.

## Executar localmente

```bash
npm install
npm run dev
```

Para gerar a versão de produção:

```bash
npm run build
```
