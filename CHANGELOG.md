# Changelog

Todas as alterações relevantes do **LoanHouse — Gerenciador Imobiliário** ficam registradas neste arquivo.

O formato segue o padrão [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o versionamento semântico ([SemVer](https://semver.org/lang/pt-BR/)).

---

## [1.0.0] — 2026-12-10

Primeira versão de produção entregue para o Marcos e sua família, publicada no Firebase Hosting em [leanhouse.web.app](https://leanhouse.web.app).

### Adicionado
- **Autenticação e controle de acesso (`web/index.html`, `web/js/services/auth.js`):** login por e-mail e senha via Firebase Authentication com validação obrigatória do perfil autorizado em `usuarios/{uid}` e guarda de rota em todas as páginas internas.
- **Painel de Pendências (`web/painel.html`):**
  - Resumo consolidado de pendências no topo da página com total de imóveis com pendência, soma de aluguéis atrasados e chips clicáveis de imóveis com água, luz ou IPTU em aberto.
  - Alertas individuais de aluguel em atraso com botão **Cobrar via WhatsApp** usando mensagem pré-escrita com nome do inquilino, bairro da casa e data de vencimento.
- **Gestão de Casas (`web/casas.html`, `web/casa.html`):**
  - Catálogo completo ordenado por prioridade (`Pendência → Alugada em dia → Vaga`).
  - Cadastro de imóvel com busca automática de endereço via **ViaCEP** e geração automática de código único (`BAIRRO-NUM`).
  - Vínculo de contratos de locação com geração automática de mensalidades, registro/reabertura de pagamentos, cálculo automático da situação da casa e histórico de inquilinos.
  - Controle de **IPTU** anual e lançamento de contas de **Água (Compesa)** e **Luz (Celpe)**.
  - Upload e gestão de **fotos e documentos (PDF/imagens)** em bucket privado no **Supabase Storage**.
  - Registro e resolução de **reclamações e chamados** da casa.
- **Inquilinos, Cônjuge e Fiadores (`web/inquilinos.html`, `web/inquilino.html`):**
  - Cadastro completo com suporte a cônjuge e subcoleção de fiadores.
  - Validação real dos **2 dígitos verificadores do CPF**, validação do número de dígitos do **RG (7 a 11 números)** e formatação automática enquanto digita (inquilino, cônjuge e fiador).
  - Consulta prática ao **Serasa** (cópia automática do CPF + atalho para o portal oficial *Serasa Você Consulta* e registro manual de resultado `Sem restrições`, `Com restrições` ou `Não consultado`, data e observação).
- **Calendário e Compromissos (`web/calendario.html`):** grade mensal com projeção de vencimentos de aluguel, exibição do código da casa nos eventos e cadastro/edição/exclusão de compromissos (visitas, vistorias, manutenções e reuniões).
- **Relatórios Mensais (`web/relatorios.html`):**
  - Cartões de KPIs financeiros e de ocupação, gráfico vetorial (SVG) de evolução dos últimos 6 meses com nome do mês em cada coluna e compatibilidade total com impressão/PDF.
  - Extrato filtrável por situação, resumo de água/luz/IPTU e resumo operacional (contratos, reclamações e estoque em falta).
  - Exportação direta para o **Google Planilhas** (OAuth 2.0 + Google Sheets API v4 em 3 abas formatadas), com fallback para download CSV.
- **Parceiros (`web/parceiros.html`):** agenda de prestadores de serviço com busca sem acento e atalho para telefone/WhatsApp.
- **Estoque de Materiais (`web/estoque.html`):** controle de materiais com ajuste atômico (`+` / `-`) em transação no Firestore e alerta visual para itens em falta.
- **Automação, Segurança e Qualidade:**
  - Verificação diária automática de atrasos via GitHub Actions (`scripts/atrasos/verificar-atrasos.mjs`).
  - Regras de segurança e conformidade LGPD no Firestore (`firebase/firestore.rules`) e índices compostos (`firebase/firestore.indexes.json`).
  - Revisão de acessibilidade (fonte base `18px`, áreas de toque confortáveis, foco visível, contraste e status nunca comunicados apenas por cor).
  - Suíte automatizada de verificação contínua (`web-ci.yml`), deploy automático (`web-deploy.yml`) e 31 testes unitários cobrindo todas as regras de negócio.
