// Regras puras de validação, formatação e normalização de inquilinos, cônjuge e fiadores.

export const ESTADO_CIVIL = {
  SOLTEIRO: "solteiro",
  CASADO: "casado",
  DIVORCIADO: "divorciado",
  VIUVO: "viuvo",
};

export const ESTADOS_CIVIS = Object.values(ESTADO_CIVIL);

const CONJUNTO_ESTADOS_CIVIS = new Set(ESTADOS_CIVIS);

function erroValidacao(campo, mensagem) {
  const erro = new Error(mensagem);
  erro.campo = campo;
  return erro;
}

export const RG_MIN_DIGITOS = 7;
export const RG_MAX_DIGITOS = 11;

export const URL_SERASA_VOCE_CONSULTA = "https://www.serasa.com.br/voceconsulta/";

export const STATUS_SERASA = Object.freeze({
  NAO_CONSULTADO: "nao_consultado",
  SEM_RESTRICOES: "sem_restricoes",
  COM_RESTRICOES: "com_restricoes",
});

export const ROTULO_STATUS_SERASA = Object.freeze({
  [STATUS_SERASA.NAO_CONSULTADO]: "Não consultado",
  [STATUS_SERASA.SEM_RESTRICOES]: "Sem restrições",
  [STATUS_SERASA.COM_RESTRICOES]: "Com restrições",
});

export function interpretarStatusSerasa(valor) {
  const texto = String(valor ?? "").trim().toLowerCase();
  if (!texto) return STATUS_SERASA.NAO_CONSULTADO;
  if (texto === STATUS_SERASA.SEM_RESTRICOES || texto.includes("sem restri")) {
    return STATUS_SERASA.SEM_RESTRICOES;
  }
  if (texto === STATUS_SERASA.COM_RESTRICOES || texto.includes("com restri") || texto.includes("pend")) {
    return STATUS_SERASA.COM_RESTRICOES;
  }
  return STATUS_SERASA.NAO_CONSULTADO;
}

export function normalizarRegistroSerasa(dados = {}, dataPadrao = "") {
  const situacao = interpretarStatusSerasa(dados.serasaSituacao ?? dados.situacao ?? dados.serasaStatus ?? dados.status);
  const observacao = String(dados.serasaObservacao ?? dados.observacao ?? "").trim().slice(0, 240);
  const dataInformada = String(dados.serasaData ?? dados.data ?? "").trim();

  if (situacao === STATUS_SERASA.NAO_CONSULTADO) {
    return {
      serasaSituacao: STATUS_SERASA.NAO_CONSULTADO,
      serasaStatus: ROTULO_STATUS_SERASA[STATUS_SERASA.NAO_CONSULTADO],
      serasaData: "",
      serasaObservacao: "",
    };
  }

  return {
    serasaSituacao: situacao,
    serasaStatus: ROTULO_STATUS_SERASA[situacao],
    serasaData: dataInformada || dataPadrao,
    serasaObservacao: observacao,
  };
}

export function apenasDigitos(valor) {
  return String(valor ?? "").replace(/\D/g, "");
}

