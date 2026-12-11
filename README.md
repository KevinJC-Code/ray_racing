# Corrida 3D

## Objetivo do projeto

Este projeto é um protótipo de jogo de corrida 3D executado no navegador. O objetivo é criar uma experiência de condução imersiva numa estrada industrial, com chuva, iluminação atmosférica, cenário em movimento e uma câmara que acompanha o carro.

O jogador pode acelerar, travar, fazer marcha-atrás e virar. O jogo também apresenta um HUD com velocidade, mudança, volta, posição e um mapa ilustrativo da pista.

## Direção visual e ideia do jogo

A visão é combinar a corrida de carros com uma atmosfera sombria e cinematográfica inspirada em *INSIDE*: cenários industriais e isolados, paleta de cores fria, neblina, chuva, luzes pontuais e sensação de mistério. A imagem partilhada como referência mostra uma estrada molhada à noite, cercada por estruturas industriais, com a corrida apresentada através de um HUD discreto.

A inspiração é visual e atmosférica; o projeto continua a ser um jogo de corrida, com identidade e conteúdo próprios.

## Tecnologias utilizadas

- **JavaScript (ES modules)** — lógica do jogo e interação.
- **Three.js** — criação e renderização da cena 3D no navegador.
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
│   │   └── Game.js            # Cena 3D, carro, estrada, controlos, HUD e áudio
│   └── assets/
│       └── glb/
│           └── cyberpunk_car.glb  # Modelo 3D do carro
├── dist/                      # Ficheiros gerados pelo build do Vite
└── node_modules/              # Dependências instaladas
```

`dist/` e `node_modules/` são diretórios de saída/instalação, não o código-fonte principal do jogo.

## Estado atual

O protótipo já renderiza uma estrada, cenário industrial, chuva, o carro 3D e o HUD. Os controlos são **W / ↑** para acelerar, **S / ↓** para travar ou recuar, **A / D** ou **← / →** para virar e **C** para alternar a câmara. O áudio pode ser ativado através do botão no HUD.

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
