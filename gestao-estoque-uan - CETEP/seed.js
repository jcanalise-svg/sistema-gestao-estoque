/* Insere alimentos fictícios para demonstração; só deve ser executado por um Gestor autenticado. */
import { listarAlimentos, salvarAlimento } from "./js/models/alimentos.js";

export async function popularDadosIniciais(usuario) {
  if (!usuario?.uid) throw new Error("Sessão administrativa não identificada.");
  const existentes = await listarAlimentos();
  if (existentes.length) return;
  const exemplos = [
    { nome: "Arroz tipo 1", categoria: "Cereais e grãos", unidade: "kg", estoqueMinimo: 20 },
    { nome: "Feijão carioca", categoria: "Cereais e grãos", unidade: "kg", estoqueMinimo: 15 },
    { nome: "Peito de frango", categoria: "Carnes e aves", unidade: "kg", estoqueMinimo: 10 },
    { nome: "Leite integral", categoria: "Laticínios", unidade: "L", estoqueMinimo: 12 },
    { nome: "Cenoura", categoria: "Hortifrúti", unidade: "kg", estoqueMinimo: 8 }
  ];
  for (const alimento of exemplos) await salvarAlimento(alimento, usuario);
}
