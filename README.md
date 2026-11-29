> **Versão para GitHub com todos os arquivos na raiz** (sem pastas). Os caminhos já estão ajustados.

# Atelier Horizonte — site de interiores 3D (Three.js)

Site minimalista com um ambiente 3D panorâmico que gira em 360°. O menu (Home, Sobre, Contato) é feito de **hotspots presos ao espaço 3D**: as etiquetas acompanham a rotação da casa, e clicar numa delas faz a câmera girar suavemente até aquele ângulo e abrir o painel correspondente.

HTML + CSS + JavaScript puro (módulos ES), sem bundler. O Three.js `0.170.0` vem do CDN jsDelivr por meio de um *import map*.

---

## 1. Arquitetura

```
interior-3d/
├── index.html            # estrutura, import map do Three.js, painéis, loader, crédito do modelo
├── css/
│   └── style.css         # visual: hotspots, painel, bússola, responsivo (folha inferior no celular)
├── js/
│   ├── config.js         # ⭐ tudo que você ajusta: modelo, câmera, limites, hotspots
│   ├── main.js           # ponto de entrada: junta as peças e roda o loop de animação
│   ├── sceneSetup.js     # renderer WebGL + CSS2DRenderer, câmera, sol, névoa, IBL do céu, resize
│   ├── postfx.js         # pós-processamento: ambient occlusion (GTAO), bloom, tone mapping
│   ├── modelLoader.js    # GLTFLoader (+ Draco e Meshopt), sombras, céu panorâmico sem luz
│   ├── cameraRig.js      # órbita 360° com damping, inércia, arrasto/rolagem/teclas/pinça, flyTo()
│   ├── hotspots.js       # menu como CSS2DObject preso ao modelo, esmaece quando fica atrás
│   ├── placeholder.js    # sala de teste se o .glb não carregar
│   └── ui.js             # painéis, bússola, loader, toast, formulário
└── assets/
    ├── audio/            # atelier-horizon.mp3 (locução) e meditacao.mp3 (reserva, desligada)
    ├── img/logo.png      # logotipo sem fundo
    └── models/
        └── interior.glb  # seu modelo (8,7 MB)
```

**Fluxo:** `main.js` cria o mundo (`sceneSetup`) → carrega o modelo dentro de um grupo `modelRoot` → cria os hotspots **como filhos desse grupo** (então rotação/escala do modelo carregam os pontos junto) → a cada quadro: `cameraRig.update()` → `hotspots.update()` → `renderer.render()` + `labelRenderer.render()`.

**Por que uma câmera própria em vez de `OrbitControls`?** Ela separa estado *atual* de estado *desejado* e interpola entre os dois com `1 - e^(-λ·dt)` (suave e igual em 60 Hz ou 144 Hz). Assim, `flyTo()` só muda o alvo, sempre pelo caminho mais curto (de 350° para 10° passa por 0°).

### Controles
| Ação | Efeito |
|---|---|
| Arrastar (mouse ou 1 dedo) | gira em 360° e inclina, com inércia |
| Rolar | gira o cenário |
| Shift + rolar / pinça | aproxima e afasta |
| ← → ↑ ↓ | gira / inclina |
| + / − | zoom |
| Clicar num hotspot ou na bússola | câmera gira até o ponto e abre o painel |
| Esc | fecha o painel |
| **Alt + clique no modelo** | mostra (e copia) a coordenada 3D, para criar novos hotspots |
| `#sobre`, `#contato` no endereço | abre direto naquele ponto |

---

## 2. Como rodar

Módulos ES e o `fetch` do `.glb` **não funcionam abrindo o `index.html` com dois cliques** (`file://`). Use um servidor local:

```bash
cd interior-3d
npx serve .            # ou: python -m http.server 8080
```

Abra `http://localhost:3000` (ou `:8080`). Se aparecer a "sala de teste", o modelo não foi encontrado — confira o caminho em `config.js`.

**Publicar no GitHub Pages:** envie a pasta inteira para um repositório (ex.: `viktor2555/interiores-3d`), ative *Settings → Pages → Deploy from branch → main / root*. Nada precisa de build.

---

## 3. Usar o seu próprio `.gltf` / `.glb`

1. Coloque o arquivo em `assets/models/` (um `.gltf` precisa ir junto com o `.bin` e as texturas, na mesma pasta).
2. Em `js/config.js`, troque `model.url`:
   ```js
   model: { url: './assets/models/minha-sala.glb', position: [0,0,0], rotationY: 0, scale: 1, skyRadius: 40 },
   ```
