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

// Soma meses sem estourar o fim do mês (31/08 + 6 meses = 28/02)
export function addMonths(dateStr, n) {
  const d = parseLocalDate(dateStr);
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + n);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// O sócio está ausente se o período (ref.start..ref.end, ou hoje) encosta no intervalo de ausência.
// Passada a data de volta, ele volta sozinho.
export function socioAusente(settings, n, ref) {
  const desde = settings?.[`socio${n}_ausente_desde`];
  if (!desde) return false;
  const volta = settings?.[`socio${n}_volta`];
  const today = getTodayLocal();
  const start = ref?.start || today;
  const end = ref?.end || today;
  return desde <= end && (!volta || volta > start);
}

export function calcStats(list, settings, ref) {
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
  const aus1 = socioAusente(settings, 1, ref);
  const aus2 = socioAusente(settings, 2, ref);
  const modo = settings?.ausente_modo === 'repassar' ? 'repassar' : 'guardar';
  const ativos = (aus1 ? 0 : 1) + (aus2 ? 0 : 1);
  let cota1 = lucroDisponivel / 2;
  let cota2 = lucroDisponivel / 2;
  if (ativos === 1) {
    // um ausente: a parte dele fica guardada na empresa ou vai toda para quem ficou
    if (modo === 'repassar') {
      cota1 = aus1 ? 0 : lucroDisponivel;
      cota2 = aus2 ? 0 : lucroDisponivel;
    }
  } else if (ativos === 0 && modo === 'repassar') {
    cota1 = 0;
    cota2 = 0;
  }
  const porSocio = ativos === 2 ? lucroDisponivel / 2 : ativos === 1 ? (aus1 ? cota2 : cota1) : 0;
  const totalRetirado = s1 + s2;
  const livre1 = cota1 - s1;
  const livre2 = cota2 - s2;
  // ausente nunca "libera" dinheiro; só pesa se já tiver sacado além da parte dele
  const saldoRestanteSocios = (aus1 ? Math.min(0, livre1) : livre1) + (aus2 ? Math.min(0, livre2) : livre2);
  const guardado = (aus1 ? Math.max(0, livre1) : 0) + (aus2 ? Math.max(0, livre2) : 0);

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
    aus1,
    aus2,
    cota1,
    cota2,
    guardado,
    modo,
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

  if (stats.saldoRestanteSocios < -0.004 && (stats.receita > 0 || stats.totalRetirado > 0)) {
    alerts.push({
      level: 'red',
      text: `Retiradas dos sócios (${brl(stats.totalRetirado)}) passaram do lucro disponível (${brl(stats.lucroDisponivel - stats.guardado)}). Risco de comer caixa de obra futura!`,
    });
    recs.push('Segurar novos saques até entrar a próxima parcela de obra para recompor a reserva da Renova.');
  }

  if (!stats.aus1 && !stats.aus2 && Math.abs(stats.s1 - stats.s2) > 100) {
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

// ---------- Contas a pagar (com pagamento parcial) ----------

const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

// state: quitada | vencida | proxima (até 3 dias) | aberta
export function payableProgress(p, transactions, todayStr = getTodayLocal()) {
  const pagamentos = transactions
    .filter((t) => t.payable_id === p.id)
    .sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.id - a.id));
  const pago = r2(pagamentos.reduce((a, t) => a + Number(t.valor || 0), 0));
  const total = r2(p.valor_total);
  const falta = Math.max(0, r2(total - pago));
  const pct = total > 0 ? Math.min(100, (pago / total) * 100) : 0;
  const diff = p.vencimento ? daysBetween(todayStr, p.vencimento) : null;
  let state = 'aberta';
  if (falta <= 0) state = 'quitada';
  else if (diff !== null && diff < 0) state = 'vencida';
  else if (diff !== null && diff <= 3) state = 'proxima';
  return { ...p, pagamentos, pago, total, falta, pct, diff, state };
}

