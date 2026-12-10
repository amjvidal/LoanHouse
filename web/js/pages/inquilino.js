// Página: ficha de detalhe e formulário de inquilino (#51, #53)
import { exigirLogin } from "../services/auth.js";
import { montarMenu } from "../components/menu.js";
import {
  atualizarInquilino,
  buscarInquilino,
  criarInquilino,
  ESTADO_CIVIL,
  RG_MAX_DIGITOS,
  RG_MIN_DIGITOS,
  ROTULO_STATUS_SERASA,
  STATUS_SERASA,
  URL_SERASA_VOCE_CONSULTA,
  apenasDigitos,
  cpfValido,
  excluirInquilino,
  formatarCpf,
  formatarRg,
  formatarTelefone,
  mascararCpf,
  mascararRg,
  normalizarRegistroSerasa,
  registrarConsultaSerasa,
  rgTemFormatoValido,
  validarInquilino,
} from "../services/inquilinos.js";
import { listarCasas } from "../services/casas.js";
import { listarContratosPorInquilino, formatarDataBr } from "../services/contratos.js";
import { temPendencia } from "../utils/situacao.js";
import {
  formatarMoeda,
  iniciaisDe,
  preencherCabecalhoUsuario,
} from "../components/cartao-casa.js";
import { abrirModalConfirmacao } from "../components/modal-confirmacao.js";
import { montarSecaoFiadores } from "../components/secao-fiadores.js";
import { montarSecaoArquivos } from "../components/secao-arquivos.js";
import { linkWhatsApp, mensagemCobranca } from "../services/whatsapp.js";
import { formatarDiaMes } from "../utils/situacao.js";

const params = new URLSearchParams(location.search);
const inquilinoId = params.get("id");
const modoExistente = Boolean(inquilinoId);

const form = document.querySelector("#form-inquilino");
const feedback = document.querySelector("#feedback-inquilino");
const btnEditarCadastro = document.querySelector("#botao-editar-cadastro");
const btnSalvar = document.querySelector("#botao-salvar");
const btnCancelar = document.querySelector("#botao-cancelar");
const btnExcluir = document.querySelector("#botao-excluir");
const elRotuloSalvar = document.querySelector("[data-rotulo-salvar]");
const elTituloPagina = document.querySelector("[data-titulo-pagina]");
const elSubtituloPagina = document.querySelector("[data-subtitulo-pagina]");
const elAvatar = document.querySelector("[data-avatar-inquilino]");
const elNomeTopo = document.querySelector("[data-nome-topo]");
const elVinculoTopo = document.querySelector("[data-vinculo-topo]");
const elBadgeTopo = document.querySelector("[data-badge-topo]");
const elAtalhosFicha = document.querySelector("[data-atalhos-ficha]");
const btnWhatsapp = document.querySelector("#botao-whatsapp");
const btnSerasa = document.querySelector("#botao-serasa");
const btnRegistrarSerasa = document.querySelector("#botao-registrar-serasa");
const formSerasa = document.querySelector("#form-serasa");
const btnCancelarSerasa = document.querySelector("#botao-cancelar-serasa");
const btnSalvarSerasa = document.querySelector("#botao-salvar-serasa");
const inputSerasaObs = document.querySelector("#serasaObservacao");
const elSerasaAviso = document.querySelector("[data-serasa-aviso]");
const elSerasaBadge = document.querySelector("[data-serasa-badge]");
const elSerasaData = document.querySelector("[data-serasa-data]");
const elSerasaObs = document.querySelector("[data-serasa-obs]");
const elErroSerasa = document.querySelector("[data-erro-serasa]");
const elSecaoConjuge = document.querySelector("[data-secao-conjuge]");

const MAPA_CAMPO_FORM = {
  nomeCompleto: "nomeCompleto",
  cpf: "cpf",
  rg: "rg",
  telefone: "telefone",
  estadoCivil: "estadoCivil",
  "conjuge.nomeCompleto": "conjugeNome",
  "conjuge.cpf": "conjugeCpf",
  "conjuge.rg": "conjugeRg",
  "conjuge.telefone": "conjugeTelefone",
};

const estadoMascara = {
  rgOculto: modoExistente,
  cpfOculto: modoExistente,
  rgReal: "",
  cpfReal: "",
};

let dadosInquilinoAtual = null;
let casaVinculada = null;
let contratoAtivo = null;
let situacaoSerasaSelecionada = STATUS_SERASA.NAO_CONSULTADO;

