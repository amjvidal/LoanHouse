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
import { TIPOS_CONTA, ordenarContas } from "./validacao-conta.js";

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
