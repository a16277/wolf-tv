# Wolf TV no Windows 11: guia para o PC da TV

Tempo total: cerca de **1 hora e meia** (a maior parte é o Windows a instalar-se sozinho).

O que precisas:
- O PC (HP ProDesk 400 G3) ligado à TV, com **teclado e rato** só para a instalação.
- **Internet** no PC (cabo é melhor, Wi-Fi também dá).
- **Uma pen USB de 8 GB ou mais** (vai ser apagada).
- O ficheiro **`Wolf TV para Windows.zip`**.

---

## Parte 1: Windows 11 limpo (≈ 45 min)

O processador do HP (Intel de 6.ª geração) não está na lista oficial do Windows 11. O Windows 11 funciona
bem nele: o programa **Rufus** cria uma pen de instalação que salta essa verificação. É o Windows
oficial da Microsoft, e ativa-se sozinho com a licença que o HP já traz.

> Se o PC já tiver Windows 11 e o quiseres manter, salta para a **Parte 2**. Fica com mais coisas lá
> dentro, mas o instalador da Wolf TV limpa o principal.

**No HP, com o Windows que ele tem agora:**

1. Abre <https://www.microsoft.com/software-download/windows11>. Em **"Transferir imagem de disco
   (ISO) do Windows 11"**, escolhe **Windows 11**, depois **Português**, e descarrega o ficheiro (≈ 6 GB).
2. Abre <https://rufus.ie>, descarrega o **Rufus** e abre-o.
3. No Rufus:
   - **Dispositivo:** a tua pen.
   - **Seleção de arranque:** clica em **SELECIONAR** e escolhe o ISO que descarregaste.
   - Carrega em **INICIAR**. Aparece uma janela com opções. Marca:
     - ☑ Remover requisito de 4 GB+ de RAM, Arranque Seguro e TPM 2.0
     - ☑ Remover requisito de conta Microsoft online
     - ☑ Criar uma conta local com o nome: **Wolf**
     - ☑ Definir opções regionais iguais às deste utilizador
     - ☑ Desativar a recolha de dados (saltar as perguntas de privacidade)
   - **OK**, e espera que acabe.

**Instalar:**

4. Com a pen ligada, reinicia o HP e carrega várias vezes em **F9** enquanto liga. Escolhe a pen (USB).
5. Segue o instalador:
   - **"Não tenho uma chave de produto"**.
   - Escolhe a **mesma edição** que o PC tinha (normalmente **Windows 11 Pro**).
   - **Personalizada**. Apaga **todas** as partições do disco e escolhe o espaço livre.
     ⚠️ Isto apaga tudo o que estava no PC.
6. O PC reinicia algumas vezes. No fim entra sozinho na conta **Wolf**. Se pedir para criar uma
   palavra-passe, podes deixá-la vazia ou pôr uma. Se puseres, decora-a: o instalador da Wolf TV
   vai pedi-la.
7. Liga à internet e espera uns minutos. O Windows ativa-se sozinho.

---

## Parte 2: Wolf TV (≈ 20 min)

1. Copia o **`Wolf TV para Windows.zip`** para o PC (pela pen, por exemplo) e põe-no nos **Transferências**.
2. **Botão direito** no zip, **Extrair tudo…** e depois **Extrair**.
3. Abre a pasta **Wolf TV para Windows** e faz **duplo clique** em **`INSTALAR.cmd`**.
   - Se aparecer **"O Windows protegeu o PC"**, clica em **Mais informações** e depois em **Executar mesmo assim**.
   - Se perguntar **"Permitir que esta app faça alterações?"**, clica em **Sim**.
4. Abre-se uma janela azul que faz tudo sozinha:
   - **[1/5]** copia a Wolf TV para `C:\WolfTV`
   - **[2/5]** instala Steam, Discord, Roblox, Epic Games (Fortnite), PCSX2 (PS2) e Dolphin (Wii)
   - **[3/5]** limpa o Windows: tira Copilot, OneDrive, Teams, notícias, anúncios e as apps que não interessam
   - **[4/5]** deixa o PC em modo TV: não hiberna, sem ecrã de bloqueio, a Game Bar não abre com o botão PS,
     e as atualizações do Windows nunca reiniciam o PC sozinhas
   - **[5/5]** pede a **palavra-passe do Windows**. Se não tens, carrega só em **Enter**.