function badgeSituacaoHTML(grupo) {
  if (grupo === "pendencia") {
    return `<span class="badge-situacao badge-situacao--atrasada">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="12.5"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
      <span>Com Pendência</span>
    </span>`;
  }
  if (grupo === "em_dia") {
    return `<span class="badge-situacao badge-situacao--alugada">
      <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><polyline points="8.5 12.5 11 15 15.5 9.5"/></svg>
      <span>Em dia</span>
    </span>`;
  }
  return `<span class="badge-situacao badge-situacao--vaga">
    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="8" r="4"/><path d="M5 20c0-3.5 3.1-6 7-6s7 2.5 7 6"/></svg>
    <span>${modoExistente ? "Sem imóvel" : "Novo cadastro"}</span>
  </span>`;
}

function sincronizarIconeMascara(tipo, oculto) {
  const botao = document.querySelector(`[data-toggle-mascara="${tipo}"]`);
  if (!botao) return;
  const iconeOculto = botao.querySelector("[data-icone-oculto]");
  const iconeVisivel = botao.querySelector("[data-icone-visivel]");
  if (iconeOculto) iconeOculto.hidden = !oculto;
  if (iconeVisivel) iconeVisivel.hidden = oculto;
}

function aplicarMascaraCampo(tipo) {
  if (tipo === "rg") {
    form.rg.value = estadoMascara.rgOculto && estadoMascara.rgReal
      ? mascararRg(estadoMascara.rgReal)
      : estadoMascara.rgReal;
    sincronizarIconeMascara("rg", estadoMascara.rgOculto);
  }
  if (tipo === "cpf") {
    form.cpf.value = estadoMascara.cpfOculto && estadoMascara.cpfReal
      ? mascararCpf(estadoMascara.cpfReal)
      : estadoMascara.cpfReal;
    sincronizarIconeMascara("cpf", estadoMascara.cpfOculto);
  }
}

function alternarModoBotoesTopo(editando) {
  if (!modoExistente) {
    if (btnEditarCadastro) btnEditarCadastro.hidden = true;
    if (btnSalvar) btnSalvar.hidden = false;
    if (btnCancelar) btnCancelar.hidden = false;
    if (btnExcluir) btnExcluir.hidden = true;
    if (elRotuloSalvar) elRotuloSalvar.textContent = "Salvar";
    return;
  }

  if (btnEditarCadastro) btnEditarCadastro.hidden = editando;
  if (btnSalvar) btnSalvar.hidden = !editando;
  if (btnCancelar) btnCancelar.hidden = !editando;
  if (btnExcluir) btnExcluir.hidden = !editando;
  if (elRotuloSalvar) elRotuloSalvar.textContent = "Salvar Edição";
}

function sincronizarSecaoConjuge() {
  const casado = form.estadoCivil.value === ESTADO_CIVIL.CASADO;
  if (elSecaoConjuge) {
    elSecaoConjuge.hidden = !casado;
  }
  if (form.conjugeNome) {
    form.conjugeNome.required = casado;
  }
}

function montarLinkWhatsapp() {
  if (!btnWhatsapp) return;
  const nome = form.nomeCompleto.value.trim() || dadosInquilinoAtual?.nomeCompleto || "inquilino";
  const primeiroNome = nome.split(/\s+/)[0];
  const telefone = form.telefone.value || dadosInquilinoAtual?.telefone || "";
  const codigo = casaVinculada?.codigo || contratoAtivo?.casaId || "";
  const local = casaVinculada?.bairro || codigo;
  const valor = contratoAtivo?.valorAluguel ?? casaVinculada?.valorAluguel ?? 0;
  const diaVenc = contratoAtivo?.diaVencimento || 10;

  let mensagem = `Olá, ${primeiroNome}, tudo bem? Aqui é da LoanHouse.`;
  if (casaVinculada?.aluguelAtrasado && casaVinculada?.vencimentoAtrasado) {
    mensagem = mensagemCobranca(primeiroNome, local, formatarDiaMes(casaVinculada.vencimentoAtrasado));
  } else if (local) {
    mensagem = `Olá, ${primeiroNome}, tudo bem? Passando para falar sobre a locação da casa em ${local}${valor > 0 ? ` (aluguel de ${formatarMoeda(valor)}, vencimento dia ${String(diaVenc).padStart(2, "0")})` : ""}.`;
  }

  const telDigitos = String(telefone).replace(/\D/g, "");
  btnWhatsapp.href = telDigitos ? linkWhatsApp(telefone, mensagem) : "#";
}