// Caixa: o que existe hoje, o que já está comprometido e o que dá pra retirar sem ficar no vermelho
export function calcCaixa({ transactions, settings, payables, fixed, obrasList }) {
  const saldoInicial = Number(settings.saldo_inicial) || 0;
  let entradas = 0;
  let saidas = 0;
  transactions.forEach((t) => {
    const v = Number(t.valor) || 0;
    if (t.tipo === 'receita') entradas += v;
    else saidas += v;
  });
  const caixa = saldoInicial + entradas - saidas;

  const contas = payables.map((p) => payableProgress(p, transactions));
  const aPagarContas = contas.reduce((a, p) => a + p.falta, 0);
  const fx = fixedStatus(fixed, transactions);
  const aPagarFixas = fx.filter((f) => f.ativa && f.state !== 'paga').reduce((a, f) => a + Number(f.valor), 0);
  const fixasMes = fixed.filter((f) => f.ativa).reduce((a, f) => a + Number(f.valor), 0);

  const aPagar = aPagarContas + aPagarFixas;
  const sobra = caixa - aPagar;
  const reservaMeses = Number(settings.reserva_meses);
  const reservaMin = fixasMes * (Number.isFinite(reservaMeses) ? reservaMeses : 1);
  const retiradaSegura = Math.max(0, sobra - reservaMin);
  const aReceber = (obrasList || []).reduce((a, o) => a + (o.aReceber || 0), 0);

  const since = addDays(getTodayLocal(), -28);
  const gasto4sem = transactions
    .filter((t) => t.tipo !== 'receita' && !String(t.tipo).startsWith('retirada') && t.data >= since)
    .reduce((a, t) => a + Number(t.valor || 0), 0);
  const gastoSemanal = gasto4sem / 4;
  const folegoSemanas = gastoSemanal > 0 ? Math.max(0, sobra) / gastoSemanal : null;

  return {
    caixa, aPagarContas, aPagarFixas, aPagar, sobra, reservaMin,
    reservaMeses: Number.isFinite(reservaMeses) ? reservaMeses : 1,
    retiradaSegura, aReceber, folegoSemanas, saldoInicial,
  };
}

// Próxima data de vencimento de uma despesa fixa (este mês ou o próximo)
export function nextDueDate(dia, todayStr = getTodayLocal()) {
  const thisMonth = dueDateFor(dia, todayStr);
  if (thisMonth >= todayStr) return thisMonth;
  const [y, m] = todayStr.split('-').map(Number);
  const first = new Date(y, m, 1);
  const nextRef = `${first.getFullYear()}-${String(first.getMonth() + 1).padStart(2, '0')}-01`;
  return dueDateFor(dia, nextRef);
}

// ---------- Parcelas a receber (com recebimento parcial e cobrança) ----------

// state: recebida | atrasada | proxima (até 3 dias) | aberta
export function receivableProgress(r, transactions, todayStr = getTodayLocal()) {
  const recebimentos = transactions
    .filter((t) => t.receivable_id === r.id)
    .sort((a, b) => (a.data < b.data ? 1 : a.data > b.data ? -1 : b.id - a.id));
  const recebido = r2(recebimentos.reduce((a, t) => a + Number(t.valor || 0), 0));
  const total = r2(r.valor);
  const falta = Math.max(0, r2(total - recebido));
  const pct = total > 0 ? Math.min(100, (recebido / total) * 100) : 0;
  const diff = r.vencimento ? daysBetween(todayStr, r.vencimento) : null;
  let state = 'aberta';
  if (falta <= 0) state = 'recebida';
  else if (diff !== null && diff < 0) state = 'atrasada';
  else if (diff !== null && diff <= 3) state = 'proxima';
  return { ...r, recebimentos, recebido, total, falta, pct, diff, state };
}

// Divide o valor do orçamento em entrada + parcelas, sem perder centavos
export function splitInstallments({ total, entradaPct, n, firstDate, intervalDays }) {
  const cents = Math.round((Number(total) || 0) * 100);
  const count = Math.max(1, Math.min(24, Math.floor(Number(n) || 1)));
  const pct = Math.max(0, Math.min(100, Number(entradaPct) || 0));
  const entrada = pct >= 100 ? cents : Math.round((cents * pct) / 100);
  const resto = cents - entrada;
  const out = [];
  if (entrada > 0) out.push({ descricao: 'Entrada', valor: entrada / 100, vencimento: firstDate });
  if (resto > 0) {
    const base = Math.floor(resto / count);
    const gap = Number(intervalDays) || 30;
    for (let i = 0; i < count; i += 1) {
      const v = i === count - 1 ? resto - base * (count - 1) : base;
      const steps = entrada > 0 ? i + 1 : i;
      out.push({
        descricao: count === 1 ? 'Parcela única' : `Parcela ${i + 1}/${count}`,
        valor: v / 100,
        vencimento: addDays(firstDate, steps * gap),
      });
    }
  }
  return out;
}

