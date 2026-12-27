# Junção

Como o Giochi os junta o sistema e os apps.

## Por que duas fases

Uma fase só não funciona, e a razão é de ordem física: **os apps precisam estar
dentro do rootfs antes do Buildroot gerar a imagem**.

```text
fase 1 (apps)     → overlay de rootfs
                      ↓
                    Giochi System compila
                      ↓
fase 2 (package)  → imagem + manifesto + checksum
```

Se o empacotamento tentasse inserir apps depois, teria que remontar a imagem
ext4 e reverter a assinatura — desfazendo justamente o que protege o sistema.

O outro lado do contrato — **o que um app pode esperar do aparelho**, e o que a
junção confere para isso valer — está em
[Contrato de entrada](#contrato-de-entrada--o-que-um-app-pode-esperar-do-aparelho).

## Fase 1 — `apps`

**Entrada:** um ou mais catálogos (ver "Mais de um catálogo" abaixo)
**Saída:** `staging/rootfs-overlay/opt/giochi/apps/`

O que faz, para cada app de distribuição `image`:

1. Confere `status`. Em `scaffold`, pula com aviso.
2. Confere a licença. GPL/AGPL/LGPL em `image` é recusado.
3. Exige `bin/` com conteúdo, `entrypoint` existente e `capa.png` 320×320.
4. Copia `bin/` para `opt/giochi/apps/<slug>/bin/`.
5. Calcula SHA-256 de cada arquivo copiado.
6. Escreve `index.json` — é o que o launcher lê para montar a grade de apps.

O overlay é consumido pelo Giochi System como `BR2_ROOTFS_OVERLAY` adicional.

## Fase 2 — `package`

**Entrada:** `Giochi System/out/<device>/`
**Saída:** `dist/<device>/` com imagem renomeada, `release.json`, `SHA256SUMS`,
`README.txt`

Os três últimos têm o mesmo nome em todo aparelho. Isso vale dentro de
`dist/<device>/`, mas **não** na release do GitHub, onde os anexos são planos e
um sobrescreveria o outro: antes de publicar, `scripts/flatten-release.mjs` os
renomeia para `<device>-SHA256SUMS`, `<device>-README.txt` e
`<device>-release.json`, e ajusta o `sha256sum -c` citado no README.

O que faz:

1. Exige `device.json`, `build-info.txt` e `SHA256SUMS`.
2. **Verifica cada arquivo listado no `SHA256SUMS`.** Hash divergente aborta.
3. Escolhe o artefato principal:
   - havendo imagem de cartão, a **comprimida** tem preferência; entre as cruas,
     a **maior** (kernel e rootfs avulsos são menores que a imagem do cartão);
   - não havendo, usa o `rootfs.ext*` como disco e leva o kernel junto.
4. Copia para `giochi-<device>-<versão>.img` (ou `.img.xz` com `--compress`).
5. Recalcula o SHA-256 do arquivo copiado (não confia no hash de origem: a cópia
   pode ter falhado).
6. Lê o que está dentro da imagem, quando dá: o índice de apps e as peças do
   controle virtual (ver "Contrato de entrada" abaixo).
7. Escreve o manifesto e o `README.txt` com o comando certo para o tipo de alvo.

## Contrato de entrada — o que um app pode esperar do aparelho

A junção compõe sistema e apps, mas o que decide a arquitetura de um app é
outra pergunta: **o mesmo binário responde igual em todo aparelho?**

Desde 17/11/2026, sim — se ele abrir o controle virtual **`Giochi Gamepad`**. O
Giochi System publica um nó único com 17 botões e 4 eixos em `-32767..32767`, e
traduz o hardware de cada placa para ele:

| Aparelho | Como os botões chegam no hardware | `SDL_GameController` no nó físico |
| --- | --- | --- |
| R35S | **um** nó: 17 botões + 4 eixos (`rocknix-singleadc-joypad`) | reconhece |
| X55 / X35H | **dois** nós: `gpio-keys` (botões) + `adc-joystick` (eixos) | **não** — o SDL2 exige `BTN_SOUTH` **e** `ABS_X`/`ABS_Y` no mesmo nó |

Sem o virtual, o mesmo jogo responde com os botões trocados no R35S e certo na
X55, e cada jogo precisaria de um `if` por console. O caso medido está no
`AGENTS.md` §12.74 do GIOCHI-SYSTEM; a referência completa do contrato está em
`docs/contrato-de-entrada.md` daquele repositório.

O que vale para quem integra um app:

- **o device existe em todo aparelho** com o mesmo layout: 17 botões, códigos
  fixos, 4 eixos em `-32767..32767`, `flat=32` no kernel. A zona morta de
  **jogabilidade** continua sendo escolha do jogo;
- **`/etc/giochi/buttons.map` é a fonte da verdade** dos códigos e da
  calibração. No mapa, `axis_<eixo>_min` **e** `axis_<eixo>_max` calibram o
  eixo; sem os dois o daemon repassa o valor cru limitado à faixa canônica, e
  numa faixa 15..1023 isso é curso de 1,5% do analógico;
- **aparelho novo entra editando o mapa**, sem tocar em app;
- o kernel precisa de `CONFIG_INPUT_UINPUT=y`: sem ele não existe `/dev/uinput`,
  e sem `/dev/uinput` não existe o device virtual.

### O que a junção verifica

Ler o catálogo e concluir "a imagem tem o controle" seria chute. A junção abre o
rootfs **que vai ser publicado** — `debugfs` no `rootfs.ext4` do alvo virtual, e
a partição extraída com `dd` no cartão — e confere quatro peças:

| Peça | Caminho na imagem | Sem ela |
| --- | --- | --- |
| daemon | `/usr/bin/giochi-gamepad` (executável) | não há tradução; cada aparelho fica no layout dele |
| serviço | `/etc/init.d/S52gamepad` (executável) | o daemon existe e não sobe |
| mapeamento | `/etc/giochi/gamecontrollerdb.txt` | o `Button::A` do SDL deixa de casar com o `a` do mapa |
| mapa | `/etc/giochi/buttons.map` | não há código nem calibração a traduzir |

O resultado vai para o `release.json` em `input.virtualGamepad`: o que está
presente, o que falta, e a calibração dos eixos lida do mapa. Os avisos:

| Situação | Aviso |
| --- | --- |
| aparelho de cartão sem uma das peças, ou com ela sem bit de execução | `gamepad_incompleto` |
| mapa sem `axis_<eixo>_min` **e** `_max` nos 4 eixos | `mapa_sem_calibracao` |
| imagem comprimida na origem, ou sem `debugfs`/`sfdisk` | `gamepad_nao_verificado` |

Para conferir à mão, com a imagem montada ou o rootfs extraído:

```bash
test -x /usr/bin/giochi-gamepad          || echo "FALTA o daemon"
test -x /etc/init.d/S52gamepad           || echo "FALTA o serviço"
test -f /etc/giochi/gamecontrollerdb.txt || echo "FALTA o mapeamento"
```

Alvo virtual não entra na conta: `input.virtualGamepad.expected` é `false`, e a
ausência das peças no QEMU é normal — não há gamepad físico para traduzir. O
`README.txt` de cada aparelho repete o veredito ("completo", "INCOMPLETO —
falta …" ou "não se aplica"), porque é ele que quem baixa lê.

Medido nesta máquina com o `assemble`: a imagem local do R35S de 15/11/2026,
anterior ao virtual, publica `gamepad_incompleto` (falta daemon, serviço e
mapeamento) **e** `mapa_sem_calibracao` (os 4 eixos sem `min`/`max` — o defeito
que o Giochi System mediu no aparelho). A imagem do QEMU publica
`expected: false` e não avisa nada.

### O que a junção não consegue verificar

`CONFIG_INPUT_UINPUT` não vem em `out/<device>/`: a config do kernel não é
publicada junto do build, e procurar a string no `Image` não é confiável (kernel
comprimido, ou sem `CONFIG_IKCONFIG`). E `/dev/uinput` só existe depois do boot.
Essas duas ficam para o aparelho:

```bash
/etc/init.d/S52gamepad status     # processo + device virtual
```

Se o daemon não subir, o aparelho volta ao layout dele — e o `giochi-selftest`
reporta, para não parecer que está tudo bem. O que a junção garante é que a
imagem **sai** com as peças, e que o manifesto não diz que saiu quando não saiu.

## Alvo virtual (QEMU)

O `qemu-aarch64` não passa por `genimage`: o Buildroot entrega `Image` (kernel) e
`rootfs.ext4`. Não existe "cartão" para montar, e inventar um seria pior — gravar
num cartão SD não produz um aparelho que inicializa.

O empacotamento então publica:

| Arquivo | Papel |
| --- | --- |
| `giochi-qemu-aarch64-0.1.0.img` | o `rootfs.ext4` renomeado; é o disco (`-drive`) |
| `giochi-qemu-aarch64-0.1.0-Image` | o kernel (`-kernel`) |
| `SHA256SUMS` | as duas linhas |
| `README.txt` | comando do QEMU pronto, `root=/dev/vda` e o console do build |

O `release.json` ganha `system.kind: "virtual"` e o bloco `boot` com
`machine`, `cpu`, `smp`, `memoryMiB`, `disk`, `kernel` e `cmdline`. O comando é
gerado por `scripts/lib/qemu.mjs`, a mesma função que monta o `README.txt` e o
bloco do site — assim o texto publicado não diverge sozinho.

## Compressão (`--compress`)

```bash
node scripts/assemble.mjs package ... --compress xz
```

Formatos: `xz` (padrão quando ligado), `zst` e `gz`. Se o binário não existir, o
`gz` sai do `node:zlib` e o nome publicado diz `gz` — o nome nunca mente sobre o
conteúdo.

O arquivo cru **não** fica ao lado do comprimido: dois arquivos com o mesmo
conteúdo dobram o download e convidam a baixar o errado.

## App na imagem é verificado

O manifesto diz "estes apps estão na imagem". Dizer isso a partir do catálogo é
chute: a fase 1 pode não ter entrado no build, e a release passaria a anunciar
app que não existe no aparelho.

Quando o rootfs é um arquivo solto, o `debugfs` lê
`/opt/giochi/apps/index.json` de dentro do ext4 — sem root, sem montar. Se o
índice não estiver lá:

- a release **não** anuncia os apps do catálogo como embutidos;
- emite o aviso `overlay_ausente`;
- marca `apps.imageVerified: true` — o `debugfs` olhou, e a ausência é a resposta.

Sem `debugfs` na máquina, `apps.imageVerified` fica `false` e o catálogo é usado
como antes, com aviso.

## Por que verificar hash duas vezes

A origem tem hash? Sim. Então por que recalcular depois de copiar?

Porque a cópia é onde a falha acontece: disco cheio no meio do `copyFileSync`
produz arquivo truncado **sem erro**. O hash de origem teria sido calculado sobre
o arquivo íntegro; só o recálculo sobre a cópia prova que o que será publicado é
aquilo mesmo.

## Duas pilhas gráficas: o padrão é o estável

Desde 27/12/2026 o GIOCHI-SYSTEM publica **duas pilhas gráficas** para o mesmo
aparelho, e cada uma tem o seu lugar:

| Pilha | Workflow no GIOCHI-SYSTEM | Mesa | Como o Giochi os chega nela |
| --- | --- | --- | --- |
| **estável** (padrão) | `build-linux-arm64.yml` | 24.0.9 (Buildroot 2025.02) | último run bem-sucedido desse workflow |
| **ALFA** | `build-linux-arm64-alfa.yml` | 26.3.3 (`mesa-panfrost-rk3566`, OpenGL 3.3 Core) + PanVK 1.3 | só via `system_run_id` de um run do workflow ALFA |

**O build padrão é sempre o estável.** O `discover` deste repositório busca:

```text
repos/<GIOCHI-SYSTEM>/actions/workflows/build-linux-arm64.yml/runs
    ?branch=main&status=success&per_page=1
```

A consulta não filtra por evento, e não precisa: **todo run de
`build-linux-arm64.yml` é estável**. O ALFA mora em **outro workflow**
(`build-linux-arm64-alfa.yml` — "Build Giochi System ARM64 (ALFA)", só
`workflow_dispatch`), que chama o estável como workflow reutilizável com
`mesa_alpha: "true"`. Matriz, cache e nome do artefato são os mesmos
(`giochi-system-<aparelho>`), mas o run do ALFA nunca aparece naquela consulta.

Para publicar um ALFA de propósito, o `workflow_dispatch` daqui recebe
`system_run_id` com o id de um run do workflow ALFA (o número na URL de Actions)
— o `actions/download-artifact --run-id` não olha o workflow de origem, só o
nome do artefato, que é o mesmo. Não há flag de pilha no `release.yml`: a pilha
**vem declarada** pelo build.

### O que o artefato declara, e o que a junção publica

O `build-info.txt` (no artefato e em `/etc/giochi/build-info.txt` na imagem)
traz três linhas desde 27/12/2026:

```text
mesa=26.3.3       # versão do Mesa na imagem
mesa_alpha=1      # 1 = pilha ALFA; 0 = pilha estável (Mesa 24.0.9)
panvk=1           # 1 = há PanVK (Vulkan) neste aparelho; 0 = não
```

O `assemble` lê esses campos e publica em `release.json#system.graphics`:

```json
"graphics": { "mesa": "26.3.3", "alpha": true, "panvk": true }
```

- **`README.txt`**: linha `gráficos: Mesa 26.3.3 (ALFA) + PanVK` quando `alpha`
  é `true`; `gráficos: Mesa 24.0.9 (estável)` quando `false`.
- **site**: selo **ALFA** no card do aparelho quando `alpha` é `true`, e o
  campo `Gráficos` com `Mesa <versão>` (`+ PanVK` quando houver).
- **artefato anterior a 27/12/2026** não tem as três linhas: `mesa_alpha`
  ausente é lido como `0` (estável), `panvk` ausente é `false` e `mesa` ausente
  cai para `"24.0.9"` — naquelas imagens o Mesa é o do Buildroot 2025.02. É o
  contrato descrito em `GIOCHI-SYSTEM/docs/consumo-pelo-giochi-os.md`.
- **`panvk` vem do build, não é deduzido**: só X55 e X35H (Mali-G52, Bifrost v7)
  têm PanVK no alfa; o R35S (Mali-G31, Bifrost v6) sai `panvk=0` mesmo em ALFA.

O Giochi System tem duas páginas de imagens cruas, `imagens` (estável) e
`imagens-alfa` (teste) — nenhuma delas é a página deste repositório; a página de
download é o `index.html` daqui.

A leitura de `mesa`, `mesa_alpha` e `panvk` passou a valer no commit
`3709ab8` (27/12/2026).

## Manifesto

`release.json` é o contrato que o site consome (`schemaVersion: 2`):

```json
{
  "schemaVersion": 2,
  "product": "Giochi OS",
  "device": { "id": "qemu-aarch64", "name": "QEMU AArch64 Virt", "arch": "arm64", "kind": "virtual" },
  "system": {
    "version": "0.1.0",
    "buildroot": "2024.02",
    "graphics": { "mesa": "24.0.9", "alpha": false, "panvk": false },
    "kind": "virtual",
    "image": "giochi-qemu-aarch64-0.1.0.img.xz",
    "imageSha256": "…",
    "sizeBytes": 123456,
    "sizeHuman": "120.6 KB",
    "kernel": {
      "name": "giochi-qemu-aarch64-0.1.0-Image.xz",
      "sha256": "…",
      "sizeBytes": 12345,
      "sizeHuman": "12.1 KB"
    },
    "artifacts": [
      { "role": "image", "name": "…", "sha256": "…", "sizeBytes": 0, "sizeHuman": "…" },
      { "role": "kernel", "name": "…", "sha256": "…", "sizeBytes": 0, "sizeHuman": "…" }
    ]
  },
  "boot": {
    "machine": "virt",
    "cpu": "cortex-a53",
    "smp": 2,
    "memoryMiB": 512,
    "disk": "giochi-qemu-aarch64-0.1.0.img",
    "kernel": "giochi-qemu-aarch64-0.1.0-Image",
    "cmdline": "root=/dev/vda rw console=ttyAMA0"
  },
  "apps": {
    "embedded": [{ "id": "launcher", "version": "0.1.0", "license": "Proprietary" }],
    "imageVerified": true,
    "store": [{ "id": "shattered-pixel-dungeon", "version": "3.0.0", "license": "GPL-3.0-only", "embedded": false }]
  },
  "input": {
    "virtualGamepad": {
      "expected": true,
      "checked": true,
      "complete": true,
      "present": ["daemon", "servico", "mapeamento", "mapa"],
      "missing": [],
      "notExecutable": [],
      "map": { "axes": 4, "calibrated": ["x", "y", "rx", "ry"], "uncalibrated": [] }
    }
  },
  "generatedAt": "2026-11-13T…",
  "generator": "giochi-os assemble 0.1.0"
}
```

Para imagem de cartão, `kind` é `"card"`, não há `boot` e `kernel` é `null`.

`system.graphics` é aditivo no `schemaVersion: 2`: release antiga não tem o
bloco, e o site o trata como ausente (sem campo nem selo). `mesa` é a versão do
Mesa na imagem (string), `alpha` e `panvk` são booleanos — ver "Duas pilhas
gráficas" acima.

`system.version` é a versão do OS, e o mesmo texto está em
`/etc/giochi/os-version` dentro do rootfs publicado — é o que o `giochi-update`
compara (ver "Atualização pelo aparelho (OTA)").

`input` é aditivo no `schemaVersion: 2` — release antiga não tem o bloco, e
nada além do `README.txt` depende dele. `checked: false` significa "a imagem não
foi inspecionada" (comprimida na origem, ou sem `debugfs`/`sfdisk`), não "não
tem".

`apps.store` existe para transparência: o site mostra o que **não** está na
imagem, então ninguém instala e conclui que o app sumiu.

O site tolera release antiga (`schemaVersion: 1`): sem `kind`, o card é tratado
como cartão.

## Atualização pelo aparelho (OTA)

O Giochi System tem `giochi-update` e `S55update`: o aparelho consulta a
release mais recente **deste** repositório
(`releases/latest/download/<aparelho>-release.json`), compara `system.version`
com a versão instalada e baixa `system.image` conferindo `system.imageSha256`.

Três coisas são contrato desta junção:

| O que | Onde | Quem garante |
| --- | --- | --- |
| `system.version` | `release.json` | a fase `package` (`--version`; sem ele, `buildroot` ou `dev`) |
| `/etc/giochi/os-version` | rootfs da imagem publicada | a mesma fase, com o mesmo `releaseVersion` |
| `system.image`, `system.imageSha256`, `system.sizeBytes` | `release.json` | o artefato publicado (o `.img.xz` comprimido) |

- **O arquivo tem uma linha só** (`0.1.6`), terminada em `\n`. O `giochi-update`
  faz `head -n 1` e aceita a forma crua ou `version=0.1.6`; a junção grava a
  crua, que é a mesma que aparece no `release.json`.
- **Os dois valores saem do mesmo lugar** (`releaseVersion`, na fase
  `package`): `system.version` no manifesto e o conteúdo do arquivo. Gerar um
  de cada fonte é como eles divergiriam.
- **É gravado depois da injeção dos apps e antes de comprimir.** Quando os apps
  são injetados (`--inject-apps`), a versão entra no **mesmo overlay** e na
  mesma passada — cada injeção num cartão extrai e devolve a partição inteira
  (~8 s por GiB). Sem injeção de apps, a versão é gravada sozinha, e o `.img`
  cru já sai com ela; o `.img.xz` publicado é feito depois (`--compress`).
- **Por que o arquivo importa:** sem ele uma imagem recém-gravada responde
  `instalada: "desconhecida"` e oferece como atualização a versão que já está
  nela. O `/user/.giochi/update/estado` (p3) só existe depois de uma
  atualização pelo próprio aparelho, e regravar o cartão o perde.
- **Quando não dá para gravar**, a release sai com `os_version_nao_gravada`:
  imagem comprimida na origem, `debugfs`/`sfdisk`/`e2fsck` ausentes, ou arquivo
  que não abre como ext4. É o mesmo critério de `apps_nao_verificados` — a
  limitação é da máquina/origem, não da imagem.
- **Quando a escrita falha numa imagem que abriu**, a fase `package` para
  (erro, sem publicar): espaço, `debugfs write`, `e2fsck` ou devolução da
  partição. Publicar imagem sem a versão é publicar imagem em que o OTA mente.

O **layout do MBR não muda aqui** — quem o faz é o `make-sd-image.sh` do Giochi
System, e a junção publica o arquivo como veio, sem redimensionar partição. O
atualizador depende disso: ele compara o MBR da imagem com o do cartão
(assinatura de disco `0x47494f43`, p1 em 64 MiB — 256 MiB no FAT —, p2 de
1024 MiB e emenda com a p3) e grava `[32 KiB, início da p3)`, preservando a
partição de dados. Layout diferente faz o `giochi-update` recusar e mandar
regravar pelo PC. Se um dia o layout mudar, o Giochi System precisa avisar
antes (`GIOCHI-SYSTEM/docs/atualizacao.md`).

## Casos de borda tratados

| Situação | Comportamento |
| --- | --- |
| App em `scaffold` | pulado com aviso, não reprova |
| App `host` | ignorado (roda no PC) |
| `bin/` vazio em app `ready` | erro |
| `capa.png` ausente ou fora de 320×320 em app `image` | erro |
| GPL com `distribution: image` | erro |
| Múltiplas imagens na saída | usa a maior, com aviso |
| `SHA256SUMS` citando arquivo inexistente | erro |
| Imagem ausente | erro na fase 2, aviso na geração do site |
| Só kernel + rootfs (alvo virtual) | publica disco + kernel, com aviso `sem_cartao` |
| Overlay de apps fora do build | `overlay_ausente`; manifesto não anuncia app ausente |
| PortMaster ligado no build e runtime incompleto | `portmaster_incompleto`; manifesto publica o que falta |
| PortMaster sem o opt-in do sistema | `input.portmaster.runtime: false`, sem aviso |
| Controle virtual incompleto na imagem | `gamepad_incompleto`; `input.virtualGamepad` publica o que falta |
| Mapa sem calibração de eixo | `mapa_sem_calibracao` (aviso; a imagem é publicada) |
| Imagem comprimida na origem, sem `debugfs`/`sfdisk` | `gamepad_nao_verificado`; `checked: false` |
| Build sem `mesa=`/`mesa_alpha=`/`panvk=` (anterior a 27/12/2026) | pilha estável: `alpha: false`, `mesa: "24.0.9"`, `panvk: false` |
| Versão do OS não entra na imagem (comprimido na origem, sem `debugfs`/`sfdisk`/`e2fsck`, não é ext4) | `os_version_nao_gravada` (aviso; a imagem é publicada assim mesmo) |
| Escrita da versão falha numa imagem que abriu (espaço, `debugfs`, `e2fsck`) | erro; a release não é publicada |
| `debugfs`/`xz` ausentes na máquina | aviso; cai para catálogo e `gz` |

## O que este repositório não faz

- **Não compila** o sistema nem os apps.
- **Não roda `genimage`** — a montagem do cartão é do Giochi System.
- **Não assina** a imagem — a chave é do Giochi System.
- **Não hospeda** a loja — ela roda no PC do usuário.

## Injeção na imagem (`--inject-apps`)

```bash
node scripts/assemble.mjs package ... --inject-apps
```

A decisão deste repositório é clara: apps entram no rootfs **antes** do build.
Ainda assim existe um caso em que isso não é possível — o CI do Giochi System
constrói a imagem sem ver o catálogo do Giochi app, então ela chega pronta e sem
os apps.

`--inject-apps` fecha essa lacuna escrevendo o overlay **sem montar e sem
root**. Dois formatos, porque o artefato do sistema tem dois:

| Entrada | Como |
| --- | --- |
| `rootfs.ext4` (alvo virtual) | `debugfs -w` escreve direto no ext4 |
| `.img` de cartão (MBR/GPT) | extrai a partição com `dd`, altera, confere com `e2fsck -fy`, devolve ao offset com `conv=notrunc,fsync` |

No cartão, a tabela de partição e as demais partições (a FAT de boot, no X55)
**não são tocadas** — só a partição do rootfs é extraída e devolvida.

O que a injeção sempre recusa:

| Condição | Comportamento |
| --- | --- |
| falta biblioteca que um binário pede | recusa: `biblioteca_ausente` |
| overlay não cabe no espaço livre | recusa: `sem_espaco` (com 10% de folga) |
| `e2fsck` ausente (só cartão) | recusa: `e2fsck_ausente` |
| rootfs não passa no `e2fsck` depois | recusa: `rootfs_corrompido` |
| imagem comprimida na origem | recusa: `cartao_comprimido` |
| overlay já presente | avisa `apps_ja_presentes`, não reescreve |

A checagem de espaço não é zelo: encher um ext4 no meio da escrita trunca
arquivo **sem erro**, e o app passa a falhar de um jeito que não parece falta de
espaço. A de `e2fsck` é a mesma ideia uma camada acima — um rootfs que não monta
dá um cartão que liga e não passa do bootloader.

A checagem de biblioteca é o ponto. Ela lê as `DT_NEEDED` de cada binário do
overlay (`readelf` com `LC_ALL=C`) e procura cada uma dentro da imagem. Sem
isso, a primeira imagem do Giochi OS anunciou 6 apps e o console mostrou:

```text
giochi-launcher: error while loading shared libraries: libSDL2-2.0.so.0
giochi-init: launcher saiu com 127 (queda 1 de 5 na janela de 60s)
```

Depois dela, `SDL2_image` e `SDL2_mixer` entraram no fragmento do `qemu-aarch64`
— os dois jogos que dependem deles estavam a caminho do mesmo defeito.

A imagem injetada **não** passou pelo `post-build` com esses arquivos: o aviso
`apps_injetados` diz isso em toda execução. É o preço de fazer no lugar errado,
e é por isso que o caminho normal continua sendo a fase 1 antes do build.

## A conferência vale para cartão também

`apps.imageVerified` não é exclusivo do alvo virtual. Num `.img` de cartão o
ext4 fica **atrás da tabela de partição**, então o `debugfs` não abre direto:

1. `sfdisk -J` lê a tabela;
2. a maior partição Linux é extraída com `dd` para um temporário;
3. o `debugfs` lê o `index.json` dessa partição;
4. o temporário é apagado.

Custa ~8 s num rootfs de 1 GiB, e é leitura — a imagem original não é tocada.
O que se ganha: a release deixa de repetir o catálogo. Medido no X55 em
13/11/2026, uma imagem de cartão construída sem o overlay saía anunciando 6
apps e a imagem tinha zero; agora ela publica `apps.embedded: []`, avisa
`overlay_ausente` e o site mostra "0 app(s) na imagem".

Quando nem o `debugfs` nem o `sfdisk` existem, o catálogo é a única informação
disponível: a release o usa, marca `apps.imageVerified: false` e avisa
`apps_nao_verificados`.

## O CI precisa montar a imagem de cartão

O build do sistema entrega `Image`, `rootfs.ext4`, `idbloader.img` e
`u-boot*.bin` **soltos**. Um cartão gravado só com eles não inicializa: o
BootROM da Rockchip lê o firmware em setores fixos (64 e 16384) e o kernel vive
numa partição FAT que ninguém criou.

Quem monta o layout é `scripts/make-sd-image.sh` — e ele precisa de loop device.
Por isso o workflow do GIOCHI-SYSTEM ganhou um passo com `sudo` que roda **só
para aparelho que declara firmware de boot em `artifacts`**:

```yaml
if node -e '... artifacts.some(a => /idbloader|u-boot/i.test(a)) ...'; then
  sudo bash scripts/make-sd-image.sh <device>
  sudo chown -R "$(id -u):$(id -g)" out/<device>
fi
```

O `chown` não é detalhe: o script roda como root e o upload roda como o usuário
do runner, que não lê arquivo de outro dono.

O `qemu-aarch64` cai no `else` — não tem U-Boot nem layout de partição, e o
`rootfs.ext4` dele já é o disco.

## Mais de um catálogo (`--apps` repetido ou com vírgula)

```bash
# um catálogo
node scripts/assemble.mjs apps --apps ../GIOCHI-APP/app --out staging

# launcher num repositório, jogos em outro
node scripts/assemble.mjs apps \
  --apps ../GIOCHI-APP/app \
  --apps ../GIOCHI-GAMES \
  --out staging

# a mesma coisa, numa flag
node scripts/assemble.mjs apps --apps ../GIOCHI-APP/app,../GIOCHI-GAMES --out staging
```

Os catálogos são **juntados**: os apps de imagem dos dois entram no mesmo
overlay, os de loja na mesma lista, e o `index.json` sai único.

`id` repetido entre catálogos é **erro**, não "o último vence": dois apps com o
mesmo id escreveriam em `/opt/giochi/apps/<id>`, um apagaria o outro, e o
`index.json` anunciaria os dois.

### Catálogo declarado × catálogo derivado

| Raiz | Forma | Como a lista nasce |
| --- | --- | --- |
| `GIOCHI-APP/app` | declarada | `apps.json` lista cada app; `folder` é `device/<slug>` ou `pc/<slug>` |
| `GIOCHI-GAMES` | derivada | varre as pastas de primeiro nível |

O repositório de jogos nasceu sem `apps.json`: cada jogo é uma pasta com
`metadata.json`, `bin/` e `capa.png`, que é exatamente o formato que a fase
`image` exige — só falta a lista. Derivar evita copiar pasta de jogo para o
catálogo do Giochi app, que é o acoplamento que o contrato existe para evitar.

Quando a raiz **não** tem `apps.json`, a lista é montada assim:

| Campo | Origem |
| --- | --- |
| `id` | `metadata.slug` → nome da pasta |
| `folder` | nome da pasta |
| `status` | `ready` se `bin/` tem conteúdo, senão `scaffold` |
| `distribution` | `metadata.distribution` → `forge.json.distribution` → `image` |

Três regras que existem para o repositório em estruturação não derrubar o
release:

- **Só o primeiro nível é varrido.** `target/`, `vendor/` e `crates/` existem
  nos repositórios de jogo e não são apps.
- **`scaffold` é pulado com aviso, não é erro.** Jogo sem `bin/` exportado
  simplesmente não entra na imagem.
- **Aviso `catalogo_derivado`.** Toda execução avisa que a lista foi deduzida;
  declarar um `apps.json` silencia e fixa `status`/`distribution`.

Um `apps.json` presente **manda**: a derivação é plano B, não fusão.

O `folder` do `apps.json` é relativo à raiz do catálogo. Desde 01/12/2026 ele
carrega o grupo — os apps do aparelho moram em `app/device/`, os de PC em
`app/pc/` —, e a fase `apps` continua juntando `appsRoot + folder`. O que mudou
foi o recorte do CI: `sparse-checkout` com `/app/*/` não cruza `/` e deixava as
pastas de fora; o `release.yml` usa `/app/**/` desde então, e um teste casa os
padrões com caminhos reais para essa regressão não voltar.

### As duas rotas para um app de outro repositório

| Como o app chega ao aparelho | No `apps.json` | O que a release faz |
| --- | --- | --- |
| embutido na imagem | `distribution: "image"` | copia `bin/` para o overlay |
| baixado pela loja | `distribution: "store"` | só lista em `apps.store`, não embute |

A primeira exige o app no build (mais um catálogo em `--apps`). A segunda não
toca a imagem: o aparelho baixa depois, e a release publica o app em
`apps.store` só para o site mostrar que ele existe e **não** está na imagem.

A escolha não é técnica — é de licença e de ciclo de atualização. App GPL não
pode entrar na raiz assinada (regra verificada na fase `apps`), e app que muda
toda semana não deveria exigir regravar o cartão.

## Loja, sideload e PortMaster — as quatro rotas

A pergunta "este app está na imagem?" tem mais de duas respostas, e confundir
uma com a outra é o defeito que aparece depois: o usuário instala pela loja, o
app não abre, e o build estava verde.

| Rota | No catálogo | Onde vive | A junção faz o quê |
| --- | --- | --- | --- |
| embutido | `distribution: "image"` | rootfs assinado | copia para o overlay; confere na imagem |
| loja | `distribution: "store"` | `/user/apps` | **só lista** em `apps.store` |
| PC do usuário | `distribution: "host"` | PC | ignora (o site não mostra) |
| sideload | fora do catálogo | `/user/ports` (PortMaster) | garante o **runtime** na imagem |

As três primeiras são do catálogo. A quarta não passa por ele: o PortMaster
instala os ports por conta própria, e o que a junção pode garantir é que a
imagem tem o que ele precisa para rodar.

### A loja: o pacote é assinado, o PortMaster não

O caminho da loja é `pasta → .giochi assinado (Ed25519) → aparelho → executa`,
e o aparelho não baixa nem compila nada: ele extrai e roda. É o que mantém o
rootfs pequeno e substituível.

O PortMaster é o oposto em garantia: baixa `.zip` de um repositório público,
**sem assinatura**, e executa o `.sh` de dentro como root. Por isso ele é
instalado em `/user` e roda dentro do `bubblewrap` (rootfs somente-leitura,
namespaces próprios) — o que o sistema garante é o sandbox, não o conteúdo. O
launcher mostra o port como port, não como app da loja.

O pacote do PortMaster **não entra na imagem**: carrega `gptokeyb2` (GPL-2.0) e
`7zzs` (LGPL-2.1), e a regra de licença recusa os dois na raiz assinada. O que a
imagem pode levar é o runtime.

### O runtime do PortMaster, e o que a junção confere

Opt-in no build do sistema (`GIOCHI_WITH_PORTMASTER=1`, **22,9 MiB** medidos —
python3 com a stdlib em `.pyc` é o grosso). A junção lê da imagem:

| Peça | Caminho | Sem ela |
| --- | --- | --- |
| interpretador | `/usr/bin/python3` (executável) | o `pugwash` é `#!/usr/bin/env python3`; a GUI não abre |
| sandbox | `/usr/bin/bwrap` (executável) | o `giochi-ports` **recusa** rodar port sem isolamento |
| invólucro | `/usr/bin/giochi-ports` (executável) | não há quem ache o pacote, monte o sandbox e encaminhe sinal |
| caminho dos ports | `/roms` → `/user` (symlink) | 28% dos ports citam `/roms` literal (7 de 25 medidos) |
| nome do sistema | `/usr/lib/os-release` com `OS_NAME="Giochi"` | o PortMaster classifica o CFW como `Buildroot` e procura `mod_Buildroot.txt` |

O resultado vai para `release.json` em `input.portmaster`:

```json
"portmaster": {
  "checked": true,
  "runtime": true,
  "complete": true,
  "present": ["python3", "bwrap", "giochi-ports"],
  "missing": [],
  "notExecutable": [],
  "roms": "/user",
  "user": "directory",
  "osName": "Giochi"
}
```

`python3` presente é o sinal de que o opt-in foi ligado. A partir daí, peça
faltando é defeito e vira o aviso `portmaster_incompleto` — o pacote instala e
não roda, e o sintoma no aparelho é a GUI não abrir. `runtime: false` é um estado
**legítimo** (build sem o opt-in) e não gera aviso: transformar escolha de build
em alarme ensina a ignorar alarme. O `README.txt` do aparelho diz qual dos dois
casos é o daquela imagem.

### O que a junção não verifica

- **o pacote em `/user`** — ele é instalado depois, pela loja ou à mão;
- **`CONFIG_USER_NS`** — o sandbox depende dele, e a config do kernel não vem em
  `out/<device>/`;
- **`CONFIG_INPUT_UINPUT`** e `/dev/uinput` — mesma razão, e é o item do
  controle virtual.

Os três ficam para o `giochi-selftest` no aparelho, que reporta
`[PASS] PortMaster … instalado, com python3, sandbox e /roms`. A divisão é
deliberada: a junção responde pelo que está **no arquivo publicado**, o aparelho
responde pelo que só existe depois do boot.
