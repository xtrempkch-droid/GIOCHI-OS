# Giochi os

A **junção** e a **publicação** do projeto Giochi. Duas funções, uma pasta.

| Função | Onde |
| --- | --- |
| **Juntar** o sistema e os apps numa imagem de cartão | `scripts/assemble.mjs` |
| **Publicar** o site de download | `scripts/build-site.mjs` |

| Repositório | Função |
| --- | --- |
| [Giochi System](https://github.com/xtrempkch-droid/GIOCHI-SYSTEM) | Cria o Linux limpo: kernel, rootfs, boot, drivers, painel |
| [Giochi app](https://github.com/xtrempkch-droid/GIOCHI-APP) | Launcher, loja e apps, com manifesto de requisitos |
| [Giochi games](https://github.com/xtrempkch-droid/GIOCHI-GAMES) | Os jogos, cada um numa pasta com `metadata.json` |
| **Giochi os** (este) | Junta os três e publica a imagem + o site |

Para **usar** o sistema no dia a dia — gravar o cartão, navegar no launcher,
instalar apps e jogos pela loja, e instalar emuladores e ROMs — veja o
[guia de uso em HTML](docs/guia-uso.html)
(ou o [Markdown](docs/guia-uso.md), que é a fonte dele).

## Como funciona a junção

Duas fases, porque a ordem importa e cada uma roda em lugar diferente.

```text
   Giochi app/app/ (device/ + pc/)  +  Giochi games/
        │
        │  fase 1: apps  (ANTES do build)
        ▼
   staging/rootfs-overlay/opt/giochi/apps/
        │
        │  o Giochi System consome este overlay
        ▼
   Giochi System/out/<device>/     (sdcard.img  ou  Image + rootfs.ext4)
        │
        │  fase 2: package  (DEPOIS do build)
        ▼
   dist/                           release.json + imagem (+ kernel) + SHA256SUMS + README.txt
        │
        │  build-site
        ▼
   site/dist/index.html            site de download
```

### Fase 1 — `apps`

Transforma os apps de distribuição `image` num **overlay de rootfs**. Roda antes:
o Giochi System precisa do overlay para gerar a imagem.

```bash
node scripts/assemble.mjs apps \
  --apps ../"Giochi app"/app \
  --apps ../GIOCHI-GAMES \
  --out ../staging
```

`--apps` é repetível (ou uma vírgula) porque os catálogos são independentes: o
launcher e a loja vêm do Giochi app, os jogos vêm do repositório deles. O
repositório de jogos não precisa de `apps.json` — a lista é derivada das pastas,
e jogo sem `bin/` exportado é pulado com aviso.

Produz:

```text
staging/rootfs-overlay/opt/giochi/apps/
├── index.json              # o que o launcher lê
└── <slug>/bin/...          # os arquivos que vão para o aparelho
```

### Fase 2 — `package`

Confere a saída do sistema, copia a imagem com nome canônico e escreve a release.

```bash
node scripts/assemble.mjs package \
  --system ../"Giochi System"/out/qemu-aarch64 \
  --apps ../"Giochi app"/app \
  --out dist \
  --version 0.1.0 \
  --compress xz
```

**Antes de copiar qualquer coisa, verifica o `SHA256SUMS` do sistema.** Um hash
divergente aborta: significa que a imagem não é a que o build registrou — disco
cheio, kill no meio, cópia interrompida.

Aceita dois tipos de saída do build:

| Saída do sistema | O que é publicado | Onde vai |
| --- | --- | --- |
| `.img` / `.iso` / `.sdcard` | a imagem do cartão | cartão SD (handheld) |
| `Image` (kernel) + `rootfs.ext4` | disco + kernel | máquina virtual (QEMU) |

`--inject-apps` cobre o caso em que a imagem chega pronta do CI, sem passar pela
fase `apps`: escreve o overlay no ext4 sem montar. No cartão, a partição do
rootfs é extraída, alterada, conferida com `e2fsck` e devolvida ao lugar — a
tabela de partição não é tocada.

O alvo virtual é o caso do `qemu-aarch64`: o Buildroot não roda `genimage` nele.
O `rootfs.ext4` vira o disco (`-drive`) e o kernel vai como download separado —
sem ele o disco não inicia. O `README.txt` e o site trazem o comando pronto.

**App na imagem é verificado, não presumido.** Quando o rootfs é um arquivo
solto, o `debugfs` lê `/opt/giochi/apps/index.json` de dentro dele. Se o overlay
da fase 1 ficou de fora do build, a release avisa `overlay_ausente` e **não**
anuncia os apps do catálogo como embutidos.

**A loja e o PortMaster têm rotas separadas, e a release diz qual vale.** App
de `distribution: "store"` não entra na imagem: vai para `apps.store` e o site
mostra o que **não** está lá. O PortMaster é sideload em `/user` — o pacote dele
tem GPL-2.0 e LGPL-2.1 dentro e não pode entrar na raiz assinada —, mas o
**runtime** (python3 + bubblewrap, `/roms` → `/user`, `OS_NAME` no `os-release`)
precisa estar na imagem. A junção lê essas cinco peças com `debugfs` e publica
`input.portmaster` com o estado real: `runtime: false` quando o build não ligou
o opt-in, `portmaster_incompleto` quando ligou e faltou peça.

**O controle virtual também é verificado.** O `Giochi Gamepad` é o que faz o
mesmo jogo responder igual em todo aparelho; sem as peças, o aparelho continua
bootando e os jogos abrem — cada um no layout daquele aparelho, sem erro em
lugar nenhum. A junção lê `/usr/bin/giochi-gamepad`, `/etc/init.d/S52gamepad`,
`/etc/giochi/gamecontrollerdb.txt` e `/etc/giochi/buttons.map` de dentro da
imagem (a mesma partição extraída do cartão), confere o bit de execução e a
calibração dos eixos do mapa, e publica o resultado em `input.virtualGamepad`.
O contrato de entrada está em
[docs/juncao.md](docs/juncao.md#contrato-de-entrada--o-que-um-app-pode-esperar-do-aparelho).

## O que não entra na imagem

| Distribuição | Destino | Por quê |
| --- | --- | --- |
| `image` | dentro da imagem assinada | precisa estar lá no primeiro boot |
| `store` | instalado em `/user` pela loja | GPL exige poder substituir |
| `host` | no PC do usuário | não roda no aparelho |

Apps em `scaffold` são **pulados com aviso**, não reprovam — senão o
empacotamento fica impossível enquanto a migração não termina.

A regra de licença é verificada **aqui também**, não só no validador do Giochi
app. Empacotamento não pode depender de outro repositório ter rodado o
validador antes.

## Site

```bash
node scripts/build-site.mjs --dist dist
```

Gera `site/dist/index.html` com os cards de download embutidos. **Abre direto do
disco**, sem servidor: sem `fetch`, sem CORS, sem build de front-end.

Cada card sabe que tipo de imagem publica: as de cartão ensinam o `dd`, as de
máquina virtual trazem o comando do QEMU e o link do kernel.

Detalhes em [docs/site.md](docs/site.md).

## Comandos

```bash
node tests/run-all.mjs                              # 146 testes
node scripts/assemble.mjs apps --apps <app/> --out <staging>            # um catálogo
node scripts/assemble.mjs apps --apps <app/>,<jogos/> --out <staging>   # dois
node scripts/assemble.mjs package --system <out/device> --apps <app/> --apps <jogos/> \
  --out dist --version 0.1.1 --compress xz --inject-apps
node scripts/build-site.mjs --dist dist
node scripts/build-help.mjs                         # docs/guia-uso.html (gerado do .md)
```

## Estrutura

```text
Giochi os/
├── scripts/
│   ├── assemble.mjs           # CLI da junção
│   ├── build-site.mjs         # CLI do site
│   └── lib/
│       ├── apps.mjs           # catálogo do Giochi app
│       ├── system.mjs         # saída do Giochi System
│       ├── pipeline.mjs       # as duas fases, testáveis
│       ├── site.mjs           # geração do HTML
│       ├── compress.mjs       # xz/zstd com queda para gzip
│       ├── rootfs.mjs         # lê apps de dentro do ext4
│       ├── qemu.mjs           # comando de boot do alvo virtual
│       ├── names.mjs          # nome cru × nome comprimido
│       ├── inject.mjs         # escreve overlay no ext4 sem montar
│       ├── markdown.mjs       # o subconjunto de Markdown que a doc usa
│       ├── help.mjs           # gera o guia de uso em HTML
│       └── fs.mjs             # hash, JSON, listagem
├── site/
│   ├── template.html
│   └── assets/
│       ├── style.css          # o site
│       └── help.css           # o guia de uso
├── tests/
└── docs/
    ├── guia-uso.md            # fonte do guia
    └── guia-uso.html          # guia publicado (gerado, commitado)
```

## Estado

O que está **verificado**: 146 testes passando — junção, verificação de checksum,
regra de licença, geração do site com links corretos, publicação de alvo virtual
(disco + kernel), compressão, leitura do `index.json` de dentro do `rootfs.ext4`,
verificação do controle virtual e do runtime do PortMaster na imagem, o recorte
do catálogo de apps no layout `device/` + `pc/`, e o guia de uso em HTML sempre
igual ao Markdown que o gera.

O que **não** está: nenhum build de hardware rodado a partir daqui. A montagem do
cartão (`genimage`/`make-sd-image.sh`) é do Giochi System; este repositório só
empacota e publica.

Licença MIT — ver [LICENSE](LICENSE).
