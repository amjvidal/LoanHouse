// Google Sheets: exporta os relatórios mensais direto para uma planilha no Google Drive via OAuth 2.0 (GIS).
// Pegue o Client ID em: Google Cloud Console > APIs e Serviços > Credenciais > ID do cliente OAuth 2.0 (Aplicativo da Web).
// O Client ID Web é público; o acesso exige permissão explícita na conta Google do usuário.
export const googleSheetsConfig = {
  clientId: "380047214558-6m60vi0qb4tq1llu63j79sebvcmb77f0.apps.googleusercontent.com",
  scope: "https://www.googleapis.com/auth/drive.file",
  // Conta sugerida por padrão na tela do Google (trocar pelo e-mail do Marcos quando o login dele estiver ativo).
  loginHint: "tlucasmatheus@gmail.com",
};
