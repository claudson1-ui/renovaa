import { addDays, getTodayLocal } from './finance';

export const r2 = (n) => Math.round((Number(n) || 0) * 100) / 100;
const same = (a, b) => Math.abs(a - b) < 0.005;

// Quanto o lançamento mexe no caixa: entrada soma, o resto tira
export const effect = (t) => (t.tipo === 'receita' ? 1 : -1) * r2(t.valor);

// Aceita 1234,56 / 1.234,56 / 1234.56
export function parseMoney(s) {
  let v = String(s ?? '').replace(/[^\d.,-]/g, '');
  if (!v) return null;
  if (v.includes(',')) v = v.replace(/\./g, '').replace(',', '.');
  const n = Number(v);
  return Number.isFinite(n) ? r2(n) : null;
}

const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();

// diff = carteira (real) menos o que o painel mostra.
// Cada pista é uma explicação possível; nenhuma é certeza, o dono confere.
export function analisar({ transactions, diff, payables = [], receivables = [], fixed = [] }) {
  const out = { exatos: [], sinal: [], zeroMais: [], zeroMenos: [], duplicados: [], pares: [], contas: [], fixas: [], parcelas: [] };
  if (same(diff, 0)) return out;

  const tx = transactions.filter((t) => Number(t.valor) > 0);

  tx.forEach((t) => {
    const e = effect(t);
    if (same(e, -diff)) out.exatos.push(t);
    else if (same(e, -diff / 2)) out.sinal.push(t);
    if (same(r2(e * 0.9), -diff)) out.zeroMais.push(t);
    if (same(r2(e * 9), diff)) out.zeroMenos.push(t);
  });

  const groups = new Map();
  tx.forEach((t) => {
    const k = [t.data, t.tipo, r2(t.valor), norm(t.obra), norm(t.descricao)].join('|');
    groups.set(k, [...(groups.get(k) || []), t]);
  });
  groups.forEach((list) => {
    if (list.length > 1) {
      const extra = (list.length - 1) * effect(list[0]);
      out.duplicados.push({ list, explica: same(extra, -diff) });
    }
  });
  out.duplicados.sort((a, b) => Number(b.explica) - Number(a.explica) || (a.list[0].data < b.list[0].data ? 1 : -1));
  out.duplicados = out.duplicados.slice(0, 6);

  // Dois lançamentos recentes que juntos explicam a diferença
  const taken = new Set([...out.exatos, ...out.sinal].map((t) => t.id));
  const recent = tx.filter((t) => !taken.has(t.id) && t.data >= addDays(getTodayLocal(), -120)).slice(0, 150);
  for (let i = 0; i < recent.length && out.pares.length < 5; i += 1) {
    for (let j = i + 1; j < recent.length && out.pares.length < 5; j += 1) {
      if (same(effect(recent[i]) + effect(recent[j]), -diff)) out.pares.push([recent[i], recent[j]]);
    }
  }

  const alvo = Math.abs(diff);
  if (diff < 0) {
    out.contas = payables.filter((p) => p.falta > 0 && same(p.falta, alvo));
    out.fixas = fixed.filter((f) => f.ativa && f.state !== 'paga' && same(Number(f.valor), alvo));
  } else {
    out.parcelas = receivables.filter((r) => r.falta > 0 && same(r.falta, alvo));
  }
  return out;
}

export function totalPistas(a) {
  return a.exatos.length + a.sinal.length + a.zeroMais.length + a.zeroMenos.length + a.duplicados.length + a.pares.length + a.contas.length + a.fixas.length + a.parcelas.length;
}

export const STATUS_CONF = {
  bateu: 'Bateu',
  aberta: 'Diferença em aberto',
  ajustada: 'Saldo do painel acertado',
  lancada: 'Diferença lançada',
  resolvida: 'Resolvida',
};