function atualizarCabecalhoInquilino() {
  const nome = form.nomeCompleto.value.trim() || dadosInquilinoAtual?.nomeCompleto || "Novo inquilino";
  const iniciais = iniciaisDe(nome) || "IN";
  const codigoCasa = casaVinculada?.codigo || contratoAtivo?.casaId || "";

  if (elAvatar) elAvatar.textContent = iniciais;
  if (elNomeTopo) elNomeTopo.textContent = nome;

  if (elSubtituloPagina) {
    if (!modoExistente && !form.nomeCompleto.value.trim()) {
      elSubtituloPagina.textContent = "Inquilinos / Novo cadastro";
    } else if (codigoCasa) {
      elSubtituloPagina.textContent = `Inquilinos / ${nome} • Casa ${codigoCasa}`;
    } else {
      elSubtituloPagina.textContent = `Inquilinos / ${nome}`;
    }
  }

  if (elVinculoTopo) {
    if (codigoCasa && contratoAtivo?.dataInicio) {
      const inicio = formatarDataBr(contratoAtivo.dataInicio);
      const fim = contratoAtivo.dataFim ? formatarDataBr(contratoAtivo.dataFim) : "indeterminado";
      elVinculoTopo.textContent = `${codigoCasa} • contrato de ${inicio} a ${fim}`;
    } else if (codigoCasa) {
      elVinculoTopo.textContent = `Casa ${codigoCasa}`;
    } else if (modoExistente) {
      elVinculoTopo.textContent = "Sem contrato ativo vinculado no momento";
    } else {
      elVinculoTopo.textContent = "Preencha os dados pessoais abaixo";
    }
  }

  let grupo = "sem_imovel";
  if (casaVinculada || contratoAtivo?.status === "ativo") {
    grupo = (casaVinculada && (temPendencia(casaVinculada) || casaVinculada.situacao === "atrasada"))
      ? "pendencia"
      : "em_dia";
  }
  if (elBadgeTopo) elBadgeTopo.innerHTML = badgeSituacaoHTML(grupo);
  montarLinkWhatsapp();
}

function definirAlertaCampo(nomeInput, mensagem = "") {
  const el = form[nomeInput];
  const elAlerta = form.querySelector(`[data-alerta-campo="${nomeInput}"]`);
  if (mensagem) {
    el?.classList.add("input--obrigatorio");
    el?.setAttribute("aria-invalid", "true");
    if (elAlerta) {
      elAlerta.textContent = mensagem;
      elAlerta.hidden = false;
    }
  } else {
    el?.classList.remove("input--obrigatorio");
    el?.removeAttribute("aria-invalid");
    if (elAlerta) {
      elAlerta.textContent = "";
      elAlerta.hidden = true;
    }
  }
}

function validarCpfAoVivo(nomeInput, obrigatorio = false, aoSair = false) {
  const valor = form[nomeInput]?.value || "";
  if (valor.includes("•")) return;
  const digitos = apenasDigitos(valor);
  if (!digitos) {
    definirAlertaCampo(nomeInput, "");
    return;
  }
  if (digitos.length === 11 && !cpfValido(digitos)) {
    definirAlertaCampo(nomeInput, "CPF inválido. Verifique os números digitados.");
    return;
  }
  if (aoSair && (digitos.length < 11 || !cpfValido(digitos))) {
    definirAlertaCampo(
      nomeInput,
      obrigatorio ? "Informe um CPF válido com 11 números." : "CPF inválido. Verifique os números digitados."
    );
    return;
  }
  definirAlertaCampo(nomeInput, "");
}

function validarRgAoVivo(nomeInput, aoSair = false) {
  const valor = form[nomeInput]?.value || "";
  if (valor.includes("•")) return;
  const digitos = apenasDigitos(valor);
  if (!digitos) {
    definirAlertaCampo(nomeInput, "");
    return;
  }
  if (aoSair && !rgTemFormatoValido(digitos)) {
    definirAlertaCampo(
      nomeInput,
      `Informe um RG válido (entre ${RG_MIN_DIGITOS} e ${RG_MAX_DIGITOS} números).`
    );
    return;
  }
  if (rgTemFormatoValido(digitos)) {
    definirAlertaCampo(nomeInput, "");
  }
}

