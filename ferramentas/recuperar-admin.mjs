/* Recupera a conta de admin quando a senha foi esquecida e a conta não tem e-mail confirmado.
 *
 *   node ferramentas/recuperar-admin.mjs           no site publicado
 *   node ferramentas/recuperar-admin.mjs --local   no `wrangler dev` (grava em .dev.vars; reinicie o servidor)
 *
 * Só funciona para quem tem acesso à conta da Cloudflare do site. O código aparece uma vez, aqui no terminal;
 * para a Cloudflare vai apenas o hash. Vale 30 minutos e um uso. */

import { spawnSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SITE = "https://masmorra-do-mimico.josuebvrios.workers.dev";
const MINUTOS = 30;
const LETRAS = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";
const pasta = join(dirname(fileURLToPath(import.meta.url)), "..");
const local = process.argv.includes("--local");

// Mesma conta de `hash_codigo` em src/seguranca.rs (este código já sai sem letras confusas).
const letras = [...randomBytes(20)].map((b) => LETRAS[b % 32]).join("");
const hash = createHash("sha256").update(`recuperar:${letras}`).digest("hex");
const segredo = `${hash}.${Date.now() + MINUTOS * 60_000}`;

if (local) {
  const arquivo = join(pasta, ".dev.vars");
  const outras = existsSync(arquivo) ? readFileSync(arquivo, "utf8").split(/\r?\n/).filter((l) => l && !l.startsWith("RECUPERACAO_DONO=")) : [];
  writeFileSync(arquivo, [...outras, `RECUPERACAO_DONO=${segredo}`, ""].join("\n"));
} else {
  console.log("Avisando a Cloudflare. Leva alguns segundos...\n");
  const r = spawnSync("npx wrangler secret put RECUPERACAO_DONO", { cwd: pasta, shell: true, input: segredo, stdio: ["pipe", "inherit", "inherit"] });
  if (r.status !== 0) {
    console.error("\nNão deu certo. Se o erro falar em login, rode `npx wrangler login` e tente de novo.");
    process.exit(1);
  }
}

console.log(`
Abra este endereço e escolha a senha nova:

  ${local ? "http://127.0.0.1:8787" : SITE}/comunidade/#recuperar=${letras.match(/.{4}/g).join("-")}

Vale ${MINUTOS} minutos e só uma vez. Não mande para ninguém: quem abrir vira o dono da conta de admin.
`);
