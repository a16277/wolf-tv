# Wolf TV: tudo o que foi feito até agora

Esta pasta tem o projeto Wolf TV completo, com tudo o que fizemos até 11 de dezembro de 2026.

## Como ver no Mac

1. Faz duplo clique em **`Testar UI no Mac.command`**.
   - Se o macOS bloquear: clica com o botão direito em cima dele, escolhe **Abrir** e confirma.
   - Da primeira vez demora uns segundos a preparar (precisa de internet).
2. O browser abre em **http://localhost:5178**.
3. Para parar, fecha a janela do Terminal.

**Teclas:** setas para mexer, Enter para escolher, Esc para voltar, F3 Definições rápidas, F4 Apps,
F6 Personalizar, F7 Apps abertas. Também dá com um comando ligado ao Mac.

No Mac é só a pré-visualização: os jogos não arrancam e as instalações são a fingir. O resto do
sistema (som, Wi-Fi, Bluetooth, instalar apps a sério) só funciona no PC da TV.

## O que foi feito

### Base
- O **PS5 Game Launcher** (do Aris, código aberto) adaptado para ser a interface inteira do PC da TV.
- **Pré-visualização no Mac**, para veres os ecrãs sem instalar nada.
- A barra preta "Wolf TV" de cima foi tirada.

### Logo e intro
- A **logo verdadeira da Wolf TV**: o lobo low-poly da tua app Wolf OS, com os mesmos 25 triângulos e as
  mesmas cores.
- **Intro**: o lobo monta-se triângulo a triângulo. Depois aparece o comando como no CodePen que mandaste
  (círculo a crescer, botão PS a pulsar).
- "Welcome Back to **Wolf TV**" no ecrã inicial.

### Wolf Store (a loja)
- Fica no tile ao lado do Explore e em Apps (F4). O logo é o saco da PlayStation Store com o lobo.
- Separadores **Discover, Games, Watch & Listen, Social e Library**, e pesquisa.
- Só tem o que pediste:
  - **Jogos**: Roblox, Minecraft, Fortnite (no Windows instala-se a sério pela Epic), osu!, SuperTuxKart e outros grátis, e
    "More games".
  - **Ver e ouvir**: Netflix, YouTube, Spotify, Disney+, Prime Video, HBO Max, Twitch, Crunchyroll e
    YouTube Music.
  - **Social**: Discord, TikTok, WhatsApp, Instagram, Telegram e Signal.
- **Ícones originais** das apps, os mesmos que têm no telemóvel.
- **Página de cada app** com dados lidos **em direto da App Store**: imagens oficiais, avaliação,
  idade, versão, "What's new" e descrição.
- **Trailers** num **leitor de vídeo próprio da Wolf TV**: pausa, ←→ 10 segundos, ↑↓ volume.
- Botões **Install, Open, Update e Remove**, com barra de progresso.
- **Library**: o que está instalado, **Update all** e **atualizações automáticas** a cada 6 horas.
- A **Steam vem com a Wolf TV** e não se pode remover.
- O que instalas aparece na **Home** e na **Game Library**: os jogos em Your Collection, Spotify e
  Netflix em **Media**.

### Outros ecrãs
- **Apps abertas**: segura o botão **Create** do comando (ou F7). Dá para voltar a uma app, fechar uma
  ou **Close all**.
- **Avatares**: em Settings › Users and Accounts › Profile › Choose Picture… há uma galeria e um
  **QR code**. Com o telemóvel no mesmo Wi-Fi envias fotos, e elas aparecem logo. Também podes guardar
  imagens na pasta **Imagens › Wolf TV Avatars**.
- **Notificações** mais pequenas e mais acima, cada uma com o seu ícone (descarregar, instalado,
  removido, foto…) e o ícone da app.
- **Menu de energia** só com Sleep, Turn Off e Restart (sem "Minimize Launcher" nem "Exit Launcher").
- **Botão "…" do jogo** (favoritos, esconder ou mostrar na Home, mudar o nome…) a funcionar.
- Ícone novo em **Users and Accounts**.

## Windows 11 (feito)

- A Wolf TV agora funciona em **Windows 11**. A loja instala com o **winget**, e o Fortnite instala-se a sério
  pela Epic.
- O Wi-Fi, as apps abertas, o telemóvel como comando, o Discord, os jogos de Wii/PS2 e o "Connect AI" também funcionam no Windows.
- **Instalador de um clique** (`INSTALAR.cmd`): instala as apps, limpa o Windows (sem Copilot, OneDrive,
  anúncios nem apps inúteis) e põe o PC a **arrancar direto na Wolf TV**, sem nunca mostrar o Windows.
- O guia completo está em **`install/windows/GUIA.md`** (e dentro do zip "Wolf TV para Windows").

## O que ainda falta

1. **Instalar no PC a sério** e corrigir o que aparecer (ainda não correu num Windows verdadeiro).
2. **Publicar no GitHub**, para as atualizações virem sozinhas.

## Coisas a saber

- **O teu PC** (HP ProDesk 400 G3, gráfica integrada, 8 GB): Roblox, Minecraft, Discord e streaming
  correm bem. O Fortnite corre no modo Performance (720p, 30–60 FPS). Passar para **16 GB de RAM**
  ajuda muito e custa uns 20–30 €.
- **Imagens de fora** (o desenho do comando do CodePen) estão em `renderer/wolf/local/` e **não vão
  para o GitHub**.

## Onde está cada coisa (para quem programa)

- `renderer/wolf/`: todos os ecrãs novos (loja, logo, leitor de vídeo, avatares, apps abertas…).
- `main/wolf/`: a parte que fala com o sistema (instalar apps, telemóvel, atualizações…).
- `tools/preview/`: a pré-visualização do Mac.
- `CLAUDE.md`: notas técnicas completas para continuar o trabalho.
