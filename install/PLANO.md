# Wolf TV — plano por fases (honesto)

Legenda: ✅ feito · 🟢 dá para fazer bem · 🟡 dá, mas fica limitado · ❌ não dá / não vou fazer

## Fase 0 — Base (FEITA)
- ✅ Launcher PS5 a correr no Linux sem mudar nada no que já existia (ajudante Linux novo).
- ✅ Instalador de um comando para o Bazzite + build automático no GitHub.
- ✅ Logótipo da loja com a cara do lobo (`branding/wolf-store.svg` / `.png`).

## Fase 1 — Consola na TV (próxima, precisa do PC para testar)
- 🟢 Painel de Definições rápidas do lado esquerdo: brilho, volume, Não incomodar, modo avião, Wi-Fi, Bluetooth, luz noturna, comandos com bateria, Suspender/Reiniciar/Desligar.
- 🟢 Ecrã "A ligar comando" com desenho em linhas do comando (Xbox, DualSense, DualShock 4, Switch Pro, genérico). Os desenhos são feitos por mim, à mão, em SVG (sem imagens da Sony).
- 🟢 Volume por app (já está no ajudante), aviso de bateria fraca do comando, perfis.
- 🟢 Discord a mostrar "Using Wolf TV · Playing Roblox" (Rich Presence oficial, só quando o Discord está aberto).
- 🟢 Relatório de tempo de jogo e "Resumo do Ano" (dados guardados só no PC).
- 🟢 PC sempre ligado em standby leve (suspender ao fim de X minutos, acordar com o comando).
- 🟡 Sons PS5 do khinsider: são da Sony, por isso não os ponho no projeto. O launcher já tem sons próprios e aceita packs de som: se quiseres, metes tu os ficheiros na pasta de sons do teu PC.

## Fase 2 — Jogos de movimento
- 🟢 Wii (Dolphin) e PS2 (PCSX2) no carrossel como jogos normais (capa e fundo do jogo), a abrir direto em ecrã inteiro e a voltar ao launcher.
- 🟢 Wiimote (modo "Real Wii Remote") e Joy-Cons/Pro Controller (hid-nintendo + joycond + DSU) com configuração automática.
- 🟡 EyeToy no PCSX2 com webcam: depende da webcam ser compatível.
- 🟡 Câmara como comando (MediaPipe → DSU): dá para ponteiro, inclinar e abanar, e para 2 jogadores, mas não é tão preciso como um Wiimote. O PC é fraco (Intel de 6.ª geração), por isso vai ter um modo leve.
- 🟢 Seguir os jogadores mesmo quando se cruzam ou saem e voltam (filtro de Kalman e reconhecimento), com "Não te estou a ver".

## Fase 3 — Partilhar, copiar/colar, IA
- 🟢 Janela de Partilhar (WhatsApp Web, Discord pelo Ctrl+K sem bots, Telegram, telemóvel por KDE Connect, QR code, copiar link).
- 🟢 Selecionar/copiar/colar com o comando e área de transferência sincronizada com o telemóvel.
- 🟢 "Ligar IA" por MCP só na rede de casa, com código de 6 dígitos, "Só ler" / "Acesso total", histórico e botão "Desligar IA".
- 🟡 "Acesso ilimitado" sem confirmações: dá para fazer, mas deixo sempre o botão "Desligar IA" visível e o histórico ligado.

## O que não dá (ou fica muito limitado)
- ❌ **Mexer na box da MEO** (tirar a MEO TV, mudar o arranque): a box é da operadora e está bloqueada. Não dá sem a "desbloquear", e isso pode deixá-la inutilizável e ir contra o contrato. Como disseste para não fazer se não desse, fica de fora.
- 🟡 **Live do TikTok na TV:** o TikTok Live Studio só existe para Windows. No Linux só dá pelo OBS com uma "stream key", que o TikTok só dá a algumas contas.
- 🟡 **Brawl Stars:** é só para Android. Pode correr no Waydroid, mas o jogo não aceita comando oficialmente e a gráfica Intel pode não aguentar. Fica como experiência.
- ❌ **Roblox em "modo VR" com a câmara:** o VR do Roblox precisa de óculos reais (OpenXR). O que dá é seguir a cabeça com a webcam para mexer a câmara do jogo (tipo TrackIR, com o opentrack). Fica giro, mas não é VR.
- 🟡 **Instalar "qualquer coisa" (TikTok, etc.):** apps de PC e apps web sim; apps só de Android dependem do Waydroid.
- 🟡 **Ligar o comando à TV e usá-lo no PC:** o comando liga-se ao PC por Bluetooth. Pela TV só se a TV fizer de ponte, o que normalmente não faz.
