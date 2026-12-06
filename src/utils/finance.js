export const brl = (v) =>
  new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(Number(v) || 0);

export function getTodayLocal() {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function parseLocalDate(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d, 12, 0, 0);
}

// Retorna a data da segunda-feira daquela semana (YYYY-MM-DD)
export function getWeekStart(dateStr) {
  const d = parseLocalDate(dateStr);
  const day = d.getDay(); // 0 = Dom, 1 = Seg ... 6 = Sab
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function formatWeekLabel(mondayStr) {
  const start = parseLocalDate(mondayStr);
  const end = new Date(start);
  end.setDate(end.getDate() + 6);

  const fmt = (dt) =>
    `${String(dt.getDate()).padStart(2, '0')}/${String(dt.getMonth() + 1).padStart(2, '0')}`;

  const currentMonday = getWeekStart(getTodayLocal());
  const prefix = mondayStr === currentMonday ? 'Atual: ' : '';
  return `${prefix}${fmt(start)} a ${fmt(end)}/${end.getFullYear()}`;
}

export function formatDateBR(dateStr) {
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

export function calcStats(list, settings) {
  const reservaPct = Math.max(0, Math.min(50, Number(settings?.reserva_pct ?? 15)));
  let receita = 0;
  let contratado = 0;
  let ferramenta = 0;
  let operacional = 0;
  let fixa = 0;
  let s1 = 0;
  let s2 = 0;

  list.forEach((t) => {
    const val = Number(t.valor) || 0;
    if (t.tipo === 'receita') receita += val;
    if (t.tipo === 'contratado') contratado += val;
    if (t.tipo === 'ferramenta') ferramenta += val;
    if (t.tipo === 'operacional') operacional += val;
    if (t.tipo === 'fixa') fixa += val;
    if (t.tipo === 'retirada_s1') s1 += val;
    if (t.tipo === 'retirada_s2') s2 += val;
  });

  const gastosEmpresa = contratado + ferramenta + operacional + fixa;
  const lucro = receita - gastosEmpresa;
  const margem = receita > 0 ? (lucro / receita) * 100 : 0;
  const reservaValor = lucro > 0 ? lucro * (reservaPct / 100) : 0;
  const lucroDisponivel = Math.max(0, lucro - reservaValor);
  const porSocio = lucroDisponivel / 2;
  const totalRetirado = s1 + s2;
  const saldoRestanteSocios = lucroDisponivel - totalRetirado;

  return {
    receita,
    contratado,
    ferramenta,
    operacional,
    fixa,
    gastosEmpresa,
    lucro,
    margem,
    reservaValor,
    lucroDisponivel,
    porSocio,
    s1,
    s2,
    totalRetirado,
    saldoRestanteSocios,
    reservaPct,
  };
}

export function buildAlertsAndRecs(stats, settings, obrasList) {
  const alerts = [];
  const recs = [];

  const maxContPct = Number(settings?.alerta_contratados_pct ?? 42);
  const maxFerrPct = Number(settings?.alerta_ferramentas_pct ?? 14);
  const s1Name = settings?.socio1_nome || 'Sócio 1';
  const s2Name = settings?.socio2_nome || 'Sócio 2';

  const pctCont = stats.receita > 0 ? (stats.contratado / stats.receita) * 100 : 0;
  const pctFerr = stats.receita > 0 ? (stats.ferramenta / stats.receita) * 100 : 0;

  if (stats.lucro < 0) {
    alerts.push({
      level: 'red',
      text: `Prejuízo no período (${brl(stats.lucro)}). Os gastos da semana estão maiores que as entradas.`,
    });
  }

  if (pctCont > maxContPct) {
    alerts.push({
      level: 'red',
      text: `Contratados consumiram ${pctCont.toFixed(0)}% da receita (limite configurado: ${maxContPct}%).`,
    });
    recs.push(
      'Avaliem fechar as próximas etapas de massa corrida/pintura por m² (empreita) em vez de diária para travar o custo de mão de obra.'
    );
  }

  if (pctFerr > maxFerrPct) {
    alerts.push({
      level: 'amber',
      text: `Ferramentas e consumíveis atingiram ${pctFerr.toFixed(0)}% da receita (${brl(stats.ferramenta)}).`,
    });
    recs.push(
      'Diferenciem compra de máquina durável (usar Fundo da Empresa) de consumível (lixa, fita, rolo) e embutam uma taxa fixa de consumíveis no orçamento.'
    );
  }

  if (stats.totalRetirado > stats.lucroDisponivel && (stats.receita > 0 || stats.totalRetirado > 0)) {
    alerts.push({
      level: 'red',
      text: `Retiradas dos sócios (${brl(stats.totalRetirado)}) passaram do lucro disponível (${brl(stats.lucroDisponivel)}). Risco de comer caixa de obra futura!`,
    });
    recs.push('Segurar novos saques até entrar a próxima parcela de obra para recompor a reserva da Renova.');
  }

  if (Math.abs(stats.s1 - stats.s2) > 100) {
    alerts.push({
      level: 'amber',
      text: `Diferença nas retiradas: ${s1Name} sacou ${brl(stats.s1)} e ${s2Name} sacou ${brl(stats.s2)}.`,
    });
  }

  obrasList.forEach((o) => {
    if (o.receita > 0 && o.pctCusto > 70) {
      alerts.push({
        level: 'amber',
        text: `Obra "${o.nome}" já consumiu ${o.pctCusto.toFixed(0)}% do valor recebido só em custos diretos.`,
      });
    }
  });

  if (alerts.length === 0) {
    alerts.push({
      level: 'green',
      text: 'Tudo saudável! Custos com contratados, ferramentas e retiradas dentro dos limites.',
    });
  }

  if (stats.margem >= 35) {
    recs.push(
      `Margem forte (${stats.margem.toFixed(0)}%). Aproveitem a reserva de ${brl(stats.reservaValor)} para investir em equipamentos que reduzam diárias de ajudantes.`
    );
  } else if (stats.receita > 0 && stats.margem < 25) {
    recs.push(
      `Margem líquida em ${stats.margem.toFixed(1)}%. Revisem o preço cobrado por m² ou o tempo de execução nas próximas propostas.`
    );
  }

  if (recs.length === 0) {
    recs.push('Lancem todas as diárias e notas até sexta-feira às 17h antes de fazer a divisão semanal dos sócios.');
  }

  return { alerts, recs };
}

// ---------- Mês, despesas fixas e orçamentos ----------

export function getMonthKey(dateStr = getTodayLocal()) {
  return dateStr.slice(0, 7);
}

export function addDays(dateStr, n) {
  const d = parseLocalDate(dateStr);
  d.setDate(d.getDate() + n);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

export function daysBetween(aStr, bStr) {
  return Math.round((parseLocalDate(bStr) - parseLocalDate(aStr)) / 86400000);
}

// Vencimento da despesa neste mês (ajusta para meses curtos)
export function dueDateFor(dia, todayStr = getTodayLocal()) {
  const [y, m] = todayStr.split('-').map(Number);
  const last = new Date(y, m, 0).getDate();
  const d = Math.min(Number(dia), last);
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

// state: paga | vencida | proxima (vence em até 5 dias) | a-vencer | pausada
export function fixedStatus(fixed, transactions, todayStr = getTodayLocal()) {
  const month = getMonthKey(todayStr);
  return fixed.map((f) => {
    const payment = transactions.find((t) => t.fixed_id === f.id && t.data && t.data.startsWith(month));
    const due = dueDateFor(f.dia_vencimento, todayStr);
    const diff = daysBetween(todayStr, due);
    let state = 'a-vencer';
    if (!f.ativa) state = 'pausada';
    else if (payment) state = 'paga';
    else if (diff < 0) state = 'vencida';
    else if (diff <= 5) state = 'proxima';
    return { ...f, payment, due, diff, state };
  });
}

export function quoteTotals(q) {
  const itens = Array.isArray(q.itens) ? q.itens : [];
  const subtotal = itens.reduce((a, i) => a + (Number(i.qtd) || 0) * (Number(i.preco) || 0), 0);
  const desconto = Number(q.desconto) || 0;
  return { subtotal, desconto, total: Math.max(0, subtotal - desconto) };
}

const fmtQtd = (n) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(Number(n) || 0);
export { fmtQtd };

export const QUOTE_STATUS = {
  rascunho: { label: 'Rascunho', color: '#8FA3C7' },
  enviado: { label: 'Enviado', color: '#2457C5' },
  aprovado: { label: 'Aprovado', color: '#1F7A4D' },
  recusado: { label: 'Recusado', color: '#B42318' },
};

export function quoteWhatsAppText(q) {
  const { subtotal, desconto, total } = quoteTotals(q);
  const itens = Array.isArray(q.itens) ? q.itens : [];
  const linhas = itens
    .map((i) => `- ${i.descricao}: ${fmtQtd(i.qtd)} ${i.unidade} x ${brl(i.preco)} = ${brl((Number(i.qtd) || 0) * (Number(i.preco) || 0))}`)
    .join('\n');
  return (
    `*ORÇAMENTO Nº ${q.id} — RENOVA*\n` +
    `Cliente: ${q.cliente}\n` +
    (q.obra ? `Obra: ${q.obra}\n` : '') +
    `\n${linhas}\n\n` +
    (desconto > 0 ? `Subtotal: ${brl(subtotal)}\nDesconto: -${brl(desconto)}\n` : '') +
    `*TOTAL: ${brl(total)}*\n` +
    (q.prazo ? `\nPrazo: ${q.prazo}` : '') +
    (q.pagamento ? `\nPagamento: ${q.pagamento}` : '') +
    (q.validade ? `\nVálido até ${formatDateBR(q.validade)}` : '') +
    (q.observacoes ? `\n\n${q.observacoes}` : '')
  );
}
