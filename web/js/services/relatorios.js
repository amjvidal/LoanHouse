// Carregamento consolidado dos dados do Firestore para os Relatórios Mensais (#175).
import { listarCasas } from "./casas.js";
import { listarTodosContratos } from "./contratos.js";
import { listarTodosPagamentos } from "./pagamentos.js";
import { listarContasCasa } from "./contas.js";
import { listarReclamacoesCasa } from "./reclamacoes.js";
import { listarEstoque } from "./estoque.js";
import {
  FILTROS_EXTRATO,
  calcularSegmentosBarraEvolucao,
  filtrarExtratoRelatorio,
  gerarCsvRelatorioMensal,
  gerarEvolucaoUltimosMeses,
  gerarRelatorioMensal,
} from "../utils/relatorios.js";

export {
  FILTROS_EXTRATO,
  calcularSegmentosBarraEvolucao,
  filtrarExtratoRelatorio,
  gerarCsvRelatorioMensal,
  gerarEvolucaoUltimosMeses,
  gerarRelatorioMensal,
};

export async function carregarBaseRelatorios() {
  const [casas, contratos, pagamentos, estoque] = await Promise.all([
    listarCasas().catch(() => []),
    listarTodosContratos().catch(() => []),
    listarTodosPagamentos().catch(() => []),
    listarEstoque().catch(() => []),
  ]);

  const [listasContas, listasReclamacoes] = await Promise.all([
    Promise.all(
      casas.map(async (casa) => {
        const codigo = String(casa.codigo || casa.id || "").trim().toUpperCase();
        if (!codigo) return [];
        const itens = await listarContasCasa(codigo).catch(() => []);
        return itens.map((item) => ({
          ...item,
          casaId: codigo,
          bairro: casa.bairro || "",
        }));
      })
    ),
    Promise.all(
      casas.map(async (casa) => {
        const codigo = String(casa.codigo || casa.id || "").trim().toUpperCase();
        if (!codigo) return [];
        const itens = await listarReclamacoesCasa(codigo).catch(() => []);
        return itens.map((item) => ({
          ...item,
          casaId: codigo,
          bairro: casa.bairro || "",
        }));
      })
    ),
  ]);

  return {
    casas,
    contratos,
    pagamentos,
    contas: listasContas.flat(),
    reclamacoes: listasReclamacoes.flat(),
    estoque,
  };
}
