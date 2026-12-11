/**
 * Gera a imagem PNG da ordem litúrgica desenhando direto num <canvas> — sem
 * "print" de HTML, pra ter controle total: largura fixa de 1080px, altura
 * calculada a partir do conteúdo (mede tudo antes de desenhar), quebra de
 * linha em qualquer texto longo, nada cortado nem sobreposto.
 *
 * Layout enxuto, tudo centralizado (no estilo do boletim impresso da igreja):
 * "Rótulo: valor" na mesma linha quando cabe, louvores com notinha musical e
 * o tema da mensagem em destaque.
 */
import {
  cabecalhoCulto,
  itensOracoes,
  temPalavraPastoral,
  type DadosOrdem,
  type NomesEscala,
} from "@/lib/liturgia";

const LARGURA = 1080;
const COR = {
  azul: "#004B83",
  azulEscuro: "#00304F",
  laranja: "#E18800",
  laranjaEscuro: "#A96600",
  papel: "#F6F5F1",
  linha: "#E7E4DD",
  tinta: "#142235",
  tinta600: "#56657A",
  tinta400: "#949FAE",
  branco: "#FFFFFF",
};

/** Mesma Montserrat (e Inter) carregadas pelo site via next/font — lidas das variáveis CSS do <html>. */
function familias() {
  const css = getComputedStyle(document.documentElement);
  const titulo = css.getPropertyValue("--font-sans-heading").trim() || "Montserrat";
  const texto = css.getPropertyValue("--font-sans-body").trim() || titulo;
  return { titulo: `${titulo}, Arial, sans-serif`, texto: `${texto}, Arial, sans-serif` };
}

