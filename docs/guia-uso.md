# Guia de uso — sistema, loja, apps e jogos

Este é o guia de quem **usa** o Giochi, não o de quem compila. Ele cobre o
caminho inteiro: gravar a imagem, ligar o aparelho, instalar apps e jogos e
conferir se o que você instalou realmente aparece.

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

## 1. O que vem na imagem — e o que não vem

| Peça | Vem na imagem? | Onde |
| --- | --- | --- |
| Linux, kernel, boot e drivers | **sim** | — |
| Launcher (a interface do aparelho) | **sim** | `/opt/giochi/apps/launcher` |
| Apps de imagem (ex.: `musica`) | **sim** | `/opt/giochi/apps/<id>` |
| Jogos embutidos no build | **sim** | `/opt/giochi/apps/<id>` — é onde a junção escreve; o launcher também lê `/opt/giochi/games/<id>` |
| Painel, store, forge e loja (GUI) | **não** | rodam no **PC** |
| Pacote do PortMaster | **não** | sideload, instalado em `/user` |

A loja **não roda no aparelho**. O console é aarch64 e sem servidor de loja; o
PC é onde você compra, organiza e envia. O que a imagem entrega é o sistema e o
launcher; apps e jogos que não vieram no build chegam depois, pela loja ou pelo
cartão.

## 2. Gravar a imagem no cartão SD

Baixe o arquivo do **seu** aparelho na página de download. O nome segue
`giochi-<aparelho>-<versão>.img.xz`.

```bash
# 1. confira o checksum do aparelho (o arquivo <aparelho>-SHA256SUMS)
sha256sum -c powkiddy-x55-SHA256SUMS

# 2. descomprima — o dd grava bytes crus, não o .xz
xz -dk giochi-powkiddy-x55-0.1.5.1.img.xz

# 3. grave (troque /dev/sdX pelo cartão CERTO)
sudo dd if=giochi-powkiddy-x55-0.1.5.1.img of=/dev/sdX bs=4M conv=fsync status=progress
```

> **O cartão será apagado por completo.** Confira o nome do dispositivo duas
> vezes (`lsblk` mostra o tamanho e o ponto de montagem). Gravar no disco do PC
> é o erro que não tem desfazer.

O `README.txt` que acompanha a release repete estes passos com os nomes da sua
versão e diz quais apps vieram embutidos.

## 3. Primeiro boot e launcher

Coloque o cartão, ligue e espere. Na primeira abertura o launcher pede o idioma
(dez disponíveis) e usa inglês como padrão; depois disso, **Config › Aparência**
troca idioma e tema.

O launcher **relê o disco a cada 2 segundos**: instalar um app pela loja com ele
aberto faz o cartão novo aparecer sozinho, sem reiniciar. O log diz o que mudou
(`catálogo: entrou o app «x»`), o que responde "ele viu o meu?" — e não só
"quantos ele vê".

| Controle | O que faz |
| --- | --- |
| Direcional | move o foco |
| **A** | confirma; na Home, inicia o jogo |
| **B** | volta um nível |
| **X** | detalhes / ficha do jogo |
| **Y** | busca |
| **L1 / R1** | troca de aba (Início, Jogos, Apps, Config) |
| **L2 / R2** | troca de sub-aba |
| **Start** | menu de energia |
| **Start + B** (segurados) | força a saída de um jogo travado |
| Volume | sobe/desce no mixer |
| Power (toque) | dorme / acorda |

O app **Música** lê a pasta `/user/musica` do cartão. Se ela estiver vazia, ele
mostra o caminho que procurou — é o mesmo aviso que aparece no launcher quando
não há jogo instalado.

## 4. Onde cada coisa fica no aparelho

| Caminho | O que é |
| --- | --- |
| `/opt/giochi/apps/<id>` | apps e jogos que vieram na imagem |
| `/opt/giochi/games/<id>` | jogos que o build separou nessa raiz |
| `/user/apps/<id>` | apps instalados pela loja |
| `/user/games/<id>` | jogos instalados pela loja |
| `/user/musica` | músicas do app Música |
| `/user/ports` | ports instalados pelo PortMaster; a GUI deles também publica um cartão em `/user/apps/portmaster-<nome>` |

O launcher procura nas **quatro** raízes (`/opt/giochi/apps`,
`/opt/giochi/games`, `/user/apps` e `/user/games`). O tipo (`app` ou `game`)
decide a aba; quando o pacote declara o tipo errado para a raiz, o launcher avisa
em vez de esconder.

