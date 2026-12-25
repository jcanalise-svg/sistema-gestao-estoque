export function normalizarItensNota(itens) {
  if (!Array.isArray(itens) || itens.length > 200) {
    throw new Error("A nota pode ter até 200 itens.");
  }
  return itens.map((item, indice) => {
    const quantidadePrevista = Number(item.quantidadePrevista);
    if (!item.alimentoId || !Number.isFinite(quantidadePrevista) || quantidadePrevista <= 0 || quantidadePrevista > 1000000000) {
      throw new Error("Confira o alimento e a quantidade prevista de cada item.");
    }
    return {
      id: String(indice),
      alimentoId: String(item.alimentoId),
      alimentoNome: String(item.alimentoNome || "Alimento"),
      quantidadePrevista,
      quantidadeRecebida: 0,
      quantidadeAceita: 0
    };
  });
}

export function calcularConferencia(nota, linhas, observacao, usuario, dataHora = new Date().toISOString()) {
  if (nota.status === "concluida") throw new Error("Esta nota já foi concluída e não aceita novas conferências.");
  if (!nota.itens.length) throw new Error("Adicione alimentos à nota antes de conferir a entrega.");
  if (!Array.isArray(linhas) || linhas.length !== nota.itens.length) {
    throw new Error("Informe a conferência de todos os itens da nota.");
  }
  const idsConferidos = new Set(linhas.map((linha) => String(linha.itemId)));
  if (idsConferidos.size !== linhas.length || nota.itens.some((item) => !idsConferidos.has(String(item.id)))) {
    throw new Error("Cada item da nota deve aparecer uma única vez na conferência.");
  }

  const itensAtualizados = nota.itens.map((item, indice) => {
    const linha = linhas.find((registro) => String(registro.itemId) === String(item.id));
    if (!linha) throw new Error("Há um item da nota sem conferência.");
    const recebida = Number(linha.quantidadeRecebida);
    const aceita = Number(linha.quantidadeAceita);
    const restantePrevisto = Math.max(0, Number(item.quantidadePrevista) - Number(item.quantidadeRecebida || 0));
    if (!Number.isFinite(recebida) || recebida < 0 || recebida > 1000000000
      || !Number.isFinite(aceita) || aceita < 0 || aceita > recebida) {
      throw new Error(`Confira as quantidades recebida e aceita do item ${indice + 1}.`);
    }
    if (Number(item.quantidadeRecebida || 0) + recebida > 1000000000
      || Number(item.quantidadeAceita || 0) + aceita > 1000000000) {
      throw new Error(`A quantidade acumulada do item ${indice + 1} excede o limite permitido.`);
    }
    const motivo = String(linha.observacao || "").trim();
    if (motivo.length > 300) throw new Error(`O motivo do item ${indice + 1} excede 300 caracteres.`);
    if ((recebida !== restantePrevisto || aceita !== recebida) && !motivo) {
      throw new Error(`Registre o motivo da divergência no item ${indice + 1}.`);
    }
    if (aceita > 0 && (!linha.alimentoId || String(linha.alimentoId) !== String(item.alimentoId))) {
      throw new Error(`O alimento do lote do item ${indice + 1} não corresponde à nota.`);
    }
    return {
      ...item,
      quantidadeRecebida: Number(item.quantidadeRecebida || 0) + recebida,
      quantidadeAceita: Number(item.quantidadeAceita || 0) + aceita
    };
  });

  const itensConferencia = linhas.map((linha, indice) => {
    const item = nota.itens.find((registro) => String(registro.id) === String(linha.itemId));
    return {
      itemId: String(item.id),
      itemIndice: indice,
      alimentoId: item.alimentoId,
      alimentoNome: item.alimentoNome,
      quantidadePrevistaRestante: Math.max(0, Number(item.quantidadePrevista) - Number(item.quantidadeRecebida || 0)),
      quantidadeRecebida: Number(linha.quantidadeRecebida),
      quantidadeAceita: Number(linha.quantidadeAceita),
      lote: String(linha.lote || "").trim().slice(0, 80),
      validade: String(linha.validade || ""),
      dataFabricacao: String(linha.dataFabricacao || ""),
      observacao: String(linha.observacao || "").trim()
    };
  });
  const concluida = itensAtualizados.every((item) => item.quantidadeRecebida >= item.quantidadePrevista);
  return {
    itens: itensAtualizados,
    status: concluida ? "concluida" : "parcial",
    conferencia: {
      dataHora,
      responsavelUid: usuario.uid,
      responsavelNome: String(usuario.nome || usuario.email || "Usuário").slice(0, 120),
      observacao: String(observacao || "").trim().slice(0, 300),
      itens: itensConferencia
    }
  };
}