// Número do cliente para o link do WhatsApp (assume Brasil quando vier sem o 55)
export function whatsappNumber(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (d.startsWith('00')) d = d.slice(2);
  if (d.length < 10) return null;
  if (d.length <= 11) d = `55${d}`;
  return d;
}

export function whatsappLink(phone, text) {
  const n = whatsappNumber(phone);
  return n ? `https://wa.me/${n}?text=${encodeURIComponent(text)}` : null;
}

export function cobrancaText(r) {
  const nome = String(r.cliente || '').trim().split(/\s+/)[0] || 'tudo bem';
  const obra = r.obra && r.obra !== 'Geral / Empresa' ? ` da obra ${r.obra}` : '';
  const parcial = r.recebido > 0 ? ` (já recebemos ${brl(r.recebido)}, restam ${brl(r.falta)})` : '';
  const alvo = `pagamento (${r.descricao})${obra}, no valor de ${brl(r.recebido > 0 ? r.total : r.falta)}${parcial}`;
  if (r.state === 'atrasada') {
    return (
      `Olá, ${nome}! Tudo bem? Aqui é da Renova.\n\n` +
      `Passando para lembrar do ${alvo}, que venceu em ${formatDateBR(r.vencimento)}.\n\n` +
      `Pode nos avisar quando conseguir fazer o pagamento? Se já pagou, é só me mandar o comprovante que eu dou baixa. Obrigado!`
    );
  }
  const quando = !r.vencimento ? '' : r.diff === 0 ? ' que vence hoje' : ` que vence em ${formatDateBR(r.vencimento)}`;
  return (
    `Olá, ${nome}! Tudo bem? Aqui é da Renova.\n\n` +
    `Só um lembrete amigável do ${alvo}${quando}.\n\n` +
    `Qualquer dúvida, é só chamar. Obrigado!`
  );
}

// ---------- Margem do orçamento (custo estimado x real) ----------

// Margem prevista de um orçamento; null quando não há custo estimado informado
export function quoteMargin(q) {
  const custo = Number(q.custo_estimado);
  if (q.custo_estimado === null || q.custo_estimado === undefined || q.custo_estimado === '' || !Number.isFinite(custo)) return null;
  const total = quoteTotals(q).total;
  const lucro = total - custo;
  return { total, custo, lucro, pct: total > 0 ? (lucro / total) * 100 : 0 };
}

// Compara o que foi gasto de verdade na obra com o que o orçamento previa
export function obraMargin(o) {
  if (!o.estimado || o.estimado <= 0 || !o.baseEst) return null;
  const usado = (o.custo / o.estimado) * 100;
  const prevista = ((o.baseEst - o.estimado) / o.baseEst) * 100;
  const real = ((o.baseEst - o.custo) / o.baseEst) * 100;
  let state = 'ok';
  if (o.custo > o.estimado) state = 'estourou';
  else if (usado >= 90) state = 'perto';
  return { usado, prevista, real, estouro: Math.max(0, o.custo - o.estimado), state };
}

// ---------- Diárias dos funcionários ----------

export function weekDays(mondayStr) {
  return Array.from({ length: 7 }, (_, i) => addDays(mondayStr, i));
}

const DOW = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
export const dowLabel = (i) => DOW[i];

export const fmtDias = (n) => {
  const v = Number(n) || 0;
  const txt = new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 1 }).format(v);
  return `${txt} ${v <= 1 ? 'dia' : 'dias'}`;
};

