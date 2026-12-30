/* Leitor de PDF (pdf.js, da Mozilla). Só é baixado quando alguém abre o primeiro PDF. */

import { avisar, botao, botaoIcone, dialogo, h } from "./base.js";
import { url } from "./arquivos.js";

let lib;
async function abrir(arquivo) {
  lib ??= import("/mesa/vendor/pdf.min.mjs").then((m) => { m.GlobalWorkerOptions.workerSrc = "/mesa/vendor/pdf.worker.min.mjs"; return m; });
  // isEvalSupported: um PDF não pode rodar código próprio na página.
  return (await lib).getDocument({ url: await url(arquivo), isEvalSupported: false }).promise;
}
async function desenhar(pdf, n, tela, largura) {
  const pagina = await pdf.getPage(n), base = pagina.getViewport({ scale: 1 }), vista = pagina.getViewport({ scale: largura / base.width });
  [tela.width, tela.height] = [Math.round(vista.width), Math.round(vista.height)];
  await pagina.render({ canvas: tela, canvasContext: tela.getContext("2d"), viewport: vista }).promise;
}

/** `mostrar(blob, pagina, largura, altura)`: o mestre põe a página na tela dos jogadores. */
export async function abrirPdf(arquivo, nome, mostrar) {
  let pdf;
  await dialogo(nome, () => {
    const paginas = h("div", { classe: "pdf-paginas" }, h("p", { classe: "dica" }, "Abrindo…"));
    (async () => {
      pdf = await abrir(arquivo);
      paginas.replaceChildren();
      const largura = Math.min(1600, Math.max(700, paginas.clientWidth) * Math.min(2, devicePixelRatio || 1));
      const vigia = new IntersectionObserver((lista) => {
        for (const x of lista) if (x.isIntersecting && !x.target.dataset.feita) { x.target.dataset.feita = "1"; desenhar(pdf, +x.target.dataset.pagina, x.target.querySelector("canvas"), largura).catch(() => delete x.target.dataset.feita); }
      }, { root: paginas, rootMargin: "600px" });
      const proporcao = (await pdf.getPage(1)).getViewport({ scale: 1 });
      for (let n = 1; n <= pdf.numPages; n++) {
        const tela = h("canvas", { "aria-label": `Página ${n}`, estilo: { "aspect-ratio": `${proporcao.width} / ${proporcao.height}` } });
        const folha = h("section", { "data-pagina": n }, tela, h("footer", null, `Página ${n} de ${pdf.numPages}`, mostrar && botao("Mostrar aos jogadores", async (e) => {
          e.target.disabled = true;
          const c = document.createElement("canvas");
          try {
            await desenhar(pdf, n, c, 1500);
            await mostrar(await new Promise((r) => c.toBlob(r, "image/webp", 0.88)), n, c.width, c.height);
          } catch { avisar("Não consegui mostrar esta página. Tente de novo."); }
          e.target.disabled = false;
        }, { classe: "pequeno" })));
        paginas.append(folha);
        vigia.observe(folha);
      }
    })().catch(() => { paginas.replaceChildren(h("p", { classe: "dica" }, "Não consegui abrir este PDF.")); avisar("Não consegui abrir este PDF."); });
    return paginas;
  }, { classe: "grande leitor" });
  pdf?.loadingTask?.destroy();
}