function limparTodosErrosVisuais() {
  Object.values(MAPA_CAMPO_FORM).forEach((nomeInput) => {
    definirAlertaCampo(nomeInput, "");
  });
  feedback.hidden = true;
}

function destacarCampoComErro(chaveCampo, mensagem = "") {
  const nomeInput = MAPA_CAMPO_FORM[chaveCampo] || chaveCampo;
  const el = nomeInput ? form[nomeInput] : null;
  if (!el) return;
  if (chaveCampo?.startsWith("conjuge.")) {
    form.estadoCivil.value = ESTADO_CIVIL.CASADO;
    sincronizarSecaoConjuge();
  }
  if (nomeInput === "cpf" && estadoMascara.cpfOculto) {
    estadoMascara.cpfOculto = false;
    aplicarMascaraCampo("cpf");
  }
  if (nomeInput === "rg" && estadoMascara.rgOculto) {
    estadoMascara.rgOculto = false;
    aplicarMascaraCampo("rg");
  }
  definirAlertaCampo(nomeInput, mensagem);
  el.classList.add("input--obrigatorio");
  el.setAttribute("aria-invalid", "true");
  el.focus();
}

document.querySelectorAll("[data-toggle-mascara]").forEach((botao) => {
  botao.addEventListener("click", () => {
    const tipo = botao.dataset.toggleMascara;
    if (tipo === "rg") {
      estadoMascara.rgOculto = !estadoMascara.rgOculto;
      aplicarMascaraCampo("rg");
    }
    if (tipo === "cpf") {
      estadoMascara.cpfOculto = !estadoMascara.cpfOculto;
      aplicarMascaraCampo("cpf");
    }
  });
});

form.rg.addEventListener("focus", () => {
  if (estadoMascara.rgOculto) {
    estadoMascara.rgOculto = false;
    aplicarMascaraCampo("rg");
  }
});

form.rg.addEventListener("input", () => {
  form.rg.value = formatarRg(form.rg.value);
  estadoMascara.rgReal = form.rg.value;
  alternarModoBotoesTopo(true);
  validarRgAoVivo("rg", false);
});

form.rg.addEventListener("blur", () => {
  validarRgAoVivo("rg", true);
});

form.cpf.addEventListener("focus", () => {
  if (estadoMascara.cpfOculto) {
    estadoMascara.cpfOculto = false;
    aplicarMascaraCampo("cpf");
  }
});

form.cpf.addEventListener("input", () => {
  form.cpf.value = formatarCpf(form.cpf.value);
  estadoMascara.cpfReal = form.cpf.value;
  alternarModoBotoesTopo(true);
  validarCpfAoVivo("cpf", true, false);
});

form.cpf.addEventListener("blur", () => {
  validarCpfAoVivo("cpf", true, true);
});

form.telefone.addEventListener("input", () => {
  form.telefone.value = formatarTelefone(form.telefone.value);
  alternarModoBotoesTopo(true);
  montarLinkWhatsapp();
});

form.conjugeNome.addEventListener("input", () => {
  alternarModoBotoesTopo(true);
});

form.conjugeCpf.addEventListener("input", () => {
  form.conjugeCpf.value = formatarCpf(form.conjugeCpf.value);
  alternarModoBotoesTopo(true);
  validarCpfAoVivo("conjugeCpf", false, false);
});

form.conjugeCpf.addEventListener("blur", () => {
  validarCpfAoVivo("conjugeCpf", false, true);
});

form.conjugeRg.addEventListener("input", () => {
  form.conjugeRg.value = formatarRg(form.conjugeRg.value);
  alternarModoBotoesTopo(true);
  validarRgAoVivo("conjugeRg", false);
});

form.conjugeRg.addEventListener("blur", () => {
  validarRgAoVivo("conjugeRg", true);
});

form.conjugeTelefone.addEventListener("input", () => {
  form.conjugeTelefone.value = formatarTelefone(form.conjugeTelefone.value);
  alternarModoBotoesTopo(true);
});

form.nomeCompleto.addEventListener("input", () => {
  alternarModoBotoesTopo(true);
  atualizarCabecalhoInquilino();
});

form.estadoCivil.addEventListener("change", () => {
  alternarModoBotoesTopo(true);
  sincronizarSecaoConjuge();
});

