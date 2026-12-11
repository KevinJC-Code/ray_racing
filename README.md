# Corrida 3D

Protótipo de corrida 3D no navegador, numa estrada industrial à noite. A cena usa chuva, neblina, iluminação atmosférica, cenário em movimento e uma câmara de seguimento. O carro é construído proceduralmente, sem depender de um modelo externo.

## Executar

Requer Node.js 20.19+ ou 22.12+.

```bash
npm install
npm run dev
```

Para criar e pré-visualizar a versão de produção:

```bash
npm run build
npm run preview
```

## Controlos

- **W / ↑** acelera.
- **S / ↓** trava e, quando parado, faz marcha-atrás.
- **A / D** ou **← / →** vira.
- **C** ou o botão **Câmara** alterna a distância da câmara.
- O botão **Ligar som** ativa o áudio sintetizado do motor, mudanças e travagem.

O HUD mostra velocidade, mudança, volta, posição e um mapa ilustrativo. Volta e posição são demonstrações visuais; não há adversários nem competição implementados.