export function formatarCpf(valor) {
  const d = apenasDigitos(valor).slice(0, 11);
  if (d.length <= 3) return d;
  if (d.length <= 6) return `${d.slice(0, 3)}.${d.slice(3)}`;
  if (d.length <= 9) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9, 11)}`;
}

export function formatarRg(valor) {
  const d = apenasDigitos(valor).slice(0, RG_MAX_DIGITOS);
  if (!d) return "";
  if (d.length <= 1) return d;
  if (d.length <= 4) return `${d.slice(0, 1)}.${d.slice(1)}`;
  if (d.length <= 7) return `${d.slice(0, 1)}.${d.slice(1, 4)}.${d.slice(4)}`;
  if (d.length === 8) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5)}`;
  if (d.length === 9) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}-${d.slice(8)}`;
  if (d.length === 10) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}-${d.slice(8, 10)}`;
  return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9, 11)}`;
}

function normalizarRg(valor) {
  const texto = String(valor ?? "").trim();
  if (!texto) return "";
  // Preserva sufixo de órgão/UF caso já exista em registros antigos (ex.: "8.456.321-PE" ou "5.432.100 SDS/PE").
  if (/[A-Za-z]/.test(texto)) {
    const matchSufixo = texto.match(/([-\s]+[A-Za-z][A-Za-z/\s-]*)$/);
    const sufixo = matchSufixo ? matchSufixo[1].replace(/\s+/g, " ") : "";
    const numero = formatarRg(texto);
    return sufixo ? `${numero}${sufixo}` : texto;
  }
  return formatarRg(texto);
}

export function mascararCpf(valor) {
  const d = apenasDigitos(valor);
  if (d.length < 2) return "•••.•••.•••-••";
  return `•••.•••.•••-${d.slice(-2)}`;
}

export function mascararRg(valor) {
  const texto = String(valor ?? "").trim();
  if (!texto) return "Não informado";
  const d = apenasDigitos(texto);
  const ufMatch = texto.match(/[A-Za-z]{2}$/);
  const sufixoUf = ufMatch ? `-${ufMatch[0].toUpperCase()}` : "";
  if (d.length >= 3) {
    return `••.•••.${d.slice(-3)}${sufixoUf}`;
  }
  return "••.•••.•••";
}

export function formatarTelefone(valor) {
  let d = apenasDigitos(valor);
  if (d.length > 11 && d.startsWith("55")) {
    d = d.slice(2);
  }
  d = d.slice(0, 11);
  if (d.length === 0) return "";
  if (d.length <= 2) return `(${d}`;
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`;
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`;
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7, 11)}`;
}

export function cpfValido(valor) {
  const d = apenasDigitos(valor);
  if (d.length !== 11) return false;
  if (/^(\d)\1{10}$/.test(d)) return false;

  const calcularDigito = (base, pesoInicial) => {
    let soma = 0;
    for (let i = 0; i < base.length; i++) {
      soma += Number(base[i]) * (pesoInicial - i);
    }
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };

  const digito1 = calcularDigito(d.slice(0, 9), 10);
  if (digito1 !== Number(d[9])) return false;

  const digito2 = calcularDigito(d.slice(0, 10), 11);
  return digito2 === Number(d[10]);
}

export const cpfTemFormatoValido = cpfValido;

export function rgTemFormatoValido(valor) {
  const d = apenasDigitos(valor);
  if (d.length < RG_MIN_DIGITOS || d.length > RG_MAX_DIGITOS) return false;
  if (/^(\d)\1+$/.test(d)) return false;
  return true;
}

export function telefoneTemFormatoValido(valor) {
  let d = apenasDigitos(valor);
  if (d.length > 11 && d.startsWith("55")) {
    d = d.slice(2);
  }
  return d.length === 10 || d.length === 11;
}