5. No fim pergunta **"Reiniciar agora?"**. Carrega em **Enter**.

Quando o PC voltar a ligar, aparece **logo a Wolf TV**. O Windows nunca mais aparece: sem ambiente de
trabalho, sem barra de tarefas e sem ecrã de iniciar. Se a Wolf TV fechar por algum motivo, volta a
abrir sozinha.

---

## Parte 3: primeira vez na Wolf TV

1. **Comando:** liga o DualSense por cabo USB e carrega no botão **PS**. Para ligar sem fios: Quick Settings
   (F3, ou segura o botão PS) › **Bluetooth**. Põe o comando em modo de emparelhamento (segura **PS + Create**
   até a luz piscar).
2. Segue os passos do primeiro arranque da Wolf TV.
3. **Steam, Epic, Discord e Roblox:** abre cada um uma vez e inicia sessão. Os jogos da Steam e da Epic
   aparecem sozinhos na biblioteca.
4. **Fortnite:** Wolf Store › Fortnite › **Install**. Abre a Epic: inicias sessão e o Fortnite descarrega.
5. **Netflix, YouTube, Disney+…:** Wolf Store › Watch & Listen › **Get**. Abrem em ecrã inteiro.
6. **Telemóvel como comando:** Customize (F6) › Your phone as a controller. Lês o QR code com o telemóvel (tem de estar no mesmo Wi-Fi).
7. **Estado no Discord ("Using Wolf TV · Playing Roblox"):** Customize › Discord status (o passo a passo está lá).

### Jogos de Wii, GameCube e PS2
- Põe as tuas cópias dos discos em `C:\Users\<o teu nome>\Games\Wii`, `...\Games\GameCube` e `...\Games\PS2`.
  Aparecem na biblioteca com o nome verdadeiro e a capa.
- **Wii Remote:** liga-o por Bluetooth com a barra de sensores na TV. Ao abrir um jogo de Wii, aparece o
  ecrã de jogadores.
- **PS2:** o PCSX2 precisa da BIOS da **tua** PS2. Põe o ficheiro em `Documentos\PCSX2\bios`.

---

## Manutenção

- **Ir ao ambiente de trabalho do Windows** (para instalar alguma coisa à mão, por exemplo):
  abre as Quick Settings (F3, ou segura o botão PS), carrega **7 vezes** em "Wolf TV 2.0.0" lá em baixo para
  ligar o **Developer Mode** ›
  **Windows desktop (for maintenance)**. A sessão fecha e volta a abrir com o Windows normal.
- **Voltar à Wolf TV:** no ambiente de trabalho, duplo clique em **Back to Wolf TV**.
- **Emergência** (ecrã preto, nada responde): **Ctrl + Shift + Esc** abre o Gestor de Tarefas. Em
  **Executar nova tarefa**, escreve `C:\WolfTV\Back to Wolf TV.cmd` (ou `explorer.exe` para veres os ficheiros).
- **Atualizar a Wolf TV:** vai ao ambiente de trabalho (acima), descarrega o zip novo, extrai e faz duplo clique
  em **`ATUALIZAR.cmd`**. Só troca a Wolf TV: as apps, os jogos, as definições e os perfis ficam. Depois abre
  **Back to Wolf TV**.
- **Se alguma coisa falhar na instalação:** o registo fica em `C:\WolfTV\setup-log.txt`. Manda-o ao Claude
  com uma foto do ecrã.

---

## Coisas a saber

- A Wolf TV para Windows **ainda não foi experimentada num Windows a sério** (foi feita e testada numa
  máquina Linux, onde o Windows não corre). A primeira vez no PC pode mostrar pequenos erros: tira fotos e
  manda ao Claude.
- **Spotify:** o instalador não o põe porque o Spotify recusa instalar-se como administrador. Instala-o
  na Wolf Store.
- **Minecraft:** o launcher instala-se pela Wolf Store. É preciso a conta Microsoft que comprou o jogo.
- Para os pedidos de "Permitir alterações?" não aparecerem quando instalas com o comando, o instalador
  deixa as apps de administrador instalarem-se sem perguntar. Num PC de TV isto é prático, mas quer dizer que
  o Windows não avisa quando um programa pede permissões de administrador.
- **8 GB de RAM** chegam para Roblox, Minecraft, Discord e streaming. Com **16 GB** (uns 20–30 €) o Fortnite
  fica bastante melhor.
