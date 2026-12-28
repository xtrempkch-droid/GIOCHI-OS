// Geração do guia de uso em HTML a partir do Markdown.
//
// ## Por que gerar, e não escrever o HTML à mão
//
// O guia existe para o usuário final, e a documentação do repositório é
// Markdown. Duas cópias do mesmo texto divergem no primeiro dia em que alguém
// corrigir só uma — e a cópia que envelhece é sempre a que ninguém abre. Aqui o
// `.md` é a fonte e o `.html` é derivado, como `index.html` é derivado do
// `dist/`.
//
// ## Por que ele é publicado como arquivo separado
//
// O `index.html` é autocontido e abre de `file://`; o guia é longo (dez seções)
// e embuti-lo dobraria o tamanho da página de quem só quer baixar. Ele fica em
// `docs/guia-uso.html`, que o GitHub Pages publica junto com o repositório — o
// link do menu é relativo e funciona em qualquer caminho, inclusive na raiz de
// um domínio.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { renderMarkdown } from "./markdown.mjs";
import { DEFAULT_REPO, MARK_SVG, faviconUri } from "./site.mjs";

export const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** Caminhos, relativos à raiz do repositório. */
export const FONTE = "docs/guia-uso.md";
export const DESTINO = "docs/guia-uso.html";
export const ESTILO = ["site/assets/style.css", "site/assets/help.css"];

const ENTIDADES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": '"', "&#39;": "'" };

function textoPlano(html) {
  return String(html)
    .replace(/<[^>]+>/g, "")
    .replace(/&(?:amp|lt|gt|quot|#39);/g, (entidade) => ENTIDADES[entidade])
    .trim();
}

/**
 * Link para `.md` dentro de `docs/`.
 *
 * No navegador um `.md` servido pelo Pages é texto cru (ou download); no
 * GitHub ele é renderizado. O guia cita `juncao.md` e `site.md`, então o link
 * é apontado para a página do repositório — o usuário vê o documento, não um
 * arquivo para salvar.
 */
export function resolverLink(href) {
  if (/^[a-z][a-z0-9+.-]*:/i.test(href)) return href;
  if (!/\.md(?:#.*)?$/.test(href)) return href;
  const [arquivo, ancora] = href.split("#");
  const nome = arquivo.replace(/^\.\//, "");
  const sufixo = ancora ? `#${ancora}` : "";
  return `https://github.com/${DEFAULT_REPO}/blob/main/docs/${nome}${sufixo}`;
}

/**
 * Sumário a partir dos títulos.
 *
 * Só `h2` e `h3`: um item por seção é o que cabe na largura de uma linha, e o
 * guia tem dez seções. `h3` entra aninhado sob o `h2` a que pertence.
 */
export function renderSumario(titulos) {
  const secoes = [];
  for (const titulo of titulos) {
    if (titulo.nivel === 2) secoes.push({ ...titulo, filhos: [] });
    else if (titulo.nivel === 3 && secoes.length > 0) {
      secoes[secoes.length - 1].filhos.push(titulo);
    }
  }
  if (secoes.length === 0) return "";

  const item = (titulo) =>
    `<li><a href="#${titulo.id}">${textoPlano(titulo.html)}</a>`;

  const lista = secoes
    .map((secao) => {
      if (secao.filhos.length === 0) return `${item(secao)}</li>`;
      const filhos = secao.filhos.map((filho) => `${item(filho)}</li>`).join("\n          ");
      return `${item(secao)}\n          <ol>\n          ${filhos}\n          </ol>\n        </li>`;
    })
    .join("\n        ");

  return `<nav class="sumario" aria-labelledby="sumario-titulo">
      <h2 id="sumario-titulo">Nesta página</h2>
      <ol>
        ${lista}
      </ol>
    </nav>`;
}

/**
 * Insere o sumário depois da introdução.
 *
 * O guia abre com um parágrafo e uma citação. O sumário entre a introdução e a
 * primeira seção é onde ele serve para alguma coisa: antes da citação ele
 * empurraria o texto de abertura para fora da tela; depois da primeira seção
 * ninguém mais o vê.
 */
function inserirSumario(html, sumario) {
  if (!sumario) return html;
  const citacao = html.indexOf("</blockquote>");
  if (citacao >= 0) {
    const corte = citacao + "</blockquote>".length;
    return `${html.slice(0, corte)}\n${sumario}${html.slice(corte)}`;
  }
  const primeiraSecao = html.indexOf("<h2");
  if (primeiraSecao >= 0) return `${html.slice(0, primeiraSecao)}${sumario}\n${html.slice(primeiraSecao)}`;
  return `${html}\n${sumario}`;
}

/** O documento inteiro, como string. */
export function montarPagina({ conteudo, titulos, estilo }) {
  const sumario = renderSumario(titulos);
  const corpo = inserirSumario(conteudo, sumario);
  const titulo = titulos[0]?.nivel === 1 ? textoPlano(titulos[0].html) : "Guia de uso";

  return `<!DOCTYPE html>
<html lang="pt-BR" dir="ltr">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${titulo} · Giochi OS</title>
<meta name="description" content="Como gravar a imagem no cartão, usar o launcher no aparelho, instalar apps e jogos pela loja (que roda no PC), instalar emuladores e ROMs e atualizar o sistema pelo aparelho.">
<meta name="color-scheme" content="dark">
<link rel="icon" href="${faviconUri()}">
<style>
${estilo.trim()}
</style>
</head>
<body>

<!--
  Página gerada por \`node scripts/build-help.mjs\` a partir de
  \`docs/guia-uso.md\`. Não edite este arquivo: a edição some na próxima
  geração, e um teste compara o que está aqui com o que o Markdown produz.
-->
<a class="pular" href="#conteudo">Ir para o conteúdo</a>

<header class="top">
  <div class="wrap">
    <a class="brand" href="../index.html">
      ${MARK_SVG}
      <span>Giochi OS</span>
    </a>
    <nav class="menu" aria-label="Guia de uso">
      <ul>
        <li><a class="btn btn-ghost voltar" href="../index.html">← Baixar a imagem</a></li>
      </ul>
    </nav>
  </div>
</header>

<main id="conteudo" class="ajuda">
  <div class="wrap">
${corpo}
  </div>
</main>

<footer class="foot">
  <div class="wrap">
    <p class="muted small">Giochi OS · guia de uso</p>
    <p class="muted small">
      <a href="../index.html">Voltar à página de download</a> ·
      <a href="https://github.com/${DEFAULT_REPO}/tree/main/docs">Documentação técnica</a> ·
      <a href="https://github.com/${DEFAULT_REPO}">Repositório</a>
    </p>
  </div>
</footer>

</body>
</html>
`;
}

/**
 * Lê a fonte e os estilos e devolve o HTML.
 *
 * `root` existe para o teste gerar numa pasta temporária sem tocar no arquivo
 * commitado; o CLI usa a raiz do próprio repositório.
 */
export function gerarGuia({ root = RAIZ, fonte = FONTE, estilos = ESTILO } = {}) {
  const markdown = readFileSync(path.join(root, fonte), "utf8");
  const estilo = estilos.map((arquivo) => readFileSync(path.join(root, arquivo), "utf8")).join("\n");
  const { html, titulos } = renderMarkdown(markdown, { rewriteLink: resolverLink });
  const pagina = montarPagina({ conteudo: html, titulos, estilo });
  return { html: pagina, titulos, fonte, destino: DESTINO };
}