Object.values(MAPA_CAMPO_FORM).forEach((nomeInput) => {
  form[nomeInput]?.addEventListener("input", () => {
    if (nomeInput !== "cpf" && nomeInput !== "conjugeCpf" && nomeInput !== "rg" && nomeInput !== "conjugeRg") {
      definirAlertaCampo(nomeInput, "");
    }
    feedback.hidden = true;
  });
});

btnEditarCadastro?.addEventListener("click", () => {
  alternarModoBotoesTopo(true);
  estadoMascara.rgOculto = false;
  estadoMascara.cpfOculto = false;
  aplicarMascaraCampo("rg");
  aplicarMascaraCampo("cpf");
  form.nomeCompleto.focus();
});

btnCancelar?.addEventListener("click", (evento) => {
  if (modoExistente && dadosInquilinoAtual) {
    evento.preventDefault();
    preencherFormularioComInquilino(dadosInquilinoAtual);
    estadoMascara.rgOculto = true;
    estadoMascara.cpfOculto = true;
    aplicarMascaraCampo("rg");
    aplicarMascaraCampo("cpf");
    limparTodosErrosVisuais();
    alternarModoBotoesTopo(false);
  }
});

function renderizarStatusSerasa(inq) {
  const reg = normalizarRegistroSerasa(inq || {});
  const situacao = reg.serasaSituacao;

  if (elSerasaBadge) {
    if (situacao === STATUS_SERASA.SEM_RESTRICOES) {
      elSerasaBadge.className = "badge-situacao badge-situacao--alugada";
      elSerasaBadge.innerHTML = `
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9"/>
          <polyline points="8.5 12.5 11 15 15.5 9.5"/>
        </svg>
        <span data-serasa-status>${ROTULO_STATUS_SERASA[situacao]}</span>`;
    } else if (situacao === STATUS_SERASA.COM_RESTRICOES) {
      elSerasaBadge.className = "badge-situacao badge-situacao--atrasada";
      elSerasaBadge.innerHTML = `
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9"/>
          <line x1="12" y1="8" x2="12" y2="12.5"/>
          <line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
        <span data-serasa-status>${ROTULO_STATUS_SERASA[situacao]}</span>`;
    } else {
      elSerasaBadge.className = "badge-pagamento badge-pagamento--neutro";
      elSerasaBadge.innerHTML = `
        <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="12" cy="12" r="9"/>
          <line x1="12" y1="8" x2="12" y2="12"/>
          <line x1="12" y1="16" x2="12.01" y2="16"/>
        </svg>
        <span data-serasa-status>${ROTULO_STATUS_SERASA[STATUS_SERASA.NAO_CONSULTADO]}</span>`;
    }
  }

  if (elSerasaData) {
    elSerasaData.textContent = reg.serasaData ? `Consultado em ${reg.serasaData}` : "";
  }

  if (elSerasaObs) {
    elSerasaObs.textContent = reg.serasaObservacao || "";
    elSerasaObs.hidden = !reg.serasaObservacao;
  }

  if (btnRegistrarSerasa) {
    btnRegistrarSerasa.textContent = situacao === STATUS_SERASA.NAO_CONSULTADO
      ? "Registrar resultado"
      : "Atualizar";
  }
}

function selecionarOpcaoSerasa(valor) {
  situacaoSerasaSelecionada = valor;
  formSerasa?.querySelectorAll("[data-opcao-serasa]").forEach((btn) => {
    const ativo = btn.dataset.opcaoSerasa === valor;
    btn.classList.toggle("opcao-status--ativa", ativo);
    btn.setAttribute("aria-pressed", String(ativo));
  });
}

function abrirPainelSerasa(situacaoPreferida = null) {
  if (!formSerasa) return;
  const reg = normalizarRegistroSerasa(dadosInquilinoAtual || {});
  const inicial = situacaoPreferida || (
    reg.serasaSituacao === STATUS_SERASA.NAO_CONSULTADO
      ? STATUS_SERASA.SEM_RESTRICOES
      : reg.serasaSituacao
  );
  selecionarOpcaoSerasa(inicial);
  if (inputSerasaObs) inputSerasaObs.value = reg.serasaObservacao || "";
  if (elErroSerasa) elErroSerasa.hidden = true;
  formSerasa.hidden = false;
}

formSerasa?.querySelectorAll("[data-opcao-serasa]").forEach((btn) => {
  btn.addEventListener("click", () => {
    selecionarOpcaoSerasa(btn.dataset.opcaoSerasa);
  });
});