// Resumo da semana por funcionário: dias por data, total e quanto ainda não foi fechado
export function weekByWorker(workers, logs, mondayStr) {
  const days = weekDays(mondayStr);
  const inWeek = logs.filter((l) => l.data >= days[0] && l.data <= days[6]);
  return workers.map((w) => {
    const mine = inWeek.filter((l) => l.worker_id === w.id);
    const dias = r2(mine.reduce((a, l) => a + Number(l.qtd), 0));
    const valor = r2(mine.reduce((a, l) => a + Number(l.qtd) * Number(l.valor_diaria), 0));
    const abertos = mine.filter((l) => !l.payable_id);
    const obras = {};
    mine.forEach((l) => {
      obras[l.obra] = r2((obras[l.obra] || 0) + Number(l.qtd));
    });
    return { worker: w, logs: mine, dias, valor, abertos, obras };
  });
}

// Agrupa os dias ainda não fechados por funcionário e obra: cada grupo vira uma conta a pagar
export function groupForClosing(workers, logs, mondayStr, todayStr = getTodayLocal()) {
  const days = weekDays(mondayStr);
  const sat = days[5];
  const vencimento = sat < todayStr ? todayStr : sat;
  const fmt = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const map = {};
  logs
    .filter((l) => !l.payable_id && l.data >= days[0] && l.data <= days[6])
    .forEach((l) => {
      const k = `${l.worker_id}|${l.obra}`;
      if (!map[k]) map[k] = { workerId: l.worker_id, obra: l.obra, dias: 0, valor: 0, logIds: [] };
      map[k].dias = r2(map[k].dias + Number(l.qtd));
      map[k].valor = r2(map[k].valor + Number(l.qtd) * Number(l.valor_diaria));
      map[k].logIds.push(l.id);
    });
  return Object.values(map)
    .map((g) => {
      const w = workers.find((x) => x.id === g.workerId);
      return {
        ...g,
        nome: w ? w.nome : 'Funcionário',
        descricao: `Diárias de ${fmt(days[0])} a ${fmt(days[6])} (${fmtDias(g.dias)})`,
        vencimento,
      };
    })
    .sort((a, b) => a.nome.localeCompare(b.nome) || a.obra.localeCompare(b.obra));
}

export function weekSummaryText(rows, mondayStr) {
  const days = weekDays(mondayStr);
  const fmt = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const linhas = rows.filter((r) => r.dias > 0).map((r) => `- ${r.worker.nome}: ${fmtDias(r.dias)} = ${brl(r.valor)}`);
  const total = rows.reduce((a, r) => a + r.valor, 0);
  return `*DIÁRIAS RENOVA — ${fmt(days[0])} a ${fmt(days[6])}*\n\n${linhas.join('\n')}\n\n*TOTAL: ${brl(total)}*`;
}

// ---------- Funil de clientes (prospecção) ----------

export const LEAD_STATUS = {
  novo: { label: 'Novo', color: '#8FA3C7' },
  contatado: { label: 'Contatado', color: '#2457C5' },
  respondeu: { label: 'Respondeu', color: '#F5B800' },
  orcamento: { label: 'Orçamento enviado', color: '#3D5A99' },
  fechado: { label: 'Fechou', color: '#1F7A4D' },
  perdido: { label: 'Perdido', color: '#B42318' },
};

export const LEAD_ORIGENS = ['Instagram', 'Indicação', 'Arquiteto ou engenheiro', 'Imobiliária', 'Loja de tinta', 'Construtora', 'Condomínio', 'Outro'];

const firstName = (n) => String(n || '').trim().split(/\s+/)[0] || '';

