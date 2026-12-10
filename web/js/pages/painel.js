import { exigirLogin } from "../services/auth.js";
import { montarMenu } from "../components/menu.js";
import { listarCasas } from "../services/casas.js";
import { sincronizarSituacaoCasas } from "../services/pagamentos.js";
import { linkWhatsApp, mensagemCobranca } from "../services/whatsapp.js";
import {
  formatarDiaMes,
  ordenarCasasPorPrioridade,
  resumirPendenciasPainel,
  temPendencia,
} from "../utils/situacao.js";
import { formatarMoeda, preencherCabecalhoUsuario, renderizarCardCasa } from "../components/cartao-casa.js";

function _escaparHtml(texto) {
  return String(texto ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function _plural(qtd, singular, plural) {
  return `${qtd} ${qtd === 1 ? singular : plural}`;
}

function _htmlIconeResumo() {
  return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2"/>
            <rect x="9" y="3" width="6" height="4" rx="1"/>
            <line x1="9" y1="12" x2="15" y2="12"/>
            <line x1="9" y1="16" x2="13" y2="16"/>
          </svg>`;
}

function _htmlIconeAlerta() {
  return `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="9"/>
            <line x1="12" y1="8" x2="12" y2="12.5"/>
            <line x1="12" y1="16" x2="12.01" y2="16"/>
          </svg>`;
}

function _htmlIconeWhats() {
  return `<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z"/>
        </svg>`;
}

function _detalheTotalImoveis(resumo) {
  const qtdAluguel = resumo.atrasadasAluguel.length;
  const qtdOutras = resumo.comOutrasPendencias.length;
  if (qtdAluguel > 0 && qtdOutras > 0) {
    return `${qtdAluguel} com aluguel • ${qtdOutras} com contas/IPTU`;
  }
  if (qtdAluguel > 0) return "Somente aluguel em atraso";
  return "Somente água, luz ou IPTU";
}

function _detalheContasIptu(contagemTipos) {
  const partes = [];
  if (contagemTipos.iptu > 0) partes.push(`${contagemTipos.iptu} IPTU`);
  if (contagemTipos.luz > 0) partes.push(`${contagemTipos.luz} luz`);
  if (contagemTipos.agua > 0) partes.push(`${contagemTipos.agua} água`);
  return partes.length ? partes.join(" • ") : "Contas e IPTU em dia";
}

function _htmlResumoGeralPendencias(resumo) {
  const qtdAluguel = resumo.atrasadasAluguel.length;
  const qtdOutras = resumo.comOutrasPendencias.length;

  const detalheAluguel = qtdAluguel > 0
    ? `${_plural(resumo.totalAlugueisAtrasados, "aluguel", "aluguéis")} em ${_plural(qtdAluguel, "imóvel", "imóveis")}`
    : "Nenhum aluguel em atraso";

  const htmlChipsOutras = qtdOutras > 0
    ? `
      <div class="resumo-pendencias__contas">
        <p class="resumo-pendencias__contas-rotulo">Imóveis com água, luz ou IPTU pendentes:</p>
        <div class="resumo-pendencias__chips">
          ${resumo.comOutrasPendencias.map(({ casa, pendencias }) => {
            const rotulos = pendencias.map((p) => p.rotulo).join(", ");
            const codigo = _escaparHtml(casa.codigo);
            return `
              <a class="pendencia-chip" href="casa.html?id=${encodeURIComponent(casa.codigo)}">
                <span class="pendencia-chip__codigo">${codigo}</span>
                <span class="pendencia-chip__tipo">${_escaparHtml(rotulos)}</span>
              </a>`;
          }).join("")}
        </div>
      </div>`
    : "";

  return `
    <article class="resumo-pendencias" aria-label="Resumo geral de pendências">
      <div class="resumo-pendencias__topo">
        <div class="resumo-pendencias__titulo-grupo">
          <span class="resumo-pendencias__icone">${_htmlIconeResumo()}</span>
          <div>
            <h2 class="resumo-pendencias__titulo">Resumo geral de pendências</h2>
            <p class="resumo-pendencias__subtitulo">Total consolidado de imóveis que precisam de atenção</p>
          </div>
        </div>
        <span class="resumo-pendencias__total-badge">${_plural(resumo.totalImoveis, "imóvel no total", "imóveis no total")}</span>
      </div>

      <div class="resumo-pendencias__metricas">
        <div class="resumo-pendencias__item resumo-pendencias__item--total">
          <span class="resumo-pendencias__rotulo">Total de pendências</span>
          <strong class="resumo-pendencias__valor">${_plural(resumo.totalImoveis, "imóvel", "imóveis")}</strong>
          <span class="resumo-pendencias__detalhe">${_detalheTotalImoveis(resumo)}</span>
        </div>

        <div class="resumo-pendencias__item ${qtdAluguel > 0 ? "resumo-pendencias__item--aluguel" : ""}">
          <span class="resumo-pendencias__rotulo">Aluguéis em atraso</span>
          <strong class="resumo-pendencias__valor">${formatarMoeda(resumo.valorTotalAtrasado)}</strong>
          <span class="resumo-pendencias__detalhe">${detalheAluguel}</span>
        </div>

        <div class="resumo-pendencias__item ${qtdOutras > 0 ? "resumo-pendencias__item--contas" : ""}">
          <span class="resumo-pendencias__rotulo">Água, luz e IPTU</span>
          <strong class="resumo-pendencias__valor">${qtdOutras > 0 ? _plural(qtdOutras, "imóvel", "imóveis") : "Nenhum"}</strong>
          <span class="resumo-pendencias__detalhe">${_detalheContasIptu(resumo.contagemTipos)}</span>
        </div>
      </div>
      ${htmlChipsOutras}
    </article>`;
}

function _htmlAlertaCasa(c) {
  const dias = Number(c.diasAtraso || 0);
  const diaMes = formatarDiaMes(c.vencimentoAtrasado);
  const qtd = Number(c.quantidadeAtrasos || 1);
  const titulo = `${qtd} ${qtd === 1 ? "aluguel em atraso" : "aluguéis em atraso"} • ${formatarMoeda(Number(c.valorAtrasado || 0))}`;
  const subtitulo = `${_escaparHtml(c.codigo)} • venceu em ${_escaparHtml(diaMes)} • ${dias} ${dias === 1 ? "dia em atraso" : "dias em atraso"}`;
  const localCasa = c.bairro || c.codigo;
  const msg = mensagemCobranca(c.inquilinoNome || "Inquilino", localCasa, diaMes);
  const href = linkWhatsApp(c.inquilinoTelefone || "", msg);

  return `
    <div class="alerta-atraso">
      <div class="alerta-atraso__info">
        <span class="alerta-atraso__icone" aria-hidden="true">${_htmlIconeAlerta()}</span>
        <div>
          <p class="alerta-atraso__titulo">${titulo}</p>
          <p class="alerta-atraso__subtitulo">${subtitulo}</p>
        </div>
      </div>
      <a class="alerta-atraso__botao" href="${href}" target="_blank" rel="noopener noreferrer">
        ${_htmlIconeWhats()}
        <span>Cobrar via WhatsApp</span>
      </a>
    </div>`;
}

function renderizarAlertaPendencias(comPendencia) {
  const secaoAlertas = document.querySelector("[data-alertas]");
  if (!secaoAlertas) return;

  const resumo = resumirPendenciasPainel(comPendencia);
  if (!resumo.totalImoveis) {
    secaoAlertas.innerHTML = "";
    secaoAlertas.hidden = true;
    return;
  }

  secaoAlertas.hidden = false;

  const htmlResumo = _htmlResumoGeralPendencias(resumo);
  const htmlAlertasCasas = resumo.atrasadasAluguel.length
    ? `
      <div class="alertas-individuais">
        <div class="alertas-individuais__cabecalho">
          <h3 class="alertas-individuais__titulo">Aluguéis em atraso por imóvel</h3>
          <span class="alertas-individuais__contador">${_plural(resumo.atrasadasAluguel.length, "imóvel", "imóveis")}</span>
        </div>
        <div class="alertas-individuais__lista">
          ${resumo.atrasadasAluguel.map(_htmlAlertaCasa).join("")}
        </div>
      </div>`
    : "";

  secaoAlertas.innerHTML = htmlResumo + htmlAlertasCasas;
}

montarMenu("painel");
preencherCabecalhoUsuario();

exigirLogin(async (usuario) => {
  preencherCabecalhoUsuario(usuario);

  const casasSincronizadas = await sincronizarSituacaoCasas(await listarCasas());
  const casas = ordenarCasasPorPrioridade(casasSincronizadas);
  const comPendencia = casas.filter((c) => temPendencia(c));
  const emDia = casas.filter((c) => !temPendencia(c) && c.situacao === "alugada");
  const vagas = casas.filter((c) => !temPendencia(c) && c.situacao !== "alugada");

  const elResumo = document.querySelector("[data-resumo-casas]");
  if (elResumo) {
    elResumo.textContent = `${comPendencia.length} ${comPendencia.length === 1 ? "imóvel exige" : "imóveis exigem"} atenção • (${emDia.length} alugadas em dia e ${vagas.length} vagas em Casas)`;
  }

  renderizarAlertaPendencias(comPendencia);

  const contador = document.querySelector("[data-contador-pendencias]");
  const lista = document.querySelector("[data-lista-pendencias]");
  if (contador) contador.textContent = String(comPendencia.length);
  if (lista) {
    lista.innerHTML = comPendencia.length
      ? comPendencia.map(renderizarCardCasa).join("")
      : `<p class="vazio">Tudo em dia! Nenhum imóvel possui pendências de aluguel, água, luz ou IPTU no momento.</p>`;
  }
});