3. Ajuste a câmera: `camera.target` é o centro em volta do qual ela gira; `limits.minRadius/maxRadius` limitam o zoom. Se o seu modelo tiver uma esfera panorâmica, mantenha `maxRadius` **menor** que o raio dela.
4. Descubra onde colocar os hotspots: abra o site, segure **Alt** e clique no ponto do modelo. A coordenada aparece no topo e vai para a área de transferência. Cole em `hotspots[].position`.
5. Defina o ângulo de chegada de cada item em `view: { theta, phi, radius }` — ou apague `view` para ele ser calculado automaticamente pela posição do ponto.
6. Novo item no menu = novo objeto em `hotspots` **e** uma nova `<section data-panel="id">` no `index.html`.

### Modelo pesado? Comprima com Draco
O carregador já está preparado para Draco e Meshopt (os decodificadores só são baixados se o arquivo precisar). Para comprimir:

```bash
npx @gltf-transform/cli optimize assets/models/interior.glb assets/models/interior-draco.glb \
  --compress draco --texture-compress webp --texture-size 2048
```

Depois aponte `model.url` para o novo arquivo. Neste modelo, a maior parte dos 8,7 MB são **15 texturas** (PNGs de até 1,4 MB) — converter para WebP costuma render mais economia do que o Draco na geometria (só ~12 mil triângulos).

---

## 4. Personalização rápida

- **Realismo (`config.render`):** `quality` (`auto` desliga AO e bloom no celular), `sun.direction` (alinhado ao sol da panorâmica), `fog.density` (névoa), `ao.radius/intensity` (sombras de contato), `bloom` (brilho das áreas claras), `environmentIntensity` (luz e reflexos vindos da foto 360°).

- **Cores e fonte:** variáveis no topo de `css/style.css` (`--bg`, `--blue`, `--violet`, `--glass`). Visual de vidro escuro empilhado: classe `.glass` + variável `--stack`; botões `.btn--primary` (azul) e `.btn--secondary` (violeta).
- **Velocidade da rotação ao clicar:** `camera.flyDamping` (menor = mais lento e cinematográfico).
- **Giro automático:** `camera.autoRotate` (`enabled`, `speed`, `delay` em ms).
- **Formulário de contato:** envia para **nocturnal.abysmus@gmail.com** via [FormSubmit](https://formsubmit.co) (grátis, sem cadastro). Na **primeira** mensagem, chega um e-mail de ativação nessa caixa: clique em *Activate Form* e os próximos envios chegam direto. Para trocar o destino, mude `action` e `data-email` do `<form>` no `index.html`. Se o envio falhar, o site oferece abrir o e-mail do visitante já preenchido.
- **React Three Fiber:** a mesma lógica mapeia para `useGLTF` (modelo), `<Html>` do `@react-three/drei` (hotspots) e `CameraControls` do drei com `rotateTo(theta, phi, true)` (flyTo suave).

---

## 5. Áudio de apresentação

- Navegadores **não deixam** um site tocar som sozinho antes de um clique. Por isso, ao terminar o carregamento aparece **Entrar** / **Entrar sem som**: o clique em *Entrar* libera o áudio, a trilha entra em fade in e a locução começa ~2 s depois, com fade in e fade out.
- **Locuções em sequência:** `audio.narration.tracks` em `config.js` — hoje só *Atelier Horizon*; para encadear outra, adicione a faixa (há um exemplo comentado), com `gap` segundos entre elas. Cada faixa tem `duckTo` (quanto a trilha do site abaixa durante ela). Adicione, remova ou reordene faixas ali. Sem nenhum arquivo, o navegador lê `audio.narration.text` com voz pt-BR.
- **Trilha:** gerada ao vivo (`audio.js`): acordes lentos, sinos esparsos, vento leve e reverberação. Ajuste `audio.music.volume`, `duckTo` (quanto abaixa durante a voz) e `windLevel`.
- A locução toca **uma única vez** por visita; depois continua só o som ambiente. O botão redondo no canto inferior esquerdo liga/desliga o som (com fade).

## Licença do modelo

“interior (15) minimalist panoramic viem” por **dasy444** no Sketchfab, licença **CC BY 4.0** — o crédito no rodapé do site é obrigatório enquanto você usar este modelo.

Os textos dos painéis e o nome “Atelier Horizonte” são exemplos: substitua pelos seus.
