// Motor puro de cálculo, evolução histórica e exportação CSV dos Relatórios Mensais (#175).
import { diasDeAtraso, hojeISO } from "./situacao.js";
import { STATUS_CONTRATO, formatarDataBr } from "./validacao-contrato.js";
import {
  STATUS_PAGAMENTO,
  adicionarMesesReferencia,
  classificarStatusMensalidade,
  formatarReferenciaBr,
  formatarReferenciaCurta,
  idMensalidade,
  montarDadosMensalidade,
  referenciaValida,
} from "./validacao-pagamento.js";
import { ROTULOS_TIPO_CONTA, TIPOS_CONTA, ordenarContas } from "./validacao-conta.js";

export const FILTROS_EXTRATO = Object.freeze({
  TODOS: "todos",
  PAGO: "pago",
  ATRASADO: "atrasado",
  PENDENTE: "pendente",
  VAGA: "vaga",
});

const ORDEM_STATUS_EXTRATO = {
  atrasado: 0,
  pendente: 1,
  pago: 2,
  vaga: 3,
};

function arredondar2(valor) {
  const n = Number(valor || 0);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

function percentual(parte, total) {
  if (!total || total <= 0) return 0;
  return Math.round((parte / total) * 1000) / 10;
}

function contratoVigenteNaReferencia(contrato, referencia) {
  if (!contrato || contrato.status !== STATUS_CONTRATO.ATIVO) return false;
  const refInicio = String(contrato.dataInicio ?? "").trim().slice(0, 7);
  if (!referenciaValida(refInicio) || referencia < refInicio) return false;

  const refFim = contrato.dataFim ? String(contrato.dataFim).trim().slice(0, 7) : null;
  if (refFim && referenciaValida(refFim) && referencia > refFim) return false;

  return true;
}

function montarExtratoAlugueis(referencia, { casas = [], contratos = [], pagamentos = [], hoje }) {
  const mapaCasas = new Map();
  for (const casa of casas) {
    const codigo = String(casa?.codigo ?? casa?.id ?? "").trim().toUpperCase();
    if (!codigo) continue;
    mapaCasas.set(codigo, { ...casa, codigo });
  }

  const mapaContratos = new Map();
  for (const contrato of contratos) {
    if (contrato?.id) mapaContratos.set(contrato.id, contrato);
  }

  // 1. Mensalidades já persistidas para a referência
  const porId = new Map();
  for (const pag of pagamentos) {
    if (!pag || String(pag.referencia ?? "").trim() !== referencia) continue;
    const codigoCasa = String(pag.casaId ?? "").trim().toUpperCase();
    if (!codigoCasa) continue;

    const id =
      String(pag.id ?? "").trim() ||
      (pag.contratoId ? idMensalidade(pag.contratoId, referencia) : `${codigoCasa}_${referencia}`);
    const contrato = pag.contratoId ? mapaContratos.get(pag.contratoId) : null;

    porId.set(id, {
      ...pag,
      id,
      casaId: codigoCasa,
      inquilinoNome: String(pag.inquilinoNome || contrato?.inquilinoNome || "").trim(),
      projetada: false,
    });
  }

  // 2. Projeção para contratos ativos vigentes no mês sem mensalidade gravada ainda
  for (const contrato of contratos) {
    if (!contratoVigenteNaReferencia(contrato, referencia)) continue;
    if (!contrato.id || !contrato.casaId || !contrato.inquilinoId) continue;

    const idEsperado = idMensalidade(contrato.id, referencia);
    if (porId.has(idEsperado)) continue;

    try {
      const projetada = montarDadosMensalidade(contrato, referencia, hoje);
      porId.set(idEsperado, { ...projetada, projetada: true });
    } catch {
      // Ignora contrato com dado incompleto sem interromper o relatório.
    }
  }

  // Agrupa entradas por casa
  const entradasPorCasa = new Map();
  for (const item of porId.values()) {
    const codigo = item.casaId;
    if (!entradasPorCasa.has(codigo)) entradasPorCasa.set(codigo, []);
    entradasPorCasa.get(codigo).push(item);
  }

  const codigosTodos = new Set([...mapaCasas.keys(), ...entradasPorCasa.keys()]);
  const extrato = [];

  for (const codigo of codigosTodos) {
    const casa = mapaCasas.get(codigo) || { codigo };
    const entradas = entradasPorCasa.get(codigo) || [];

    if (!entradas.length) {
      extrato.push({
        id: `${codigo}_vaga`,
        casaId: codigo,
        bairro: String(casa.bairro ?? "").trim(),
        rua: String(casa.rua ?? "").trim(),
        numero: String(casa.numero ?? "").trim(),
        inquilinoId: null,
        inquilinoNome: "",
        contratoId: null,
        referencia,
        vencimento: null,
        valor: arredondar2(casa.valorAluguel ?? casa.valor ?? 0),
        status: FILTROS_EXTRATO.VAGA,
        dataPagamento: null,
        diasAtraso: 0,
        projetada: false,
      });
      continue;
    }

    for (const item of entradas) {
      const statusEfetivo = classificarStatusMensalidade(item, hoje);
      const atraso =
        statusEfetivo === STATUS_PAGAMENTO.ATRASADO && item.vencimento
          ? diasDeAtraso(item.vencimento, hoje)
          : 0;

      extrato.push({
        id: item.id,
        casaId: codigo,
        bairro: String(casa.bairro ?? "").trim(),
        rua: String(casa.rua ?? "").trim(),
        numero: String(casa.numero ?? "").trim(),
        inquilinoId: item.inquilinoId || casa.inquilinoAtualId || null,
        inquilinoNome: String(item.inquilinoNome || casa.inquilinoNome || "").trim(),
        contratoId: item.contratoId || null,
        referencia,
        vencimento: item.vencimento || null,
        valor: arredondar2(item.valor ?? casa.valorAluguel ?? 0),
        status: statusEfetivo,
        dataPagamento: item.dataPagamento || null,
        diasAtraso: atraso,
        projetada: Boolean(item.projetada),
      });
    }
  }

  return extrato.sort((a, b) => {
    const ordA = ORDEM_STATUS_EXTRATO[a.status] ?? 9;
    const ordB = ORDEM_STATUS_EXTRATO[b.status] ?? 9;
    if (ordA !== ordB) return ordA - ordB;
    if (a.status === STATUS_PAGAMENTO.ATRASADO && b.diasAtraso !== a.diasAtraso) {
      return b.diasAtraso - a.diasAtraso;
    }
    if (a.vencimento && b.vencimento && a.vencimento !== b.vencimento) {
      return a.vencimento.localeCompare(b.vencimento);
    }
    return a.casaId.localeCompare(b.casaId, "pt-BR");
  });
}

export function filtrarExtratoRelatorio(extrato = [], filtro = FILTROS_EXTRATO.TODOS) {
  const f = String(filtro ?? FILTROS_EXTRATO.TODOS).toLowerCase();
  if (!f || f === FILTROS_EXTRATO.TODOS) return [...extrato];
  return extrato.filter((item) => item.status === f);
}

export function gerarRelatorioMensal(
  referencia,
  {
    casas = [],
    contratos = [],
    pagamentos = [],
    contas = [],
    reclamacoes = [],
    estoque = [],
    hoje = hojeISO(),
  } = {}
) {
  const ref = referenciaValida(referencia) ? String(referencia).trim() : hoje.slice(0, 7);
  const anoReferencia = Number(ref.slice(0, 4));

  const extratoAlugueis = montarExtratoAlugueis(ref, { casas, contratos, pagamentos, hoje });

  let receitaPrevista = 0;
  let receitaRecebida = 0;
  let valorAtrasado = 0;
  let valorPendente = 0;
  let qtdPagos = 0;
  let qtdAtrasados = 0;
  let qtdPendentes = 0;
  let receitaPotencialParada = 0;

  const casasOcupadasSet = new Set();
  const casasVagasSet = new Set();

  for (const item of extratoAlugueis) {
    if (item.status === FILTROS_EXTRATO.VAGA) {
      casasVagasSet.add(item.casaId);
      receitaPotencialParada += item.valor;
      continue;
    }

    casasOcupadasSet.add(item.casaId);
    receitaPrevista += item.valor;

    if (item.status === STATUS_PAGAMENTO.PAGO) {
      receitaRecebida += item.valor;
      qtdPagos++;
    } else if (item.status === STATUS_PAGAMENTO.ATRASADO) {
      valorAtrasado += item.valor;
      qtdAtrasados++;
    } else {
      valorPendente += item.valor;
      qtdPendentes++;
    }
  }

  receitaPrevista = arredondar2(receitaPrevista);
  receitaRecebida = arredondar2(receitaRecebida);
  valorAtrasado = arredondar2(valorAtrasado);
  valorPendente = arredondar2(valorPendente);
  const valorEmAberto = arredondar2(valorAtrasado + valorPendente);
  receitaPotencialParada = arredondar2(receitaPotencialParada);

  const totalCasas = casas.length || casasOcupadasSet.size + casasVagasSet.size;
  const casasOcupadas = casasOcupadasSet.size;
  const casasVagas = Math.max(0, totalCasas - casasOcupadas);

  // Contas de água e luz do mês
  const contasMes = ordenarContas(
    contas.filter((c) => c && String(c.referencia ?? "").trim() === ref)
  );
  let totalAgua = 0;
  let totalLuz = 0;
  let contasPagasValor = 0;
  let contasPendentesValor = 0;
  let qtdContasPagas = 0;
  let qtdContasPendentes = 0;

  for (const c of contasMes) {
    const val = arredondar2(c.valor ?? 0);
    if (c.tipo === TIPOS_CONTA.AGUA) totalAgua += val;
    if (c.tipo === TIPOS_CONTA.LUZ) totalLuz += val;
    if (c.pago) {
      contasPagasValor += val;
      qtdContasPagas++;
    } else {
      contasPendentesValor += val;
      qtdContasPendentes++;
    }
  }

  // Panorama do IPTU
  const iptuPendentesLista = [];
  let iptuEmDia = 0;
  for (const casa of casas) {
    if (casa?.iptuPago === false || casa?.iptuPendente === true) {
      iptuPendentesLista.push({
        codigo: String(casa.codigo ?? casa.id ?? "").trim().toUpperCase(),
        bairro: String(casa.bairro ?? "").trim(),
        iptuAno: Number(casa.iptuAno || anoReferencia),
      });
    } else {
      iptuEmDia++;
    }
  }
  iptuPendentesLista.sort((a, b) => a.codigo.localeCompare(b.codigo, "pt-BR"));

  // Movimentação de contratos no mês
  const contratosIniciados = contratos.filter(
    (c) => c && String(c.dataInicio ?? "").trim().slice(0, 7) === ref
  );
  const contratosEncerrados = contratos.filter(
    (c) =>
      c &&
      c.status === STATUS_CONTRATO.ENCERRADO &&
      String(c.dataFim ?? "").trim().slice(0, 7) === ref
  );

  // Reclamações
  const reclamacoesMes = reclamacoes.filter(
    (r) => r && String(r.data ?? "").trim().slice(0, 7) === ref
  );
  const reclamacoesAbertas = reclamacoes
    .filter((r) => r && r.status === "aberta")
    .sort((a, b) => String(b.data ?? "").localeCompare(String(a.data ?? "")));
  const reclamacoesResolvidasMes = reclamacoesMes.filter((r) => r.status === "resolvida").length;

  // Estoque em falta
  const itensEmFalta = estoque
    .filter((i) => i && Number(i.quantidade ?? 0) <= 0)
    .sort((a, b) => String(a.nome ?? "").localeCompare(String(b.nome ?? ""), "pt-BR"));

  return {
    referencia: ref,
    rotuloMes: formatarReferenciaBr(ref),
    rotuloCurto: formatarReferenciaCurta(ref),
    anoReferencia,
    hoje,
    financeiro: {
      receitaPrevista,
      receitaRecebida,
      valorAtrasado,
      valorPendente,
      valorEmAberto,
      qtdCobraveis: qtdPagos + qtdAtrasados + qtdPendentes,
      qtdPagos,
      qtdAtrasados,
      qtdPendentes,
      taxaAdimplencia: percentual(receitaRecebida, receitaPrevista),
      taxaInadimplencia: percentual(valorAtrasado, receitaPrevista),
    },
    ocupacao: {
      totalCasas,
      casasOcupadas,
      casasVagas,
      taxaOcupacao: percentual(casasOcupadas, totalCasas),
      receitaPotencialParada,
    },
    extratoAlugueis,
    contas: {
      totalAgua: arredondar2(totalAgua),
      totalLuz: arredondar2(totalLuz),
      totalGeral: arredondar2(totalAgua + totalLuz),
      pagasValor: arredondar2(contasPagasValor),
      pendentesValor: arredondar2(contasPendentesValor),
      qtdTotal: contasMes.length,
      qtdPagas: qtdContasPagas,
      qtdPendentes: qtdContasPendentes,
      itens: contasMes,
    },
    iptu: {
      ano: anoReferencia,
      totalCasas: casas.length,
      emDia: iptuEmDia,
      pendentes: iptuPendentesLista.length,
      casasPendentes: iptuPendentesLista,
    },
    operacional: {
      contratosIniciados,
      contratosEncerrados,
      reclamacoesNoMes: reclamacoesMes.length,
      reclamacoesResolvidasMes,
      reclamacoesAbertas,
      totalItensEstoque: estoque.length,
      itensEmFalta,
    },
  };
}

export function gerarEvolucaoUltimosMeses(
  referenciaFinal,
  quantidadeMeses = 6,
  dados = {}
) {
  const hoje = dados.hoje || hojeISO();
  const refFim = referenciaValida(referenciaFinal)
    ? String(referenciaFinal).trim()
    : hoje.slice(0, 7);
  const qtd = Math.max(1, Math.min(12, Math.trunc(Number(quantidadeMeses) || 6)));

  const meses = [];
  let maiorValor = 0;

  for (let i = qtd - 1; i >= 0; i--) {
    const ref = adicionarMesesReferencia(refFim, -i);
    const rel = gerarRelatorioMensal(ref, dados);
    const {
      receitaPrevista,
      receitaRecebida,
      valorAtrasado,
      valorPendente,
      valorEmAberto,
      taxaAdimplencia,
    } = rel.financeiro;

    if (receitaPrevista > maiorValor) maiorValor = receitaPrevista;
    meses.push({
      referencia: ref,
      nomeMes: String(rel.rotuloMes || "").split("/")[0],
      rotuloCurto: rel.rotuloCurto,
      rotuloMes: rel.rotuloMes,
      receitaPrevista,
      receitaRecebida,
      valorAtrasado,
      valorPendente,
      valorEmAberto,
      taxaAdimplencia,
    });
  }

  return { meses, maiorValor };
}

export function calcularSegmentosBarraEvolucao(mes = {}, maiorValor = 0, alturaMaxima = 150) {
  const maxAlt = Math.max(10, Math.round(Number(alturaMaxima) || 150));
  const maximo = Number(maiorValor || 0);
  if (maximo <= 0) {
    return {
      alturaMaxima: maxAlt,
      recebido: { y: maxAlt, altura: 0 },
      pendente: { y: maxAlt, altura: 0 },
      atrasado: { y: maxAlt, altura: 0 },
    };
  }

  const minVisivel = 4;
  let hRec = Number(mes.receitaRecebida || 0) > 0
    ? Math.max(minVisivel, Math.round((Number(mes.receitaRecebida) / maximo) * maxAlt))
    : 0;
  let hPen = Number(mes.valorPendente || 0) > 0
    ? Math.max(minVisivel, Math.round((Number(mes.valorPendente) / maximo) * maxAlt))
    : 0;
  let hAtr = Number(mes.valorAtrasado || 0) > 0
    ? Math.max(minVisivel, Math.round((Number(mes.valorAtrasado) / maximo) * maxAlt))
    : 0;

  let excesso = hRec + hPen + hAtr - maxAlt;
  while (excesso > 0) {
    if (hRec >= hPen && hRec >= hAtr && hRec > minVisivel) {
      hRec--;
    } else if (hPen >= hAtr && hPen > minVisivel) {
      hPen--;
    } else if (hAtr > minVisivel) {
      hAtr--;
    } else {
      break;
    }
    excesso--;
  }

  const yRec = maxAlt - hRec;
  const yPen = yRec - hPen;
  const yAtr = Math.max(0, yPen - hAtr);

  return {
    alturaMaxima: maxAlt,
    recebido: { y: yRec, altura: hRec },
    pendente: { y: yPen, altura: hPen },
    atrasado: { y: yAtr, altura: hAtr },
  };
}

function escaparCsv(valor) {
  const texto = String(valor ?? "");
  if (texto.includes(";") || texto.includes('"') || texto.includes("\n") || texto.includes("\r")) {
    return `"${texto.replace(/"/g, '""')}"`;
  }
  return texto;
}

function formatarNumeroCsv(valor) {
  return arredondar2(valor).toFixed(2).replace(".", ",");
}

function rotuloSituacaoCsv(status) {
  if (status === STATUS_PAGAMENTO.PAGO) return "Pago";
  if (status === STATUS_PAGAMENTO.ATRASADO) return "Atrasado";
  if (status === STATUS_PAGAMENTO.PENDENTE) return "Pendente";
  return "Casa Vaga";
}

export function gerarCsvRelatorioMensal(relatorio) {
  if (!relatorio || !Array.isArray(relatorio.extratoAlugueis)) {
    return "\uFEFF";
  }

  const cabecalho = [
    "Referência",
    "Imóvel",
    "Bairro",
    "Inquilino",
    "Vencimento",
    "Valor (R$)",
    "Situação",
    "Data Pagamento",
    "Dias em Atraso",
  ];

  const linhas = [cabecalho.map(escaparCsv).join(";")];

  for (const item of relatorio.extratoAlugueis) {
    linhas.push(
      [
        relatorio.rotuloCurto,
        item.casaId,
        item.bairro || "—",
        item.inquilinoNome || (item.status === "vaga" ? "Sem inquilino" : "—"),
        item.vencimento ? formatarDataBr(item.vencimento) : "—",
        formatarNumeroCsv(item.valor),
        rotuloSituacaoCsv(item.status),
        item.dataPagamento ? formatarDataBr(item.dataPagamento) : "—",
        item.diasAtraso > 0 ? String(item.diasAtraso) : "0",
      ]
        .map(escaparCsv)
        .join(";")
    );
  }

  linhas.push("");
  linhas.push(["RESUMO DO MÊS", relatorio.rotuloMes].map(escaparCsv).join(";"));
  linhas.push(
    ["Receita Prevista (R$)", formatarNumeroCsv(relatorio.financeiro.receitaPrevista)]
      .map(escaparCsv)
      .join(";")
  );
  linhas.push(
    ["Total Recebido (R$)", formatarNumeroCsv(relatorio.financeiro.receitaRecebida)]
      .map(escaparCsv)
      .join(";")
  );
  linhas.push(
    ["Em Aberto / Atrasado (R$)", formatarNumeroCsv(relatorio.financeiro.valorEmAberto)]
      .map(escaparCsv)
      .join(";")
  );
  linhas.push(
    ["Taxa de Adimplência (%)", formatarNumeroCsv(relatorio.financeiro.taxaAdimplencia)]
      .map(escaparCsv)
      .join(";")
  );
  linhas.push(
    ["Taxa de Ocupação (%)", formatarNumeroCsv(relatorio.ocupacao.taxaOcupacao)]
      .map(escaparCsv)
      .join(";")
  );
  linhas.push(
    ["Contas Água/Luz Pendentes (R$)", formatarNumeroCsv(relatorio.contas.pendentesValor)]
      .map(escaparCsv)
      .join(";")
  );

  return `\uFEFF${linhas.join("\r\n")}`;
}

export function googleSheetsConfigurado(config = {}) {
  const clientId = String(config?.clientId ?? "").trim();
  if (!clientId) return false;
  if (/SEU_|EXEMPLO|TODO|PLACEHOLDER/i.test(clientId)) return false;
  return /\.apps\.googleusercontent\.com$/i.test(clientId);
}

export function traduzirErroGoogleOAuth(codigo) {
  const chave = String(codigo ?? "").trim().toLowerCase();
  if (chave === "popup_closed" || chave === "popup_closed_by_user") {
    return "A janela de login do Google foi fechada antes da autorização.";
  }
  if (chave === "popup_failed_to_open") {
    return "O navegador bloqueou a janela do Google. Libere pop-ups para este site e tente novamente.";
  }
  if (chave === "access_denied") {
    return "Permissão negada na conta Google. Autorize o acesso para gerar a planilha.";
  }
  if (chave === "interaction_required" || chave === "consent_required") {
    return "É necessário confirmar sua conta Google para criar a planilha.";
  }
  return "Não foi possível autorizar o acesso ao Google Planilhas. Tente novamente.";
}

const COR_CABECALHO_AZUL = { red: 0.086, green: 0.325, blue: 0.533 };
const COR_SUBSECAO_AZUL = { red: 0.914, green: 0.949, blue: 0.984 };
const COR_BRANCO = { red: 1, green: 1, blue: 1 };
const COR_TEXTO_ESCURO = { red: 0.118, green: 0.161, blue: 0.231 };

const ESTILOS_STATUS_SHEETS = {
  pago: {
    bg: { red: 0.91, green: 0.961, blue: 0.914 },
    fg: { red: 0.18, green: 0.42, blue: 0.243 },
  },
  atrasado: {
    bg: { red: 0.992, green: 0.925, blue: 0.918 },
    fg: { red: 0.612, green: 0.169, blue: 0.169 },
  },
  pendente: {
    bg: { red: 0.996, green: 0.969, blue: 0.878 },
    fg: { red: 0.478, green: 0.361, blue: 0.114 },
  },
  vaga: {
    bg: { red: 0.945, green: 0.961, blue: 0.976 },
    fg: { red: 0.373, green: 0.42, blue: 0.478 },
  },
};

function celulaTexto(valor, formato = null) {
  const celula = { userEnteredValue: { stringValue: String(valor ?? "") } };
  if (formato) celula.userEnteredFormat = formato;
  return celula;
}

function celulaNumero(valor, tipoFormato = "numero", negrito = false) {
  const num = Number(valor ?? 0);
  const valorSeguro = Number.isFinite(num) ? num : 0;
  const formato = {
    horizontalAlignment: "RIGHT",
    textFormat: { bold: negrito, foregroundColor: COR_TEXTO_ESCURO },
  };
  if (tipoFormato === "moeda") {
    formato.numberFormat = { type: "CURRENCY", pattern: "\"R$\" #,##0.00" };
  } else if (tipoFormato === "percentual") {
    formato.numberFormat = { type: "PERCENT", pattern: "0.0%" };
  } else {
    formato.numberFormat = { type: "NUMBER", pattern: "#,##0" };
  }
  return {
    userEnteredValue: {
      numberValue: tipoFormato === "percentual" ? Math.round(valorSeguro * 10) / 1000 : valorSeguro,
    },
    userEnteredFormat: formato,
  };
}

function linhaCabecalho(colunas) {
  const formato = {
    backgroundColor: COR_CABECALHO_AZUL,
    textFormat: { bold: true, fontSize: 11, foregroundColor: COR_BRANCO },
  };
  return { values: colunas.map((c) => celulaTexto(c, formato)) };
}

function linhaSubtituloSecao(titulo, qtdColunas = 2) {
  const formato = {
    backgroundColor: COR_SUBSECAO_AZUL,
    textFormat: { bold: true, fontSize: 11, foregroundColor: COR_CABECALHO_AZUL },
  };
  const values = [celulaTexto(titulo, formato)];
  for (let i = 1; i < qtdColunas; i++) values.push(celulaTexto("", formato));
  return { values };
}

function celulaStatus(rotulo, chaveEstilo) {
  const estilo = ESTILOS_STATUS_SHEETS[chaveEstilo] || ESTILOS_STATUS_SHEETS.vaga;
  return celulaTexto(rotulo, {
    backgroundColor: estilo.bg,
    horizontalAlignment: "CENTER",
    textFormat: { bold: true, foregroundColor: estilo.fg },
  });
}

// Monta o corpo completo da API Google Sheets v4 (spreadsheets.create) com 3 abas formatadas.
export function montarPayloadGoogleSheets(relatorio) {
  if (!relatorio || !relatorio.financeiro || !relatorio.ocupacao) {
    throw new Error("Relatório inválido para exportação no Google Planilhas.");
  }

  const titulo = `LoanHouse — Relatório ${relatorio.rotuloMes || relatorio.referencia || ""}`.trim();
  const { financeiro, ocupacao, contas, iptu, operacional } = relatorio;

  // Aba 1: Resumo consolidado do mês
  const linhasResumo = [
    linhaCabecalho([`LoanHouse — Relatório Mensal (${relatorio.rotuloMes})`, "Valor / Indicador"]),
    linhaSubtituloSecao("Resumo Financeiro", 2),
    { values: [celulaTexto("Receita Prevista"), celulaNumero(financeiro.receitaPrevista, "moeda", true)] },
    { values: [celulaTexto("Total Recebido"), celulaNumero(financeiro.receitaRecebida, "moeda", true)] },
    { values: [celulaTexto("Valor em Atraso"), celulaNumero(financeiro.valorAtrasado, "moeda")] },
    { values: [celulaTexto("Valor Pendente no Prazo"), celulaNumero(financeiro.valorPendente, "moeda")] },
    { values: [celulaTexto("Total em Aberto / Atrasado"), celulaNumero(financeiro.valorEmAberto, "moeda", true)] },
    { values: [celulaTexto("Taxa de Adimplência"), celulaNumero(financeiro.taxaAdimplencia, "percentual", true)] },
    { values: [celulaTexto("Contratos Cobráveis no Mês"), celulaNumero(financeiro.qtdCobraveis)] },
    { values: [celulaTexto("Imóveis Pagos"), celulaNumero(financeiro.qtdPagos)] },
    { values: [celulaTexto("Imóveis Atrasados"), celulaNumero(financeiro.qtdAtrasados)] },
    { values: [celulaTexto("Imóveis Pendentes no Prazo"), celulaNumero(financeiro.qtdPendentes)] },
    { values: [] },
    linhaSubtituloSecao("Ocupação e Vacância", 2),
    { values: [celulaTexto("Total de Imóveis"), celulaNumero(ocupacao.totalCasas)] },
    { values: [celulaTexto("Imóveis Alugados"), celulaNumero(ocupacao.casasOcupadas)] },
    { values: [celulaTexto("Imóveis Vagos"), celulaNumero(ocupacao.casasVagas)] },
    { values: [celulaTexto("Taxa de Ocupação"), celulaNumero(ocupacao.taxaOcupacao, "percentual", true)] },
    { values: [celulaTexto("Receita Potencial Parada (Vagas)"), celulaNumero(ocupacao.receitaPotencialParada, "moeda")] },
    { values: [] },
    linhaSubtituloSecao("Contas de Água, Luz e IPTU", 2),
    { values: [celulaTexto("Total Água (Compesa)"), celulaNumero(contas?.totalAgua ?? 0, "moeda")] },
    { values: [celulaTexto("Total Luz (Celpe)"), celulaNumero(contas?.totalLuz ?? 0, "moeda")] },
    { values: [celulaTexto("Contas Pendentes (Valor)"), celulaNumero(contas?.pendentesValor ?? 0, "moeda")] },
    { values: [celulaTexto(`IPTU ${iptu?.ano ?? relatorio.anoReferencia} em Dia`), celulaNumero(iptu?.emDia ?? 0)] },
    { values: [celulaTexto(`IPTU ${iptu?.ano ?? relatorio.anoReferencia} Pendentes`), celulaNumero(iptu?.pendentes ?? 0)] },
    { values: [] },
    linhaSubtituloSecao("Resumo Operacional", 2),
    { values: [celulaTexto("Contratos Iniciados no Mês"), celulaNumero(operacional?.contratosIniciados?.length ?? 0)] },
    { values: [celulaTexto("Contratos Encerrados no Mês"), celulaNumero(operacional?.contratosEncerrados?.length ?? 0)] },
    { values: [celulaTexto("Reclamações Registradas no Mês"), celulaNumero(operacional?.reclamacoesNoMes ?? 0)] },
    { values: [celulaTexto("Reclamações Abertas no Momento"), celulaNumero(operacional?.reclamacoesAbertas?.length ?? 0)] },
    { values: [celulaTexto("Itens em Falta no Estoque"), celulaNumero(operacional?.itensEmFalta?.length ?? 0)] },
  ];

  // Aba 2: Extrato de Aluguéis por Imóvel
  const linhasExtrato = [
    linhaCabecalho([
      "Referência",
      "Imóvel",
      "Bairro",
      "Inquilino",
      "Vencimento",
      "Valor (R$)",
      "Situação",
      "Data Pagamento",
      "Dias em Atraso",
    ]),
  ];

  for (const item of relatorio.extratoAlugueis || []) {
    linhasExtrato.push({
      values: [
        celulaTexto(relatorio.rotuloCurto || ""),
        celulaTexto(item.casaId, { textFormat: { bold: true, foregroundColor: COR_TEXTO_ESCURO } }),
        celulaTexto(item.bairro || "—"),
        celulaTexto(item.inquilinoNome || (item.status === "vaga" ? "Sem inquilino" : "—")),
        celulaTexto(item.vencimento ? formatarDataBr(item.vencimento) : "—"),
        celulaNumero(item.valor, "moeda"),
        celulaStatus(rotuloSituacaoCsv(item.status), item.status),
        celulaTexto(item.dataPagamento ? formatarDataBr(item.dataPagamento) : "—"),
        celulaNumero(item.diasAtraso > 0 ? item.diasAtraso : 0),
      ],
    });
  }

  // Aba 3: Contas (Água/Luz) e IPTU Pendente
  const linhasContas = [
    linhaSubtituloSecao(`Contas de Água e Luz — ${relatorio.rotuloMes}`, 5),
    linhaCabecalho(["Imóvel", "Tipo", "Vencimento", "Valor (R$)", "Situação"]),
  ];

  const itensContas = contas?.itens || [];
  if (itensContas.length) {
    for (const c of itensContas) {
      linhasContas.push({
        values: [
          celulaTexto(c.casaId, { textFormat: { bold: true, foregroundColor: COR_TEXTO_ESCURO } }),
          celulaTexto(ROTULOS_TIPO_CONTA[c.tipo] || "Conta"),
          celulaTexto(c.vencimento ? formatarDataBr(c.vencimento) : "—"),
          celulaNumero(c.valor, "moeda"),
          celulaStatus(c.pago ? "Paga" : "Pendente", c.pago ? "pago" : "atrasado"),
        ],
      });
    }
  } else {
    linhasContas.push({
      values: [celulaTexto(`Nenhuma conta de água ou luz lançada em ${relatorio.rotuloMes}.`)],
    });
  }

  linhasContas.push({ values: [] });
  linhasContas.push(
    linhaSubtituloSecao(`Imóveis com IPTU Pendente (${iptu?.ano ?? relatorio.anoReferencia})`, 5)
  );
  linhasContas.push(linhaCabecalho(["Imóvel", "Bairro", "Exercício", "Situação", ""]));

  const casasIptu = iptu?.casasPendentes || [];
  if (casasIptu.length) {
    for (const c of casasIptu) {
      linhasContas.push({
        values: [
          celulaTexto(c.codigo, { textFormat: { bold: true, foregroundColor: COR_TEXTO_ESCURO } }),
          celulaTexto(c.bairro || "—"),
          celulaNumero(c.iptuAno || iptu?.ano || relatorio.anoReferencia),
          celulaStatus("IPTU Pendente", "atrasado"),
          celulaTexto(""),
        ],
      });
    }
  } else {
    linhasContas.push({
      values: [celulaTexto("Todos os imóveis estão com o IPTU em dia.")],
    });
  }

  return {
    properties: {
      title: titulo,
      locale: "pt_BR",
      timeZone: "America/Recife",
    },
    sheets: [
      {
        properties: {
          sheetId: 0,
          title: "Resumo",
          gridProperties: { frozenRowCount: 1 },
        },
        data: [
          {
            startRow: 0,
            startColumn: 0,
            rowData: linhasResumo,
            columnMetadata: [{ pixelSize: 320 }, { pixelSize: 180 }],
          },
        ],
      },
      {
        properties: {
          sheetId: 1,
          title: "Extrato de Aluguéis",
          gridProperties: { frozenRowCount: 1 },
        },
        data: [
          {
            startRow: 0,
            startColumn: 0,
            rowData: linhasExtrato,
            columnMetadata: [
              { pixelSize: 110 },
              { pixelSize: 120 },
              { pixelSize: 170 },
              { pixelSize: 220 },
              { pixelSize: 120 },
              { pixelSize: 130 },
              { pixelSize: 130 },
              { pixelSize: 135 },
              { pixelSize: 125 },
            ],
          },
        ],
      },
      {
        properties: {
          sheetId: 2,
          title: "Contas e IPTU",
          gridProperties: { frozenRowCount: 2 },
        },
        data: [
          {
            startRow: 0,
            startColumn: 0,
            rowData: linhasContas,
            columnMetadata: [
              { pixelSize: 140 },
              { pixelSize: 190 },
              { pixelSize: 130 },
              { pixelSize: 145 },
              { pixelSize: 130 },
            ],
          },
        ],
      },
    ],
  };
}
