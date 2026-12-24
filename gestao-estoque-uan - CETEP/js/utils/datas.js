/* Conversões e cálculos de datas sem dependências externas. */
export function paraData(valor) {
  if (!valor) return null;
  if (valor instanceof Date) return Number.isNaN(valor.getTime()) ? null : valor;
  if (typeof valor.toDate === "function") return valor.toDate();
  if (typeof valor === "string" && /^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    const [ano, mes, dia] = valor.split("-").map(Number);
    const dataLocal = new Date(ano, mes - 1, dia);
    return dataLocal.getFullYear() === ano && dataLocal.getMonth() === mes - 1 && dataLocal.getDate() === dia ? dataLocal : null;
  }
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? null : data;
}

export function formatarData(valor) {
  const data = paraData(valor);
  return data ? new Intl.DateTimeFormat("pt-BR").format(data) : "—";
}

export function diasAte(dataAlvo, referencia = new Date()) {
  const alvo = paraData(dataAlvo);
  if (!alvo) return null;
  const inicioAlvo = Date.UTC(alvo.getFullYear(), alvo.getMonth(), alvo.getDate());
  const inicioRef = Date.UTC(referencia.getFullYear(), referencia.getMonth(), referencia.getDate());
  return Math.floor((inicioAlvo - inicioRef) / 86400000);
}

export function dataParaInput(valor) {
  const data = paraData(valor);
  if (!data) return "";
  const ajuste = new Date(data.getTime() - data.getTimezoneOffset() * 60000);
  return ajuste.toISOString().slice(0, 10);
}
