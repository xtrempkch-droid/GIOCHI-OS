// A versão do Giochi os DENTRO da imagem, para o `giochi-update` do aparelho.
//
// O atualizador (GIOCHI-SYSTEM) lê `/etc/giochi/os-version`, compara com o
// `system.version` do `release.json` publicado aqui e decide se há atualização.
// Sem o arquivo, uma imagem recém-gravada responde `instalada: "desconhecida"`
// e oferece a versão que já está nela como atualização — o defeito que esta
// gravação existe para impedir (GIOCHI-OS#8).
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";

import { injectIntoCardImage, injectOverlay, readFromImage, withCardRootfs } from "./inject.mjs";

export const OS_VERSION_PATH = "/etc/giochi/os-version";

/**
 * Códigos que dizem "não dá para gravar nesta imagem/máquina": ext4 que não
 * abre, tabela de partição ilegível, ferramenta ausente. São a mesma família
 * do `apps_nao_verificados` — a publicação segue, com aviso.
 *
 * Qualquer outro erro é defeito numa imagem que abriu (espaço, escrita,
 * e2fsck) e faz a fase `package` parar: publicar imagem sem a versão é
 * publicar imagem em que o OTA responde `instalada: desconhecida`.
 */
export const CODIGOS_SEM_INJECAO = [
  "imagem_ausente",
  "debugfs_ausente",
  "nao_ext4",
  "tabela_ilegivel",
  "sem_particao",
  "extracao_falhou",
  "e2fsck_ausente",
];

/** `true` quando o erro é "esta imagem/máquina não dá para injetar". */
export function semInjecao(errors) {
  return errors.length > 0 && errors.every((error) => CODIGOS_SEM_INJECAO.includes(error.code));
}

/**
 * Conteúdo do arquivo: uma linha só, terminada em `\n`.
 *
 * O `giochi-update` faz `head -n 1` e aceita `0.1.6` ou `version=0.1.6`. A forma
 * crua é a mesma que aparece na tela e nos logs, sem prefixo para interpretar.
 */
export function osVersionContent(version) {
  return `${String(version ?? "").trim()}\n`;
}

/** Escreve `/etc/giochi/os-version` dentro de um overlay de rootfs. */
export function putOsVersion(overlayDir, version) {
  const target = path.join(overlayDir, OS_VERSION_PATH.replace(/^\//, ""));
  mkdirSync(path.dirname(target), { recursive: true });
  writeFileSync(target, osVersionContent(version), "utf8");
  return target;
}

/**
 * Grava a versão numa imagem já pronta — ext4 cru ou cartão com tabela.
 *
 * Num cartão a injeção custa a extração e a devolução da partição inteira
 * (~8 s por GiB medido); por isso quem JÁ vai injetar os apps deve chamar
 * `putOsVersion` no mesmo overlay em vez de pagar uma segunda passada.
 */
export function injectOsVersion({ imagePath, card = false, version }) {
  const base = mkdtempSync(path.join(os.tmpdir(), "giochi-versao-"));
  try {
    const overlayDir = path.join(base, "overlay");
    putOsVersion(overlayDir, version);
    return card
      ? injectIntoCardImage({ imagePath, overlayDir })
      : injectOverlay({ imagePath, overlayDir });
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
}

/** Versão lida de dentro da imagem (`null` se não há o arquivo). */
export function readOsVersion({ imagePath, card = false }) {
  const ler = (ext4Path) => readFromImage(ext4Path, OS_VERSION_PATH);
  if (!card) return ler(imagePath);
  const aberta = withCardRootfs(imagePath, ler);
  return aberta.ok ? aberta.result : null;
}
