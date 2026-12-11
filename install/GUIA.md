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

## Se algo correr mal

- **Não abre:** no terminal, corre `~/Applications/WolfTV.AppImage --no-sandbox` e manda-me o texto que aparecer.
- **O botão PS não abre o menu:** corre `ls /dev/input/by-id/` com o comando ligado e manda-me o resultado.
- **Para não abrir sozinho ao ligar:** apaga `~/.config/autostart/wolf-tv.desktop`.
