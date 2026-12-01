// Markdown → HTML, o subconjunto que a documentação usa.
//
// ## Por que um renderizador aqui, e não uma dependência
//
// O guia de uso é publicado **duas vezes**: como Markdown (para quem lê no
// repositório) e como HTML (para quem clica no site). Manter dois textos é a
// forma mais rápida de os dois divergirem — a segunda cópia envelhece sem
// ninguém notar, e o usuário lê a versão errada.
//
// Então o `.md` é a fonte, e o `.html` é gerado por `scripts/build-help.mjs`.
// Uma dependência de npm resolveria, mas este repositório é **só Node**: um
// `node_modules` aqui seria a primeira coisa a envelhecer no CI, e o
// subconjunto usado pela documentação é pequeno e fechado.
//
// ## O que é suportado
//
// Títulos (`#` a `######`, com `id`), parágrafos, listas ordenadas e não
// ordenadas **com aninhamento e blocos dentro do item** (o guia tem uma tabela
// dentro de um item numerado), tabelas com alinhamento, blocos de código
// cercados, `citação`, **negrito**, *itálico*, `código`, links e escapes com
// `\`. O que não é suportado é recusado — ver `validarMarkdown`.
//
// Lista aninhada e bloco dentro de item são o que quebra num renderizador
// "de 30 linhas": a implementação ingênua fecha a lista no primeiro bloco
// indentado, e o item seguinte recomeça a numeração em 1.

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[char]),
  );
}

const SENTINELA = "\u0000";

/** Marca o texto para não ser tocado pelas etapas seguintes. */
function protetor() {
  const guardados = [];
  return {
    guardar(html) {
      guardados.push(html);
      return `${SENTINELA}${guardados.length - 1}${SENTINELA}`;
    },
    restaurar(texto) {
      return texto.replace(/\u0000(\d+)\u0000/g, (todo, indice) => guardados[Number(indice)]);
    },
  };
}

/**
 * Converte o texto de uma linha (ou célula) em HTML inline.
 *
 * A ordem importa e não é arbitrária:
 *
 * 1. `código` sai primeiro, para o que está dentro dele não virar negrito;
 * 2. escapes (`\<`) viram o caractere literal;
 * 3. links viram marcadores com a URL já resolvida;
 * 4. o resto é escapado — depois disso não existe mais `<` vindo do texto;
 * 5. negrito e itálico são aplicados sobre texto já escapado;
 * 6. os marcadores voltam.
 */
export function inlineMarkdown(texto, { rewriteLink } = {}) {
  const { guardar, restaurar } = protetor();
  let saida = String(texto);

  saida = saida.replace(/`([^`]+)`/g, (todo, codigo) => guardar(`<code>${escapeHtml(codigo)}</code>`));

  saida = saida.replace(/\\([\\`*_{}[\]()#+\-.!|<>])/g, (todo, char) => guardar(escapeHtml(char)));

  saida = saida.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (todo, rotulo, href) => {
    const destino = rewriteLink ? rewriteLink(href) : href;
    // Só o que é navegável: `javascript:` num link é execução de script com
    // outro nome, e o texto vem de um arquivo do repositório, não do usuário.
    const seguro = /^(https?:|mailto:|#|\.{0,2}\/)/.test(destino) ? destino : "#";
    return `${guardar(`<a href="${escapeHtml(seguro)}">`)}${rotulo}${guardar("</a>")}`;
  });

  saida = escapeHtml(saida);
  saida = saida.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  saida = saida.replace(/__([^_]+)__/g, "<strong>$1</strong>");
  saida = saida.replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
  saida = saida.replace(/(^|[\s(])_([^_\s][^_]*)_/g, "$1<em>$2</em>");

  return restaurar(saida);
}

/** `## 5.1 A loja` → `5-1-a-loja`. Usado nas âncoras e no sumário. */
export function idDeTitulo(texto, usados = new Set()) {
  const base = String(texto)
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "") || "secao";
  let id = base;
  let contador = 2;
  while (usados.has(id)) {
    id = `${base}-${contador}`;
    contador += 1;
  }
  usados.add(id);
  return id;
}