**`/user` é uma partição separada** (`GIOCHI_USER`), não o rootfs. Perguntar
espaço com `df /` responde a pergunta errada — use `giochi-store espaco`, que
mede o destino certo.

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

   No modo `ssh` o launcher vê o app/jogo na próxima abertura. No modo `cartão` o
   arquivo fica parado em `games/` até alguém extrair — ver §5.3.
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

## 6. Conferir o que está instalado

- **No aparelho:** abra o launcher. Jogos ficam na aba Jogos; apps na aba Apps.
  Ele relê o disco a cada 2 s, então o que você instalou aparece sem reiniciar. A
  tela vazia diz em **quais pastas** o launcher procurou.
- **Pelo PC, por SSH:** `bash scripts/aparelho.sh diagnostico` mostra o catálogo
  detectado, as quatro raízes e o espaço de `/user`.
- **Pelo launcher, no terminal:** `giochi-launcher --listar` imprime quantos
  app(s) o catálogo tem.
- **Pelo painel:** a coluna **no console** distingue instalado de "só arquivo".

### 6.1 Remover um app ou jogo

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

### 6.2 Atualizar o sistema (e o que a gravação apaga)

Ainda não há atualização pelo aparelho. Versão nova é imagem nova gravada no
cartão — e gravar o `.img` **apaga tudo**, incluindo `/user`, onde estão os seus
jogos, os apps da loja e as músicas.

Antes de regravar:

```bash
# do cartão para o PC — o que não vem na imagem
cp -r /media/<você>/GIOCHI_USER/apps  ~/giochi-backup/
cp -r /media/<você>/GIOCHI_USER/games ~/giochi-backup/
cp -r /media/<você>/GIOCHI_USER/musica ~/giochi-backup/
```

Depois de regravar, devolva as pastas para o cartão — ou reinstale os `.giochi`
pelo painel, que é o caminho que atualiza o catálogo de uma vez.

## 7. Problemas comuns

| Sintoma | Causa provável | O que fazer |
| --- | --- | --- |
| Instalei e não aparece no launcher | o `.giochi` foi só copiado, não extraído | use **Enviar** no modo `ssh`, ou rode `aparelho.sh instalar-do-cartao`; o log do launcher diz `entrou o app …` quando ele vê |
| "Pacote sem assinatura" | conteúdo de terceiro (PortMaster, itch.io) | confirme o sideload (`--aceitar-sideload` / botão do painel) |
| "Assinatura não confere" | pacote assinado com a chave do PC, aparelho confere com a dele | o painel oferece enviar assim mesmo e explica o que se perde |
| "Sem espaço" | a partição `/user` encheu | `giochi-store espaco`; apague pacotes antigos ou use outro cartão |
| O painel não acha o console | cabo, rede ou cartão | veja o campo `cabo:`; o aparelho responde em `10.55.0.2` pelo USB |
| PortMaster não abre | runtime não incluído no build | `giochi-selftest` no aparelho; sem python3/bwrap o pacote não roda |
| Controle responde no layout errado | controle virtual incompleto na imagem | `/etc/init.d/S52gamepad status`; o `README.txt` da release diz o veredito |
| O jogo abre e fecha | dependência ausente ou GLES | veja o log em `/tmp/giochi.log`; o `README.txt` diz o que a imagem tem |

## 8. O que ainda não existe (e por isso não está prometido aqui)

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

## 9. Máquina virtual (QEMU)

Para conhecer o sistema sem hardware, baixe o disco e o kernel do alvo virtual.
O `README.txt` traz o comando pronto; o login é `root`, senha definida no build
(padrão `giochi-system`). A imagem é **headless**: o console serial é a
interface, e os apps rodam à mão:

```bash
SDL_VIDEODRIVER=dummy /opt/giochi/apps/launcher/bin/giochi-launcher
```

Os jogos 3D pedem GLES e não abrem numa VM sem GPU. O alvo virtual **não** é
cartão: gravar o disco num cartão SD não produz um aparelho que inicializa.

## 10. Onde ler mais

- [Junção](juncao.md) — o contrato entre sistema, apps e jogos.
- [Site](site.md) — como a página de download é gerada.
- [Giochi app — programas de PC](https://github.com/xtrempkch-droid/GIOCHI-APP/blob/main/docs/pc.md)
- [Giochi app — loja](https://github.com/xtrempkch-droid/GIOCHI-APP/blob/main/docs/loja.md)
- [Giochi app — pacote `.giochi`](https://github.com/xtrempkch-droid/GIOCHI-APP/blob/main/docs/pacote.md)
- [Giochi app — apps no cartão](https://github.com/xtrempkch-droid/GIOCHI-APP/blob/main/docs/cartao-sd.md)