btnRegistrarSerasa?.addEventListener("click", () => {
  if (!formSerasa) return;
  if (!formSerasa.hidden) {
    formSerasa.hidden = true;
    return;
  }
  abrirPainelSerasa();
});

btnCancelarSerasa?.addEventListener("click", () => {
  if (formSerasa) formSerasa.hidden = true;
  if (elErroSerasa) elErroSerasa.hidden = true;
});

btnSerasa?.addEventListener("click", async () => {
  const cpfParaCopiar = estadoMascara.cpfReal || dadosInquilinoAtual?.cpf || "";
  let copiou = false;

  if (cpfParaCopiar && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(cpfParaCopiar);
      copiou = true;
    } catch {
      copiou = false;
    }
  }

  window.open(URL_SERASA_VOCE_CONSULTA, "_blank", "noopener,noreferrer");

  if (elSerasaAviso) {
    elSerasaAviso.textContent = copiou
      ? `CPF ${cpfParaCopiar} copiado! Cole no site oficial da Serasa e depois registre o resultado abaixo.`
      : "Site oficial da Serasa aberto em nova aba. Após consultar, registre o resultado abaixo.";
    elSerasaAviso.hidden = false;
  }

  abrirPainelSerasa();
});

formSerasa?.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  if (!modoExistente || !inquilinoId) return;
  if (elErroSerasa) elErroSerasa.hidden = true;
  if (btnSalvarSerasa) btnSalvarSerasa.disabled = true;

  try {
    const salvo = await registrarConsultaSerasa(inquilinoId, {
      situacao: situacaoSerasaSelecionada,
      observacao: inputSerasaObs?.value || "",
    });
    dadosInquilinoAtual = { ...(dadosInquilinoAtual || {}), ...salvo };
    renderizarStatusSerasa(dadosInquilinoAtual);
    formSerasa.hidden = true;
    if (elSerasaAviso) elSerasaAviso.hidden = true;
  } catch (erro) {
    if (elErroSerasa) {
      elErroSerasa.textContent = erro?.message || "Não foi possível salvar o resultado da consulta.";
      elErroSerasa.hidden = false;
    }
  } finally {
    if (btnSalvarSerasa) btnSalvarSerasa.disabled = false;
  }
});

btnExcluir?.addEventListener("click", () => {
  if (!modoExistente || !inquilinoId) return;
  const nome = form.nomeCompleto.value.trim() || dadosInquilinoAtual?.nomeCompleto || "este inquilino";
  const codigo = casaVinculada?.codigo || contratoAtivo?.casaId || "";
  const avisoVinculo = codigo
    ? `Atenção: este inquilino está vinculado à casa ${codigo}.`
    : "";

  abrirModalConfirmacao({
    titulo: "Apagar cadastro do inquilino?",
    mensagem: `${nome}. Esta ação remove a ficha e os fiadores vinculados e não pode ser desfeita.`,
    aviso: avisoVinculo,
    rotuloConfirmar: "Sim, apagar",
    rotuloProcessando: "Apagando...",
    rotuloCancelar: "Cancelar",
    aoConfirmar: async () => {
      await excluirInquilino(inquilinoId);
      location.replace("inquilinos.html");
    },
  });
});

