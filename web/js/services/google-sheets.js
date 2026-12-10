// Integração com o Google Sheets API v4 via Google Identity Services (OAuth 2.0 no navegador).
import { googleSheetsConfig } from "../config/google-sheets-config.js";
import {
  googleSheetsConfigurado,
  montarPayloadGoogleSheets,
  traduzirErroGoogleOAuth,
} from "../utils/relatorios.js";

const URL_GIS_SCRIPT = "https://accounts.google.com/gsi/client";
const URL_SHEETS_API = "https://sheets.googleapis.com/v4/spreadsheets";

let promessaGis = null;
let tokenCache = {
  accessToken: "",
  expiraEm: 0,
  contaHint: "",
};

export function integracaoGoogleSheetsConfigurada() {
  return googleSheetsConfigurado(googleSheetsConfig);
}

export function obterEmailSugeridoGoogle(emailConta = "") {
  const fixo = String(googleSheetsConfig.loginHint ?? "").trim();
  if (fixo) return fixo;
  return String(emailConta ?? "").trim();
}

export function temTokenGoogleSheetsAtivo(emailConta = "") {
  if (!tokenCache.accessToken || Date.now() >= tokenCache.expiraEm) return false;
  const hint = obterEmailSugeridoGoogle(emailConta);
  return !hint || tokenCache.contaHint === hint;
}

export function limparTokenGoogleSheets() {
  tokenCache = { accessToken: "", expiraEm: 0, contaHint: "" };
}

function carregarScriptGis() {
  if (typeof window === "undefined" || typeof document === "undefined") {
    return Promise.reject(new Error("Google Planilhas disponível apenas no navegador."));
  }
  if (window.google?.accounts?.oauth2) {
    return Promise.resolve(window.google.accounts.oauth2);
  }
  if (promessaGis) return promessaGis;

  promessaGis = new Promise((resolve, reject) => {
    const existente = document.querySelector(`script[src="${URL_GIS_SCRIPT}"]`);
    const aoCarregar = () => {
      if (window.google?.accounts?.oauth2) {
        resolve(window.google.accounts.oauth2);
      } else {
        promessaGis = null;
        reject(new Error("Serviço de login do Google não pôde ser inicializado."));
      }
    };
    const aoFalhar = () => {
      promessaGis = null;
      reject(new Error("Não foi possível carregar o serviço do Google. Verifique sua conexão."));
    };

    if (existente) {
      existente.addEventListener("load", aoCarregar, { once: true });
      existente.addEventListener("error", aoFalhar, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = URL_GIS_SCRIPT;
    script.async = true;
    script.defer = true;
    script.addEventListener("load", aoCarregar, { once: true });
    script.addEventListener("error", aoFalhar, { once: true });
    document.head.appendChild(script);
  });

  return promessaGis;
}

async function solicitarTokenGoogle(emailConta = "") {
  const hint = obterEmailSugeridoGoogle(emailConta);
  if (temTokenGoogleSheetsAtivo(emailConta)) {
    return tokenCache.accessToken;
  }

  const oauth2 = await carregarScriptGis();
  const clientId = String(googleSheetsConfig.clientId ?? "").trim();
  const scope = String(googleSheetsConfig.scope ?? "").trim() || "https://www.googleapis.com/auth/drive.file";

  return new Promise((resolve, reject) => {
    const tokenClient = oauth2.initTokenClient({
      client_id: clientId,
      scope,
      hint: hint || undefined,
      callback: (resposta) => {
        if (resposta?.error) {
          reject(new Error(traduzirErroGoogleOAuth(resposta.error)));
          return;
        }
        if (!resposta?.access_token) {
          reject(new Error("Não foi possível obter autorização da conta Google."));
          return;
        }
        const segundosValidos = Math.max(60, Number(resposta.expires_in || 3600) - 120);
        tokenCache = {
          accessToken: resposta.access_token,
          expiraEm: Date.now() + segundosValidos * 1000,
          contaHint: hint,
        };
        resolve(resposta.access_token);
      },
      error_callback: (erro) => {
        reject(new Error(traduzirErroGoogleOAuth(erro?.type || "popup_closed")));
      },
    });

    tokenClient.requestAccessToken({ prompt: "" });
  });
}

export async function exportarRelatorioGoogleSheets(relatorio, { emailConta = "" } = {}) {
  if (!integracaoGoogleSheetsConfigurada()) {
    throw new Error(
      "Integração com Google Planilhas ainda não configurada. Informe o Client ID OAuth 2.0 em web/js/config/google-sheets-config.js."
    );
  }

  const accessToken = await solicitarTokenGoogle(emailConta);
  const payload = montarPayloadGoogleSheets(relatorio);

  const resposta = await fetch(URL_SHEETS_API, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const dados = await resposta.json().catch(() => ({}));

  if (!resposta.ok) {
    if (resposta.status === 401) {
      limparTokenGoogleSheets();
      throw new Error("A sessão do Google expirou. Clique novamente para autorizar.");
    }
    if (resposta.status === 403) {
      throw new Error(
        "Acesso negado pela Google Sheets API. Verifique se a API está ativada no Google Cloud e se a conta está autorizada."
      );
    }
    throw new Error(dados?.error?.message || "Erro ao criar a planilha no Google Planilhas.");
  }

  return {
    spreadsheetId: dados.spreadsheetId,
    spreadsheetUrl: dados.spreadsheetUrl,
    titulo: payload.properties.title,
  };
}