function carregarImagem(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

type Ctx = CanvasRenderingContext2D & { letterSpacing?: string };

function espacamento(ctx: Ctx, px: number) {
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${px}px`;
}

/** Quebra o texto em linhas que cabem em `largura` — palavra maior que a linha é partida por caractere. */
function quebrar(ctx: Ctx, texto: string, largura: number): string[] {
  const linhas: string[] = [];
  // Liturgia toda em CAIXA ALTA — converte aqui pra medir já com a largura certa.
  for (const paragrafo of texto.toLocaleUpperCase("pt-BR").split(/\n/)) {
    const palavras = paragrafo.split(/\s+/).filter(Boolean);
    let atual = "";
    for (let palavra of palavras) {
      while (ctx.measureText(palavra).width > largura) {
        let corte = palavra.length - 1;
        while (corte > 1 && ctx.measureText(palavra.slice(0, corte)).width > largura) corte--;
        if (atual) {
          linhas.push(atual);
          atual = "";
        }
        linhas.push(palavra.slice(0, corte));
        palavra = palavra.slice(corte);
      }
      const tentativa = atual ? `${atual} ${palavra}` : palavra;
      if (ctx.measureText(tentativa).width <= largura) atual = tentativa;
      else {
        linhas.push(atual);
        atual = palavra;
      }
    }
    if (atual) linhas.push(atual);
  }
  return linhas.length > 0 ? linhas : [""];
}

type Passo = (ctx: Ctx) => void;
type Fontes = { fT: string; fX: string };

const MAX_W = 900; // largura útil do texto
const CX = LARGURA / 2;

/** Nota musical (colcheia) desenhada à mão — não depende de a fonte ter o símbolo ♫. */
function notaMusical(ctx: Ctx, x: number, yBase: number, t: number, cor: string) {
  ctx.save();
  ctx.fillStyle = cor;
  ctx.strokeStyle = cor;
  ctx.lineWidth = t * 0.11;
  ctx.lineCap = "round";
  const cabX = x + t * 0.3;
  const cabY = yBase - t * 0.18;
  ctx.beginPath();
  ctx.ellipse(cabX, cabY, t * 0.26, t * 0.19, -0.45, 0, Math.PI * 2);
  ctx.fill();
  const hasteX = cabX + t * 0.22;
  const topo = yBase - t * 1.0;
  ctx.beginPath();
  ctx.moveTo(hasteX, cabY - t * 0.05);
  ctx.lineTo(hasteX, topo);
  ctx.quadraticCurveTo(hasteX + t * 0.12, topo + t * 0.32, hasteX + t * 0.42, topo + t * 0.42);
  ctx.stroke();
  ctx.restore();
}

/**
 * Monta o layout: mede com `ctx` e devolve a altura total + a fila de
 * passos de desenho (executada depois, com o canvas já no tamanho certo).
 */
function compor(
  ctx: Ctx,
  p: { data: string; dados: DadosOrdem; nomes: NomesEscala; logo: HTMLImageElement | null; icone: HTMLImageElement | null } & Fontes
): { altura: number; passos: Passo[]; fundo: Passo[] } {
  const { fT, fX, dados: d, nomes } = p;
  const passos: Passo[] = [];
  const fundo: Passo[] = [];
  let y = 0;

  function fonte(f: string, ls = 0) {
    ctx.font = f;
    espacamento(ctx, ls);
  }
  function largura(f: string, txt: string, ls = 0) {
    fonte(f, ls);
    const w = ctx.measureText(txt.toLocaleUpperCase("pt-BR")).width;
    espacamento(ctx, 0);
    return w;
  }
  function escrever(f: string, cor: string, txt: string, x: number, yBase: number, alinhar: CanvasTextAlign = "center", ls = 0) {
    passos.push((c) => {
      c.font = f;
      espacamento(c, ls);
      c.fillStyle = cor;
      c.textAlign = alinhar;
      c.fillText(txt.toLocaleUpperCase("pt-BR"), x, yBase);
      espacamento(c, 0);
    });
  }
  /** Bloco de linhas centralizadas e quebradas. */
  function paragrafo(f: string, cor: string, txt: string, tam: number, entre: number, ls = 0) {
    fonte(f, ls);
    const linhas = quebrar(ctx, txt, MAX_W);
    espacamento(ctx, 0);
    for (const l of linhas) {
      escrever(f, cor, l, CX, y + tam, "center", ls);
      y += tam + entre;
    }
  }

  const ROT = `800 32px ${fT}`;
  const VAL = `500 32px ${fT}`;
  const SUB = `500 28px ${fT}`;

  /** "Rótulo: valor" numa linha só quando cabe; senão rótulo em cima e valor quebrado embaixo. */
  function linhaRotulo(rotulo: string, valor: string, sep = ": ") {
    if (!valor) {
      paragrafo(ROT, COR.azul, rotulo, 32, 12);
      return;
    }
    const wR = largura(ROT, rotulo + sep);
    const wV = largura(VAL, valor);
    if (wR + wV <= MAX_W) {
      const x0 = CX - (wR + wV) / 2;
      escrever(ROT, COR.azul, rotulo + sep, x0, y + 32, "left");
      escrever(VAL, COR.tinta, valor, x0 + wR, y + 32, "left");
      y += 32 + 12;
    } else {
      paragrafo(ROT, COR.azul, rotulo + sep.trim(), 32, 8);
      paragrafo(VAL, COR.tinta, valor, 32, 12);
    }
  }
  function grupo() {
    y += 26;
  }

  // ---- logomarca ----
  const logoH = 74;
  const faixaLogo = 44 + logoH + 40;
  fundo.push((c) => {
    c.fillStyle = COR.branco;
    c.fillRect(0, 0, LARGURA, faixaLogo);
    if (p.logo) {
      const w = (p.logo.width / p.logo.height) * logoH;
      c.drawImage(p.logo, (LARGURA - w) / 2, 44, w, logoH);
    }
  });
  if (!p.logo) escrever(`800 44px ${fT}`, COR.azul, "PROMESSA VILA CAMARGO", CX, 44 + 58);
  y = faixaLogo;

  // ---- faixa azul: título e direção ----
  const topoAzul = y;
  y += 42;
  escrever(`700 22px ${fT}`, COR.laranja, "LITURGIA DO CULTO", CX, y + 22, "center", 6);
  y += 22 + 16;
  const TIT = `800 60px ${fT}`;
  fonte(TIT, -1);
  const linhasTit = quebrar(ctx, cabecalhoCulto(p.data), MAX_W);
  espacamento(ctx, 0);
  for (const l of linhasTit) {
    escrever(TIT, COR.branco, l, CX, y + 58, "center", -1);
    y += 70;
  }
  if (nomes.diretor) {
    y += 8;
    const R = `600 28px ${fT}`;
    const V = `700 28px ${fT}`;
    const wR = largura(R, "Direção: ");
    const wV = largura(V, nomes.diretor);
    if (wR + wV <= MAX_W) {
      const x0 = CX - (wR + wV) / 2;
      escrever(R, "rgba(255,255,255,0.7)", "Direção: ", x0, y + 28, "left");
      escrever(V, COR.branco, nomes.diretor, x0 + wR, y + 28, "left");
      y += 40;
    } else {
      escrever(R, "rgba(255,255,255,0.7)", "Direção", CX, y + 28);
      y += 38;
      fonte(V);
      for (const l of quebrar(ctx, nomes.diretor, MAX_W)) {
        escrever(V, COR.branco, l, CX, y + 28);
        y += 38;
      }
    }
  }
  y += 34;
  const fimAzul = y;
  fundo.push((c) => {
    c.fillStyle = COR.azul;
    c.fillRect(0, topoAzul, LARGURA, fimAzul - topoAzul);
    c.fillStyle = COR.laranja;
    c.fillRect(0, fimAzul, LARGURA, 8);
  });
  y += 8 + 46;

  // ---- corpo ----
  // Abertura
  const abertura =
    d.aberturaTipo === "LOUVOR" ? "Louvor" : d.aberturaTipo === "HINO_BRADO" ? "Hino do Brado" : d.aberturaTipo === "AMBOS" ? "Hino do Brado e Louvor" : "";
  linhaRotulo("Abertura", abertura, " – ");
  if (d.aberturaObs) paragrafo(SUB, COR.tinta600, d.aberturaObs, 28, 10);

  if (temPalavraPastoral(p.data) && nomes.palavraPastoral) {
    grupo();
    linhaRotulo("Palavra pastoral", nomes.palavraPastoral);
  }

  const apresentacoes = d.temApresentacoes ? d.apresentacoes.filter((a) => a.trim()) : [];
  if (apresentacoes.length > 0) {
    grupo();
    if (apresentacoes.length === 1) linhaRotulo("Apresentação especial", apresentacoes[0]);
    else {
      paragrafo(ROT, COR.azul, "Apresentações especiais", 32, 12);
      for (const a of apresentacoes) paragrafo(VAL, COR.tinta, a, 32, 10);
    }
  }

  const louvores = d.louvores.filter((l) => l.trim());
  if (louvores.length > 0) {
    grupo();
    paragrafo(ROT, COR.azul, "Louvores", 32, 14);
    // Bloco alinhado à esquerda, centralizado na página (notas uma embaixo da outra).
    const T = 32;
    const recuo = 50;
    fonte(VAL);
    const linhasL = louvores.map((l) => quebrar(ctx, l, MAX_W - recuo));
    const maior = Math.max(...linhasL.flat().map((l) => ctx.measureText(l).width));
    const x0 = CX - (maior + recuo) / 2;
    for (const linhas of linhasL) {
      const yNota = y + T;
      passos.push((c) => notaMusical(c, x0, yNota, 32, COR.laranja));
      for (const l of linhas) {
        escrever(VAL, COR.tinta, l, x0 + recuo, y + T, "left");
        y += T + 12;
      }
    }
  }

  if (nomes.pregador || d.tema || d.citacao) {
    grupo();
    if (nomes.pregador) linhaRotulo("Preletor", nomes.pregador);
    if (d.tema) {
      y += 10;
      paragrafo(`800 30px ${fT}`, COR.azul, "Tema da mensagem:", 30, 10);
      paragrafo(`800 52px ${fT}`, COR.azul, d.tema.toUpperCase(), 52, 12, -0.5);
    }
    if (d.citacao) {
      y += 4;
      linhaRotulo("Texto base", d.citacao);
    }
  }

  grupo();
  paragrafo(ROT, COR.azul, itensOracoes(p.data).length > 1 ? "Orações finais e pelos propósitos" : "Orações finais", 32, 12);
  if (d.oracoesObs) paragrafo(`400 26px ${fX}`, COR.tinta600, d.oracoesObs.replace(/\s+/g, " "), 26, 10);

  grupo();
  paragrafo(ROT, COR.azul, "Agradecimentos finais e bênção apostólica", 32, 12);

  // ---- rodapé ----
  y += 34;
  const linhaRodape = y;
  passos.push((c) => {
    c.fillStyle = COR.linha;
    c.fillRect(CX - 450, linhaRodape, 900, 2);
  });
  y += 30;
  const iconeH = 36;
  const RD = `700 18px ${fT}`;
  const wTexto = largura(RD, "PROMESSA VILA CAMARGO", 5);
  const total = (p.icone ? iconeH + 14 : 0) + wTexto;
  const xR = CX - total / 2;
  const yR = y;
  if (p.icone) {
    const ic = p.icone;
    passos.push((c) => c.drawImage(ic, xR, yR, iconeH, iconeH));
  }
  escrever(RD, COR.tinta400, "PROMESSA VILA CAMARGO", xR + (p.icone ? iconeH + 14 : 0), yR + iconeH / 2 + 7, "left", 5);
  y += iconeH + 40;

  return { altura: Math.ceil(y), passos, fundo };
}

/** Gera o PNG (1080px de largura, altura conforme o conteúdo). */
export async function gerarImagemOrdem(data: string, dados: DadosOrdem, nomes: NomesEscala): Promise<Blob> {
  const { titulo: fT, texto: fX } = familias();
  await Promise.all(
    ["400 26px " + fX, "500 34px " + fT, "600 28px " + fT, "700 28px " + fT, "800 60px " + fT].map((f) =>
      document.fonts.load(f, "ÁÉÍÓÚÇÃÕ abc 0123").catch(() => [])
    )
  );
  await document.fonts.ready;
  const [logo, icone] = await Promise.all([carregarImagem("/logo.png"), carregarImagem("/logo-icon.png")]);

  const canvas = document.createElement("canvas");
  canvas.width = LARGURA;
  canvas.height = 10;
  const { altura, passos, fundo } = compor(canvas.getContext("2d") as Ctx, { data, dados, nomes, logo, icone, fT, fX });

  canvas.height = altura; // redimensionar zera o contexto — cada passo reaplica fonte e cor
  const ctx = canvas.getContext("2d") as Ctx;
  ctx.fillStyle = COR.branco;
  ctx.fillRect(0, 0, LARGURA, altura);
  ctx.textBaseline = "alphabetic";
  for (const passo of fundo) passo(ctx);
  for (const passo of passos) passo(ctx);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Não foi possível gerar a imagem."))), "image/png")
  );
}