form.addEventListener("submit", async (evento) => {
  evento.preventDefault();
  limparTodosErrosVisuais();
  btnSalvar.disabled = true;

  try {
    const cpfValor = form.cpf.value.includes("•") ? estadoMascara.cpfReal : form.cpf.value.trim();
    const rgValor = form.rg.value.includes("•") ? estadoMascara.rgReal : form.rg.value.trim();
    const estadoCivil = form.estadoCivil.value;

    const dados = {
      nomeCompleto: form.nomeCompleto.value.trim(),
      cpf: cpfValor,
      rg: rgValor,
      telefone: form.telefone.value.trim(),
      estadoCivil,
      fotoUrl: dadosInquilinoAtual?.fotoUrl || null,
      alugariaNovamente: dadosInquilinoAtual?.alugariaNovamente !== false,
      documentos: dadosInquilinoAtual?.documentos || [],
      conjuge: estadoCivil === ESTADO_CIVIL.CASADO
        ? {
          nomeCompleto: form.conjugeNome.value.trim(),
          cpf: form.conjugeCpf.value.trim(),
          rg: form.conjugeRg.value.trim(),
          telefone: form.conjugeTelefone.value.trim(),
        }
        : null,
    };

    validarInquilino(dados);

    if (modoExistente) {
      await atualizarInquilino(inquilinoId, dados);
      dadosInquilinoAtual = await buscarInquilino(inquilinoId);
      preencherFormularioComInquilino(dadosInquilinoAtual);
      estadoMascara.rgOculto = true;
      estadoMascara.cpfOculto = true;
      aplicarMascaraCampo("rg");
      aplicarMascaraCampo("cpf");
      alternarModoBotoesTopo(false);
    } else {
      const novoId = await criarInquilino(dados);
      location.replace(`inquilino.html?id=${encodeURIComponent(novoId)}`);
    }
  } catch (erro) {
    destacarCampoComErro(erro?.campo, erro?.message || "");
    feedback.textContent = erro?.message || "Não foi possível salvar os dados do inquilino.";
    feedback.hidden = false;
    feedback.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
  } finally {
    btnSalvar.disabled = false;
  }
});

function preencherFormularioComInquilino(inq) {
  if (!inq) return;
  form.nomeCompleto.value = inq.nomeCompleto || "";
  estadoMascara.rgReal = inq.rg || "";
  estadoMascara.cpfReal = inq.cpf || "";
  form.telefone.value = inq.telefone || "";
  form.estadoCivil.value = inq.estadoCivil || ESTADO_CIVIL.SOLTEIRO;

  const conjuge = inq.conjuge || {};
  form.conjugeNome.value = conjuge.nomeCompleto || "";
  form.conjugeCpf.value = conjuge.cpf || "";
  form.conjugeRg.value = conjuge.rg || "";
  form.conjugeTelefone.value = conjuge.telefone || "";

  renderizarStatusSerasa(inq);

  sincronizarSecaoConjuge();
  aplicarMascaraCampo("rg");
  aplicarMascaraCampo("cpf");
  atualizarCabecalhoInquilino();
}

montarMenu("inquilino");
preencherCabecalhoUsuario();

exigirLogin(async (usuario) => {
  preencherCabecalhoUsuario(usuario);

  if (!modoExistente) {
    if (elTituloPagina) elTituloPagina.textContent = "Cadastrar novo inquilino";
    if (elAtalhosFicha) elAtalhosFicha.hidden = true;
    estadoMascara.rgOculto = false;
    estadoMascara.cpfOculto = false;
    sincronizarIconeMascara("rg", false);
    sincronizarIconeMascara("cpf", false);
    alternarModoBotoesTopo(true);
    sincronizarSecaoConjuge();
    atualizarCabecalhoInquilino();
    await Promise.all([
      montarSecaoFiadores("[data-secao-fiadores]", null),
      montarSecaoArquivos("[data-secao-arquivos]", null),
    ]);
    return;
  }

  if (elTituloPagina) elTituloPagina.textContent = "Ficha do inquilino";
  if (elAtalhosFicha) elAtalhosFicha.hidden = false;
  alternarModoBotoesTopo(false);

  const [inquilino, casas, contratos] = await Promise.all([
    buscarInquilino(inquilinoId),
    listarCasas().catch(() => []),
    listarContratosPorInquilino(inquilinoId).catch(() => []),
  ]);

  if (!inquilino) {
    feedback.textContent = "Inquilino não encontrado.";
    feedback.hidden = false;
    return;
  }

  dadosInquilinoAtual = inquilino;
  contratoAtivo = contratos.find((c) => c.status === "ativo") || contratos[0] || null;
  const nomeLimpo = String(inquilino.nomeCompleto || "").trim().toLowerCase();
  casaVinculada = casas.find((c) => c.inquilinoAtualId === inquilino.id)
    || (contratoAtivo?.casaId ? casas.find((c) => c.codigo === contratoAtivo.casaId) : null)
    || casas.find((c) => String(c.inquilinoNome || "").trim().toLowerCase() === nomeLimpo)
    || null;

  preencherFormularioComInquilino(inquilino);
  await Promise.all([
    montarSecaoFiadores("[data-secao-fiadores]", inquilinoId),
    montarSecaoArquivos("[data-secao-arquivos]", {
      tipo: "inquilinos",
      idEntidade: inquilinoId,
      documentosIniciais: inquilino.documentos || [],
    }),
  ]);
});