export function instagramHandle(v) {
  let h = String(v || '').trim();
  if (!h) return '';
  h = h.replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/^@/, '');
  return h.split(/[/?#\s]/)[0];
}

export const instagramProfile = (v) => (instagramHandle(v) ? `https://instagram.com/${instagramHandle(v)}` : null);
export const instagramDM = (v) => (instagramHandle(v) ? `https://ig.me/m/${instagramHandle(v)}` : null);

// Estado do retorno: hoje | atrasado | futuro | null
export function leadDue(l, todayStr = getTodayLocal()) {
  if (!l.proximo_contato || l.status === 'fechado' || l.status === 'perdido') return null;
  if (l.proximo_contato < todayStr) return 'atrasado';
  if (l.proximo_contato === todayStr) return 'hoje';
  return 'futuro';
}

// Próxima mensagem da cadência para este contato, com o que muda depois de enviada.
// Retorna null quando não há mensagem automática (aguardando resposta, perdido, etc.).
export function leadMessage(l, quote, todayStr = getTodayLocal()) {
  const nome = firstName(l.nome);
  const oi = nome ? `Oi, ${nome}!` : 'Oi!';
  if (l.status === 'novo') {
    if (l.tipo === 'parceiro') {
      return {
        label: 'Primeiro contato',
        text: `${oi} Aqui é da Renova, empresa de pintura e acabamento aqui da região. Vi o trabalho de vocês e gostei muito do acabamento. Quando tiverem cliente precisando de pintura ou massa corrida, posso mandar um orçamento rápido, sem compromisso? Posso te mostrar alguns trabalhos nossos se fizer sentido.`,
        next: { status: 'contatado', etapa: 1, dias: 3 },
      };
    }
    return {
      label: 'Primeiro contato',
      text: `${oi} Tudo bem? Aqui é da Renova, empresa de pintura e acabamento. Para te passar um valor certo, me conta rapidinho: 1) é pintura interna, externa ou os dois? 2) qual o tamanho aproximado (m² ou número de cômodos)? 3) tem massa corrida ou textura para fazer? 4) para quando você precisa? Se puder mandar umas fotos, ajuda muito.`,
      next: { status: 'contatado', etapa: 1, dias: 3 },
    };
  }
  if (l.status === 'contatado') {
    if (l.etapa >= 3) return null;
    return {
      label: l.etapa >= 2 ? 'Último retorno' : 'Retorno',
      text: `${oi} Passando para saber se você conseguiu ver minha mensagem. Se ainda não for o momento, sem problema, fico à disposição. Qualquer dúvida sobre valor ou prazo, é só chamar.`,
      next: { status: 'contatado', etapa: l.etapa + 1, dias: 7 },
    };
  }
  if (l.status === 'orcamento') {
    if (l.etapa >= 3) return null;
    const num = quote ? ` nº ${quote.id}` : '';
    const val = quote?.validade ? ` vale até ${formatDateBR(quote.validade)}` : ' ainda está valendo';
    return {
      label: 'Cobrar resposta do orçamento',
      text: `${oi} O orçamento${num}${val}. Se quiser, consigo reservar a agenda da equipe para a data que você precisar. Quer que eu segure?`,
      next: { status: 'orcamento', etapa: l.etapa + 1, dias: 7 },
    };
  }
  if (l.status === 'fechado' && l.etapa < 9) {
    return {
      label: 'Pedir indicação',
      text: `${oi} Obrigado pela confiança! Se você conhecer alguém que precise de pintura ou reforma, ficamos muito agradecidos pela indicação. Posso te marcar nos stories com o antes e depois? Se preferir não, sem problema.`,
      next: { status: 'fechado', etapa: 9, dias: null },
    };
  }
  return null;
}

// "Nome, @insta, telefone" por linha, em qualquer ordem
export function parseLeadLines(text) {
  return String(text || '')
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const parts = line.split(/[,;\t|]/).map((p) => p.trim()).filter(Boolean);
      let nome = '';
      let instagram = '';
      let telefone = '';
      parts.forEach((p) => {
        if (/instagram\.com\//i.test(p) || p.startsWith('@')) instagram = instagramHandle(p);
        else if (p.replace(/\D/g, '').length >= 10 && /^[\d\s()+-]+$/.test(p)) telefone = p;
        else if (!nome) nome = p;
      });
      return { nome, instagram, telefone };
    })
    .filter((x) => x.nome);
}

