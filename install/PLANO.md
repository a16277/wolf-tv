# Wolf TV — plano por fases (honesto)

Legenda: ✅ feito · 🟢 dá para fazer bem · 🟡 dá, mas fica limitado · ❌ não dá / não vou fazer

## Fase 0 — Base (FEITA)
- ✅ Launcher PS5 a correr no Linux sem mudar nada no que já existia (ajudante Linux novo).
- ✅ Instalador de um comando para o Bazzite + build automático no GitHub.
- ✅ Logótipo da loja com a cara do lobo (`branding/wolf-store.svg` / `.png`).

## Fases 1–3 — FEITAS (testadas aqui num ecrã virtual; falta afinar no teu PC)
| # | O quê | Estado |
| --- | --- | --- |
| 1 | Definições rápidas do lado esquerdo | ✅ PS longo / F3; brilho (DDC/CI ou por software), volume, Não incomodar, modo avião, Wi-Fi, Bluetooth, luz noturna, comandos com bateria, copiados, Suspender/Reiniciar/Desligar |
| 2 | Ecrã "A ligar comando" + desenhos em linhas | ✅ DualSense, DualShock 4, Xbox, Switch Pro, Joy-Con, Wii Remote, comando da TV (Flirc), genérico |
| 3 | Intro estilo PS5 com o comando | ✅ desligável em Customize |
| 4 | Wii/PS2 no carrossel sem se ver o emulador, EyeToy | ✅ título lido do disco, abre direto em ecrã inteiro e volta ao Wolf TV; 🟡 EyeToy configurado mas por testar com a tua webcam |
| 5 | Wiimote / Joy-Con / Pro, configuração automática, ecrã de jogadores | ✅ Dolphin configurado sozinho; 🟡 movimento dos Joy-Cons precisa de `--motion` no instalador (por testar) |
| 6 | Câmara como comando, 2 jogadores, "I can't see you", Test camera, diagnóstico | ✅ Kalman, reconhecer quem é quem ao cruzarem-se (testado com dados simulados), pausa com HOME, modo leve; 🟡 precisão real só se vê no teu PC |
| 7 | Modo Programador + Connect AI por MCP | ✅ testado de ponta a ponta: código de 6 dígitos, confirmação na TV, 3 níveis, histórico com Undo, Disconnect; moldura animada na cor da IA |
| 8 | Partilhar + copiar/colar com o comando | ✅ só mostra o que está instalado; Discord sem bots (abre com o link copiado); 🟡 o Ctrl+K automático do Discord precisa do `ydotool` |
| 9 | Discord "Using Wolf TV · Playing Roblox" | ✅ precisa do Application ID (ver GUIA) |
| 10 | Tempo de jogo + Resumo do Ano | ✅ por perfil, só no teu PC; pré-visualização no Modo Programador |
| 11 | Personalizar a TV, coleções de fundos, telemóvel como comando | ✅ 28 fundos em 7 coleções + os teus; comando da TV e comando PS5 no telemóvel; 🟡 o telemóvel controla os menus, não os jogos |
| 12 | Ícones estilo Apple TV, Settings maiores, inglês | ✅ |
| 13 | Bateria fraca, perfis, standby | ✅ aviso a 15 % e 5 %; standby não suspende durante jogos, chamadas ou vídeos; 🟡 acordar com comando Bluetooth depende do PC |

## O que não dá (ou fica muito limitado)
- ❌ **Mexer na box da MEO** (tirar a MEO TV, mudar o arranque): a box é da operadora e está bloqueada. Não dá sem a "desbloquear", e isso pode deixá-la inutilizável e ir contra o contrato. Como disseste para não fazer se não desse, fica de fora.
- 🟡 **Live do TikTok na TV:** o TikTok Live Studio só existe para Windows. No Linux só dá pelo OBS com uma "stream key", que o TikTok só dá a algumas contas.
- 🟡 **Brawl Stars:** é só para Android. Pode correr no Waydroid, mas o jogo não aceita comando oficialmente e a gráfica Intel pode não aguentar. Fica como experiência.
- ❌ **Roblox em "modo VR" com a câmara:** o VR do Roblox precisa de óculos reais (OpenXR). O que dá é seguir a cabeça com a webcam para mexer a câmara do jogo (tipo TrackIR, com o opentrack). Fica giro, mas não é VR.
- 🟡 **Instalar "qualquer coisa" (TikTok, etc.):** apps de PC e apps web sim; apps só de Android dependem do Waydroid.
- 🟡 **Ligar o comando à TV e usá-lo no PC:** o comando liga-se ao PC por Bluetooth. Pela TV só se a TV fizer de ponte, o que normalmente não faz.
