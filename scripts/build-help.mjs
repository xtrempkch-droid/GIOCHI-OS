#!/usr/bin/env node
// Gera docs/guia-uso.html a partir de docs/guia-uso.md.
//
// A lógica está em scripts/lib/help.mjs: aqui só se lê argumento e se grava.
//
// Uso:
//   node scripts/build-help.mjs                  # docs/guia-uso.md → docs/guia-uso.html
//   node scripts/build-help.mjs --check          # confere se o HTML commitado está em dia
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

import { DESTINO, RAIZ, gerarGuia } from "./lib/help.mjs";

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const item = argv[index];
    if (!item.startsWith("--")) continue;
    args[item.slice(2)] = true;
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
const { html, titulos, fonte } = gerarGuia();
const destino = path.join(RAIZ, DESTINO);

if (args.check) {
  // `--check` existe para o CI e para o teste: editar o Markdown e esquecer de
  // regerar é a forma mais silenciosa de o site mostrar o texto errado.
  let atual;
  try {
    atual = readFileSync(destino, "utf8");
  } catch {
    console.error(`FALHOU: ${DESTINO} não existe; rode: node scripts/build-help.mjs`);
    process.exit(1);
  }
  if (atual !== html) {
    console.error(`FALHOU: ${DESTINO} está diferente de ${fonte}. Rode: node scripts/build-help.mjs`);
    process.exit(1);
  }
  console.log(`${DESTINO} em dia (${titulos.length} título(s))`);
  process.exit(0);
}

writeFileSync(destino, html, "utf8");
console.log(`Guia gerado em ${destino}`);
console.log(`  fonte: ${fonte}`);
console.log(`  ${titulos.length} título(s), ${(Buffer.byteLength(html) / 1024).toFixed(0)} KiB`);