const TITULO = /^(#{1,6})\s+(.*?)\s*#*\s*$/;
const CERCA = /^(\s*)(```+|~~~+)\s*([\w+-]*)\s*$/;
const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const SEPARADOR_DE_TABELA = /^\s*\|?[\s:|-]+\|?\s*$/;

function ehTabela(lines, indice) {
  const cabecalho = lines[indice];
  const separador = lines[indice + 1];
  if (!cabecalho || !separador) return false;
  if (!cabecalho.trimStart().startsWith("|")) return false;
  return separador.includes("-") && SEPARADOR_DE_TABELA.test(separador);
}

function celulas(linha) {
  let texto = linha.trim();
  if (texto.startsWith("|")) texto = texto.slice(1);
  if (texto.endsWith("|") && !texto.endsWith("\\|")) texto = texto.slice(0, -1);
  const partes = [];
  let atual = "";
  for (let indice = 0; indice < texto.length; indice += 1) {
    const char = texto[indice];
    if (char === "\\" && texto[indice + 1] === "|") {
      atual += "\\|";
      indice += 1;
    } else if (char === "|") {
      partes.push(atual.trim());
      atual = "";
    } else {
      atual += char;
    }
  }
  partes.push(atual.trim());
  return partes;
}

function alinhamentos(separador) {
  return celulas(separador).map((celula) => {
    const comeca = celula.startsWith(":");
    const termina = celula.endsWith(":");
    if (comeca && termina) return "c";
    if (termina) return "r";
    if (comeca) return "l";
    return "";
  });
}

/**
 * Lê um item de lista: o texto do marcador mais as linhas que pertencem a ele.
 *
 * O que **não** pertence: linha com indentação menor ou igual à do marcador, e
 * que não seja vazia — é o item seguinte ou o fim da lista. Tudo o que é mais
 * indentado é conteúdo do item, desindentado pela coluna do marcador, e
 * renderizado de novo (é assim que uma tabela ou uma sublista cabem dentro de
 * um item numerado sem quebrar a numeração).
 */
function lerItem(lines, indice) {
  const achado = ITEM.exec(lines[indice]);
  const indentacao = achado[1].length;
  const coluna = indentacao + achado[2].length + 1;
  const corpo = [achado[3]];
  let cursor = indice + 1;

  while (cursor < lines.length) {
    const linha = lines[cursor];
    if (!linha.trim()) {
      // Linha em branco só continua o item se o que vem depois ainda estiver
      // indentado; senão encerra o item e a lista.
      const proxima = lines[cursor + 1];
      if (proxima === undefined) break;
      if (proxima.trim() && proxima.length - proxima.trimStart().length >= coluna) {
        corpo.push("");
        cursor += 1;
        continue;
      }
      break;
    }
    const recuo = linha.length - linha.trimStart().length;
    if (recuo < coluna) break;
    corpo.push(linha.slice(coluna));
    cursor += 1;
  }

  while (corpo.length > 0 && !corpo[corpo.length - 1].trim()) corpo.pop();

  return { corpo, marcador: achado[2], indentacao, proximo: cursor };
}

function renderLista(lines, inicio, contexto) {
  const primeiro = ITEM.exec(lines[inicio]);
  const indentacao = primeiro[1].length;
  const ordenada = /\d/.test(primeiro[2]);
  const inicioNumero = ordenada ? Number.parseInt(primeiro[2], 10) : 1;
  const itens = [];
  let indice = inicio;

  while (indice < lines.length) {
    // Linha em branco entre dois itens não encerra a lista: é só espaçamento.
    // Sem este pulo, um item que carrega um bloco (tabela, sublista) parte a
    // lista em duas e a numeração recomeça em 1.
    let cursor = indice;
    while (cursor < lines.length && !lines[cursor].trim()) cursor += 1;
    const achado = ITEM.exec(lines[cursor] || "");
    if (!achado) break;
    if (achado[1].length !== indentacao) break;
    if (/\d/.test(achado[2]) !== ordenada) break;
    const item = lerItem(lines, cursor);
    itens.push(asDoItem(item, contexto));
    indice = item.proximo;
  }

  const tag = ordenada ? "ol" : "ul";
  const atributo = ordenada && inicioNumero !== 1 ? ` start="${inicioNumero}"` : "";
  return {
    html: `<${tag}${atributo}>\n${itens.join("\n")}\n</${tag}>`,
    proximo: indice,
  };
}

function asDoItem(item, contexto) {
  const conteudo = renderBlocks(item.corpo, contexto).trim();
  return `<li>${conteudo}</li>`;
}

function renderTabela(lines, indice, contexto) {
  const cabecalho = celulas(lines[indice]);
  const alinhamento = alinhamentos(lines[indice + 1]);
  let cursor = indice + 2;
  const linhas = [];

  while (cursor < lines.length && lines[cursor].trimStart().startsWith("|")) {
    linhas.push(celulas(lines[cursor]));
    cursor += 1;
  }

  const classe = (posicao, tag) => {
    const alvo = alinhamento[posicao];
    return alvo ? ` class="${tag}${alvo}"` : "";
  };
  const th = cabecalho
    .map((celula, posicao) => `<th${classe(posicao, "t")}>${inlineMarkdown(celula, contexto)}</th>`)
    .join("");
  const corpo = linhas
    .map((linha) => {
      const tds = linha
        .map((celula, posicao) => `<td${classe(posicao, "t")}>${inlineMarkdown(celula, contexto)}</td>`)
        .join("");
      return `<tr>${tds}</tr>`;
    })
    .join("\n");

  return {
    html: `<div class="tabela-rolavel"><table>\n<thead><tr>${th}</tr></thead>\n<tbody>\n${corpo}\n</tbody>\n</table></div>`,
    proximo: cursor,
  };
}

/**
 * Renderiza um bloco de linhas já desindentado.
 *
 * Devolve HTML; os títulos encontrados vão para `contexto.titulos`, que é o que
 * o sumário usa.
 */
export function renderBlocks(lines, contexto = {}) {
  const titulos = contexto.titulos || (contexto.titulos = []);
  const usados = contexto.usados || (contexto.usados = new Set());
  const saida = [];
  let indice = 0;

  while (indice < lines.length) {
    const linha = lines[indice];

    if (!linha.trim()) {
      indice += 1;
      continue;
    }

    const cerca = CERCA.exec(linha);
    if (cerca) {
      const marcador = cerca[2][0];
      const linguagem = cerca[3];
      const corpo = [];
      indice += 1;
      while (indice < lines.length && !new RegExp(`^\\s*\\${marcador}{3,}\\s*$`).test(lines[indice])) {
        corpo.push(lines[indice]);
        indice += 1;
      }
      indice += 1;
      const classe = linguagem ? ` class="language-${escapeHtml(linguagem)}"` : "";
      saida.push(`<pre><code${classe}>${escapeHtml(corpo.join("\n"))}</code></pre>`);
      continue;
    }

    const titulo = TITULO.exec(linha);
    if (titulo) {
      const nivel = titulo[1].length;
      const html = inlineMarkdown(titulo[2], contexto);
      const id = idDeTitulo(titulo[2], usados);
      titulos.push({ nivel, texto: titulo[2], html, id });
      saida.push(`<h${nivel} id="${id}">${html}</h${nivel}>`);
      indice += 1;
      continue;
    }

    if (ehTabela(lines, indice)) {
      const tabela = renderTabela(lines, indice, contexto);
      saida.push(tabela.html);
      indice = tabela.proximo;
      continue;
    }

    if (linha.trimStart().startsWith(">")) {
      const corpo = [];
      while (indice < lines.length && lines[indice].trimStart().startsWith(">")) {
        corpo.push(lines[indice].trimStart().replace(/^>\s?/, ""));
        indice += 1;
      }
      saida.push(`<blockquote>\n${renderBlocks(corpo, contexto)}\n</blockquote>`);
      continue;
    }

    if (ITEM.test(linha)) {
      const lista = renderLista(lines, indice, contexto);
      saida.push(lista.html);
      indice = lista.proximo;
      continue;
    }

    const paragrafo = [];
    while (indice < lines.length) {
      const atual = lines[indice];
      if (!atual.trim()) break;
      if (TITULO.test(atual) || CERCA.test(atual) || ITEM.test(atual)) break;
      if (atual.trimStart().startsWith(">") || atual.trimStart().startsWith("|")) break;
      paragrafo.push(atual.trim());
      indice += 1;
    }
    saida.push(`<p>${inlineMarkdown(paragrafo.join(" "), contexto)}</p>`);
  }

  return saida.join("\n");
}

/**
 * Markdown completo → `{ html, titulos }`.
 *
 * `titulos` são os cabeçalhos encontrados, na ordem, com o `id` de âncora — é
 * o que permite montar o sumário sem uma segunda varredura do HTML.
 */
export function renderMarkdown(fonte, opcoes = {}) {
  const lines = String(fonte).replace(/\r\n?/g, "\n").split("\n");
  const contexto = { rewriteLink: opcoes.rewriteLink, titulos: [], usados: new Set() };
  const html = renderBlocks(lines, contexto);
  return { html, titulos: contexto.titulos };
}
