# Corrida 3D — Circuito Industrial

Protótipo de corridas 3D para navegador, desenvolvido em JavaScript com módulos ES, Three.js e Cannon-es. O jogo combina uma pista fechada com asfalto molhado, cenário industrial, chuva, nevoeiro e condução arcade.

A direção visual procura uma atmosfera industrial, fria e cinematográfica. A referência a *INSIDE* é apenas estética: o jogo mantém cenário, modelo e identidade próprios.

## Funcionalidades

### Pista e ambiente

- Circuito fechado construído por uma spline `THREE.CatmullRomCurve3`, partilhada pela geometria da estrada, barreiras, navegação e minimapa.
- Asfalto escuro com mapas procedurais de cor, rugosidade e normais, material físico, reflexos de ambiente e poças refletoras.
- Linhas contínuas nas bermas e marcações tracejadas no centro da pista.
- Guardrails metálicos segmentados no lado esquerdo; os segmentos visuais têm barreiras estáticas correspondentes na simulação física. A encosta rochosa do lado direito fica afastada da faixa de rodagem.
- Cenário com vedações, postes e cabos elétricos, iluminação em arco, fábricas, chaminés, estruturas elevadas de tubagens, rochas, árvores secas e torres de vigia com holofotes.
- Nevoeiro exponencial azul-acinzentado, chuva e spray de água atrás do carro.
- `THREE.InstancedMesh` utilizado para repetir elementos do cenário com menor custo de desenho.

### Carro e condução

- Carrega `src/assets/glb/cyberpunk_car.glb` com `GLTFLoader`; apresenta um modelo provisório enquanto o GLB carrega.
- Corpo físico com suspensão e quatro rodas simuladas por `CANNON.RaycastVehicle`.
- Tração traseira, velocidade máxima configurada em 38 m/s (cerca de 137 km/h) e marcha-atrás limitada a 8 m/s.
- Passo físico fixo de 1/60 s, com até três subpassos por atualização do jogo.
- Direção suavizada e com limite de taxa dependente da velocidade; travão-motor progressivo ao aliviar o acelerador.
- Aderência traseira adaptável, recuperação lateral arcade e limite da velocidade de guinada para permitir derrapagens corrigíveis.
- Estado da física inclui `isDrifting`, `driftIntensity` e `slipAngle`.
- Vibração visual subtil no arranque aplicada ao grupo visual do carro, sem deslocar o corpo rígido da física.

### Câmara, controlos e interface

| Tecla | Ação |
| --- | --- |
| `W` / `↑` | Acelerar |
| `S` / `↓` | Travar; recuar quando o carro está quase parado |
| `A` / `←` | Virar à esquerda |
| `D` / `→` | Virar à direita |
| `C` | Alternar entre câmara de perseguição e câmara elevada |
| `B` | Alternar a vista frontal virada para trás e a câmara de perseguição |

- Câmara acompanha o veículo com interpolação; na perseguição, afasta-se apenas ligeiramente com a velocidade.
- HUD minimalista com velocidade em KM/H, mudança, volta, posição, distância e minimapa derivado do traçado da spline.
- Instruções de teclado desaparecem quando o jogador começa a acelerar.
- Botão discreto para ativar/desativar som sintetizado pela Web Audio API; inclui motor, mudanças de marcha, derrapagem e travagem.

## Tecnologias

- **Three.js** — cena, geometria, materiais, iluminação e renderização WebGL.
- **Cannon-es** — suspensão, dinâmica do veículo e colisões.
- **EffectComposer** — composição com `RenderPass`, bloom subtil e `OutputPass`.
- **Vite** — servidor de desenvolvimento e build de produção.
- **HTML/CSS** — estrutura da página e apresentação do HUD.
- **Web Audio API** — síntese de áudio em tempo real.
- **GLB/glTF** — modelo 3D do veículo.

## Estrutura do projeto

```text
ray_racing/
├── index.html
├── package.json
├── README.md
├── arquitectur.md
└── src/
    ├── main.js
    ├── style.css
    ├── game/
    │   ├── Game.js
    │   ├── Scene.js
    │   ├── Physics.js
    │   └── EffectComposer.js
    └── assets/
        └── glb/
            └── cyberpunk_car.glb
```

Consulte [arquitectur.md](./arquitectur.md) para a descrição dos módulos e do fluxo de atualização.

## Executar localmente

Requer uma versão de Node.js compatível com a versão instalada do Vite.

```bash
npm install
npm run dev
```

Gerar o build de produção:

```bash
npm run build
```

Os ficheiros gerados são colocados em `dist/`; `node_modules/` contém as dependências instaladas.

## Limitações atuais

- O HUD apresenta uma posição e veículos rivais ilustrativos; não existe ainda IA ou competição real entre vários carros.
- As voltas e a distância são contadores de apresentação, não um sistema completo de checkpoints, validação de percurso ou classificação.
- A pista e a cena são geradas proceduralmente a partir de parâmetros no código, não de um editor de circuitos.