// Resumo do dia para mandar no grupo da equipe (só tarefas, sem saldo de caixa nem pagamentos de funcionários)
export function dailySummaryText({ leads, receivables, quotes, transactions, todayStr = getTodayLocal() }) {
  const fmt = (d) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;
  const retornos = leads.filter((l) => ['hoje', 'atrasado'].includes(leadDue(l, todayStr)));
  const rec = receivables
    .map((r) => receivableProgress(r, transactions, todayStr))
    .filter((r) => r.state === 'atrasada' || (r.state === 'proxima' && r.diff <= 3))
    .sort((a, b) => (a.diff ?? 0) - (b.diff ?? 0));
  const orcs = quotes.filter((q) => q.status === 'enviado' && q.validade && q.validade < todayStr);
  const blocos = [`*RENOVA, ${fmt(todayStr)}*`];
  if (retornos.length) {
    blocos.push(
      `*Clientes para retornar*\n` +
        retornos
          .slice(0, 10)
          .map((l) => `- ${l.nome}${l.instagram ? ` (@${instagramHandle(l.instagram)})` : ''}${leadDue(l, todayStr) === 'atrasado' ? ', atrasado' : ''}`)
          .join('\n')
    );
  }
  if (rec.length) {
    blocos.push(
      `*Para cobrar*\n` +
        rec
          .slice(0, 10)
          .map((r) => `- ${r.cliente}: ${brl(r.falta)} (${r.descricao}) ${r.state === 'atrasada' ? `atrasado há ${Math.abs(r.diff)} d` : r.diff === 0 ? 'vence hoje' : `vence ${fmt(r.vencimento)}`}`)
          .join('\n')
    );
  }
  if (orcs.length) {
    blocos.push(`*Orçamentos sem resposta (validade vencida)*\n` + orcs.slice(0, 8).map((q) => `- Nº ${q.id}, ${q.cliente}`).join('\n'));
  }
  if (blocos.length === 1) blocos.push('Nada pendente hoje. Bom trabalho!');
  return blocos.join('\n\n');
}

// Link do WhatsApp sem número: o app deixa escolher o grupo e já vem com o texto
export function whatsappShareLink(text) {
  return `https://wa.me/?text=${encodeURIComponent(String(text).slice(0, 3500))}`;
}

// Agenda completa: retornos, recebimentos, pagamentos, validade de orçamento e despesas fixas
export function agendaEvents({ leads, receivables, payables, quotes, fixed, transactions, todayStr = getTodayLocal() }) {
  const ev = [];
  const noDia = (d) => (d < todayStr ? todayStr : d);
  leads.forEach((l) => {
    if (leadDue(l, todayStr) === null) return;
    ev.push({
      uid: `lead-${l.id}`,
      title: `Retornar: ${l.nome}`,
      date: noDia(l.proximo_contato),
      desc: [l.instagram && `Instagram: @${instagramHandle(l.instagram)}`, l.telefone && `Telefone: ${l.telefone}`, l.observacoes].filter(Boolean).join('\n'),
      alarms: ['PT9H'],
    });
  });
  receivables.forEach((r) => {
    const p = receivableProgress(r, transactions, todayStr);
    if (p.falta <= 0 || !p.vencimento) return;
    ev.push({ uid: `receber-${p.id}`, title: `Receber de ${p.cliente}: ${brl(p.falta)}`, date: noDia(p.vencimento), desc: p.descricao });
  });
  payables.forEach((x) => {
    const p = payableProgress(x, transactions, todayStr);
    if (p.falta <= 0 || !p.vencimento) return;
    ev.push({ uid: `conta-${p.id}`, title: `Pagar ${p.beneficiario}: falta ${brl(p.falta)}`, date: noDia(p.vencimento), desc: p.descricao });
  });
  quotes
    .filter((q) => q.status === 'enviado' && q.validade && q.validade >= todayStr)
    .forEach((q) => ev.push({ uid: `orc-${q.id}`, title: `Orçamento nº ${q.id} vence: ${q.cliente}`, date: q.validade, desc: 'Cobrar resposta do cliente.' }));
  fixed
    .filter((f) => f.ativa)
    .forEach((f) => {
      const dia = Number(f.dia_vencimento);
      ev.push({
        uid: `fixa-${f.id}`,
        title: `Vence: ${f.nome} (${brl(f.valor)})`,
        date: nextDueDate(dia, todayStr),
        desc: 'Despesa fixa da Renova. Marque como paga no painel.',
        rrule: dia > 28 ? 'FREQ=MONTHLY;BYMONTHDAY=-1' : `FREQ=MONTHLY;BYMONTHDAY=${dia}`,
      });
    });
  return ev;
}
