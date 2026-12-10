# LoanHouse — Gerenciador Imobiliário (`v1.0.0`)

Sistema para o Marcos e o pai dele administrarem as casas que alugam: saber na hora quais estão alugadas, vagas ou atrasadas, controlar contratos, mensalidades, contas (IPTU, água e luz), reclamações, agenda, relatórios mensais, parceiros, estoque de materiais e documentos sem depender de caderno ou papel solto.

- **Aplicação em produção:** https://leanhouse.web.app
- **Histórico de versões:** [CHANGELOG.md](CHANGELOG.md)

O projeto tem duas partes, que usam **o mesmo banco de dados** (Firebase). Fotos e documentos ficam no Supabase Storage.

| Parte | Pasta | Tecnologia | Quem | Disciplina |
| --- | --- | --- | --- | --- |
| Site (produto principal para o Marcos e o pai dele) | `web/` | HTML, CSS e JavaScript (ES Modules) | Lucas e Mário | Gerência de Projetos de Software |
| App Android | `mobile/` | Kotlin (Android Studio) | João | Programação para Dispositivos Móveis |

---

## Funcionalidades entregues (v1.0.0)

- **Painel de Pendências (`painel.html`):** resumo consolidado de pendências no topo (total de imóveis, soma de atrasos e chips clicáveis de água/luz/IPTU), seguido dos alertas individuais por casa com cobrança rápida via **WhatsApp** com mensagem pronta.
- **Casas (`casas.html` e `casa.html`):** cadastro com busca automática de endereço por CEP (ViaCEP), geração automática de código (`BAIRRO-NUM`), vínculo de contratos com geração de mensalidades, baixa/reabertura de pagamentos, histórico de inquilinos, controle de IPTU/água/luz, galeria de fotos e documentos (Supabase Storage) e registro de reclamações.
- **Inquilinos (`inquilinos.html` e `inquilino.html`):** ficha completa com cônjuge, fiadores, validação real de CPF e RG com formatação automática, consulta prática ao Serasa (atalho oficial + registro manual de resultado) e arquivos anexados.
- **Calendário (`calendario.html`):** grade mensal com projeção de vencimentos e criação/edição/exclusão de compromissos (visitas, vistorias, manutenções) exibindo o código da casa vinculada.
- **Relatórios Mensais (`relatorios.html`):** KPIs financeiros e de ocupação, gráfico vetorial (SVG) de evolução dos últimos 6 meses com nome do mês, extrato filtrável, contas/IPTU, resumo operacional, impressão/PDF e exportação direta para o **Google Planilhas** (com fallback CSV).
- **Parceiros (`parceiros.html`):** agenda de prestadores de serviço com busca sem acento.
- **Estoque (`estoque.html`):** controle de materiais com ajuste rápido de quantidade (`+` / `-`) em transação e alerta visual para itens em falta.
- **Verificação diária automática:** workflow no GitHub Actions (`scripts/atrasos/verificar-atrasos.mjs`) que atualiza mensalidades vencidas e a situação das casas.
- **Segurança e LGPD:** regras no Firestore (`firebase/firestore.rules`) restringindo leitura/escrita a usuários autorizados em `usuarios/{uid}` e validando formato dos documentos.

---

## Estrutura do repositório

```text
LoanHouse/
├── .github/
│   ├── ISSUE_TEMPLATE/     Epic, Feature, PBI, Task, Bug e Mudança de escopo
│   ├── workflows/          web-ci, web-deploy, firestore-regras, android-ci, verificar-atrasos
│   └── pull_request_template.md
├── docs/
│   ├── manual-do-usuario.md  guia passo a passo para uso do sistema (Marcos e equipe)
│   ├── arquitetura.md        visão geral e fluxos (diagramas)
│   ├── modelagem-banco.md    coleções do Firestore (diagrama)
│   ├── regras-de-negocio.md  código da casa, vencimento e situação (vale para web e Android)
│   ├── cronograma.md         sprints e entregas dia a dia
│   ├── decisoes.md           decisões tomadas e em aberto
│   └── como-contribuir.md    branches, pull requests e segredos
├── firebase/
│   ├── firestore.rules       regras de segurança e validação LGPD
│   └── firestore.indexes.json
├── web/
│   ├── index.html            login
│   ├── painel.html, casas.html, casa.html, inquilinos.html, inquilino.html,
│   │   calendario.html, relatorios.html, parceiros.html, estoque.html
│   ├── css/                  base.css (tokens e acessibilidade), layout.css, componentes.css
│   ├── js/
│   │   ├── config/           firebase-config.js, supabase-config.js, google-sheets-config.js
│   │   ├── services/         acesso ao Firebase, Supabase, Google Sheets, ViaCEP e WhatsApp
│   │   ├── pages/            um módulo por página
│   │   ├── components/       menu lateral, modais e seções reutilizáveis
│   │   └── utils/            regras de negócio puras e validações
│   ├── assets/icons/
│   └── tests/                testes unitários das regras (node --test)
├── mobile/                   projeto Android Studio (Kotlin)
├── scripts/
│   ├── atrasos/              verificação diária de atrasos (Node + firebase-admin)
│   └── github/               automação de labels, milestones e backlog
├── CHANGELOG.md              histórico de versões (v1.0.0)
├── firebase.json
└── .firebaserc
```

---

## Começando (desenvolvimento e deploy)

1. Crie o projeto no Firebase com **Authentication** (e-mail e senha), **Firestore** e **Hosting**, e um projeto no **Supabase** com um bucket privado `arquivos`.
2. Preencha `web/js/config/firebase-config.js`, `web/js/config/supabase-config.js`, `web/js/config/google-sheets-config.js` e `.firebaserc`.
3. Cadastre os usuários do Marcos e do pai dele no Authentication e crie um documento `usuarios/{uid}` para cada um no Firestore.
4. Configure os segredos do GitHub Actions (veja [Como contribuir](docs/como-contribuir.md)).
5. Para rodar os testes e validações do site localmente:

```bash
cd web
npm run check      # verifica sintaxe de todos os módulos JS
npm test           # executa a suíte de testes unitários (node --test)
npm run lint:html  # valida todas as páginas HTML com htmlhint
```

---

## Documentação

- [Manual do usuário](docs/manual-do-usuario.md)
- [Arquitetura](docs/arquitetura.md)
- [Modelagem do banco](docs/modelagem-banco.md)
- [Regras de negócio](docs/regras-de-negocio.md)
- [Cronograma e sprints](docs/cronograma.md)
- [Decisões](docs/decisoes.md)
- [Como contribuir](docs/como-contribuir.md)

---

## Equipe

Antonio Mário · João Gabriel · Lucas Matheus  
IFPE Campus Belo Jardim · Bacharelado em Engenharia de Software · 2026
