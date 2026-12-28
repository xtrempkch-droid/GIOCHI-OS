# Guia de uso — sistema, loja, apps, jogos e emuladores

Este é o guia de quem **usa** o Giochi, não o de quem compila. Ele cobre o
caminho inteiro: gravar a imagem, ligar o aparelho, instalar apps e jogos pelo
PC, instalar emuladores (RetroArch, PPSSPP e os cores) e copiar as ROMs para o
cartão — e, desde a 0.1.7.1, **atualizar o sistema pelo próprio aparelho**
(§7.2).

> Os programas de PC vivem no repositório
> [Giochi app](https://github.com/xtrempkch-droid/GIOCHI-APP). Desde 01/12/2026
> eles estão em `app/pc/` (programas de PC) e os apps do aparelho em
> `app/device/`. Os comandos abaixo já usam os caminhos novos.

## Início rápido

1. **Grave a imagem** do seu aparelho no cartão SD (§2).
2. **Ligue e navegue** com o direcional + **A**; o idioma é escolhido na
   primeira abertura (§3).
3. **Instale apps e jogos pelo PC**: abra o painel, ligue o aparelho no cabo USB
   e use **Enviar** no modo `ssh` (§5.2). A loja não roda no aparelho.
4. **Quer rodar emuladores?** Instale o RetroArch (e o PPSSPP, se quiser) e os
   cores pelo painel ou pela linha de comando (§6.2), e copie as ROMs para
   `/user/roms/<sistema>` (§6.4).
5. **Atualizar depois**, sem regravar o cartão: o aparelho consulta a release e
   baixa sozinho; gravar é só com confirmação — `giochi-update --instalar`
   (§7.2). Precisa de internet (§3.1: Wi-Fi no **Config › Rede e BT**, ou pelo
   cabo USB com `giochi-net --usb`).

## 1. O que vem na imagem — e o que não vem

| Peça | Vem na imagem? | Onde |
| --- | --- | --- |
| Linux, kernel, boot e drivers | **sim** | — |
| Atualização pelo aparelho (`giochi-update`, `S55update`) | **sim** | `/usr/bin`, `/etc/init.d` — consulta e baixa sozinho; grava só com confirmação (§7.2) |
| Versão do Giochi os gravada na imagem | **sim** | `/etc/giochi/os-version` — o `giochi-update` a compara com o `release.json` |
| Compat X11/Wayland (`cage` + Xwayland + `giochi-compat`) | **sim** | `/usr/bin` — jogos de desktop, Godot e do itch.io (§5.8) |
| Launcher (a interface do aparelho) | **sim** | `/opt/giochi/apps/launcher` |
| Apps de imagem (ex.: `musica`) | **sim** | `/opt/giochi/apps/<id>` |
| Jogos embutidos no build | **sim** | `/opt/giochi/apps/<id>` — é onde a junção escreve; o launcher também lê `/opt/giochi/games/<id>` |
| Wrappers de emulador (`giochi-retro`, `giochi-psp`, `giochi-ds`, `giochi-dc`, `giochi-scummvm`, `giochi-ps2`, `giochi-3ds`) | **sim** | `/usr/bin` — instalam e abrem cada emulador (§6) |
| Emuladores e cores (RetroArch, PPSSPP, cores libretro) | **não** | são de terceiros (GPL/MPL); vão para `/user` (§6.2) |
| Painel, store, forge e loja (GUI) | **não** | rodam no **PC** |
| Pacote do PortMaster | **não** | sideload, instalado em `/user` |
| Runtime do PortMaster (python3 + bubblewrap) | **sim** (opt-in do build) | o `README.txt` da release diz se entrou |

**Pilha gráfica.** A imagem padrão usa o **Mesa 24.0.9 (estável)**. Existe um
build **ALFA** (Mesa 26.3.3 + PanVK, só nos RK3566 X55/X35H), publicado à
parte: na página de download o card traz o campo **Gráficos** e, no ALFA, o selo
**ALFA** — o `README.txt` diz o mesmo na linha `gráficos:`. O build padrão é
sempre o estável; o ALFA é para teste.

**Diagnóstico no aparelho.** Em `/usr/bin` também estão `giochi-selftest` (o
veredito resumido: PASS/WARN/FAIL/SKIP), `giochi-net` (rede e internet),
`giochi-update` (atualização) e `giochi-usbnet` / `giochi-usb` (o cabo USB).

A loja **não roda no aparelho**. O console é aarch64 e sem servidor de loja; o
PC é onde você compra, organiza e envia. O que a imagem entrega é o sistema, o
launcher e os wrappers; apps, jogos, emuladores e cores que não vieram no build
chegam depois, pela loja ou pelo cartão.

## 2. Gravar a imagem no cartão SD

Baixe o arquivo do **seu** aparelho na página de download. O nome segue
`giochi-<aparelho>-<versão>.img.xz`.

```bash
# 1. confira o checksum do aparelho (o arquivo <aparelho>-SHA256SUMS)
sha256sum -c powkiddy-x55-SHA256SUMS

# 2. descomprima — o dd grava bytes crus, não o .xz
xz -dk giochi-powkiddy-x55-0.1.7.1.img.xz

# 3. grave (troque /dev/sdX pelo cartão CERTO)
sudo dd if=giochi-powkiddy-x55-0.1.7.1.img of=/dev/sdX bs=4M conv=fsync status=progress
```

> **O cartão será apagado por completo.** Confira o nome do dispositivo duas
> vezes (`lsblk` mostra o tamanho e o ponto de montagem). Gravar no disco do PC
> é o erro que não tem desfazer.

O `README.txt` que acompanha a release repete estes passos com os nomes da sua
versão, diz quais apps vieram embutidos e traz a pilha gráfica (`gráficos:`), o
controle virtual e o runtime do PortMaster.

### O cartão tem três partições

O `.img` traz o cartão inteiro, dividido em três:

| Partição | Rótulo | Tamanho | O que é |
| --- | --- | --- | --- |
| p1 | `GIOCHI_BOOT` | 256 MiB, FAT32 | kernel, DTB e `extlinux.conf` — não ponha jogo aqui |
| p2 | `GIOCHI` | 1 GiB, **ext4** | o sistema — tamanho fixo, nunca cresce |
| p3 | `GIOCHI_USER` | o resto | os dados do usuário (`/user`): apps, jogos, música, ROMs, emuladores |

A p3 nasce **exFAT** (o Windows abre pelo Explorer) e com o tamanho que sobra da
`.img` (704 MiB). O primeiro boot **cresce a p3 sozinho** até o tamanho do
cartão — se ela estiver vazia, que é o caso logo após gravar; em exFAT com dados
do usuário o boot avisa e não toca em nada (não existe `resize` para exFAT/FAT).
Quem grava com `flash-sd.sh --grow` já deixa no tamanho final. O formato da p3
pode ser `vfat` (FAT32, lido por tudo, teto de 4 GiB por arquivo) ou `ext4` —
escolhido no build com `--user-fs`. A p2 **nunca** é FAT: sem bit de execução,
symlink e device node, o sistema não sobe.

Esse layout é fixo, e o atualizador pelo aparelho depende dele: o
`giochi-update` grava `[32 KiB, início da p3)` da imagem nova no mesmo lugar do
cartão, preservando o MBR e a p3 (§7.2). Se o MBR da imagem não casar com o do
cartão — por exemplo, outra partição de sistema —, ele recusa e manda regravar
pelo PC.

### O caminho mais seguro: `flash-sd.sh`

Se você tem o repositório do Giochi System clonado, o script embutido confere o
destino (é disco removível? está desmontado? não é o disco do sistema?), grava,
relê o cartão e compara o SHA-256 com o da imagem, e ainda confere que o
`PARTUUID` do `extlinux.conf` existe na tabela:

```bash
sudo bash scripts/flash-sd.sh giochi-powkiddy-x55-0.1.7.1.img /dev/sdX --list
sudo bash scripts/flash-sd.sh giochi-powkiddy-x55-0.1.7.1.img /dev/sdX --grow
```

Sem `--yes` ele pede o caminho do destino digitado antes de apagar o cartão. O
`flash-sd.sh` lê `.img` cru ou `.gz` — para `.img.xz`, descomprima primeiro como
no passo 2.

## 3. Primeiro boot e launcher

Coloque o cartão, ligue e espere. Na primeira abertura o launcher pede o idioma
(dez disponíveis) e usa inglês como padrão; depois disso, a coluna **Config** tem
seis categorias — `← →` ajusta a linha e a escolha vale na hora:

| Categoria | O que tem |
| --- | --- |
| **Aparência** | Tema (**Giochi Dark** ou **Star Dust** — o segundo acrescenta a camada de efeitos: brasas, scanlines, halo do foco); Idioma; Escala (`acompanha o painel`); Carrossel (**Recentes** ou **Mais jogados**) |
| **Som** | Volume geral; saída padrão |
| **Rede e BT** | Wi-Fi (abre a lista de redes; `A` conecta, `X` mostra a senha); Bluetooth |
| **Controle** | a legenda dos botões e **Testar controle** (diagnóstico ao vivo; `B` fecha) |
| **Sistema** | Versão; Desempenho; Driver de vídeo (Panfrost, ou libmali experimental em imagem compilada com `GIOCHI_WITH_LIBMALI=1`); Modo USB (§3.2) |
| **Sobre** | créditos |

A **Home** abre no carrossel 3D dos jogos. Quando o pacote tem `capa.png`, a
capa aparece no carrossel, na biblioteca e no ícone da aba Apps; sem ela vale o
monograma gerado.

O carrossel mostra até **cinco jogos**: no modo **Recentes** (padrão), os
últimos abertos; no modo **Mais jogados**, os mais abertos. O histórico fica em
`/user/.config/giochi/played` e a ficha do jogo mostra as horas e a data UTC da
última abertura. Sem histórico, a Home cai nos primeiros cinco do catálogo.

O launcher **relê o disco a cada 2 segundos**: instalar um app pela loja (ou um
emulador) com ele aberto faz o cartão novo aparecer sozinho, sem reiniciar. O
log persistente é `/user/.giochi/launcher.log` (rotação em 64 KiB) — no PC,
`bash scripts/aparelho.sh log` mostra o `launcher.log`, o `init.log` do
supervisor e o log manual. Ele diz o que mudou (`catálogo: entrou o app «x»`), o
que responde "ele viu o meu?" — e não só "quantos ele vê".

| Controle | O que faz |
| --- | --- |
| Direcional + analógico | move o foco |
| **A** | confirma; na Home, inicia o jogo |
| **B** | volta um nível |
| **X** | detalhes / ficha do jogo |
| **Y** | busca |
| **L1 / R1** | troca de aba (Início, Jogos, Apps, Config) |
| **L2 / R2** | troca de sub-aba |
| **Select** | ajustes rápidos |
| **Start** | menu de energia |
| **Start + B** (segurados) | força a saída de um jogo travado |
| Volume | sobe/desce no mixer |
| Power (toque) | dorme / acorda |

O app **Música** lê a pasta `/user/musica` do cartão. Se ela estiver vazia, ele
mostra o caminho que procurou — é o mesmo aviso que aparece no launcher quando
não há jogo instalado.

### 3.1 Internet no aparelho

O aparelho **não sai para a internet sozinho**, de propósito: o cabo USB cria
uma rede entre PC e console, e o `usb0` não anuncia rota nem DNS. A atualização
pelo aparelho (§7.2) e o PortMaster (§5.6) precisam de internet, e há dois
caminhos:

- **Wi-Fi — sem PC.** No launcher, **Config › Rede e BT › Wi-Fi** abre a lista
  de redes: escolha a sua, digite a senha (o teclado é QWERTY; `X` alterna
  bolinhas/texto claro) e confirme em **Conectar**. A rede fica gravada em
  `/etc/wpa_supplicant.conf` e reconecta em todo boot. Pelo SSH o mesmo é
  `giochi-net --wifi "SSID" 'senha'`.
- **Pelo cabo USB, com NAT no PC.** `giochi-net --usb` põe a rota e o DNS no
  console e imprime os comandos do lado do PC (exigem root); `giochi-net
  --limpar` desfaz. O R35S não tem rádio — ali o Wi-Fi aparece como `sem rádio
  neste aparelho`.

`giochi-net` sem argumentos diz se alcança a internet e **qual camada falhou**
(rota default, DNS ou a sonda HTTPS); `aparelho.sh internet` a partir do
repositório do PC faz a mesma pergunta. Quando a internet é provada, o
`giochi-net` acerta o relógio (`S50hwclock start`) — a hora certa é pré-requisito
do HTTPS, e a imagem recém-gravada nasce em 2017.

### 3.2 O cabo USB e o Modo USB

No modo padrão (`Device (RNDIS)`), o cabo liga o aparelho ao PC numa rede USB:
o console responde em `10.55.0.2` e o SSH e o painel funcionam. **Config ›
Sistema › Modo USB** troca o papel do conector com `← →`:

| Modo | O que faz |
| --- | --- |
| `Device (RNDIS)` (padrão) | rede USB — é o que o painel e o SSH pelo cabo usam |
| `Device (ECM)` | a mesma rede, para macOS/ChromeOS |
| `Host (OTG)` | o console vira host USB (só em aparelho com `usb-role-switch`, como o R35S; o X55 recusa com um aviso na tela) |
| `Armazenamento em massa` | expõe a partição de dados (`/user`, a p3) ao PC como um disco USB; **não persiste** — volta em RNDIS ao reiniciar |
| `Desligado` | só carga |

**Trocar de modo derruba o `usb0` que carrega o SSH pelo cabo.** Faça com o
console na mão, não por SSH remoto: para voltar ao painel/SSH, escolha
`Device (RNDIS)` de novo (ou reinicie). A escolha fica em
`/user/.config/giochi/usb_mode`; o modo `Armazenamento em massa` não é gravado.

## 4. Onde cada coisa fica no aparelho

| Caminho | O que é |
| --- | --- |
| `/opt/giochi/apps/<id>` | apps e jogos que vieram na imagem |
| `/opt/giochi/games/<id>` | jogos que o build separou nessa raiz |
| `/user/apps/<id>` | apps instalados pela loja e cartões criados pelo launcher (emuladores em `/user/apps/retroarch`, `/user/apps/ppsspp`; ports em `/user/apps/portmaster-<nome>`) |
| `/user/games/<id>` | jogos instalados pela loja (e dados de jogos, ex.: a pasta do ScummVM) |
| `/user/musica` | músicas do app Música |
| `/user/ports` | ports instalados pelo PortMaster |
| `/user/roms/<sistema>/` | ROMs dos emuladores — uma pasta por sistema (§6.4) |
| `/user/retroarch` | RetroArch: runtime, cores (`cores/*.so`), config e saves |
| `/user/ppsspp` | PPSSPP: runtime, jogos (`jogos/`), config e saves |
| `/user/config` | configuração do launcher; a convenção atual é `/user/.config/giochi/` |
| `/user/home` | `$HOME` do sandbox do PortMaster — não apague |
| `/roms` | atalho (symlink) para `/user`, o nome que o PortMaster espera |
| `/etc/giochi/os-version` | versão do Giochi os gravada na imagem — o `giochi-update` a compara com o `release.json` (§7.2) |
| `/etc/giochi/build-info.txt` | build do Giochi System: `commit=`, `buildroot=`, `mesa=`, `mesa_alpha=`, `panvk=` |
| `/user/.giochi/update/` | atualizador: `estado` (canal, última consulta, versão instalada, imagem baixada), `canal` e `auto.log` (§7.2) |
| `/user/.giochi/launcher.log` | log do launcher (rotação em 64 KiB; `aparelho.sh log` mostra) |
| `/user/.config/giochi/` | ajustes do launcher e histórico: `language`, `theme`, `home_carousel`, `played`, `usb_mode`, `video_driver`, `render`, `rotation`, `volume`, `brightness` |

O launcher procura nas **quatro** raízes (`/opt/giochi/apps`,
`/opt/giochi/games`, `/user/apps` e `/user/games`). O tipo (`app` ou `game`)
decide a aba; quando o pacote declara o tipo errado para a raiz, o launcher avisa
em vez de esconder.

**`/user` é uma partição separada** (a p3 `GIOCHI_USER`), não o rootfs.
Perguntar espaço com `df /` responde a pergunta errada — use `giochi-store espaco`,
que mede o destino certo.

### O segundo cartão

O aparelho tem dois slots de SD. Um cartão no **segundo slot** também é montado
em `/user` — sem sobrescrever o do sistema, que tem preferência — desde que
tenha o rótulo `GIOCHI_USER` **ou** a pasta `giochi-user` na raiz. O formato pode
ser exFAT, FAT32 ou ext4.

## 5. A loja: quatro programas, todos no PC

| Nome | Tipo | O que faz |
| --- | --- | --- |
| **painel** (`app/pc/painel`) | web local, no PC | interface: classifica, empacota e **envia** ao console |
| **store** (`app/pc/store`) | CLI, no PC | lista, confere espaço e **copia** pacotes para o cartão |
| **forge** (`app/pc/forge`) | CLI, no PC | classifica compatibilidade e empacota `.giochi` |
| **loja** (`app/pc/loja`) | GUI, no PC | loja gráfica: catálogo, licença e entrega |

`store` e `loja` **não são sinônimos**: `store` é a CLI, `loja` é a janela. As
duas leem o mesmo catálogo.

### 5.1 Prepare o PC

Os três programas Python pedem **Python 3.9 ou mais novo**. O modo SSH do painel
também usa o repositório e o **Node 20+** (é o `node scripts/verificar-pacote.mjs`
que confere a assinatura antes de enviar).

Do repositório clonado, os atalhos já funcionam sem instalar nada:

```bash
git clone https://github.com/xtrempkch-droid/GIOCHI-APP
cd GIOCHI-APP

app/pc/painel/bin/giochi-painel          # abre http://127.0.0.1:8710
app/pc/store/bin/giochi-store --help
app/pc/forge/bin/giochi-forge --help
```

Para usar fora do repositório, empacote num `.pyz` (um arquivo, Linux/macOS/
Windows):

```bash
node scripts/empacotar-pc.mjs            # gera dist/pc/*.pyz, *.sh e *.cmd
python3 dist/pc/giochi-painel.pyz        # a versão empacotada
```

No Windows, use `giochi-*.cmd` ou `py -3 giochi-*.pyz`; o `.cmd` diz o que
instalar se não houver Python.

### 5.2 Caminho recomendado — pelo painel

O painel é o caminho que mostra o que está acontecendo, e o único que **instala
sem passar pelo terminal**:

```bash
app/pc/painel/bin/giochi-painel
# abra http://127.0.0.1:8710
```

A página tem topo fixo com o estado à direita e navegação lateral por seções:
**Console conectado**, **Pacotes (.giochi)**, **Publicar um app**, **itch.io** e
**Emuladores e PortMaster**.

1. **Ligue o aparelho no cabo USB.** O cabo cria uma interface de rede
   (`usb0`, aparelho em `10.55.0.2`), e o painel acha o console sozinho.
   Cartão no leitor também aparece; o painel diz **qual** dos dois respondeu.
2. Ponha os pacotes numa pasta (por padrão `dist/pacotes`) e use **Listar**. A
   linha mostra a origem: `loja` quando há `.sig` de 64 bytes, `SIDELOAD` quando
   não há.
3. Use **Enviar**. Há dois modos, e a diferença importa:

   | Modo | O que acontece | Instala? |
   | --- | --- | --- |
   | `ssh` | verifica → envia → **extrai** → republica o catálogo | **sim** |
   | `cartão` | copia o `.giochi` para `<cartão>/games` | **não** |

   No modo `ssh` o launcher vê o app/jogo em até 2 s (ele relê o disco o tempo
   todo, §3). No modo `cartão` o arquivo fica parado em `games/` até alguém
   extrair — ver §5.3.
4. A coluna **no console** da tabela distingue `instalado`, `só arquivo` e
   `não conferido`. "Só arquivo" é o caso clássico de pacote copiado e não
   instalado.

### 5.3 Pelo cartão, sem o painel

O `store` copia, mas **não instala**:

```bash
app/pc/store/bin/giochi-store instalar --src dist/pacotes
#   destino: /media/<você>/GIOCHI_USER/games
```

Copiar sozinho não basta: o launcher lê **diretórios** com `metadata.json`, e o
`.giochi` é um arquivo. Quem extrai é o aparelho, num segundo passo — **devolva o
cartão ao aparelho** e, com ele ligado e acessível por SSH:

```bash
bash scripts/aparelho.sh instalar-do-cartao
#   o PC envia o instalador; o aparelho monta o cartão read-only,
#   confere o SHA-256, extrai, checa o entrypoint e republica o catálogo
```

Ele procura **todos** os cartões (alguns aparelhos têm dois slots e eMMC) e
ignora o cartão do sistema de propósito. Pacote corrompido é recusado com os
dois hashes na tela; pacote bom vai para `/user/apps` ou `/user/games` conforme o
tipo.

### 5.4 Conferir espaço antes de copiar

```bash
app/pc/store/bin/giochi-store espaco
#   /media/<você>/GIOCHI_USER/games
#     livre: 108.4 GiB
#     usado: 7.1 GiB de 115.5 GiB (6%)
#     (particao de dados em /user, nao o rootfs)
```

`instalar` mede antes e recusa quando não cabe. Encher a partição no meio da
cópia deixaria um `.giochi` truncado com o nome certo — pior que não copiar.

### 5.5 Empacotar um app ou jogo seu

O `forge` classifica o app contra o perfil do aparelho e monta o pacote:

```bash
app/pc/forge/bin/giochi-forge check --device x55 --project caminho/do/app
#   Compatível | Parcial | Incompatível, com o motivo

app/pc/forge/bin/giochi-forge build --project caminho/do/app --out dist/pacotes
#   gera <slug>.giochi (+ .sig, se passar --key)
```

O pacote leva `metadata.json`, `capa.png` e o que estiver em `bin/` — o que existe
em `src/` é projeto, não pacote. Como preparar a pasta, o `metadata.json` e o
`forge.json` está em
[adicionar-app.md](https://github.com/xtrempkch-droid/GIOCHI-APP/blob/main/docs/adicionar-app.md).

Se o `entrypoint` for um binário ELF `aarch64`, o empacotador (o `forge`, o
`scripts/empacotar.mjs` e o importador do itch.io) insere um `bin/iniciar.sh`
(mode `0755`) que chama `/usr/bin/giochi-compat -- ...` e aponta o `entrypoint`
do pacote para ele — o launcher não muda. É o que faz um jogo de desktop (Godot
3, build de itch.io que pede X11) abrir no aparelho; detalhe em §5.8.

### 5.6 PortMaster (sideload)

O PortMaster não é conteúdo da loja: o pacote dele tem GPL dentro e vem de
terceiro, sem a assinatura da Giochi. O que a imagem pode levar é o **runtime**
(python3 + bubblewrap, `/roms` → `/user`, `OS_NAME` no `os-release`).

O `README.txt` da release diz se o runtime está completo, ausente (opt-in
desligado no build) ou incompleto. No aparelho, `giochi-selftest` confirma.

Para instalar o pacote, declare-o num `sideload.json` ao lado dos `.giochi` — o
exemplo com URL e SHA-256 medidos está em
[`sideload.exemplo.json`](https://github.com/xtrempkch-droid/GIOCHI-APP/blob/main/app/pc/store/sideload.exemplo.json).
Copie para `dist/pacotes/sideload.json` e:

```bash
app/pc/store/bin/giochi-store listar --src dist/pacotes
#   PortMaster  1.0.0  native  25 MB  SIDELOAD (sem .sig)

app/pc/store/bin/giochi-store instalar --src dist/pacotes --aceitar-sideload
```

O `--aceitar-sideload` é obrigatório: sem ele, o pacote sem `.sig` é recusado — e
é o certo, porque procedência não verificada não pode passar por conteúdo da
loja. No painel, a confirmação aparece na tela antes de enviar.

### 5.7 itch.io

O painel lê a **sua** biblioteca no itch.io (`/my-games`), filtra o que o console
roda (`linux` + `arm64`) e converte o upload em `.giochi` **sem `.sig`** (você é
quem comprou; a Giochi não publicou aquele conteúdo). O que fica de fora aparece
com o nome, não desaparece.

Passo a passo: seção **itch.io** → colar a API key (ela é usada na requisição e
não é guardada) → **Ler coleções** → **importar \<arquivo\>**. Depois o pacote
aparece como `SIDELOAD` na lista e o envio pede confirmação.

Jogo `arm64` que pede X11/Wayland é embrulhado no `giochi-compat` na própria
importação (§5.8); já os binários SDL2 ou nativos rodam direto.

### 5.8 Jogos de desktop e Godot (X11/Wayland)

Jogos `arm64` feitos para desktop (Godot 3, builds do itch.io, binários GLX) não
falam KMSDRM: sem servidor gráfico eles morrem com `cannot open display` ou
`libGL.so.1: cannot open shared object file`. As imagens atuais trazem `cage` +
Xwayland + Mesa GLX + bibliotecas X11, e quem decide o caminho é o wrapper
`/usr/bin/giochi-compat`, que lê o `DT_NEEDED` do ELF:

- precisa de `libX11`/`libxcb`/`libGL`/`libwayland-client` → o jogo sobe dentro
  de `cage` (Wayland) com Xwayland;
- é SDL2, nativo ou um script → executa direto no KMSDRM, sem custo.

O `.giochi` já sai com `bin/iniciar.sh` chamando o wrapper (§5.5), e o launcher
abre o jogo pelo `entrypoint` normalmente. Para conferir no aparelho:

```bash
giochi-compat --check /user/games/meu-jogo/meu-jogo.arm64
#   visual=1 — X11 (libX11.so.6 libGL.so.1)
giochi-compat -- /user/games/meu-jogo/meu-jogo.arm64   # roda pelo caminho decidido
```

`--forcar-visual` força o cage e `--forcar-kmsdrm` força o caminho direto (as
variáveis `GIOCHI_COMPAT_MODO=visual`/`kmsdrm` fazem o mesmo). Se o DRM estiver
ocupado (o launcher ainda não soltou a tela), o wrapper sai **4** antes de subir
o cage. A rotação dentro do cage vem do `panel orientation` do conector DRM —
`Left Side Up` no X55, normal no R35S/X35H —, sem lista de aparelhos;
`GIOCHI_CAGE_ROTATE=0|90|180|270` força um valor para teste.

O que está **provado**: o empacotamento com `bin/iniciar.sh`, a decisão pelo
`DT_NEEDED` e o launcher lançando o wrapper (medido no X55 em 27/12/2026). O que
**não** foi medido ainda: um jogo rodando de verdade sob `cage`/Xwayland no
aparelho — se a tela ficar preta, conferir com `giochi-compat --check` e testar
`--forcar-kmsdrm`.

## 6. Emuladores: RetroArch, PPSSPP e cores

Os emuladores que o Giochi suporta são **de terceiros** (GPL, MPL e uma licença
não comercial) e por isso moram em `/user`, fora da imagem assinada. Quem
**baixa e instala** é o PC — o painel, o `giochi-store` ou o `aparelho.sh`. O
console **não precisa de internet** para receber os arquivos. Depois de
instalados, eles aparecem na **aba Apps** do launcher, cada um com o seu ícone e
o seu cartão, sem reiniciar.

Tudo abaixo foi medido no **X55** em 20/12/2026, com a matriz nova de emuladores
medida em 22/12/2026. Em outro aparelho, as mesmas telas e pastas existem; a
rotação da tela é ajustada pelo sistema.

### 6.1 Quais emuladores existem

| id | Nome no launcher | O que é | Licença | Precisa de |
| --- | --- | --- | --- | --- |
| `retroarch` | **RetroArch** | Frontend libretro (r5, `1.22.2-r5`) com menu RGUI e KMSDRM. | GPL-3.0 | — |
| `ppsspp` | **PPSSPP** | Emulador de PlayStation Portable com GLES2; lê `.iso` e `.cso`. | GPL-2.0-or-later | — |
| `n64` | **Nintendo 64** | Core `parallel_n64_gles` para RetroArch. | GPL-2.0-or-later | `retroarch` |
| `nds` | **Nintendo DS** | Core `melonDS` para RetroArch, com tela Top/Bottom e toque pelo stick direito. | GPL-3.0-or-later | `retroarch` |
| `nes` | **NES** | Core `FCEUmm` para RetroArch. | GPL-2.0 | `retroarch` |
| `gba` | **Game Boy Advance** | Core `mGBA` para RetroArch (também Game Boy/Color). | MPL-2.0 | `retroarch` |
| `megadrive` | **Mega Drive** | Core `Genesis Plus GX` para RetroArch (também Master System). | Licença não comercial | `retroarch` |
| `dc` | **Dreamcast** | Core `Flycast GLES3` próprio; BIOS opcional (usa o HLE `reios`). | GPL-2.0 | `retroarch` |
| `scummvm` | **ScummVM** | Core `ScummVM` para RetroArch; abre pasta de dados ou arquivo `.scummvm`. | GPL-3.0-or-later | `retroarch` (r5) |
| `ps2` | **PlayStation 2** | Core `LRPS2/PCSX2` para RetroArch; exige a **BIOS do PS2**. | GPL-3.0-or-later | `retroarch` (r5) e BIOS |
| `3ds` | **Nintendo 3DS** | Core `Azahar` para RetroArch em **renderizador de software** (não usa a GPU). | GPL-3.0 | `retroarch` |

Os cores **não** têm runtime próprio: todos rodam pelo RetroArch. Por isso o
instalador recusa um core enquanto o `retroarch` não estiver instalado, e o
launcher só mostra o cartão de um core quando acha os dois (o RetroArch e o
arquivo `.so` do core em `/user/retroarch/cores`).

Alguns emuladores **não** entram porque foram medidos e barrados no Giochi
System: **Vita3K** (pede Vulkan ou OpenGL 4.4), **Cemu** (Vulkan/GL 4.5 e
`libudev` ausente) e o **Citra** do buildbot (OpenGL de desktop 4.3). O Azahar,
sucessor do Citra para 3DS, roda aqui porque existe em renderizador de software
— é mais lento, mas funciona sem GPU.

### 6.2 Como instalar os emuladores

**Pelo painel no PC (recomendado).**

1. Abra o painel no PC (`app/pc/painel/bin/giochi-painel`) e conecte o console
   pelo cabo USB ou pela rede.
2. Vá até a seção **Emuladores e PortMaster** e encontre o bloco **Emuladores**.
3. Cada item mostra `instalado` ou `não instalado`. Clique em
   **Instalar no console** no emulador desejado.
4. Para os cores, instale primeiro o **RetroArch**. Depois instale `n64`, `nds`,
   `nes`, `gba`, `megadrive`, `dc`, `scummvm`, `ps2` ou `3ds` na ordem que
   quiser. O `ps2` pede a BIOS do PS2; o `3ds` é o core de software.

O painel baixa no PC, confere o tamanho e o `sha256` do pacote e só então envia
para `/user` no console. Se o console não responder, a tela diz o que faltou —
não fica um botão mudo.

**Pela linha de comando do PC.** Dentro do repositório clonado do Giochi app:

```bash
# 1. confira se o console está visível e o que já está instalado
bash scripts/aparelho.sh procurar
bash scripts/aparelho.sh emuladores

# 2. instale o RetroArch primeiro (os cores dependem dele)
bash scripts/aparelho.sh emulador retroarch

# 3. instale o PPSSPP, se quiser
bash scripts/aparelho.sh emulador ppsspp

# 4. instale os cores um a um
bash scripts/aparelho.sh emulador n64
bash scripts/aparelho.sh emulador nds
bash scripts/aparelho.sh emulador nes
bash scripts/aparelho.sh emulador gba
bash scripts/aparelho.sh emulador megadrive
bash scripts/aparelho.sh emulador dc
bash scripts/aparelho.sh emulador scummvm
bash scripts/aparelho.sh emulador ps2
bash scripts/aparelho.sh emulador 3ds
```

Para atualizar o RetroArch r4 para o r5, rode o mesmo comando de instalação do
`retroarch`; o pacote novo vai por cima e o `giochi-retro --instalar` troca o
runtime **e** o cfg do sistema (com `video_context_driver = ""`).

Cada comando:

- baixa o pacote **no PC** e confere o `sha256` antes de enviar;
- envia para `/user/.emuladores` e chama o instalador do sistema
  (`giochi-retro --instalar`, `giochi-psp --instalar`) ou extrai o core em
  `/user/retroarch/cores` (os pacotes `dc` e `3ds` já trazem `retroarch/cores/`);
- apaga o pacote temporário do console no fim;
- confere o marcador de instalação (`/user/retroarch/bin/retroarch`,
  `/user/ppsspp/bin/PPSSPPSDL` ou o `.so` do core);
- no `ps2`, roda `giochi-ps2 --instalar` depois da extração: ele confirma o core
  e imprime as instruções da BIOS do PS2.

Os cores novos usam os wrappers do Giochi System (`giochi-dc`, `giochi-scummvm`,
`giochi-ps2`, `giochi-3ds`). Numa imagem anterior a 22/12/2026 esses wrappers não
existem e o `aparelho.sh` recusa antes de enviar qualquer byte — atualize a
imagem do console.

Para usar um pacote já baixado, sem internet no PC:

```bash
bash scripts/aparelho.sh emulador ppsspp --arquivo ppsspp-2.0.1-aarch64-r1.tar.gz
```

Para listar o catálogo e baixar um pacote sem console conectado:

```bash
app/pc/store/bin/giochi-store emuladores --listar
app/pc/store/bin/giochi-store emuladores --id retroarch --destino /tmp/pacotes
```

**Pelo cartão, sem SSH.** Também dá para instalar levando o cartão SD ao PC.
Monte a partição de dados (`GIOCHI_USER`, a p3) e extraia nela o layout do
aparelho:

```bash
app/pc/store/bin/giochi-store emuladores --id retroarch \
  --ponto /media/<você>/GIOCHI_USER
app/pc/store/bin/giochi-store emuladores --id n64 \
  --ponto /media/<você>/GIOCHI_USER
```

Devolva o cartão ao aparelho: o launcher vê os emuladores na abertura e cria os
cartões na aba Apps, e o script de cada cartão reaplica o mapa do controle antes
de abrir. O `--ponto` é o contrapeso do `aparelho.sh emulador` (que usa SSH); o
pacote passa pela mesma conferência de tamanho e `sha256`.

**O que o instalador verifica.** O `aparelho.sh emulador` **recusa** antes de
mover qualquer byte quando:

- `/user` não é uma partição montada (instalar no rootfs perderia tudo ao
  regravar a imagem);
- falta uma dependência (um core sem o `retroarch`);
- o aparelho não tem a ferramenta do sistema que faz a instalação
  (`giochi-retro`, `giochi-psp`, `giochi-ds`, `giochi-dc`, `giochi-scummvm`,
  `giochi-ps2` ou `giochi-3ds`) — imagens antigas demais para o emulador;
- não há espaço livre em `/user` (o ScummVM descompactado tem cerca de 150 MB);
- o `sha256` do pacote não confere com o catálogo.

### 6.3 Onde os emuladores aparecem no launcher

Depois que a instalação termina, o launcher **cria os cartões sozinho** em
`/user/apps/<id>/` e mostra cada emulador como um ícone na aba **Apps**:

| id | Título no cartão | Ícone |
| --- | --- | --- |
| `retroarch` | RetroArch | letra **R** com anéis laranja |
| `ppsspp` | PPSSPP | portátil azul com a tela **PSP** |
| `n64` | Nintendo 64 | **N64** com faixas coloridas |
| `nds` | Nintendo DS | duas telas empilhadas turquesa/azul |
| `nes` | NES | controle cinza e vermelho com **NES** |
| `gba` | Game Boy Advance | portátil roxo com a tela **GBA** |
| `megadrive` | Mega Drive | **16 BIT** em azul, amarelo e vermelho |
| `dc` | Dreamcast | espiral laranja com **DC** |
| `scummvm` | ScummVM | janela de aventura verde-azul com **SCUMMVM** |
| `ps2` | PlayStation 2 | faixas azuis com **PS2** e console estilizado |
| `3ds` | Nintendo 3DS | duas telas empilhadas com **3DS** |

O launcher revisa o disco a cada **2 segundos**: se o emulador for instalado com
ele aberto, o cartão aparece na hora, sem reiniciar. O log do launcher confirma
o que entrou (`catálogo: entrou o app «retroarch»`).

Para abrir:

1. Pressione **L1** ou **R1** até chegar à aba **Apps**.
2. Use o direcional para destacar o ícone do emulador.
3. Pressione **A**.

Cada cartão tem um script próprio, que já prepara o ambiente do aparelho:

- **RetroArch** e os **cores do RetroArch** abrem com o driver `gl` + `gl_sdl`,
  que usa o SDL2 e respeita a rotação da tela do X55; o cfg base do pacote
  (`/user/retroarch/bin/retroarch.cfg`, no r5 com `video_context_driver = ""`) é
  mantido e recebe um overlay do cartão (driver de vídeo e contexto);
- os cores abrem o RetroArch já com o core carregado (`-L`), prontos para
  carregar uma ROM pelo menu;
- **PPSSPP** abre o menu com `HOME=/user/ppsspp`, roda de dentro de
  `/user/ppsspp` (para achar os assets e não abrir sem texto), carrega o SDL3 de
  `/user/ppsspp/lib` e aplica a rotação lida de `/etc/giochi/rotacao`;
- **Dreamcast, ScummVM, PlayStation 2 e Nintendo 3DS** são cores libretro como
  os outros: abrem o RetroArch com `-L` no `.so` do core e o mesmo overlay `gl`
  + `gl_sdl`. O core de 3DS (Azahar) desenha em **software** — o RetroArch
  continua usando o SDL2 para apresentar e girar o quadro;
- antes de abrir, o script pede ao wrapper do sistema para reaplicar o mapa do
  controle (`giochi-retro --controle` ou `giochi-psp --controle`), então o
  `Giochi Gamepad` já chega mapeado.

Os cartões gerados levam a marca `.giochi-emulador`. Se o emulador for removido
de `/user`, o launcher apaga o cartão correspondente na próxima revisão; ele
nunca mexe em pastas de `/user/apps` que não tenham essa marca.

**Conferir sem abrir a interface:**

```bash
bash scripts/aparelho.sh emuladores               # catálogo + o que está no console
bash scripts/aparelho.sh diagnostico              # estado geral do aparelho
```

Pelo SSH, dá para pedir ao launcher que sincronize e saia, sem subir a tela:

```bash
/opt/giochi/apps/launcher/bin/giochi-launcher --sincronizar-emuladores
```

A saída mostra quantos emuladores foram encontrados, quantos cartões foram
criados/atualizados e as pastas sincronizadas. O mesmo comando existe no Star
Dust.

### 6.4 Onde colocar as ROMs (jogos)

O console não baixa jogos: você copia os arquivos para `/user`, pelo cabo USB
(SSH) ou pelo cartão SD. As pastas recomendadas são:

| Emulador | Formatos comuns | Onde colocar |
| --- | --- | --- |
| PPSSPP | `.iso`, `.cso` | `/user/ppsspp/jogos/` |
| Nintendo DS | `.nds` | `/user/roms/ds/` ou `/user/games/` |
| NES | `.nes` | `/user/roms/nes/` |
| Game Boy Advance | `.gba`, `.gb`, `.gbc` | `/user/roms/gba/` |
| Mega Drive | `.md`, `.gen`, `.bin`, `.sms` | `/user/roms/megadrive/` |
| Nintendo 64 | `.n64`, `.z64`, `.v64` | `/user/roms/n64/` |
| Dreamcast | `.gdi` (com os `.bin` ao lado), `.cue`, `.chd`, `.cdi`, `.m3u` | `/user/games/` ou `/user/roms/dreamcast/` |
| ScummVM | pasta com os dados do jogo, ou um arquivo `.scummvm` | `/user/games/` ou `/user/roms/scummvm/` |
| PlayStation 2 | `.iso`, `.chd`, `.m3u`, `.cue`, `.img`, `.elf` | `/user/games/` ou `/user/roms/ps2/` |
| Nintendo 3DS | `.3ds`, `.cia`, `.cci`, `.app`, `.3dsx` | `/user/games/` ou `/user/roms/3ds/` |

As pastas de `/user/roms/` não existem de fábrica: crie apenas a do sistema que
vai usar, por exemplo:

```bash
ssh root@10.55.0.2 'mkdir -p /user/roms/nes /user/ppsspp/jogos /user/roms/ds /user/roms/ps2'
scp meu-jogo.nes root@10.55.0.2:/user/roms/nes/
scp jogo.iso root@10.55.0.2:/user/ppsspp/jogos/
scp jogo-ps2.iso root@10.55.0.2:/user/roms/ps2/
```

Os wrappers procuram jogos tanto em `/user/games` quanto nas pastas de
`/user/roms/`: `giochi-dc --jogos`, `giochi-scummvm --jogos`,
`giochi-ps2 --jogos` e `giochi-3ds --jogos` mostram a lista numerada
encontrada. No Dreamcast, um `.gdi` precisa dos arquivos `.bin` (trilhas) na
mesma pasta; no ScummVM, a "ROM" é a pasta com os dados do jogo (por exemplo
`/user/games/bass`) ou o arquivo `.scummvm`.

Dentro do RetroArch, use **Load Content** no menu para navegar até a pasta onde
a ROM foi copiada. O menu do RetroArch não usa uma pasta fixa de conteúdo; ele
abre o navegador de arquivos a partir do sistema de arquivos. A pasta `/roms` é
um atalho (symlink) para `/user`, então `/roms/roms/nes/` e `/user/roms/nes/`
são o mesmo lugar visto de dois jeitos.

### 6.5 Abrir um jogo direto pelo terminal do PC

Quando o console está acessível por SSH, dá para abrir um jogo específico sem
passar pelo menu:

```bash
# RetroArch com um core: o que vem depois de `--` vai para o RetroArch
ssh root@10.55.0.2 \
  'giochi-retro --rodar /user/retroarch/cores/fceumm_libretro.so -- /user/roms/nes/meu-jogo.nes'

# Nintendo DS: o giochi-ds acha o core e as opções do melonDS
ssh root@10.55.0.2 'giochi-ds --jogos'
ssh root@10.55.0.2 'giochi-ds --rodar /user/roms/ds/meu-jogo.nds'

# PPSSPP: lista numerada e abre pelo número ou pelo caminho
ssh root@10.55.0.2 'giochi-psp --jogos'
ssh root@10.55.0.2 'giochi-psp --rodar /user/ppsspp/jogos/jogo.iso'

# Dreamcast (Flycast GLES3)
ssh root@10.55.0.2 'giochi-dc --jogos'
ssh root@10.55.0.2 'giochi-dc --rodar 1'

# ScummVM
ssh root@10.55.0.2 'giochi-scummvm --jogos'
ssh root@10.55.0.2 'giochi-scummvm --rodar "/user/games/bass"'

# PlayStation 2 (exige a BIOS em /user/retroarch/.config/retroarch/system/pcsx2/bios)
ssh root@10.55.0.2 'giochi-ps2 --status'
ssh root@10.55.0.2 'giochi-ps2 --jogos'
ssh root@10.55.0.2 'giochi-ps2 --rodar /user/roms/ps2/jogo.iso'

# Nintendo 3DS (Azahar em software)
ssh root@10.55.0.2 'giochi-3ds --jogos'
ssh root@10.55.0.2 'giochi-3ds --rodar 1'
```

Os wrappers dos cores novos delegam o `--rodar` ao `giochi-retro --rodar`: o
DRM exclusivo, o log e o mapa do controle ficam num lugar só. `--rodar` aceita
o número da lista do `--jogos` ou o caminho completo do arquivo/pasta.

Duas exigências que não vêm no pacote:

- **PlayStation 2**: a BIOS é dump do seu próprio console (conteúdo da Sony) e
  deve ser copiada para
  `/user/retroarch/.config/retroarch/system/pcsx2/bios`. Sem ela o core para em
  `Could not find any valid PS2 BIOS File`, e o `giochi-ps2 --jogos`/`--rodar`
  avisa antes de abrir;
- **Dreamcast**: a BIOS é opcional; sem ela o Flycast usa o HLE `reios` (foi
  assim que o Crazy Taxi 2 abriu no X55). Com BIOS, o caminho é
  `/user/retroarch/.config/retroarch/system/dc/` (`dc_boot.bin`,
  `dc_flash.bin`).

O **3DS** é o caso especial de desempenho: o core Azahar que o Giochi entrega
foi compilado com **renderizador de software** (`ENABLE_SOFTWARE_RENDERER=ON`,
sem OpenGL/Vulkan). Ele não usa a GPU do aparelho — homebrew e jogos 2D são o
alvo; jogos 3D ficam lentos.

Antes de abrir um jogo pelo launcher, feche o que estiver aberto: o DRM da tela
é exclusivo, e dois emuladores ao mesmo tempo disputam `/dev/dri/card0`. O
launcher já solta o DRM antes de lançar um app, e o supervisor do Giochi devolve
a interface quando o app sai.

### 6.6 Controles

O console publica o *Giochi Gamepad* como controle virtual; o sistema já escreve
o mapeamento do RetroArch e do PPSSPP quando instala os emuladores.

| Situação | O que fazer |
| --- | --- |
| Abrir o menu de pausa do PPSSPP | **Select + Start** (o combo `Pause` do `controls.ini`) |
| Sair do PPSSPP pelo controle | **Select + Start** (o `Exit App` do PPSSPP também usa o combo) |
| Sair de um jogo travado | Segure **Start + B** por 1,5 s: o launcher mata o filho |
| Dormir ou acordar | Toque em **Power** (ou o botão de energia) |
| Volume | Botões de volume continuam controlando o mixer real |

Se um botão parecer trocado no RetroArch, no PPSSPP ou num dos cores novos, rode
no console:

```bash
giochi-retro --controle
giochi-psp --controle
```

Isso reescreve o mapa do controle para o índice atual do pad virtual. Os cartões
fazem isso automaticamente antes de abrir, mas os comandos servem para conferir
ou corrigir sem abrir a interface. Os wrappers `giochi-dc`, `giochi-scummvm`,
`giochi-ps2` e `giochi-3ds` delegam ao `giochi-retro`, então o mesmo
`giochi-retro --controle` vale para eles.

### 6.7 Configuração, saves e logs

| O que | Onde |
| --- | --- |
| Runtime do RetroArch | `/user/retroarch/bin/retroarch` |
| Config do RetroArch | `/user/retroarch/bin/retroarch.cfg` |
| Cores libretro | `/user/retroarch/cores/*.so` |
| Configuração do usuário (RetroArch) | `/user/retroarch/.config/retroarch/` |
| Saves do RetroArch | junto das ROMs e em `/user/retroarch/.config/retroarch/` |
| BIOS do Dreamcast (opcional) | `/user/retroarch/.config/retroarch/system/dc/dc_boot.bin` |
| BIOS do PlayStation 2 (obrigatória) | `/user/retroarch/.config/retroarch/system/pcsx2/bios/` |
| Dados do Nintendo 3DS (Azahar) | `/user/retroarch/.config/retroarch/saves/Azahar/Azahar/` |
| Runtime do PPSSPP | `/user/ppsspp/bin/PPSSPPSDL` |
| Jogos do PPSSPP | `/user/ppsspp/jogos/` |
| Config/saves do PPSSPP | `/user/ppsspp/.config/ppsspp/` |
| Config do melonDS (`giochi-ds`) | `/user/retroarch/.config/retroarch/config/melonDS/melonDS.opt` |
| Log do RetroArch (também dos cores dc/scummvm/ps2/3ds) | `/user/.giochi/retroarch.log` |
| Log do PPSSPP | `/user/.giochi/ppsspp.log` |
| Cartões criados pelo launcher | `/user/apps/<id>/` (marca `.giochi-emulador`) |

Tudo o que é configurável fica em `/user`, que é a partição de dados e
sobrevive quando a imagem do sistema não é regravada por cima. Nada foi parar em
`/root`.

### 6.8 Atualizar, remover e conferir

**Conferir o estado.**

```bash
bash scripts/aparelho.sh emuladores     # catálogo do PC + marcadores no console
ssh root@10.55.0.2 'giochi-retro --status'
ssh root@10.55.0.2 'giochi-psp --status'
ssh root@10.55.0.2 'giochi-ds --status'
ssh root@10.55.0.2 'giochi-dc --status'
ssh root@10.55.0.2 'giochi-scummvm --status'
ssh root@10.55.0.2 'giochi-ps2 --status'
ssh root@10.55.0.2 'giochi-3ds --status'
```

O `--status` de cada wrapper verifica o binário, as dependências, o controle e,
no caso do RetroArch, o driver de vídeo e o Core Downloader. Os wrappers novos
também dizem o que falta: o `giochi-ps2 --status` acusa a BIOS ausente, o
`giochi-dc --status` avisa se há o `flycast_libretro.so` do buildbot (que não
roda aqui), o `giochi-3ds --status` avisa se há um `citra_libretro.so` no lugar
do Azahar e lembra que o renderizador é de software.

Se o `giochi-retro --status` acusar cfg sem `video_context_driver = ""` (o
efeito do `gl_sdl` herdado que quebra o `glcore` do ScummVM), rode
`giochi-retro --cores`: ele escreve a linha vazia e conserta sem reinstalar o
runtime. O caminho definitivo é o RetroArch **r5**.

**Atualizar um emulador.** Rode o mesmo comando de instalação de novo
(`aparelho.sh emulador <id>`). Ele baixa o pacote atual do catálogo, confere o
`sha256`, instala por cima e o launcher atualiza o cartão na próxima revisão. Se
o arquivo já estiver igual, a sincronização do cartão não reescreve nada.

Para atualizar o RetroArch, rode `aparelho.sh emulador retroarch`: o catálogo
aponta para o **r5** e o `giochi-retro --instalar` substitui o runtime e o cfg.
Os cores novos (Flycast GLES3, ScummVM, PCSX2 e Azahar) foram fixados nos hashes
da release `emuladores-1` em 22/12/2026; se um core do buildbot mudar de noite
no upstream, o pacote da Giochi continua o mesmo que foi medido.

**Remover.** Remova a pasta do runtime e depois peça ao launcher para
sincronizar (ou reinicie o console):

```bash
ssh root@10.55.0.2 'rm -rf /user/retroarch'
# o cartão do RetroArch e o de todos os cores saem na próxima revisão (2 s)
# para remover só um core:
ssh root@10.55.0.2 'rm -f /user/retroarch/cores/mgba_libretro.so'
ssh root@10.55.0.2 'rm -f /user/retroarch/cores/flycast_gles_libretro.so'
ssh root@10.55.0.2 'rm -f /user/retroarch/cores/scummvm_libretro.so'
ssh root@10.55.0.2 'rm -f /user/retroarch/cores/pcsx2_libretro.so'
ssh root@10.55.0.2 'rm -f /user/retroarch/cores/azahar_libretro.so'
```

O launcher apaga somente os cartões que ele mesmo criou (os que têm
`.giochi-emulador`), não pastas de jogos ou apps instalados por outros meios.

### 6.9 Problemas comuns de emulador

| Sintoma | O que provavelmente é | O que fazer |
| --- | --- | --- |
| Instalei e o ícone não aparece na aba Apps | O launcher ainda não revisou o disco (espera até 2 s) ou a instalação falhou no meio | Rode `bash scripts/aparelho.sh emuladores` e depois `giochi-launcher --sincronizar-emuladores` (§6.3) |
| O cartão aparece, mas não abre | O runtime foi apagado ou está sem `+x` / sem ELF aarch64 | Rode `giochi-retro --status` ou `giochi-psp --status` e reinstale com `aparelho.sh emulador <id>` |
| Tela preta ou "Error when switching mode" | Outro processo está segurando `/dev/dri/card0` (emulador órfão de execução anterior) | Feche o jogo pelo launcher ou `kill <pid>` do processo indicado no log; o DRM é exclusivo |
| Menu do RetroArch em pé/vertical no X55 | O cartão não usou o overlay `gl` + `gl_sdl` | Reinstale o cartão rodando `--sincronizar-emuladores`; o overlay fica em `/user/apps/retroarch/emulador.cfg` |
| Jogo abre sem controle | O mapa do controle ficou para trás (mudou o índice do pad) | `giochi-retro --controle` ou `giochi-psp --controle`; abra de novo pelo cartão |
| Botão A e B trocados | O SDL montou o mapa automático em vez do mapa do projeto | Confira `/etc/giochi/gamecontrollerdb.txt` e rode o `--controle` do wrapper |
| PPSSPP sem texto ou "Failed to load font_atlas" | O PPSSPP foi aberto fora de `/user/ppsspp` | Abra pelo cartão do launcher (o script faz `cd /user/ppsspp`) |
| Core de NDS não abre | Falta o `retroarch` ou o `melonDS` não foi configurado | Instale o `retroarch`, depois `aparelho.sh emulador nds`; rode `giochi-ds --status` |
| Core de NDS não responde ao toque | O modo de toque do melonDS não é `Joystick` | `giochi-ds --touch Joystick` (stick direito move o cursor, R3 toca) |
| PS2 para em `Could not find any valid PS2 BIOS File` | A BIOS do PS2 não está em `/user/retroarch/.config/retroarch/system/pcsx2/bios` (não vem na imagem nem no pacote) | Copie um dump legal do seu PS2 (ex.: `SCPH-*.bin`) para essa pasta; `giochi-ps2 --status` diz se a BIOS está presente |
| PS2 carrega o core mas cai no software | RetroArch r4 não aceita o contexto OpenGL ES 3.1 do LRPS2 | Instale o RetroArch **r5**: `aparelho.sh emulador retroarch`; confira com `giochi-retro --status` |
| ScummVM morre com `GLSL 0.00 is not supported` | `video_context_driver = "gl_sdl"` herdado do cfg do usuário vazou para o `glcore` | Instale o RetroArch r5 (cfg do sistema com `video_context_driver = ""`) ou rode `giochi-retro --cores`; no cartão do launcher o overlay `gl` + `gl_sdl` próprio já vence |
| Dreamcast não abre com o core do buildbot | O `flycast_libretro.so` do buildbot pede GL de desktop e `libgomp.so.1`, que a imagem não tem | Remova o core do buildbot e use o pacote GLES3: `aparelho.sh emulador dc`; o marcador correto é `retroarch/cores/flycast_gles_libretro.so` |
| Dreamcast mostra `Unable to find bios ... Exiting...` no log e continua | É o `msgboxf` do Flycast; sem BIOS ele segue para o HLE `reios` | Não é fatal — se o jogo abrir, ignore; para usar BIOS, ponha `dc_boot.bin`/`dc_flash.bin` em `/user/retroarch/.config/retroarch/system/dc/` |
| Core de 3DS não abre ou falta `giochi-3ds` | O pacote precisa do core Azahar (`azahar_libretro.so`), não do `citra_libretro.so` do buildbot | `aparelho.sh emulador 3ds`; `giochi-3ds --status` avisa se houver `citra` no lugar e confirma o renderizador de software |
| Jogo de 3DS lento (3D ou comercial) | O Azahar roda em **software** (sem GPU): homebrew e jogos 2D são o alvo; jogos 3D ficam abaixo do jogável | Não há ajuste de GPU para este core nesta imagem; é o custo do renderizador de software no RK3566 |
| `aparelho.sh emulador dc`/`scummvm`/`ps2`/`3ds` diz que falta `giochi-dc` (ou outro) | A imagem do console é anterior a 22/12/2026 e não tem os wrappers novos | Atualize a imagem do console; o `aparelho.sh` recusa antes de enviar arquivos |
| Core instalado com 0 byte ou `NÃO é ELF64 aarch64` | Download interrompido ou arquivo errado no lugar do `.so` | Rode de novo `aparelho.sh emulador <id>`; o `--status` do wrapper acusa o arquivo inválido e reinstala |
| `aparelho.sh emulador` recusa "não é uma partição montada" | `/user` não subiu | Ligue o console normalmente ou rode `/etc/init.d/S20userdata start` por SSH |
| Falta uma ferramenta do sistema | A imagem é anterior a 03/12/2026 | Atualize a imagem do console; o emulador depende de `giochi-retro`/`giochi-psp`/`giochi-ds` em `/usr/bin` |
| Erro de SHA-256 ao baixar | O pacote baixado está corrompido ou o catálogo mudou | Tente de novo com `aparelho.sh emulador <id>`; não instale ignorando o erro |

### 6.10 O que foi medido — e o que ainda não foi

Testado no X55 em 20/12/2026:

- instalação dos sete itens originais pelo PC, com `sha256` conferido:
  `retroarch`, `ppsspp`, `n64`, `nds`, `nes`, `gba` e `megadrive`;
- `giochi-retro --status`, `giochi-psp --status` e `giochi-ds --status` com
  estado pronto;
- os cartões com ícone na aba Apps, abertos pelo launcher, e o launcher
  descobrindo os emuladores nos 2 s seguintes à instalação;
- a gravação dos cartões em `/user/apps` com `metadata.json`, `capa.png`,
  script de entrada executável e marca `.giochi-emulador`.

Matriz nova, medida no X55 em 22/12/2026 pelo Giochi System (detalhe em
`GIOCHI-SYSTEM/docs/emuladores.md`):

- **Azahar (3DS)** — o core de software desenhou o homebrew 3DShell a 400×480;
  o throughput no Cortex-A55 no renderizador de software foi de **13,7–14,5 fps**.
  Um jogo comercial/3D fica abaixo disso;
- **Flycast GLES3 (Dreamcast)** — abriu o Crazy Taxi 2 (`.gdi`) pelo
  `giochi-dc --rodar`, pediu contexto OpenGL ES 3.1, caiu no HLE `reios` e
  desenhou a 720×540 (4:3) no buffer retrato 720×1280;
- **ScummVM** — abriu `/user/games/bass` (Beneath a Steel Sky), escolheu o jogo
  e seguiu no renderizador de software, a 1280×720;
- **PCSX2/LRPS2** — core de 11 MB instalado, `giochi-ps2 --status` OK e BIOS
  ausente (como esperado); o core carrega e para na falta da BIOS;
- **RetroArch r5** — `--enable-opengles3_1` e `video_context_driver = ""` no
  cfg do sistema; os cores novos foram instalados por
  `giochi-retro --instalar-core` e o r5 por `giochi-retro --instalar`.

Ainda **não** foi medido com o aparelho na mão:

- PS2 com BIOS e um jogo rodando: faltou a BIOS e as extensões GLES que o
  LRPS2 exige (`GL_EXT_shader_io_blocks`, `glDrawElementsBaseVertex`) não foram
  lidas no panfrost;
- Flycast com um jogo indo até o menu/partida; só o boot do REIOS com o Crazy
  Taxi 2 foi medido;
- Azahar com jogo comercial ou 3D (o número é do 3DShell, homebrew 2D);
- jogar uma ROM de NES, GBA, Mega Drive e N64 do começo ao fim pelo cartão;
- N64 com jogo 3D — o core está instalado, mas o desempenho não foi medido;
- um jogo de PSP aberto pelo **cartão** (o menu abre; o jogo pelo comando
  `giochi-psp --rodar` foi o que se testou antes);
- modo DSi do melonDS e save state/save de cartucho num ciclo completo;
- outros aparelhos além do X55.

Os emuladores e os cores não são obra da Giochi e não vão para a imagem
assinada; o que o sistema faz é baixá-los pelo PC, conferir integridade,
instalar em `/user` e materializar o cartão com crédito no `metadata.json` e no
próprio script.

## 7. Conferir o que está instalado

- **No aparelho:** abra o launcher. Jogos ficam na aba Jogos; apps na aba Apps.
  Ele relê o disco a cada 2 s, então o que você instalou aparece sem reiniciar. A
  tela vazia diz em **quais pastas** o launcher procurou.
- **No aparelho, veredito completo:** `giochi-selftest` imprime `PASS`/`WARN`/
  `FAIL`/`SKIP` de rede, áudio, relógio, atualização, entre outros. `giochi-update`
  (sem rede) diz a versão instalada e a disponível na release (§7.2).
- **Pelo PC, por SSH:** `bash scripts/aparelho.sh diagnostico` mostra o catálogo
  detectado, as quatro raízes e o espaço de `/user`; `bash scripts/aparelho.sh
  log` mostra o `launcher.log`, o `init.log` e o log manual; `bash scripts/aparelho.sh
  verificar` compara o quadro renderizado com a referência.
- **Pelo launcher, no terminal:** `giochi-launcher --listar` imprime quantos
  app(s) o catálogo tem.
- **A versão do sistema:** `cat /etc/giochi/os-version` (desde a 0.1.7) — é o
  mesmo texto do `system.version` da release.
- **Pelo painel:** a coluna **no console** distingue instalado de "só arquivo".

### 7.1 Remover um app ou jogo

O que a loja instalou vive em `/user/apps/<id>` (app) ou `/user/games/<id>`
(jogo). **Apagar a pasta é desinstalar**: o launcher varre as quatro raízes na
abertura e monta a lista do que existe no disco, então não há registro para
editar em outro lugar. Pelo PC:

```bash
# troque o caminho pelo do seu cartão montado
rm -rf /media/<você>/GIOCHI_USER/apps/<id>
```

O que veio **na imagem** fica em `/opt/giochi`, que é somente leitura: para tirar
um app embutido é preciso gravar outra imagem.

### 7.2 Atualizar o sistema pelo aparelho (OTA)

Desde a **0.1.7** o aparelho tem o próprio atualizador, `giochi-update`. Ele
consulta a release do Giochi os (este repositório), lê o `<aparelho>-release.json`
e compara o `system.version` com a versão instalada — o arquivo gravado na
imagem em `/etc/giochi/os-version` (o mesmo valor do `release.json`). A consulta
e o download são automáticos; **a gravação só acontece com a sua confirmação**.

**O automático.** O `S55update` agenda `giochi-update --auto` 20 s depois do
boot; quando a internet aparece (`giochi-net --wifi`/`--usb`), o gancho do
`giochi-net` dispara o mesmo. O `--auto` é `--check` + `--baixar`: consulta e
baixa a imagem para `/user/.giochi/update/`, conferindo o `system.imageSha256`
(do `.img.xz` comprimido). **Não instala nem reinicia.**

**Pelo terminal (SSH).** O launcher ainda não tem a tela de atualização (§9), e
por isso a confirmação hoje é por SSH:

```bash
ssh root@10.55.0.2 'giochi-update'            # estado: instalada e disponível
ssh root@10.55.0.2 'giochi-update --check'    # consulta a release (texto)
ssh root@10.55.0.2 'giochi-update --check --json'
ssh root@10.55.0.2 'giochi-update --baixar'   # baixa e confere o sha256
ssh root@10.55.0.2 'giochi-update --instalar' # confirmação: grava p1+p2 e reinicia
ssh root@10.55.0.2 'giochi-update --limpar'   # apaga a imagem baixada
```

O `--instalar` baixa primeiro se ainda não houver imagem (`--baixar` faz só o
download), confere o `sha256` de novo e então grava: copia `[32 KiB, início da
p3)` da imagem nova para o mesmo lugar do cartão, **preservando o MBR e a p3**
(`/user`, com apps, jogos, ROMs, emuladores e o estado do atualizador) e
substituindo p1 e p2. No fim grava o estado em `/user/.giochi/update/estado` e
reinicia. **Não desligue nem tire o cartão durante a gravação** (~1–2 min).

**Canais.** O padrão é `giochi-os` — a release deste repositório
(`releases/latest/download/<aparelho>-release.json` e `<system.image>`).
`giochi-update --canal giochi-system` troca para as imagens do Giochi System
(o canal `imagens`, que compara o `commit` do `build-info.txt`); o ALFA
(`imagens-alfa`) não é canal de propósito. Para a maioria dos usuários o padrão
`giochi-os` é o certo. O canal escolhido fica em `/user/.giochi/update/canal`.

**O que o atualizador NÃO tem** (leia antes de contar com ele):

- **Assinatura criptográfica.** A integridade é o `sha256` publicado no mesmo
  release, por HTTPS — pega download truncado ou corrompido, não um repositório
  comprometido.
- **A/B nem rollback.** A imagem velha é sobrescrita; queda de energia no meio
  da gravação deixa o cartão para regravar pelo PC (§7.3).
- **Layout livre.** O MBR da imagem tem de casar com o do cartão (assinatura
  `0x47494f43`, p1 FAT de 256 MiB, p2 ext4 de 1024 MiB, p3 na emenda). Divergiu,
  ele recusa e manda regravar pelo PC.
- **Downgrade.** Versão instalada mais nova que a do canal → "em dia".
- **Redimensionar a p3.** Ela sobrevive, e o primeiro boot volta a crescer se
  estiver vazia; o atualizador não mexe nela.
- **Internet de graça.** O aparelho não sai para a internet sozinho: use o
  Wi-Fi ou o `giochi-net --usb` (§3.1). Sem rede, `--check` sai com
  `{"ok":false,"erro":"sem-internet"}`; e, com relógio atrasado demais, com
  `{"ok":false,"erro":"relogio"}` (o `--check` chama `S50hwclock start` antes de
  consultar, mas sem internet o NTP não acerta).

As versões se comparam por componente numérico (`0.1.10` > `0.1.9`). Em
`--check --json` a resposta é uma linha:

```json
{"ok":true,"canal":"giochi-os","instalada":"0.1.7.1","disponivel":false,"versao":"0.1.7.1","commit":"","tamanho_bytes":67875516,"baixado":false,"arquivo":""}
```

**De qual versão em diante.** A `0.1.6` e anteriores **não** têm `giochi-update`
nem `/etc/giochi/os-version` — nelas a versão nova entra regravando pelo PC
(§7.3). A `0.1.7` já traz o atualizador; a **`0.1.7.1`** é a primeira com ele
medido de ponta a ponta no X55 (instalação completa, reinício, `/user` intacto,
relógio certo depois do reboot e sonda em `github.com`). Quem está em imagem
anterior: **regrave uma vez pelo PC** (§7.3) e daí em diante a atualização pode
ser pelo aparelho.

### 7.3 Regravar a imagem pelo PC (o que a gravação apaga)

Gravar o `.img` novo **apaga tudo**, inclusive a partição de dados
`GIOCHI_USER` (a p3), onde estão os jogos, os apps da loja, as músicas, as ROMs
e os emuladores. O `.img` traz a p3 vazia. É o caminho para sair de uma imagem
anterior à 0.1.7.1, para mudança de layout ou se a gravação pelo aparelho falhou.

Antes de regravar:

```bash
# do cartão para o PC — o que não vem na imagem
cp -r /media/<você>/GIOCHI_USER/apps      ~/giochi-backup/
cp -r /media/<você>/GIOCHI_USER/games     ~/giochi-backup/
cp -r /media/<você>/GIOCHI_USER/musica    ~/giochi-backup/
cp -r /media/<você>/GIOCHI_USER/roms      ~/giochi-backup/
cp -r /media/<você>/GIOCHI_USER/retroarch ~/giochi-backup/
cp -r /media/<você>/GIOCHI_USER/ppsspp    ~/giochi-backup/
cp -r /media/<você>/GIOCHI_USER/config    ~/giochi-backup/
cp -r /media/<você>/GIOCHI_USER/ports     ~/giochi-backup/
```

Depois de regravar, devolva as pastas para o cartão (ou reinstale os `.giochi`
pelo painel e os emuladores com `aparelho.sh emulador <id>`). O primeiro boot
volta a crescer a p3 até o tamanho do cartão.

## 8. Problemas comuns

| Sintoma | Causa provável | O que fazer |
| --- | --- | --- |
| Instalei e não aparece no launcher | o `.giochi` foi só copiado, não extraído | use **Enviar** no modo `ssh`, ou rode `aparelho.sh instalar-do-cartao`; o log do launcher diz `entrou o app …` quando ele vê |
| "Pacote sem assinatura" | conteúdo de terceiro (PortMaster, itch.io) | confirme o sideload (`--aceitar-sideload` / botão do painel) |
| "Assinatura não confere" | pacote assinado com a chave do PC, aparelho confere com a dele | o painel oferece enviar assim mesmo e explica o que se perde |
| "Sem espaço" | a partição `/user` encheu | `giochi-store espaco`; apague pacotes antigos ou use outro cartão |
| O painel não acha o console | cabo, rede, **Modo USB** errado ou cartão | veja o campo `cabo:`; em **Config › Sistema › Modo USB** o padrão é `Device (RNDIS)` (§3.2); `giochi-usbnet --status` diz o que falta |
| O aparelho não atualiza: `giochi-update --check` diz `sem-internet` | o aparelho não tem rota para fora (o `usb0` não anuncia rota nem DNS) | Wi-Fi em **Config › Rede e BT** ou `giochi-net --wifi "SSID" 'senha'`; `giochi-net` diz qual camada falhou (§3.1) |
| `giochi-update --check` diz `erro: relogio` | relógio antes do certificado HTTPS (imagem recém-gravada nasce em 2017) | conecte a internet e rode `/etc/init.d/S50hwclock start` (o `--check` tenta sozinho) |
| `giochi-update` mostra `instalada: desconhecida` | imagem sem `/etc/giochi/os-version` (0.1.6 ou anterior) | regrave pelo PC uma vez (§7.3); da 0.1.7.1 em diante a versão está na imagem |
| `giochi-update --instalar` diz `o layout da imagem não é o do cartão` | o MBR da imagem não é o do cartão (outra build/partições) | regrave o cartão pelo PC com a `.img` da release (§7.3) |
| Falta de luz ou erro no meio da atualização pelo aparelho | não há A/B nem rollback; a imagem velha foi sobrescrita | regrave o cartão pelo PC (§7.3); a p3 (`/user`) continua lá |
| Wi-Fi não lista redes / diz `sem rádio neste aparelho` | o R35S não tem rádio de Wi-Fi nem Bluetooth | use o cabo USB com NAT (`giochi-net --usb`, §3.1) ou outro aparelho |
| Jogo Godot / itch.io morre com `cannot open display` ou `libGL.so.1` | o binário pede X11/Wayland e o pacote não passou pelo `giochi-compat` | `giochi-compat --check <binário>`; repacote com o forge (que insere `bin/iniciar.sh`) — §5.8 |
| PortMaster não abre | runtime não incluído no build | `giochi-selftest` no aparelho; sem python3/bwrap o pacote não roda |
| Controle responde no layout errado | controle virtual incompleto na imagem | `/etc/init.d/S52gamepad status`; o `README.txt` da release diz o veredito |
| O jogo abre e fecha | dependência ausente ou GLES | veja o log em `/user/.giochi/launcher.log` (`aparelho.sh log`); o `README.txt` diz o que a imagem tem |

Para problemas de emulador (RetroArch, PPSSPP e cores), veja a tabela própria
em §6.9.

## 9. O que ainda não existe (e por isso não está prometido aqui)

- **Servidor de loja.** A `loja` gráfica mostra catálogo e fluxo de pagamento em
  simulação; ainda não há backend cobrando. O caminho que instala hoje é o
  painel/`store` com pacotes locais.
- **Instalação sozinha pelo cartão.** Copiar o `.giochi` para `games/` não
  instala: o sistema não tem serviço de init que leia pacotes. Quem extrai é o
  `instalar-do-cartao`, disparado pelo PC.
- **Verificação de assinatura no aparelho.** O instalador do cartão confere
  SHA-256 e o entrypoint, mas não a assinatura Ed25519 — o PC confere antes de
  enviar.
- **Envio pelo `.pyz`.** O painel empacotado não leva o `scripts/aparelho.sh`;
  o modo `ssh` pede o repositório clonado.
- **Release dos programas de PC.** Enquanto não houver uma release do Giochi app
  com `dist/pc/`, gere os `.pyz` com `node scripts/empacotar-pc.mjs`.
- **Botão de atualizar no launcher.** O `giochi-update` já atualiza pelo
  aparelho (§7.2), mas o launcher ainda não tem a linha/tela de atualização — a
  confirmação hoje é por SSH (`giochi-update --instalar`).
- **A/B, rollback e assinatura criptográfica do OTA.** O atualizador grava p1+p2
  por cima e confia no `sha256` publicado no release por HTTPS; queda de energia
  na gravação exige regravar pelo PC (§7.3).
- **Compat X11/Wayland medido com um jogo real.** O pacote, o wrapper e a
  decisão pelo `DT_NEEDED` estão medidos; um jogo rodando sob `cage`/Xwayland no
  aparelho ainda não foi medido (§5.8).

## 10. Máquina virtual (QEMU)

Para conhecer o sistema sem hardware, baixe o disco e o kernel do alvo virtual.
O `README.txt` traz o comando pronto; o login é `root`, senha definida no build
(padrão `giochi-system`). A imagem é **headless**: o console serial é a
interface, e os apps rodam à mão:

```bash
SDL_VIDEODRIVER=dummy /opt/giochi/apps/launcher/bin/giochi-launcher
```

Os jogos 3D pedem GLES e não abrem numa VM sem GPU. O alvo virtual **não** é
cartão: gravar o disco num cartão SD não produz um aparelho que inicializa.

## 11. Onde ler mais

- [Junção](juncao.md) — o contrato entre sistema, apps e jogos.
- [Site](site.md) — como a página de download é gerada.
- [Giochi app — programas de PC](https://github.com/xtrempkch-droid/GIOCHI-APP/blob/main/docs/pc.md)
- [Giochi app — loja](https://github.com/xtrempkch-droid/GIOCHI-APP/blob/main/docs/loja.md)
- [Giochi app — pacote `.giochi`](https://github.com/xtrempkch-droid/GIOCHI-APP/blob/main/docs/pacote.md)
- [Giochi app — apps no cartão](https://github.com/xtrempkch-droid/GIOCHI-APP/blob/main/docs/cartao-sd.md)
- [Giochi app — tutorial dos emuladores](https://github.com/xtrempkch-droid/GIOCHI-APP/blob/main/docs/tutorial-emuladores.md)
- [Giochi app — PortMaster](https://github.com/xtrempkch-droid/GIOCHI-APP/blob/main/docs/portmaster.md)
- [Giochi System — emuladores e cores](https://github.com/xtrempkch-droid/GIOCHI-SYSTEM/blob/main/docs/emuladores.md)
- [Giochi System — atualização pelo aparelho (OTA)](https://github.com/xtrempkch-droid/GIOCHI-SYSTEM/blob/main/docs/atualizacao.md)
- [Giochi System — compat X11/Wayland](https://github.com/xtrempkch-droid/GIOCHI-SYSTEM/blob/main/docs/compat-x11-wayland.md)
- [Giochi System — sistema base: USB, SSH, `giochi-net`](https://github.com/xtrempkch-droid/GIOCHI-SYSTEM/blob/main/docs/sistema-base.md)
- [Giochi app — modo USB e atualização](https://github.com/xtrempkch-droid/GIOCHI-APP/blob/main/docs/usb-e-atualizacao.md)
- [Giochi app — carrossel, driver de vídeo e log](https://github.com/xtrempkch-droid/GIOCHI-APP/blob/main/docs/carrossel-driver-log.md)
- [Giochi app — Wi-Fi e Bluetooth](https://github.com/xtrempkch-droid/GIOCHI-APP/blob/main/docs/rede.md)
