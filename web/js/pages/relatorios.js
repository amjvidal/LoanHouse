// Página: Relatórios Mensais (financeiro, ocupação, contas, IPTU e operacional) (#175)
import { exigirLogin } from "../services/auth.js";
import { montarMenu } from "../components/menu.js";
import { formatarMoeda, preencherCabecalhoUsuario } from "../components/cartao-casa.js";
import {
  FILTROS_EXTRATO,
  calcularSegmentosBarraEvolucao,
  carregarBaseRelatorios,
  filtrarExtratoRelatorio,
  gerarCsvRelatorioMensal,
  gerarEvolucaoUltimosMeses,
  gerarRelatorioMensal,
} from "../services/relatorios.js";
import {
  exportarRelatorioGoogleSheets,
  integracaoGoogleSheetsConfigurada,
  temTokenGoogleSheetsAtivo,
} from "../services/google-sheets.js";
import { formatarMesAno, navegarMes } from "../utils/calendario.js";
import { hojeISO } from "../utils/situacao.js";
import { formatarDataBr } from "../utils/validacao-contrato.js";
import { STATUS_PAGAMENTO } from "../utils/validacao-pagamento.js";
import { ROTULOS_TIPO_CONTA } from "../utils/validacao-conta.js";

const elMesAno = document.querySelector("[data-mes-ano]");
const elSubtitulo = document.querySelector("[data-subtitulo-relatorio]");
const elErro = document.querySelector("[data-erro-relatorios]");
const elAvisoPlanilha = document.querySelector("[data-aviso-planilha]");
const elKpis = document.querySelector("[data-kpis-relatorio]");
const elGrafico = document.querySelector("[data-grafico-evolucao]");
const elResumoExtrato = document.querySelector("[data-resumo-extrato]");
const elFiltrosExtrato = document.querySelector("[data-filtros-extrato]");
const elExtrato = document.querySelector("[data-extrato-alugueis]");
const elContasIptu = document.querySelector("[data-contas-iptu]");
const elOperacional = document.querySelector("[data-resumo-operacional]");

const btnMesAnterior = document.querySelector("#btn-mes-anterior");
const btnProximoMes = document.querySelector("#btn-proximo-mes");
const btnMesAtual = document.querySelector("#btn-mes-atual");
const btnGoogleSheets = document.querySelector("#btn-google-sheets");
const elTextoPlanilha = document.querySelector("[data-texto-planilha]");
const btnImprimir = document.querySelector("#btn-imprimir");

const hoje = hojeISO();
let anoExibido = Number(hoje.slice(0, 4));
let mesExibido = Number(hoje.slice(5, 7));
let filtroAtual = FILTROS_EXTRATO.TODOS;
let usuarioAtual = null;

let baseDados = {
  casas: [],
  contratos: [],
  pagamentos: [],
  contas: [],
  reclamacoes: [],
  estoque: [],
};
let relatorioAtual = null;

