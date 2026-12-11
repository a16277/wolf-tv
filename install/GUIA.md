# Wolf TV no Bazzite — guia rápido

O launcher estilo PS5 que mandaste corre **igual** no Linux: a interface, os menus e as animações são as mesmas. A única coisa nova é um "ajudante" de Linux (`main/native/syshelper-linux.js`), que faz no Bazzite o que o `syshelper.exe` faz no Windows. No Windows continua tudo exatamente como estava.

## Quando tiveres o PC (≈ 10 minutos)

1. **Instala o Bazzite** (edição **KDE / Desktop**, não a "Deck"), a partir de bazzite.gg. Liga o PC à TV.
2. Abre o **Konsole** (terminal) e cola isto:

```bash
curl -fsSL https://raw.githubusercontent.com/a16277/wolf-tv/main/install/install-bazzite.sh | bash
```

3. Quando acabar, **reinicia**. O Wolf TV abre sozinho em ecrã inteiro.

O instalador:
- descarrega a versão mais recente do Wolf TV;
- põe-no a arrancar sozinho;
- instala o Roblox (Sober), o Discord, o Dolphin (Wii) e o PCSX2 (PS2);
- dá acesso ao brilho da TV.

Podes corrê-lo outra vez sempre que quiseres atualizar.

## O que funciona no Linux

| Função | Como | Estado |
| --- | --- | --- |
| Interface, menus, animações, teclado no ecrã | igual ao Windows | ✅ testado |
| Botão PS / Xbox abre o menu rápido, mesmo dentro de um jogo | lido diretamente do comando (`/dev/input`) | ✅ testado com comando simulado |
| Volume, mute, saída de som, microfone | PipeWire (`wpctl` / `pactl`) | ✅ pronto, falta testar no PC |
| Volume por app (ex.: só o Discord mais baixo) | PipeWire | ✅ pronto, falta testar no PC |
| Bluetooth: ligar comandos, emparelhar, remover | `bluetoothctl` | ✅ pronto, falta testar no PC |
| Música a tocar (capa, play/pause) | MPRIS (`playerctl`) | ✅ pronto, falta testar no PC |
| Brilho da TV | DDC/CI (`ddcutil`) | ⚠️ só se a TV aceitar DDC/CI pelo DisplayPort→HDMI (muitas não aceitam) |
| Luz noturna | KDE | ✅ pronto, falta testar no PC |
| Jogos Steam | pasta do Steam no Linux | ✅ |
| Jogos instalados como app (Roblox/Sober…) | ficheiros `.desktop` | ✅ testado |
| HDR, passthrough de DualSense, mudar o foco de janelas | só existem no Windows | ❌ ficam escondidos/inativos |

## Como usar as coisas novas

| O quê | Como se abre |
| --- | --- |
| **Definições rápidas** (lado esquerdo) | Manter o botão **PS** carregado, ou **F3**, ou o botão ≡ no telemóvel |
| **Apps** (estilo Apple TV, com a Loja do lobo) | Definições rápidas › Apps, ou **F4** |
| **Personalizar a TV** (fundos, telemóvel, intro, Discord, standby) | Definições rápidas › Customize, ou **F6** |
| **Tempo de jogo** e **Resumo do Ano** (1 dez – 15 jan) | Definições rápidas › Play time / Your year |
| **Modo Programador** e **Connect AI** | Carregar **7 vezes** na versão, no fundo das Definições rápidas |
| **Telemóvel como comando** | Customize › lê o QR com o telemóvel (mesma rede Wi-Fi) |
| **Enviar um fundo do telemóvel** | Customize › Background › QR "Send from your phone" |
| **Copiar / colar com o comando** | Manter **✕/A** em cima de um texto ou de uma caixa de texto |
| **Jogos Wii / GameCube / PS2** | Pôr as cópias dos teus discos em `~/Games/Wii`, `~/Games/GameCube`, `~/Games/PS2` |
| **Jogar com a câmara** | No ecrã "Who's playing?" de um jogo Wii › Play with the camera |

**PS2:** o PCSX2 precisa da BIOS da tua PS2 (o ficheiro vai para a pasta `bios` do PCSX2). A Wii e a GameCube não precisam de nada.

**Estado no Discord ("Using Wolf TV · Playing Roblox"):** em discord.com/developers cria uma app chamada **Wolf TV**, copia o *Application ID* e cola-o em Customize › Discord status.

**IA (Claude) a arranjar o PC:** Modo Programador › Connect AI. Aparece um código de 6 dígitos e um comando para colares no Claude Code do outro computador. Cada ligação tem de ser aceite na TV. Enquanto a IA trabalha, o ecrã ganha uma moldura a brilhar na cor dela (laranja para o Claude), com o que está a fazer. **Disconnect AI** corta tudo na hora.

## Se algo correr mal

- **Não abre:** no terminal, corre `~/Applications/WolfTV.AppImage --no-sandbox` e manda-me o texto que aparecer.
- **O botão PS não abre o menu:** corre `ls /dev/input/by-id/` com o comando ligado e manda-me o resultado.
- **Para não abrir sozinho ao ligar:** apaga `~/.config/autostart/wolf-tv.desktop`.