export function validarInquilino(dados = {}) {
  const nomeCompleto = String(dados.nomeCompleto ?? "").trim();
  if (!nomeCompleto) {
    throw erroValidacao("nomeCompleto", "Informe o nome completo do inquilino.");
  }

  if (!cpfValido(dados.cpf)) {
    throw erroValidacao("cpf", "Informe um CPF válido.");
  }

  const rgBruto = String(dados.rg ?? "").trim();
  if (rgBruto && !rgTemFormatoValido(rgBruto)) {
    throw erroValidacao("rg", `Informe um RG válido (entre ${RG_MIN_DIGITOS} e ${RG_MAX_DIGITOS} números).`);
  }

  if (!telefoneTemFormatoValido(dados.telefone)) {
    throw erroValidacao("telefone", "Informe um telefone válido com DDD.");
  }

  const estadoCivil = dados.estadoCivil ?? ESTADO_CIVIL.SOLTEIRO;
  if (!CONJUNTO_ESTADOS_CIVIS.has(estadoCivil)) {
    throw erroValidacao("estadoCivil", "Selecione um estado civil válido.");
  }

  if (estadoCivil === ESTADO_CIVIL.CASADO) {
    const conjuge = dados.conjuge ?? {};
    const nomeConjuge = String(conjuge.nomeCompleto ?? "").trim();
    if (!nomeConjuge) {
      throw erroValidacao("conjuge.nomeCompleto", "Informe o nome completo do cônjuge.");
    }

    const cpfConjuge = apenasDigitos(conjuge.cpf);
    if (cpfConjuge && !cpfValido(cpfConjuge)) {
      throw erroValidacao("conjuge.cpf", "Informe um CPF válido para o cônjuge.");
    }

    const rgConjuge = String(conjuge.rg ?? "").trim();
    if (rgConjuge && !rgTemFormatoValido(rgConjuge)) {
      throw erroValidacao(
        "conjuge.rg",
        `Informe um RG válido (entre ${RG_MIN_DIGITOS} e ${RG_MAX_DIGITOS} números) para o cônjuge.`
      );
    }

    const telConjuge = apenasDigitos(conjuge.telefone);
    if (telConjuge && !telefoneTemFormatoValido(telConjuge)) {
      throw erroValidacao("conjuge.telefone", "Informe um telefone válido com DDD para o cônjuge.");
    }
  }
}

export function normalizarDadosInquilino(dados = {}) {
  validarInquilino(dados);

  const estadoCivil = dados.estadoCivil ?? ESTADO_CIVIL.SOLTEIRO;
  const conjugeBruto = dados.conjuge ?? {};
  const cpfConjuge = apenasDigitos(conjugeBruto.cpf);
  const telConjuge = apenasDigitos(conjugeBruto.telefone);

  const conjuge = estadoCivil === ESTADO_CIVIL.CASADO
    ? {
      nomeCompleto: String(conjugeBruto.nomeCompleto ?? "").trim(),
      cpf: cpfConjuge ? formatarCpf(cpfConjuge) : "",
      rg: normalizarRg(conjugeBruto.rg),
      telefone: telConjuge ? formatarTelefone(telConjuge) : "",
    }
    : null;

  return {
    nomeCompleto: String(dados.nomeCompleto).trim(),
    cpf: formatarCpf(dados.cpf),
    rg: normalizarRg(dados.rg),
    telefone: formatarTelefone(dados.telefone),
    estadoCivil,
    fotoUrl: dados.fotoUrl ? String(dados.fotoUrl).trim() : null,
    conjuge,
    alugariaNovamente: dados.alugariaNovamente !== false,
    documentos: Array.isArray(dados.documentos) ? dados.documentos : [],
  };
}

export function validarFiador(dados = {}) {
  const nomeCompleto = String(dados.nomeCompleto ?? "").trim();
  if (!nomeCompleto) {
    throw erroValidacao("nomeCompleto", "Informe o nome completo do fiador.");
  }

  if (!cpfValido(dados.cpf)) {
    throw erroValidacao("cpf", "Informe um CPF válido para o fiador.");
  }

  const rgBruto = String(dados.rg ?? "").trim();
  if (rgBruto && !rgTemFormatoValido(rgBruto)) {
    throw erroValidacao(
      "rg",
      `Informe um RG válido (entre ${RG_MIN_DIGITOS} e ${RG_MAX_DIGITOS} números) para o fiador.`
    );
  }

  if (!telefoneTemFormatoValido(dados.telefone)) {
    throw erroValidacao("telefone", "Informe um telefone válido com DDD para o fiador.");
  }

  const endereco = String(dados.endereco ?? "").trim();
  if (!endereco) {
    throw erroValidacao("endereco", "Informe o endereço completo do fiador.");
  }
}

export function normalizarDadosFiador(dados = {}) {
  validarFiador(dados);

  return {
    nomeCompleto: String(dados.nomeCompleto).trim(),
    cpf: formatarCpf(dados.cpf),
    rg: normalizarRg(dados.rg),
    telefone: formatarTelefone(dados.telefone),
    endereco: String(dados.endereco).trim(),
  };
}