function escaparHtml(texto) {
  return String(texto ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function referenciaAtual() {
  return `${String(anoExibido).padStart(4, "0")}-${String(mesExibido).padStart(2, "0")}`;
}

function formatarPercentual(valor) {
  const num = Number(valor || 0);
  return `${num.toLocaleString("pt-BR", { minimumFractionDigits: 0, maximumFractionDigits: 1 })}%`;
}

function badgeStatusExtrato(item) {
  if (item.status === STATUS_PAGAMENTO.PAGO) {
    const detalhe = item.dataPagamento ? ` em ${escaparHtml(formatarDataBr(item.dataPagamento))}` : "";
    return `<span class="badge-situacao badge-situacao--alugada">Pago${detalhe}</span>`;
  }
  if (item.status === STATUS_PAGAMENTO.ATRASADO) {
    const detalhe = item.diasAtraso > 0 ? ` (${item.diasAtraso}d)` : "";
    return `<span class="badge-situacao badge-situacao--atrasada">Atrasado${detalhe}</span>`;
  }
  if (item.status === STATUS_PAGAMENTO.PENDENTE) {
    return `<span class="badge-situacao badge-situacao--vaga">Pendente</span>`;
  }
  return `<span class="badge-pagamento badge-pagamento--neutro">Casa Vaga</span>`;
}

function renderizarKpis(rel) {
  if (!elKpis) return;
  const { financeiro, ocupacao } = rel;

  const subtituloAdimplencia = financeiro.qtdCobraveis
    ? `${formatarPercentual(financeiro.taxaAdimplencia)} do previsto • ${financeiro.qtdPagos} de ${financeiro.qtdCobraveis} ${financeiro.qtdCobraveis === 1 ? "imóvel pago" : "imóveis pagos"}`
    : "Nenhum aluguel previsto neste mês";

  const subtituloAberto = financeiro.qtdAtrasados > 0
    ? `${financeiro.qtdAtrasados} em atraso (${formatarMoeda(financeiro.valorAtrasado)}) e ${financeiro.qtdPendentes} no prazo`
    : financeiro.qtdPendentes > 0
      ? `${financeiro.qtdPendentes} ${financeiro.qtdPendentes === 1 ? "parcela pendente" : "parcelas pendentes"} no prazo`
      : "Tudo quitado no mês";

  const subtituloOcupacao = ocupacao.casasVagas > 0
    ? `${ocupacao.casasOcupadas} de ${ocupacao.totalCasas} alugadas • ${ocupacao.casasVagas} ${ocupacao.casasVagas === 1 ? "vaga" : "vagas"} (${formatarMoeda(ocupacao.receitaPotencialParada)} parados)`
    : `${ocupacao.casasOcupadas} de ${ocupacao.totalCasas} imóveis ocupados`;

  elKpis.innerHTML = `
    <article class="kpi-card kpi-card--neutro">
      <span class="kpi-card__rotulo">Receita Prevista</span>
      <strong class="kpi-card__valor">${escaparHtml(formatarMoeda(financeiro.receitaPrevista))}</strong>
      <p class="kpi-card__detalhe">${financeiro.qtdCobraveis} ${financeiro.qtdCobraveis === 1 ? "contrato ativo" : "contratos ativos"} em ${escaparHtml(rel.rotuloCurto)}</p>
    </article>

    <article class="kpi-card kpi-card--sucesso">
      <span class="kpi-card__rotulo">Total Recebido</span>
      <strong class="kpi-card__valor">${escaparHtml(formatarMoeda(financeiro.receitaRecebida))}</strong>
      <p class="kpi-card__detalhe">${escaparHtml(subtituloAdimplencia)}</p>
    </article>

    <article class="kpi-card ${financeiro.valorAtrasado > 0 ? "kpi-card--alerta" : "kpi-card--neutro"}">
      <span class="kpi-card__rotulo">Em Aberto / Atrasado</span>
      <strong class="kpi-card__valor">${escaparHtml(formatarMoeda(financeiro.valorEmAberto))}</strong>
      <p class="kpi-card__detalhe">${escaparHtml(subtituloAberto)}</p>
    </article>

    <article class="kpi-card kpi-card--primario">
      <span class="kpi-card__rotulo">Taxa de Ocupação</span>
      <strong class="kpi-card__valor">${escaparHtml(formatarPercentual(ocupacao.taxaOcupacao))}</strong>
      <p class="kpi-card__detalhe">${escaparHtml(subtituloOcupacao)}</p>
    </article>
  `;
}

function renderizarGraficoEvolucao(evolucao, refSelecionada) {
  if (!elGrafico) return;
  const { meses, maiorValor } = evolucao;

  if (!meses.length || maiorValor <= 0) {
    elGrafico.innerHTML = `<p class="vazio">Ainda não há movimentação financeira de aluguéis nos últimos 6 meses para exibir o gráfico.</p>`;
    return;
  }

  elGrafico.innerHTML = meses
    .map((m, idx) => {
      const seg = calcularSegmentosBarraEvolucao(m, maiorValor, 150);
      const selecionado = m.referencia === refSelecionada;
      const idClip = `clip-barra-evolucao-${idx}`;
      const nomeMes = m.nomeMes || String(m.rotuloMes || "").split("/")[0];
      const ariaDescricao = `${m.rotuloMes}: recebido ${formatarMoeda(m.receitaRecebida)}, pendente ${formatarMoeda(m.valorPendente)}, atrasado ${formatarMoeda(m.valorAtrasado)}`;

      return `
        <div class="grafico-coluna${selecionado ? " grafico-coluna--ativo" : ""}">
          <span class="grafico-coluna__nome-mes">${escaparHtml(nomeMes)}</span>
          <span class="grafico-coluna__total" title="Previsto: ${escaparHtml(formatarMoeda(m.receitaPrevista))}">${escaparHtml(formatarMoeda(m.receitaRecebida))}</span>
          <svg class="grafico-coluna__svg" viewBox="0 0 56 150" width="56" height="150" role="img" aria-label="${escaparHtml(ariaDescricao)}">
            <defs>
              <clipPath id="${idClip}">
                <rect x="0" y="0" width="56" height="150" rx="8"/>
              </clipPath>
            </defs>
            <rect x="0" y="0" width="56" height="150" rx="8" fill="#f1f5f9" stroke="#e2e8f0" stroke-width="1"/>
            <g clip-path="url(#${idClip})">
              ${seg.atrasado.altura > 0 ? `<rect x="0" y="${seg.atrasado.y}" width="56" height="${seg.atrasado.altura}" fill="#c62828"><title>Atrasado: ${escaparHtml(formatarMoeda(m.valorAtrasado))}</title></rect>` : ""}
              ${seg.pendente.altura > 0 ? `<rect x="0" y="${seg.pendente.y}" width="56" height="${seg.pendente.altura}" fill="#2563eb"><title>Pendente: ${escaparHtml(formatarMoeda(m.valorPendente))}</title></rect>` : ""}
              ${seg.recebido.altura > 0 ? `<rect x="0" y="${seg.recebido.y}" width="56" height="${seg.recebido.altura}" fill="#2e7d32"><title>Recebido: ${escaparHtml(formatarMoeda(m.receitaRecebida))}</title></rect>` : ""}
            </g>
          </svg>
          <span class="grafico-coluna__mes">${escaparHtml(m.rotuloCurto)}</span>
          <span class="grafico-coluna__taxa">${escaparHtml(formatarPercentual(m.taxaAdimplencia))}</span>
        </div>
      `;
    })
    .join("");
}

function renderizarExtrato(rel) {
  if (!elExtrato) return;

  const itensFiltrados = filtrarExtratoRelatorio(rel.extratoAlugueis, filtroAtual);

  if (elResumoExtrato) {
    elResumoExtrato.textContent = `${itensFiltrados.length} ${itensFiltrados.length === 1 ? "imóvel listado" : "imóveis listados"} em ${rel.rotuloMes}`;
  }

  if (elFiltrosExtrato) {
    const contagens = {
      todos: rel.extratoAlugueis.length,
      atrasado: rel.extratoAlugueis.filter((i) => i.status === STATUS_PAGAMENTO.ATRASADO).length,
      pendente: rel.extratoAlugueis.filter((i) => i.status === STATUS_PAGAMENTO.PENDENTE).length,
      pago: rel.extratoAlugueis.filter((i) => i.status === STATUS_PAGAMENTO.PAGO).length,
      vaga: rel.extratoAlugueis.filter((i) => i.status === FILTROS_EXTRATO.VAGA).length,
    };
    const rotulos = {
      todos: "Todos",
      atrasado: "Atrasados",
      pendente: "Pendentes",
      pago: "Pagos",
      vaga: "Vagas",
    };

    elFiltrosExtrato.querySelectorAll("[data-filtro]").forEach((btn) => {
      const chave = btn.dataset.filtro;
      btn.classList.toggle("filtro-pilula--ativo", chave === filtroAtual);
      btn.textContent = `${rotulos[chave]} (${contagens[chave] ?? 0})`;
    });
  }

  if (!itensFiltrados.length) {
    elExtrato.innerHTML = `<p class="vazio">Nenhum imóvel corresponde ao filtro selecionado neste mês.</p>`;
    return;
  }

  elExtrato.innerHTML = `
    <table class="tabela-relatorio">
      <thead>
        <tr>
          <th>Imóvel</th>
          <th>Inquilino</th>
          <th>Vencimento</th>
          <th>Valor</th>
          <th>Situação</th>
        </tr>
      </thead>
      <tbody>
        ${itensFiltrados
          .map((item) => {
            const bairroTexto = item.bairro ? `<span class="tabela-relatorio__sub">${escaparHtml(item.bairro)}</span>` : "";
            const inquilinoTexto = item.inquilinoNome
              ? escaparHtml(item.inquilinoNome)
              : `<span class="tabela-relatorio__sub">${item.status === "vaga" ? "Sem inquilino" : "Não informado"}</span>`;
            const vencTexto = item.vencimento ? escaparHtml(formatarDataBr(item.vencimento)) : "—";
            const valorTexto = item.status === "vaga" && item.valor <= 0
              ? "—"
              : escaparHtml(formatarMoeda(item.valor));
            return `
              <tr>
                <td>
                  <a class="tabela-relatorio__link" href="casa.html?id=${encodeURIComponent(item.casaId)}">${escaparHtml(item.casaId)}</a>
                  ${bairroTexto}
                </td>
                <td>${inquilinoTexto}</td>
                <td>${vencTexto}</td>
                <td><strong>${valorTexto}</strong></td>
                <td>${badgeStatusExtrato(item)}</td>
              </tr>
            `;
          })
          .join("")}
      </tbody>
    </table>
  `;
}

function renderizarContasEIptu(rel) {
  if (!elContasIptu) return;
  const { contas, iptu } = rel;

  const htmlListaContas = contas.itens.length
    ? `<ul class="lista-relatorio-simples">
        ${contas.itens
          .map((c) => {
            const rotulo = ROTULOS_TIPO_CONTA[c.tipo] || "Conta";
            const badge = c.pago
              ? `<span class="badge-situacao badge-situacao--alugada">Paga</span>`
              : `<span class="badge-situacao badge-situacao--atrasada">Pendente</span>`;
            return `
              <li class="lista-relatorio-simples__item">
                <div>
                  <a class="tabela-relatorio__link" href="casa.html?id=${encodeURIComponent(c.casaId)}">${escaparHtml(c.casaId)}</a>
                  <span class="tabela-relatorio__sub">${escaparHtml(rotulo)} • Venc.: ${escaparHtml(formatarDataBr(c.vencimento))}</span>
                </div>
                <div class="lista-relatorio-simples__direita">
                  <strong>${escaparHtml(formatarMoeda(c.valor))}</strong>
                  ${badge}
                </div>
              </li>
            `;
          })
          .join("")}
      </ul>`
    : `<p class="vazio">Nenhuma conta de água ou luz lançada em ${escaparHtml(rel.rotuloMes)}.</p>`;

  const htmlListaIptu = iptu.casasPendentes.length
    ? `<ul class="lista-relatorio-simples">
        ${iptu.casasPendentes
          .map(
            (c) => `
            <li class="lista-relatorio-simples__item">
              <div>
                <a class="tabela-relatorio__link" href="casa.html?id=${encodeURIComponent(c.codigo)}">${escaparHtml(c.codigo)}</a>
                ${c.bairro ? `<span class="tabela-relatorio__sub">${escaparHtml(c.bairro)}</span>` : ""}
              </div>
              <span class="badge-situacao badge-situacao--atrasada">IPTU ${escaparHtml(c.iptuAno)} Pendente</span>
            </li>
          `
          )
          .join("")}
      </ul>`
    : `<p class="vazio">Todos os ${iptu.totalCasas} imóveis estão com o IPTU em dia!</p>`;

  elContasIptu.innerHTML = `
    <article class="painel-subrelatorio">
      <div class="painel-subrelatorio__topo">
        <h3 class="painel-subrelatorio__titulo">Água (Compesa) e Luz (Celpe)</h3>
        <span class="badge-situacao ${contas.qtdPendentes > 0 ? "badge-situacao--atrasada" : "badge-situacao--alugada"}">
          ${contas.qtdPendentes > 0 ? `${contas.qtdPendentes} pendente(s)` : "Em dia"}
        </span>
      </div>
      <div class="painel-subrelatorio__metricas">
        <div><span class="cartao-contrato__rotulo">Total Água</span><strong>${escaparHtml(formatarMoeda(contas.totalAgua))}</strong></div>
        <div><span class="cartao-contrato__rotulo">Total Luz</span><strong>${escaparHtml(formatarMoeda(contas.totalLuz))}</strong></div>
        <div><span class="cartao-contrato__rotulo">Pendente</span><strong>${escaparHtml(formatarMoeda(contas.pendentesValor))}</strong></div>
      </div>
      ${htmlListaContas}
    </article>

    <article class="painel-subrelatorio">
      <div class="painel-subrelatorio__topo">
        <h3 class="painel-subrelatorio__titulo">IPTU do Exercício (${escaparHtml(iptu.ano)})</h3>
        <span class="badge-situacao ${iptu.pendentes > 0 ? "badge-situacao--atrasada" : "badge-situacao--alugada"}">
          ${iptu.emDia} de ${iptu.totalCasas} em dia
        </span>
      </div>
      <div class="painel-subrelatorio__metricas">
        <div><span class="cartao-contrato__rotulo">Em dia</span><strong>${iptu.emDia}</strong></div>
        <div><span class="cartao-contrato__rotulo">Pendentes</span><strong>${iptu.pendentes}</strong></div>
        <div><span class="cartao-contrato__rotulo">Total de casas</span><strong>${iptu.totalCasas}</strong></div>
      </div>
      ${htmlListaIptu}
    </article>
  `;
}

function renderizarOperacional(rel) {
  if (!elOperacional) return;
  const { operacional } = rel;

  const htmlContratos =
    operacional.contratosIniciados.length || operacional.contratosEncerrados.length
      ? `<ul class="lista-relatorio-simples">
          ${operacional.contratosIniciados
            .map(
              (c) => `
              <li class="lista-relatorio-simples__item">
                <div>
                  <a class="tabela-relatorio__link" href="casa.html?id=${encodeURIComponent(c.casaId)}">${escaparHtml(c.casaId)}</a>
                  <span class="tabela-relatorio__sub">${escaparHtml(c.inquilinoNome || "Inquilino")} • Início ${escaparHtml(formatarDataBr(c.dataInicio))}</span>
                </div>
                <span class="badge-situacao badge-situacao--alugada">Novo</span>
              </li>
            `
            )
            .join("")}
          ${operacional.contratosEncerrados
            .map(
              (c) => `
              <li class="lista-relatorio-simples__item">
                <div>
                  <a class="tabela-relatorio__link" href="casa.html?id=${encodeURIComponent(c.casaId)}">${escaparHtml(c.casaId)}</a>
                  <span class="tabela-relatorio__sub">${escaparHtml(c.inquilinoNome || "Inquilino")} • Fim ${escaparHtml(formatarDataBr(c.dataFim))}</span>
                </div>
                <span class="badge-situacao ${c.alugariaNovamente === false ? "badge-situacao--atrasada" : "badge-situacao--vaga"}">
                  ${c.alugariaNovamente === false ? "Encerrado · Não alugaria" : "Encerrado"}
                </span>
              </li>
            `
            )
            .join("")}
        </ul>`
      : `<p class="vazio">Nenhum contrato iniciado ou encerrado em ${escaparHtml(rel.rotuloMes)}.</p>`;

  const htmlReclamacoes = operacional.reclamacoesAbertas.length
    ? `<ul class="lista-relatorio-simples">
        ${operacional.reclamacoesAbertas
          .slice(0, 6)
          .map(
            (r) => `
            <li class="lista-relatorio-simples__item">
              <div>
                <a class="tabela-relatorio__link" href="casa.html?id=${encodeURIComponent(r.casaId)}">${escaparHtml(r.casaId)}</a>
                <span class="tabela-relatorio__sub">${escaparHtml(r.descricao)}</span>
              </div>
              <span class="badge-situacao badge-situacao--atrasada">${escaparHtml(formatarDataBr(r.data))}</span>
            </li>
          `
          )
          .join("")}
      </ul>`
    : `<p class="vazio">Nenhuma reclamação aberta no momento.</p>`;

  const htmlEstoque = operacional.itensEmFalta.length
    ? `<ul class="lista-relatorio-simples">
        ${operacional.itensEmFalta
          .slice(0, 8)
          .map(
            (i) => `
            <li class="lista-relatorio-simples__item">
              <span><strong>${escaparHtml(i.nome)}</strong></span>
              <span class="badge-situacao badge-situacao--atrasada">0 ${escaparHtml(i.unidade || "un")}</span>
            </li>
          `
          )
          .join("")}
      </ul>`
    : `<p class="vazio">Nenhum material em falta no estoque (${operacional.totalItensEstoque} cadastrados).</p>`;

  elOperacional.innerHTML = `
    <article class="painel-subrelatorio">
      <div class="painel-subrelatorio__topo">
        <h3 class="painel-subrelatorio__titulo">Contratos no Mês</h3>
        <span class="badge-pagamento badge-pagamento--neutro">
          +${operacional.contratosIniciados.length} / -${operacional.contratosEncerrados.length}
        </span>
      </div>
      ${htmlContratos}
    </article>

    <article class="painel-subrelatorio">
      <div class="painel-subrelatorio__topo">
        <h3 class="painel-subrelatorio__titulo">Chamados e Reclamações</h3>
        <span class="badge-situacao ${operacional.reclamacoesAbertas.length > 0 ? "badge-situacao--atrasada" : "badge-situacao--alugada"}">
          ${operacional.reclamacoesAbertas.length} aberta(s)
        </span>
      </div>
      <p class="cartao-fiador__meta">${operacional.reclamacoesNoMes} registrada(s) no mês • ${operacional.reclamacoesResolvidasMes} resolvida(s)</p>
      ${htmlReclamacoes}
    </article>

    <article class="painel-subrelatorio">
      <div class="painel-subrelatorio__topo">
        <h3 class="painel-subrelatorio__titulo">Estoque em Falta</h3>
        <span class="badge-situacao ${operacional.itensEmFalta.length > 0 ? "badge-situacao--atrasada" : "badge-situacao--alugada"}">
          ${operacional.itensEmFalta.length} em falta
        </span>
      </div>
      ${htmlEstoque}
    </article>
  `;
}

function renderizarRelatorio() {
  const ref = referenciaAtual();
  const tituloMes = formatarMesAno(anoExibido, mesExibido);

  if (elMesAno) elMesAno.textContent = tituloMes;
  if (elSubtitulo) elSubtitulo.textContent = `Resumo financeiro, contas e operação • ${tituloMes}`;

  const dadosComHoje = { ...baseDados, hoje };
  relatorioAtual = gerarRelatorioMensal(ref, dadosComHoje);
  const evolucao = gerarEvolucaoUltimosMeses(ref, 6, dadosComHoje);

  renderizarKpis(relatorioAtual);
  renderizarGraficoEvolucao(evolucao, ref);
  renderizarExtrato(relatorioAtual);
  renderizarContasEIptu(relatorioAtual);
  renderizarOperacional(relatorioAtual);
}

function mudarMes(delta) {
  const proximo = navegarMes(anoExibido, mesExibido, delta);
  anoExibido = proximo.ano;
  mesExibido = proximo.mes;
  renderizarRelatorio();
}

function ocultarAvisoPlanilha() {
  if (!elAvisoPlanilha) return;
  elAvisoPlanilha.innerHTML = "";
  elAvisoPlanilha.className = "aviso-planilha";
  elAvisoPlanilha.hidden = true;
}

function mostrarAvisoPlanilha(tipo, mensagem, { urlPlanilha = "", oferecerCsv = false } = {}) {
  if (!elAvisoPlanilha) return;
  elAvisoPlanilha.className = `aviso-planilha aviso-planilha--${tipo}`;

  const acoes = [];
  if (urlPlanilha) {
    acoes.push(
      `<a class="botao botao--primario botao--compacto" href="${escaparHtml(urlPlanilha)}" target="_blank" rel="noopener noreferrer">Abrir planilha no Google</a>`
    );
  }
  if (oferecerCsv) {
    acoes.push(
      `<button class="botao botao--secundario botao--compacto" type="button" data-baixar-csv-fallback>Baixar CSV</button>`
    );
  }
  acoes.push(
    `<button class="botao botao--secundario botao--compacto" type="button" data-fechar-aviso-planilha>Fechar</button>`
  );

  elAvisoPlanilha.innerHTML = `
    <p class="aviso-planilha__texto">${escaparHtml(mensagem)}</p>
    <div class="aviso-planilha__acoes">${acoes.join("")}</div>
  `;
  elAvisoPlanilha.hidden = false;
}

function exportarCsv() {
  if (!relatorioAtual) return;
  const conteudo = gerarCsvRelatorioMensal(relatorioAtual);
  const blob = new Blob([conteudo], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `relatorio-loanhouse-${relatorioAtual.referencia}.csv`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

async function abrirNoGooglePlanilhas() {
  if (!relatorioAtual || !btnGoogleSheets) return;
  ocultarAvisoPlanilha();

  if (!integracaoGoogleSheetsConfigurada()) {
    mostrarAvisoPlanilha(
      "alerta",
      "A integração direta com o Google Planilhas ainda aguarda o Client ID OAuth 2.0 em google-sheets-config.js. Enquanto isso, você pode baixar o arquivo CSV.",
      { oferecerCsv: true }
    );
    return;
  }

  const emailConta = usuarioAtual?.email || "";
  const abaPreAberta = temTokenGoogleSheetsAtivo(emailConta)
    ? window.open("", "_blank")
    : null;

  if (abaPreAberta) {
    try {
      abaPreAberta.document.title = "Gerando planilha · LoanHouse";
      abaPreAberta.document.body.innerHTML =
        "<p style='font-family:sans-serif;padding:32px;color:#1e293b;'>Gerando sua planilha no Google Planilhas, aguarde...</p>";
    } catch {
      // Ignora restrições de documento na aba recém-aberta.
    }
  }

  btnGoogleSheets.disabled = true;
  if (elTextoPlanilha) elTextoPlanilha.textContent = "Gerando planilha...";

  try {
    const resultado = await exportarRelatorioGoogleSheets(relatorioAtual, { emailConta });
    let abriuAutomatico = false;

    if (abaPreAberta && !abaPreAberta.closed) {
      abaPreAberta.location.href = resultado.spreadsheetUrl;
      abriuAutomatico = true;
    } else {
      const novaAba = window.open(resultado.spreadsheetUrl, "_blank", "noopener,noreferrer");
      abriuAutomatico = Boolean(novaAba);
    }

    const msg = abriuAutomatico
      ? `Planilha "${resultado.titulo}" criada e aberta no Google Planilhas.`
      : `Planilha "${resultado.titulo}" criada no Google Drive! Clique no botão ao lado para abrir.`;

    mostrarAvisoPlanilha("sucesso", msg, { urlPlanilha: resultado.spreadsheetUrl });
  } catch (erro) {
    if (abaPreAberta && !abaPreAberta.closed) {
      abaPreAberta.close();
    }
    mostrarAvisoPlanilha(
      "erro",
      erro?.message || "Não foi possível abrir o relatório no Google Planilhas.",
      { oferecerCsv: true }
    );
  } finally {
    btnGoogleSheets.disabled = false;
    if (elTextoPlanilha) elTextoPlanilha.textContent = "Abrir no Google Planilhas";
  }
}

btnMesAnterior?.addEventListener("click", () => mudarMes(-1));
btnProximoMes?.addEventListener("click", () => mudarMes(1));
btnMesAtual?.addEventListener("click", () => {
  anoExibido = Number(hoje.slice(0, 4));
  mesExibido = Number(hoje.slice(5, 7));
  renderizarRelatorio();
});
btnGoogleSheets?.addEventListener("click", abrirNoGooglePlanilhas);
btnImprimir?.addEventListener("click", () => window.print());

elAvisoPlanilha?.addEventListener("click", (e) => {
  if (e.target.closest("[data-fechar-aviso-planilha]")) {
    ocultarAvisoPlanilha();
  } else if (e.target.closest("[data-baixar-csv-fallback]")) {
    exportarCsv();
  }
});

elFiltrosExtrato?.addEventListener("click", (e) => {
  const btn = e.target.closest("[data-filtro]");
  if (!btn || !relatorioAtual) return;
  filtroAtual = btn.dataset.filtro || FILTROS_EXTRATO.TODOS;
  renderizarExtrato(relatorioAtual);
});

montarMenu("relatorios");
preencherCabecalhoUsuario();

exigirLogin(async (usuario) => {
  usuarioAtual = usuario;
  preencherCabecalhoUsuario(usuario);
  try {
    if (elErro) elErro.hidden = true;
    baseDados = await carregarBaseRelatorios();
    renderizarRelatorio();
  } catch (err) {
    if (elErro) {
      elErro.textContent = err?.message || "Não foi possível carregar os dados dos relatórios.";
      elErro.hidden = false;
    }
  }
});
