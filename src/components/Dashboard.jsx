import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import Brand from './Brand';
import { Icon } from './ui';
import { TxSheet, SettingsSheet, FixedSheet, PayableSheet, PaySheet, ReceivableSheet, ReceiveSheet, InstallmentsSheet, WorkerSheet, CloseWeekSheet, LeadSheet, BulkLeadSheet } from './Sheets';
import QuoteEditor, { emptyQuote, quoteToDraft } from './QuoteEditor';
import QuoteSheet from './QuoteSheet';
import ResumoView, { COLORS } from '../views/ResumoView';
import LancamentosView from '../views/LancamentosView';
import VendasView from '../views/VendasView';
import ContasView from '../views/ContasView';
import MaisView from '../views/MaisView';
import ObrasHub from '../views/ObrasHub';
import ContestadorView from '../views/ContestadorView';
import { downloadICS } from '../utils/ics';
import {
  addDays,
  brl,
  buildAlertsAndRecs,
  calcCaixa,
  calcStats,
  payableProgress,
  receivableProgress,
  splitInstallments,
  fixedStatus,
  formatWeekLabel,
  getMonthKey,
  getTodayLocal,
  getWeekStart,
  quoteTotals,
  quoteWhatsAppText,
  obraMargin,
  getWeekStart as weekStartOf,
  LEAD_STATUS,
  LEAD_ORIGENS,
  leadDue,
  parseLeadLines,
  dailySummaryText,
  whatsappShareLink,
  agendaEvents,
} from '../utils/finance';

const EMPTY_FORM = { id: null, data: getTodayLocal(), tipo: 'receita', obra: '', descricao: '', valor: '' };
const EMPTY_FIXED = { id: null, nome: '', valor: '', dia_vencimento: 5, ativa: true };
const EMPTY_RECEIVABLE = { id: null, cliente: '', telefone: '', descricao: '', valor: '', vencimento: '', obra: '', quote_id: null };
const EMPTY_LEAD = { id: null, nome: '', tipo: 'cliente', instagram: '', telefone: '', origem: '', proximo_contato: '', status: 'novo', observacoes: '' };
const EMPTY_WORKER = { id: null, nome: '', valor_diaria: '', ativo: true };
const EMPTY_PAYABLE = { id: null, beneficiario: '', descricao: '', tipo: 'contratado', obra: '', valor_total: '', vencimento: '' };

const TABS = [
  { id: 'resumo', label: 'Resumo', icon: 'home' },
  { id: 'lancamentos', label: 'Extrato', icon: 'list' },
  { id: 'orcamentos', label: 'Vendas', icon: 'doc' },
  { id: 'contas', label: 'Contas', icon: 'cal' },
  { id: 'obras', label: 'Obras', icon: 'obra' },
  { id: 'mais', label: 'Mais', icon: 'more' },
];
const TAB_IDS = TABS.map((t) => t.id);
const readTab = () => {
  let h = window.location.hash.replace('#', '');
  if (h === 'fixas') h = 'contas';
  return TAB_IDS.includes(h) ? h : 'resumo';
};

function weekText(monday) {
  const label = formatWeekLabel(monday);
  return label.startsWith('Atual: ') ? `Semana atual, ${label.replace('Atual: ', '')}` : `Semana de ${label}`;
}

function periodTextOf(period) {
  if (period === 'TODAS') return 'Todas as semanas';
  if (period === 'MES') return `Este mês, ${new Date().toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}`;
  return weekText(period);
}

const isMissing = (e) => e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || ''));

export default function Dashboard({ session }) {
  const [transactions, setTransactions] = useState([]);
  const [fixed, setFixed] = useState([]);
  const [quotes, setQuotes] = useState([]);
  const [payables, setPayables] = useState([]);
  const [receivables, setReceivables] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [leads, setLeads] = useState([]);
  const [vendasSide, setVendasSide] = useState('orcamentos');
  const [leadOpen, setLeadOpen] = useState(false);
  const [leadForm, setLeadForm] = useState(EMPTY_LEAD);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkForm, setBulkForm] = useState({ texto: '', tipo: 'parceiro', origem: '' });
  const [dailyLogs, setDailyLogs] = useState([]);
  const [settings, setSettings] = useState({
    id: 1,
    reserva_pct: 15,
    socio1_nome: 'Sócio 1',
    socio2_nome: 'Sócio 2',
    alerta_contratados_pct: 42,
    alerta_ferramentas_pct: 14,
  });
  const [missing, setMissing] = useState({ m2: false, m3: false, m4: false, m6: false, m7: false });
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState(readTab);
  const [period, setPeriod] = useState(getWeekStart(getTodayLocal()));
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  const [txOpen, setTxOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [maisPage, setMaisPage] = useState(null);
  const [fixedOpen, setFixedOpen] = useState(false);
  const [fixedForm, setFixedForm] = useState(EMPTY_FIXED);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [quoteDraft, setQuoteDraft] = useState(emptyQuote);
  const [viewQuote, setViewQuote] = useState(null);
  const [payableOpen, setPayableOpen] = useState(false);
  const [payableForm, setPayableForm] = useState(EMPTY_PAYABLE);
  const [payOpen, setPayOpen] = useState(false);
  const [payTarget, setPayTarget] = useState(null);
  const [payForm, setPayForm] = useState({ valor: '', data: getTodayLocal() });
  const [workerOpen, setWorkerOpen] = useState(false);
  const [workerForm, setWorkerForm] = useState(EMPTY_WORKER);
  const [closeData, setCloseData] = useState(null);
  const busyDays = useRef(new Set());
  const [recOpen, setRecOpen] = useState(false);
  const [recForm, setRecForm] = useState(EMPTY_RECEIVABLE);
  const [receiveOpen, setReceiveOpen] = useState(false);
  const [receiveTarget, setReceiveTarget] = useState(null);
  const [receiveForm, setReceiveForm] = useState({ valor: '', data: getTodayLocal() });
  const [instOpen, setInstOpen] = useState(false);
  const [instForm, setInstForm] = useState({ quote_id: '', entradaPct: 30, n: 3, first: getTodayLocal(), interval: '30' });

  const say = (type, text) => setNotice({ type, text });

  useEffect(() => {
    if (!notice) return undefined;
    const t = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(t);
  }, [notice]);

  useEffect(() => {
    const on = () => setTab(readTab());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);

  const go = useCallback((id) => {
    let target = id;
    if (id === 'clientes') {
      setVendasSide('clientes');
      target = 'orcamentos';
    }
    setMaisPage(null);
    window.location.hash = target;
    setTab(target);
    window.scrollTo(0, 0);
  }, []);

  async function fetchAll() {
    setLoading(true);
    const [tx, st, fx, qt, pb, rc, wk, dl, ld] = await Promise.all([
      supabase.from('transactions').select('*').order('data', { ascending: false }).order('id', { ascending: false }),
      supabase.from('app_settings').select('*').eq('id', 1).single(),
      supabase.from('fixed_expenses').select('*').order('dia_vencimento').order('nome'),
      supabase.from('quotes').select('*').order('id', { ascending: false }),
      supabase.from('payables').select('*').order('id', { ascending: false }),
      supabase.from('receivables').select('*').order('vencimento', { ascending: true, nullsFirst: false }).order('id'),
      supabase.from('workers').select('*').order('nome'),
      supabase.from('daily_logs').select('*').order('data'),
      supabase.from('leads').select('*').order('id', { ascending: false }),
    ]);

    if (tx.error) say('error', 'Não foi possível carregar os lançamentos: ' + tx.error.message);
    else setTransactions(tx.data || []);
    if (st.data) setSettings(st.data);
    setMissing({ m2: Boolean(isMissing(fx.error) || isMissing(qt.error)), m3: Boolean(isMissing(pb.error)), m4: Boolean(isMissing(rc.error)), m6: Boolean(isMissing(wk.error) || isMissing(dl.error)), m7: Boolean(isMissing(ld.error)) });
    if (!ld.error) setLeads(ld.data || []);
    if (!wk.error) setWorkers(wk.data || []);
    if (!dl.error) setDailyLogs(dl.data || []);
    if (!rc.error) setReceivables(rc.data || []);
    if (!pb.error) setPayables(pb.data || []);
    if (!fx.error) setFixed(fx.data || []);
    if (!qt.error) setQuotes(qt.data || []);
    setLoading(false);
  }

  useEffect(() => {
    fetchAll();
    const channel = supabase.channel('renova-realtime');
    ['transactions', 'app_settings', 'fixed_expenses', 'quotes', 'payables', 'receivables', 'workers', 'daily_logs', 'leads'].forEach((table) => {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, () => fetchAll());
    });
    channel.subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  // ---------- Dados derivados ----------
  const monthKey = getMonthKey();

  const availableWeeks = useMemo(() => {
    const set = new Set([getWeekStart(getTodayLocal())]);
    transactions.forEach((t) => t.data && set.add(getWeekStart(t.data)));
    return Array.from(set).sort((a, b) => (a < b ? 1 : -1));
  }, [transactions]);

  const existingObras = useMemo(() => {
    const set = new Set(['Geral / Empresa']);
    transactions.forEach((t) => t.obra && set.add(t.obra));
    quotes.forEach((q) => q.obra && set.add(q.obra));
    return Array.from(set);
  }, [transactions, quotes]);

  const filteredTx = useMemo(() => {
    if (period === 'TODAS') return transactions;
    if (period === 'MES') return transactions.filter((t) => t.data?.startsWith(monthKey));
    return transactions.filter((t) => getWeekStart(t.data) === period);
  }, [transactions, period, monthKey]);

  const statsRef = useMemo(() => {
    if (period === 'TODAS') return null;
    if (period === 'MES') return { start: `${monthKey}-01`, end: `${monthKey}-31` };
    return { start: period, end: addDays(period, 6) };
  }, [period, monthKey]);

  const stats = useMemo(() => calcStats(filteredTx, settings, statsRef), [filteredTx, settings, statsRef]);

  const obrasList = useMemo(() => {
    const map = {};
    const get = (nome) => {
      const k = nome.trim().toLowerCase();
      if (!map[k]) map[k] = { nome: nome.trim(), receita: 0, custo: 0, orcado: 0, estimado: 0, baseEst: 0 };
      return map[k];
    };
    transactions.forEach((t) => {
      if (!t.obra || t.obra === 'Geral / Empresa') return;
      const o = get(t.obra);
      const val = Number(t.valor) || 0;
      if (t.tipo === 'receita') o.receita += val;
      if (['contratado', 'ferramenta', 'operacional'].includes(t.tipo)) o.custo += val;
    });
    quotes
      .filter((q) => q.status === 'aprovado' && q.obra)
      .forEach((q) => {
        const o = get(q.obra);
        const total = quoteTotals(q).total;
        o.orcado += total;
        if (q.custo_estimado !== null && q.custo_estimado !== undefined && Number(q.custo_estimado) >= 0) {
          o.estimado += Number(q.custo_estimado);
          o.baseEst += total;
        }
      });
    return Object.values(map).map((o) => ({
      ...o,
      saldo: o.receita - o.custo,
      aReceber: Math.max(0, o.orcado - o.receita),
      pctCusto: o.receita > 0 ? (o.custo / o.receita) * 100 : o.custo > 0 ? 100 : 0,
    }));
  }, [transactions, quotes]);

  const caixa = useMemo(
    () => calcCaixa({ transactions, settings, payables, fixed, obrasList }),
    [transactions, settings, payables, fixed, obrasList]
  );

  const { alerts, recs } = useMemo(() => {
    const base = buildAlertsAndRecs(stats, settings, obrasList);
    const extra = [];
    if (caixa.sobra < 0) {
      extra.push({
        level: 'red',
        go: 'contas',
        text: `Se você pagar tudo o que está em aberto, o caixa fica negativo em ${brl(-caixa.sobra)}. Segure as retiradas${caixa.aReceber > 0 ? ` e cobre os ${brl(caixa.aReceber)} a receber de obras aprovadas` : ''}.`,
      });
    } else if (caixa.reservaMin > 0 && caixa.sobra < caixa.reservaMin) {
      extra.push({
        level: 'amber',
        text: `O caixa depois das contas (${brl(caixa.sobra)}) está abaixo da reserva mínima de ${brl(caixa.reservaMin)}. Evite retiradas até recuperar.`,
      });
    }
    payables
      .map((p) => payableProgress(p, transactions))
      .filter((p) => p.state === 'vencida' || p.state === 'proxima')
      .slice(0, 3)
      .forEach((p) => {
        extra.push(
          p.state === 'vencida'
            ? { level: 'red', go: 'contas', text: `${p.beneficiario}: faltam ${brl(p.falta)}, combinado havia ${Math.abs(p.diff)} ${Math.abs(p.diff) === 1 ? 'dia' : 'dias'}.` }
            : { level: 'amber', go: 'contas', text: `${p.beneficiario}: faltam ${brl(p.falta)}, ${p.diff === 0 ? 'vence hoje' : `vence em ${p.diff} ${p.diff === 1 ? 'dia' : 'dias'}`}.` }
        );
      });
    receivables
      .map((r) => receivableProgress(r, transactions))
      .filter((r) => r.state === 'atrasada' || r.state === 'proxima')
      .sort((a, b) => a.diff - b.diff)
      .slice(0, 3)
      .forEach((r) => {
        extra.push(
          r.state === 'atrasada'
            ? { level: 'red', go: 'contas', text: `${r.cliente} deve ${brl(r.falta)} (${r.descricao}), atrasado há ${Math.abs(r.diff)} ${Math.abs(r.diff) === 1 ? 'dia' : 'dias'}. Cobre pelo WhatsApp.` }
            : { level: 'amber', go: 'contas', text: `${r.cliente} paga ${brl(r.falta)} (${r.descricao}) ${r.diff === 0 ? 'hoje' : `em ${r.diff} ${r.diff === 1 ? 'dia' : 'dias'}`}.` }
        );
      });
    const retornos = leads.filter((l) => ['hoje', 'atrasado'].includes(leadDue(l)));
    if (retornos.length) {
      const nomes = retornos.slice(0, 3).map((l) => l.nome).join(', ');
      extra.push({
        level: retornos.some((l) => leadDue(l) === 'atrasado') ? 'red' : 'amber',
        go: 'clientes',
        text: `${retornos.length} ${retornos.length === 1 ? 'cliente para retornar' : 'clientes para retornar'}: ${nomes}${retornos.length > 3 ? ' e outros' : ''}.`,
      });
    }
    const thisMonday = weekStartOf(getTodayLocal());
    const antigos = dailyLogs.filter((l) => !l.payable_id && l.data < thisMonday);
    if (antigos.length) {
      const soma = antigos.reduce((a, l) => a + Number(l.qtd) * Number(l.valor_diaria), 0);
      extra.push({ level: 'amber', go: 'contas', text: `Há ${brl(soma)} em diárias de semanas passadas ainda sem fechar. Feche em Contas, Diárias para gerar a conta a pagar.` });
    }
    obrasList.forEach((o) => {
      const m = obraMargin(o);
      if (!m) return;
      if (m.state === 'estourou') {
        extra.push({ level: 'red', go: 'resumo', text: `${o.nome} já gastou ${brl(m.estouro)} a mais do que o custo estimado (${brl(o.estimado)}). A margem real caiu para ${m.real.toFixed(0)}%.` });
      } else if (m.state === 'perto') {
        extra.push({ level: 'amber', go: 'resumo', text: `${o.nome} já usou ${m.usado.toFixed(0)}% do custo estimado. Cuidado com novas compras.` });
      }
    });
    obrasList
      .filter((o) => o.orcado > 0 && o.receita === 0)
      .slice(0, 2)
      .forEach((o) => {
        extra.push({ level: 'amber', text: `${o.nome} foi aprovada, mas ainda não recebeu nenhuma entrada. Peça o sinal antes de comprar material.` });
      });
    const fx = fixedStatus(fixed, transactions).filter((f) => f.state === 'vencida' || f.state === 'proxima');
    fx.slice(0, 3).forEach((f) => {
      extra.push(
        f.state === 'vencida'
          ? { level: 'red', go: 'contas', text: `${f.nome} (${brl(f.valor)}) venceu há ${Math.abs(f.diff)} ${Math.abs(f.diff) === 1 ? 'dia' : 'dias'} e ainda não foi marcada como paga.` }
          : { level: 'amber', go: 'contas', text: `${f.nome} (${brl(f.valor)}) ${f.diff === 0 ? 'vence hoje' : `vence em ${f.diff} ${f.diff === 1 ? 'dia' : 'dias'}`}.` }
      );
    });
    if (fx.length > 3) extra.push({ level: 'amber', go: 'contas', text: `Mais ${fx.length - 3} despesas fixas pedem atenção.` });
    const quotesWaiting = quotes.filter((q) => q.status === 'enviado' && q.validade && q.validade < getTodayLocal());
    if (quotesWaiting.length) extra.push({ level: 'amber', go: 'orcamentos', text: `${quotesWaiting.length} ${quotesWaiting.length === 1 ? 'orçamento enviado passou' : 'orçamentos enviados passaram'} da validade sem resposta.` });
    return { alerts: extra.length ? [...extra, ...base.alerts.filter((a) => a.level !== 'green')] : base.alerts, recs: base.recs };
  }, [stats, settings, obrasList, fixed, transactions, quotes, payables, receivables, dailyLogs, leads, caixa]);

  const typeMeta = {
    receita: { label: 'Entrada de obra', color: COLORS.socios },
    contratado: { label: 'Contratados', color: COLORS.contratado },
    ferramenta: { label: 'Ferramentas', color: COLORS.ferramenta },
    operacional: { label: 'Operacional', color: COLORS.operacional },
    fixa: { label: 'Despesa fixa', color: COLORS.fixa },
    retirada_s1: { label: `Retirada de ${settings.socio1_nome}`, color: COLORS.retirada },
    retirada_s2: { label: `Retirada de ${settings.socio2_nome}`, color: COLORS.retirada },
  };

  const pastDescriptions = useMemo(() => {
    const set = new Set();
    quotes.forEach((q) => (q.itens || []).forEach((i) => i.descricao && set.add(i.descricao)));
    return Array.from(set);
  }, [quotes]);

  const periodText = periodTextOf(period);

  // ---------- Lançamentos ----------
  function openNewTx(prefill = {}) {
    setForm({ ...EMPTY_FORM, data: getTodayLocal(), ...prefill });
    setTxOpen(true);
  }

  function openEditTx(tx) {
    setForm({ id: tx.id, data: tx.data, tipo: tx.tipo, obra: tx.obra, descricao: tx.descricao, valor: String(tx.valor) });
    setTxOpen(true);
  }

  async function saveTx(e) {
    e.preventDefault();
    setSaving(true);
    const payload = {
      data: form.data,
      tipo: form.tipo,
      obra: form.obra.trim() || 'Geral / Empresa',
      descricao: form.descricao.trim(),
      valor: parseFloat(form.valor),
      created_by_email: session.user.email,
    };
    const { error } = form.id
      ? await supabase.from('transactions').update(payload).eq('id', form.id)
      : await supabase.from('transactions').insert([payload]);
    setSaving(false);
    if (error) return say('error', 'Não foi possível salvar: ' + error.message);
    setTxOpen(false);
    say('ok', form.id ? 'Lançamento atualizado.' : 'Lançamento salvo.');
    fetchAll();
    return undefined;
  }

  async function deleteTx(id) {
    if (!window.confirm('Excluir este lançamento?')) return;
    const { error } = await supabase.from('transactions').delete().eq('id', id);
    if (error) say('error', 'Não foi possível excluir: ' + error.message);
    else {
      say('ok', 'Lançamento excluído.');
      fetchAll();
    }
  }

  // ---------- Configurações ----------
  async function saveSettings(e) {
    e.preventDefault();
    for (const n of [1, 2]) {
      const desde = settings[`socio${n}_ausente_desde`];
      const volta = settings[`socio${n}_volta`];
      if (desde && volta && volta <= desde) {
        return say('error', 'A data de volta precisa ser depois da data em que o sócio ficou ausente.');
      }
    }
    setSaving(true);
    const { error } = await supabase
      .from('app_settings')
      .update({
        reserva_pct: Number(settings.reserva_pct),
        socio1_nome: settings.socio1_nome.trim() || 'Sócio 1',
        socio2_nome: settings.socio2_nome.trim() || 'Sócio 2',
        alerta_contratados_pct: Number(settings.alerta_contratados_pct),
        alerta_ferramentas_pct: Number(settings.alerta_ferramentas_pct),
        ...(settings.saldo_inicial !== undefined
          ? { saldo_inicial: Number(settings.saldo_inicial) || 0, reserva_meses: Number(settings.reserva_meses) || 0 }
          : {}),
        ...(settings.ausente_modo !== undefined
          ? {
              socio1_ausente_desde: settings.socio1_ausente_desde || null,
              socio1_volta: settings.socio1_volta || null,
              socio2_ausente_desde: settings.socio2_ausente_desde || null,
              socio2_volta: settings.socio2_volta || null,
              ausente_modo: settings.ausente_modo || 'guardar',
            }
          : {}),
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1);
    setSaving(false);
    if (error) return say('error', 'Não foi possível salvar as configurações: ' + error.message);
    setSettingsOpen(false);
    say('ok', 'Configurações salvas.');
    return undefined;
  }

  // ---------- Despesas fixas ----------
  function openFixed(f) {
    setFixedForm(f ? { id: f.id, nome: f.nome, valor: String(f.valor), dia_vencimento: f.dia_vencimento, ativa: f.ativa } : EMPTY_FIXED);
    setFixedOpen(true);
  }

  async function saveFixed(e) {
    e.preventDefault();
    setSaving(true);
    const payload = {
      nome: fixedForm.nome.trim(),
      valor: parseFloat(fixedForm.valor),
      dia_vencimento: Number(fixedForm.dia_vencimento),
      ativa: fixedForm.ativa,
    };
    const { error } = fixedForm.id
      ? await supabase.from('fixed_expenses').update(payload).eq('id', fixedForm.id)
      : await supabase.from('fixed_expenses').insert([{ ...payload, created_by_email: session.user.email }]);
    setSaving(false);
    if (error) return say('error', 'Não foi possível salvar a despesa: ' + error.message);
    setFixedOpen(false);
    say('ok', 'Despesa fixa salva.');
    fetchAll();
    return undefined;
  }

  async function deleteFixed(id) {
    if (!window.confirm('Excluir esta despesa fixa? Os pagamentos já lançados continuam nos lançamentos.')) return;
    const { error } = await supabase.from('fixed_expenses').delete().eq('id', id);
    if (error) say('error', 'Não foi possível excluir: ' + error.message);
    else {
      setFixedOpen(false);
      say('ok', 'Despesa fixa excluída.');
      fetchAll();
    }
  }

  async function payFixed(f) {
    const { error } = await supabase.from('transactions').insert([
      {
        data: getTodayLocal(),
        tipo: 'fixa',
        obra: 'Geral / Empresa',
        descricao: f.nome,
        valor: Number(f.valor),
        fixed_id: f.id,
        created_by_email: session.user.email,
      },
    ]);
    if (error) say('error', 'Não foi possível registrar o pagamento: ' + error.message);
    else {
      say('ok', `${f.nome} marcada como paga.`);
      fetchAll();
    }
  }

  async function undoFixed(f) {
    if (!window.confirm('Desfazer este pagamento? O lançamento será excluído.')) return;
    const { error } = await supabase.from('transactions').delete().eq('id', f.payment.id);
    if (error) say('error', 'Não foi possível desfazer: ' + error.message);
    else {
      say('ok', 'Pagamento desfeito.');
      fetchAll();
    }
  }

  // ---------- Contas a pagar ----------
  function openPayable(p) {
    setPayableForm(
      p
        ? { id: p.id, beneficiario: p.beneficiario, descricao: p.descricao, tipo: p.tipo, obra: p.obra === 'Geral / Empresa' ? '' : p.obra, valor_total: String(p.valor_total), vencimento: p.vencimento || '' }
        : EMPTY_PAYABLE
    );
    setPayableOpen(true);
  }

  async function savePayable(e) {
    e.preventDefault();
    const total = parseFloat(payableForm.valor_total);
    if (payableForm.id) {
      const atual = payableProgress(payables.find((x) => x.id === payableForm.id), transactions);
      if (total + 0.004 < atual.pago) {
        return say('error', `O valor total não pode ser menor que o que já foi pago (${brl(atual.pago)}).`);
      }
    }
    setSaving(true);
    const payload = {
      beneficiario: payableForm.beneficiario.trim(),
      descricao: payableForm.descricao.trim(),
      tipo: payableForm.tipo,
      obra: payableForm.obra.trim() || 'Geral / Empresa',
      valor_total: total,
      vencimento: payableForm.vencimento || null,
    };
    const { error } = payableForm.id
      ? await supabase.from('payables').update(payload).eq('id', payableForm.id)
      : await supabase.from('payables').insert([{ ...payload, created_by_email: session.user.email }]);
    setSaving(false);
    if (error) return say('error', 'Não foi possível salvar a conta: ' + error.message);
    setPayableOpen(false);
    say('ok', 'Conta a pagar salva.');
    fetchAll();
    return undefined;
  }

  async function deletePayable(id) {
    if (!window.confirm('Excluir esta conta? Os pagamentos já feitos continuam nos lançamentos.')) return;
    const { error } = await supabase.from('payables').delete().eq('id', id);
    if (error) say('error', 'Não foi possível excluir: ' + error.message);
    else {
      setPayableOpen(false);
      say('ok', 'Conta excluída.');
      fetchAll();
    }
  }

  function openPay(p) {
    setPayTarget(p);
    setPayForm({ valor: '', data: getTodayLocal() });
    setPayOpen(true);
  }

  async function savePay(e) {
    e.preventDefault();
    const valor = parseFloat(payForm.valor);
    if (valor > payTarget.falta + 0.004) return say('error', `O pagamento é maior do que falta (${brl(payTarget.falta)}).`);
    setSaving(true);
    const { error } = await supabase.from('transactions').insert([
      {
        data: payForm.data,
        tipo: payTarget.tipo,
        obra: payTarget.obra,
        descricao: `${payTarget.beneficiario}: ${payTarget.descricao}`,
        valor,
        payable_id: payTarget.id,
        created_by_email: session.user.email,
      },
    ]);
    setSaving(false);
    if (error) return say('error', 'Não foi possível registrar o pagamento: ' + error.message);
    setPayOpen(false);
    const resta = Math.max(0, payTarget.falta - valor);
    say('ok', resta > 0.004 ? `Pagamento de ${brl(valor)} registrado. Ainda falta ${brl(resta)}.` : 'Conta quitada.');
    fetchAll();
    return undefined;
  }

  // ---------- Parcelas a receber ----------
  function openReceivable(r) {
    setRecForm(
      r
        ? { id: r.id, cliente: r.cliente, telefone: r.telefone || '', descricao: r.descricao, valor: String(r.valor), vencimento: r.vencimento || '', obra: r.obra === 'Geral / Empresa' ? '' : r.obra, quote_id: r.quote_id }
        : EMPTY_RECEIVABLE
    );
    setRecOpen(true);
  }

  async function saveReceivable(e) {
    e.preventDefault();
    const valor = parseFloat(recForm.valor);
    if (recForm.id) {
      const atual = receivableProgress(receivables.find((x) => x.id === recForm.id), transactions);
      if (valor + 0.004 < atual.recebido) {
        return say('error', `O valor não pode ser menor que o já recebido (${brl(atual.recebido)}).`);
      }
    }
    setSaving(true);
    const payload = {
      cliente: recForm.cliente.trim(),
      telefone: recForm.telefone.trim() || null,
      descricao: recForm.descricao.trim(),
      valor,
      vencimento: recForm.vencimento || null,
      obra: recForm.obra.trim() || 'Geral / Empresa',
    };
    const { error } = recForm.id
      ? await supabase.from('receivables').update(payload).eq('id', recForm.id)
      : await supabase.from('receivables').insert([{ ...payload, created_by_email: session.user.email }]);
    setSaving(false);
    if (error) return say('error', 'Não foi possível salvar a parcela: ' + error.message);
    setRecOpen(false);
    say('ok', 'Parcela salva.');
    fetchAll();
    return undefined;
  }

  async function deleteReceivable(id) {
    if (!window.confirm('Excluir esta parcela? Os recebimentos já lançados continuam nos lançamentos.')) return;
    const { error } = await supabase.from('receivables').delete().eq('id', id);
    if (error) say('error', 'Não foi possível excluir: ' + error.message);
    else {
      setRecOpen(false);
      say('ok', 'Parcela excluída.');
      fetchAll();
    }
  }

  function openReceive(r) {
    setReceiveTarget(r);
    setReceiveForm({ valor: '', data: getTodayLocal() });
    setReceiveOpen(true);
  }

  async function saveReceive(e) {
    e.preventDefault();
    const valor = parseFloat(receiveForm.valor);
    if (valor > receiveTarget.falta + 0.004) return say('error', `O valor é maior do que falta receber (${brl(receiveTarget.falta)}).`);
    setSaving(true);
    const { error } = await supabase.from('transactions').insert([
      {
        data: receiveForm.data,
        tipo: 'receita',
        obra: receiveTarget.obra,
        descricao: `${receiveTarget.cliente}: ${receiveTarget.descricao}`,
        valor,
        receivable_id: receiveTarget.id,
        created_by_email: session.user.email,
      },
    ]);
    setSaving(false);
    if (error) return say('error', 'Não foi possível registrar o recebimento: ' + error.message);
    setReceiveOpen(false);
    const resta = Math.max(0, receiveTarget.falta - valor);
    say('ok', resta > 0.004 ? `Recebimento de ${brl(valor)} registrado. Ainda falta ${brl(resta)}.` : 'Parcela recebida por completo.');
    fetchAll();
    return undefined;
  }

  const approvedQuotes = useMemo(
    () => quotes.filter((q) => q.status === 'aprovado').map((q) => ({ ...q, total: quoteTotals(q).total })),
    [quotes]
  );

  const instQuote = approvedQuotes.find((q) => String(q.id) === String(instForm.quote_id));
  const instPreview = useMemo(
    () =>
      instQuote
        ? splitInstallments({ total: instQuote.total, entradaPct: instForm.entradaPct, n: instForm.n, firstDate: instForm.first || getTodayLocal(), intervalDays: instForm.interval })
        : [],
    [instQuote, instForm]
  );

  function openInstallments() {
    setInstForm({ quote_id: approvedQuotes.length === 1 ? String(approvedQuotes[0].id) : '', entradaPct: 30, n: 3, first: getTodayLocal(), interval: '30' });
    setInstOpen(true);
  }

  async function saveInstallments(e) {
    e.preventDefault();
    if (!instQuote || instPreview.length === 0) return undefined;
    setSaving(true);
    const rows = instPreview.map((p) => ({
      cliente: instQuote.cliente,
      telefone: instQuote.telefone || null,
      obra: instQuote.obra || instQuote.cliente,
      descricao: p.descricao,
      valor: p.valor,
      vencimento: p.vencimento,
      quote_id: instQuote.id,
      created_by_email: session.user.email,
    }));
    const { error } = await supabase.from('receivables').insert(rows);
    setSaving(false);
    if (error) return say('error', 'Não foi possível criar as parcelas: ' + error.message);
    setInstOpen(false);
    say('ok', `${rows.length} ${rows.length === 1 ? 'parcela criada' : 'parcelas criadas'}.`);
    fetchAll();
    return undefined;
  }

  const receberProps = useMemo(
    () => ({
      list: receivables,
      atrasadas: receivables.filter((r) => receivableProgress(r, transactions).state === 'atrasada').length,
      hasApprovedQuotes: approvedQuotes.length > 0,
    }),
    [receivables, transactions, approvedQuotes]
  );

  // ---------- Diárias ----------
  function openWorker(w) {
    setWorkerForm(w ? { id: w.id, nome: w.nome, valor_diaria: String(w.valor_diaria), ativo: w.ativo } : EMPTY_WORKER);
    setWorkerOpen(true);
  }

  async function saveWorker(e) {
    e.preventDefault();
    setSaving(true);
    const payload = { nome: workerForm.nome.trim(), valor_diaria: parseFloat(workerForm.valor_diaria), ativo: workerForm.ativo };
    const { error } = workerForm.id
      ? await supabase.from('workers').update(payload).eq('id', workerForm.id)
      : await supabase.from('workers').insert([{ ...payload, created_by_email: session.user.email }]);
    setSaving(false);
    if (error) return say('error', 'Não foi possível salvar o funcionário: ' + error.message);
    setWorkerOpen(false);
    say('ok', 'Funcionário salvo.');
    fetchAll();
    return undefined;
  }

  async function deleteWorker(id) {
    if (!window.confirm('Excluir este funcionário? Os dias marcados dele também serão apagados. As contas a pagar já geradas continuam. Para só tirar da lista, desmarque "ativo".')) return;
    const { error } = await supabase.from('workers').delete().eq('id', id);
    if (error) say('error', 'Não foi possível excluir: ' + error.message);
    else {
      setWorkerOpen(false);
      say('ok', 'Funcionário excluído.');
      fetchAll();
    }
  }

  // Toque no dia: 1 diária, toque de novo: meia, de novo: apaga
  async function toggleDay(worker, date, obraTexto) {
    const key = `${worker.id}|${date}`;
    if (busyDays.current.has(key)) return undefined;
    const obra = obraTexto.trim() || 'Geral / Empresa';
    const doDay = dailyLogs.filter((l) => l.worker_id === worker.id && l.data === date);
    const abertos = doDay.filter((l) => !l.payable_id);
    if (doDay.length > 0 && abertos.length === 0) return say('error', 'Esse dia já foi fechado em uma conta a pagar.');
    busyDays.current.add(key);
    try {
      const target = abertos.find((l) => l.obra === obra) || abertos[0];
      if (!target) {
        const { data, error } = await supabase
          .from('daily_logs')
          .insert([{ worker_id: worker.id, data: date, obra, qtd: 1, valor_diaria: worker.valor_diaria, created_by_email: session.user.email }])
          .select()
          .single();
        if (error) return say('error', 'Não foi possível marcar o dia: ' + error.message);
        setDailyLogs((prev) => (prev.some((l) => l.id === data.id) ? prev : [...prev, data]));
      } else if (Number(target.qtd) === 1) {
        const { error } = await supabase.from('daily_logs').update({ qtd: 0.5 }).eq('id', target.id);
        if (error) return say('error', 'Não foi possível mudar o dia: ' + error.message);
        setDailyLogs((prev) => prev.map((l) => (l.id === target.id ? { ...l, qtd: 0.5 } : l)));
      } else {
        const { error } = await supabase.from('daily_logs').delete().eq('id', target.id);
        if (error) return say('error', 'Não foi possível apagar o dia: ' + error.message);
        setDailyLogs((prev) => prev.filter((l) => l.id !== target.id));
      }
    } finally {
      busyDays.current.delete(key);
    }
    return undefined;
  }

  function openCloseWeek(monday, groups) {
    setCloseData({ monday, groups });
  }

  async function confirmCloseWeek() {
    setSaving(true);
    let feitos = 0;
    for (const g of closeData.groups) {
      // eslint-disable-next-line no-await-in-loop
      const { data: pay, error } = await supabase
        .from('payables')
        .insert([{ beneficiario: g.nome, descricao: g.descricao, tipo: 'contratado', obra: g.obra, valor_total: g.valor, vencimento: g.vencimento, created_by_email: session.user.email }])
        .select()
        .single();
      if (error) {
        setSaving(false);
        fetchAll();
        return say('error', `Não foi possível criar a conta de ${g.nome}: ${error.message}${feitos ? ` (${feitos} já criadas)` : ''}`);
      }
      // eslint-disable-next-line no-await-in-loop
      const { error: e2 } = await supabase.from('daily_logs').update({ payable_id: pay.id }).in('id', g.logIds);
      if (e2) {
        // eslint-disable-next-line no-await-in-loop
        await supabase.from('payables').delete().eq('id', pay.id);
        setSaving(false);
        fetchAll();
        return say('error', `Não foi possível fechar os dias de ${g.nome}: ${e2.message}`);
      }
      feitos += 1;
    }
    setSaving(false);
    setCloseData(null);
    say('ok', `${feitos} ${feitos === 1 ? 'conta criada' : 'contas criadas'} em Contas, A pagar.`);
    fetchAll();
    return undefined;
  }

  // ---------- Clientes em potencial ----------
  const leadsDue = useMemo(() => leads.filter((l) => ['hoje', 'atrasado'].includes(leadDue(l))).length, [leads]);

  function openLead(l) {
    setLeadForm(
      l
        ? { id: l.id, nome: l.nome, tipo: l.tipo, instagram: l.instagram || '', telefone: l.telefone || '', origem: l.origem || '', proximo_contato: l.proximo_contato || '', status: l.status, observacoes: l.observacoes || '' }
        : { ...EMPTY_LEAD, proximo_contato: getTodayLocal() }
    );
    setLeadOpen(true);
  }

  async function saveLead(e) {
    e.preventDefault();
    setSaving(true);
    const payload = {
      nome: leadForm.nome.trim(),
      tipo: leadForm.tipo,
      instagram: leadForm.instagram.trim().replace(/^@/, '') || null,
      telefone: leadForm.telefone.trim() || null,
      origem: leadForm.origem || null,
      proximo_contato: leadForm.proximo_contato || null,
      observacoes: leadForm.observacoes.trim() || null,
      ...(leadForm.id ? { status: leadForm.status } : {}),
    };
    const { error } = leadForm.id
      ? await supabase.from('leads').update(payload).eq('id', leadForm.id)
      : await supabase.from('leads').insert([{ ...payload, created_by_email: session.user.email }]);
    setSaving(false);
    if (error) return say('error', 'Não foi possível salvar o contato: ' + error.message);
    setLeadOpen(false);
    say('ok', 'Contato salvo.');
    fetchAll();
    return undefined;
  }

  async function deleteLead(id) {
    if (!window.confirm('Excluir este contato?')) return;
    const { error } = await supabase.from('leads').delete().eq('id', id);
    if (error) say('error', 'Não foi possível excluir: ' + error.message);
    else {
      setLeadOpen(false);
      say('ok', 'Contato excluído.');
      fetchAll();
    }
  }

  const bulkRows = useMemo(() => parseLeadLines(bulkForm.texto), [bulkForm.texto]);

  async function saveBulk(e) {
    e.preventDefault();
    if (bulkRows.length === 0) return undefined;
    setSaving(true);
    const rows = bulkRows.map((r) => ({
      nome: r.nome,
      tipo: bulkForm.tipo,
      instagram: r.instagram || null,
      telefone: r.telefone || null,
      origem: bulkForm.origem || null,
      created_by_email: session.user.email,
    }));
    const { error } = await supabase.from('leads').insert(rows);
    setSaving(false);
    if (error) return say('error', 'Não foi possível adicionar: ' + error.message);
    setBulkOpen(false);
    setBulkForm({ texto: '', tipo: bulkForm.tipo, origem: bulkForm.origem });
    say('ok', `${rows.length} ${rows.length === 1 ? 'contato adicionado' : 'contatos adicionados'}. Veja em Novos.`);
    fetchAll();
    return undefined;
  }

  // Depois de mandar a mensagem: avança a etapa e marca o próximo retorno sozinho
  async function markLeadSent(l, msg) {
    if (!msg) return;
    const hoje = getTodayLocal();
    const { error } = await supabase
      .from('leads')
      .update({ status: msg.next.status, etapa: msg.next.etapa, ultimo_contato: hoje, proximo_contato: msg.next.dias ? addDays(hoje, msg.next.dias) : null })
      .eq('id', l.id);
    if (error) say('error', 'Não foi possível atualizar o contato: ' + error.message);
    else {
      say('ok', msg.next.dias ? `Registrado. Próximo retorno em ${msg.next.dias} dias.` : 'Registrado.');
      fetchAll();
    }
  }

  async function setLeadStatus(l, status) {
    const hoje = getTodayLocal();
    const patch = { status };
    if (status === 'perdido' || status === 'fechado') Object.assign(patch, { etapa: 0, proximo_contato: null });
    if (status === 'contatado') Object.assign(patch, { etapa: Math.max(1, l.etapa || 0), proximo_contato: addDays(hoje, 3) });
    if (status === 'respondeu') Object.assign(patch, { etapa: 0, proximo_contato: addDays(hoje, 2) });
    if (status === 'orcamento') Object.assign(patch, { etapa: 0, proximo_contato: addDays(hoje, 7) });
    if (status === 'novo') Object.assign(patch, { etapa: 0 });
    const { error } = await supabase.from('leads').update(patch).eq('id', l.id);
    if (error) say('error', 'Não foi possível mudar a situação: ' + error.message);
    else fetchAll();
  }

  function leadToQuote(l) {
    setQuoteDraft({ ...emptyQuote(), cliente: l.nome, telefone: l.telefone || '', lead_id: l.id });
    setViewQuote(null);
    setQuoteOpen(true);
  }

  const groupDay = () => shareGroup(dailySummaryText({ leads, receivables, quotes, transactions }));
  const groupWeek = () => shareGroup(reportText());

  function exportAgenda() {
    const events = agendaEvents({ leads, receivables, payables, quotes, fixed, transactions });
    if (events.length === 0) return say('error', 'Não há nada pendente para colocar na agenda.');
    downloadICS('renova-agenda.ics', events);
    return say('ok', `${events.length} compromissos prontos. Abra o arquivo para colocar na agenda do celular.`);
  }

  function weeklyReminder() {
    const d = new Date();
    while (d.getDay() !== 5) d.setDate(d.getDate() + 1);
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    downloadICS('renova-fechamento-semanal.ics', [
      {
        uid: 'fechamento-semanal',
        title: 'Fechar a semana da Renova no painel',
        date,
        desc: 'Lance as entradas e saídas, registre pagamentos e confira o caixa.',
        rrule: 'FREQ=WEEKLY;BYDAY=FR',
        alarms: ['PT18H'],
      },
    ]);
  }

  // ---------- Orçamentos ----------
  function openQuote(q) {
    setQuoteDraft(q ? quoteToDraft(q) : emptyQuote());
    setViewQuote(null);
    setQuoteOpen(true);
  }

  async function saveQuote(d) {
    setSaving(true);
    const payload = {
      cliente: d.cliente.trim(),
      telefone: d.telefone.trim() || null,
      ...(d.custo_estimado !== '' || d.id ? { custo_estimado: d.custo_estimado === '' ? null : parseFloat(String(d.custo_estimado).replace(',', '.')) || 0 } : {}),
      endereco: d.endereco.trim() || null,
      obra: d.obra.trim() || d.cliente.trim(),
      status: d.status,
      validade: d.validade || null,
      desconto: parseFloat(String(d.desconto).replace(',', '.')) || 0,
      prazo: d.prazo.trim() || null,
      pagamento: d.pagamento.trim() || null,
      observacoes: d.observacoes.trim() || null,
      itens: d.itens,
      updated_at: new Date().toISOString(),
    };
    const res = d.id
      ? await supabase.from('quotes').update(payload).eq('id', d.id).select().single()
      : await supabase.from('quotes').insert([{ ...payload, created_by_email: session.user.email }]).select().single();
    setSaving(false);
    if (res.error) {
      if (/custo_estimado/.test(res.error.message || '')) return say('error', 'Falta rodar o migracao-5.sql no Supabase para guardar o custo estimado.');
      return say('error', 'Não foi possível salvar o orçamento: ' + res.error.message);
    }
    setQuoteOpen(false);
    if (d.lead_id) {
      await supabase
        .from('leads')
        .update({ status: 'orcamento', quote_id: res.data.id, etapa: 0, ultimo_contato: getTodayLocal(), proximo_contato: addDays(getTodayLocal(), 7) })
        .eq('id', d.lead_id);
    }
    say('ok', 'Orçamento salvo.');
    setViewQuote(res.data);
    fetchAll();
    return undefined;
  }

  async function setQuoteStatus(q, status) {
    const { error } = await supabase.from('quotes').update({ status, updated_at: new Date().toISOString() }).eq('id', q.id);
    if (error) say('error', 'Não foi possível mudar a situação: ' + error.message);
    else fetchAll();
  }

  async function deleteQuote(id) {
    if (!window.confirm('Excluir este orçamento?')) return;
    const { error } = await supabase.from('quotes').delete().eq('id', id);
    if (error) say('error', 'Não foi possível excluir: ' + error.message);
    else {
      say('ok', 'Orçamento excluído.');
      fetchAll();
    }
  }

  function duplicateQuote(q) {
    setQuoteDraft({ ...quoteToDraft(q), id: null, status: 'rascunho' });
    setQuoteOpen(true);
  }

  const copy = (text, okMsg) =>
    navigator.clipboard.writeText(text).then(
      () => say('ok', okMsg),
      () => say('error', 'O navegador não deixou copiar. Tente de novo.')
    );

  function reportText() {
    const text =
      `*FECHAMENTO RENOVA (@renova.sjt) — ${periodText}*\n\n` +
      `🟢 Faturamento: ${brl(stats.receita)}\n` +
      `🔴 Contratados: ${brl(stats.contratado)}\n` +
      `🟠 Ferramentas: ${brl(stats.ferramenta)}\n` +
      `🟡 Operacional: ${brl(stats.operacional)}\n` +
      `🔵 Despesas fixas: ${brl(stats.fixa)}\n` +
      `------------------\n` +
      `💰 *Lucro Real:* ${brl(stats.lucro)} (${stats.margem.toFixed(1)}%)\n` +
      `🏦 *Reserva Empresa (${stats.reservaPct}%):* ${brl(stats.reservaValor)}\n` +
      (stats.aus1 || stats.aus2
        ? `🤝 *Cotas:* ${settings.socio1_nome}${stats.aus1 ? ' (ausente)' : ''}: ${brl(stats.cota1)} | ${settings.socio2_nome}${stats.aus2 ? ' (ausente)' : ''}: ${brl(stats.cota2)}\n\n`
        : `🤝 *Cota p/ Cada Sócio:* ${brl(stats.porSocio)}\n\n`) +
      `Já sacado -> ${settings.socio1_nome}: ${brl(stats.s1)} | ${settings.socio2_nome}: ${brl(stats.s2)}`;
    return text;
  }

  const copyReport = () => copy(reportText(), 'Resumo copiado. É só colar no WhatsApp.');
  const shareGroup = (text) => window.open(whatsappShareLink(text), '_blank', 'noopener');

  function exportCSV() {
    const header = 'Data;Obra;Categoria;Descricao;Valor;Lancado_Por\n';
    const rows = filteredTx
      .map((t) => `${t.data};"${t.obra}";"${typeMeta[t.tipo]?.label || t.tipo}";"${t.descricao}";${String(t.valor).replace('.', ',')};"${t.created_by_email || ''}"`)
      .join('\n');
    const blob = new Blob(['\uFEFF' + header + rows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `renova-contabilidade-${period}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  // ---------- Ação principal de cada aba ----------
  const primary = {
    resumo: { label: 'Novo lançamento', fn: () => openNewTx() },
    lancamentos: { label: 'Novo lançamento', fn: () => openNewTx() },
    orcamentos: vendasSide === 'clientes' ? { label: 'Novo contato', fn: () => openLead() } : { label: 'Novo orçamento', fn: () => openQuote() },
    contas: { label: 'Nova conta a pagar', fn: () => openPayable() },
  }[tab];
  const showPeriod = tab === 'resumo' || tab === 'lancamentos';

  return (
    <div className="min-h-screen">
      <header className="sticky top-0 z-30 bg-ink text-white">
        <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 py-3">
          <Brand onDark />
          <nav className="ml-4 hidden items-center gap-1 sm:flex" aria-label="Seções">
            {TABS.map((t) => (
              <button
                key={t.id}
                onClick={() => go(t.id)}
                aria-current={tab === t.id ? 'page' : undefined}
                className={`border-b-2 px-3 py-2 text-sm font-semibold ${tab === t.id ? 'border-sun text-white' : 'border-transparent text-white/70 hover:text-white'}`}
              >
                {t.label}
              </button>
            ))}
          </nav>
          <div className="ml-auto flex min-w-0 items-center gap-2">
            {showPeriod && (
              <>
                <label htmlFor="periodo" className="sr-only">Período</label>
                <select
                  id="periodo"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  className="min-w-0 max-w-[11.5rem] rounded border border-white/30 bg-ink px-2 py-2 text-base text-white sm:max-w-none sm:text-sm"
                >
                  {availableWeeks.map((w) => (
                    <option key={w} value={w}>{formatWeekLabel(w)}</option>
                  ))}
                  <option value="MES">Este mês</option>
                  <option value="TODAS">Todas as semanas</option>
                </select>
              </>
            )}
            {primary && (
              <button onClick={primary.fn} className="btn btn-primary hidden whitespace-nowrap sm:inline-flex">
                {primary.label}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-40 sm:pb-20">
        {(missing.m2 || missing.m3 || missing.m4 || missing.m6 || missing.m7) && (
          <p className="mt-4 break-words border-l-4 border-sun bg-white px-4 py-3 text-sm">
            Falta rodar uma atualização do banco no Supabase. Abra o SQL Editor e execute{' '}
            {[missing.m2 && 'migracao-2.sql', (missing.m2 || missing.m3) && 'migracao-3.sql', missing.m4 && 'migracao-4.sql', missing.m6 && 'migracao-6.sql', missing.m7 && 'migracao-7.sql'].filter(Boolean).join(', depois ')}, que estão na pasta supabase do projeto.
          </p>
        )}
        {loading && <p className="pt-2 text-xs text-ink/50">Sincronizando…</p>}

        {tab === 'resumo' && (
          <ResumoView
            caixa={caixa}
            stats={stats}
            settings={settings}
            periodText={periodText}
            alerts={alerts}
            recs={recs}
            obrasList={obrasList}
            transactions={transactions}
            availableWeeks={availableWeeks}
            onCopy={copyReport}
            onGo={go}
            onContest={() => { go('mais'); setMaisPage('contestar'); }}
          />
        )}
        {tab === 'lancamentos' && (
          <LancamentosView transactions={filteredTx} typeMeta={typeMeta} periodText={periodText} onEdit={openEditTx} onDelete={deleteTx} />
        )}
        {tab === 'orcamentos' && (
          <VendasView
            side={vendasSide}
            setSide={setVendasSide}
            leadsDue={leadsDue}
            orcamentos={{
              quotes,
              onNew: () => openQuote(),
              onView: setViewQuote,
              onEdit: openQuote,
              onDuplicate: duplicateQuote,
              onDelete: deleteQuote,
              onStatus: setQuoteStatus,
              onEntrada: (q) => openNewTx({ tipo: 'receita', obra: q.obra, descricao: `Entrada do orçamento nº ${q.id}` }),
            }}
            leads={{
              leads,
              quotes,
              onNew: () => openLead(),
              onBulk: () => setBulkOpen(true),
              onEdit: openLead,
              onSent: markLeadSent,
              onStatus: setLeadStatus,
              onQuote: leadToQuote,
              onCopy: copy,
              onGroup: groupDay,
              onAgenda: exportAgenda,
            }}
          />
        )}
        {tab === 'contas' && (
          <ContasView
            payables={payables}
            fixed={fixed}
            transactions={transactions}
            receber={{
              ...receberProps,
              onNew: () => openReceivable(),
              onEdit: openReceivable,
              onReceive: openReceive,
              onGenerate: openInstallments,
              onCopy: copy,
            }}
            diarias={{
              workers,
              logs: dailyLogs,
              existingObras,
              onToggle: toggleDay,
              onNewWorker: () => openWorker(),
              onEditWorker: openWorker,
              onCloseWeek: openCloseWeek,
              onCopy: copy,
            }}
            onNewPayable={() => openPayable()}
            onEditPayable={openPayable}
            onPay={openPay}
            onNewFixed={() => openFixed()}
            onEditFixed={openFixed}
            onPayFixed={payFixed}
            onUndoFixed={undoFixed}
          />
        )}
        {tab === 'obras' && (
          <ObrasHub obras={existingObras} session={session} say={say} copy={copy} />
        )}
        {tab === 'mais' && maisPage === 'contestar' && (
          <ContestadorView
            transactions={transactions}
            settings={settings}
            caixa={caixa}
            payables={payables}
            receivables={receivables}
            fixed={fixed}
            session={session}
            say={say}
            onBack={() => setMaisPage(null)}
          />
        )}
        {tab === 'mais' && maisPage !== 'contestar' && (
          <MaisView
            onContest={() => setMaisPage('contestar')}
            email={session.user.email}
            periodText={periodText}
            onCopy={copyReport}
            onCsv={exportCSV}
            onSettings={() => setSettingsOpen(true)}
            onReminder={weeklyReminder}
            onGroupDay={groupDay}
            onGroupWeek={groupWeek}
            onAgenda={exportAgenda}
            onSignOut={() => supabase.auth.signOut()}
          />
        )}
      </main>

      {notice && (
        <p
          role="status"
          className={`fixed inset-x-4 bottom-[calc(8.5rem+env(safe-area-inset-bottom))] z-40 mx-auto max-w-md break-words border-l-4 bg-white px-4 py-3 text-sm font-semibold shadow-lg sm:bottom-4 ${
            notice.type === 'error' ? 'border-neg text-neg' : 'border-pos text-ink'
          }`}
        >
          {notice.text}
        </p>
      )}

      {primary && (
        <button
          onClick={primary.fn}
          className="btn btn-primary fixed right-4 z-30 min-h-[48px] px-5 shadow-lg bottom-[calc(4.75rem+env(safe-area-inset-bottom))] sm:hidden"
        >
          {primary.label}
        </button>
      )}

      <nav
        aria-label="Seções"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-6 border-t border-ink/15 bg-white pb-[env(safe-area-inset-bottom)] sm:hidden"
      >
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => go(t.id)}
            aria-current={tab === t.id ? 'page' : undefined}
            className={`relative flex min-h-[60px] min-w-0 flex-col items-center justify-center gap-0.5 px-0 text-[10.5px] font-semibold tracking-tight ${tab === t.id ? 'text-ink' : 'text-ink/55'}`}
          >
            {tab === t.id && <span className="absolute inset-x-3 top-0 h-[3px] bg-sun" />}
            <Icon name={t.icon} />
            <span className="max-w-full truncate">{t.label}</span>
          </button>
        ))}
      </nav>

      <TxSheet open={txOpen} onClose={() => setTxOpen(false)} form={form} setForm={setForm} onSubmit={saveTx} saving={saving} settings={settings} existingObras={existingObras} />
      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} setSettings={setSettings} onSubmit={saveSettings} saving={saving} />
      <FixedSheet open={fixedOpen} onClose={() => setFixedOpen(false)} form={fixedForm} setForm={setFixedForm} onSubmit={saveFixed} onDelete={deleteFixed} saving={saving} />
      <PayableSheet open={payableOpen} onClose={() => setPayableOpen(false)} form={payableForm} setForm={setPayableForm} onSubmit={savePayable} onDelete={deletePayable} saving={saving} existingObras={existingObras} />
      <PaySheet open={payOpen} onClose={() => setPayOpen(false)} payable={payTarget} form={payForm} setForm={setPayForm} onSubmit={savePay} saving={saving} />
      <ReceivableSheet open={recOpen} onClose={() => setRecOpen(false)} form={recForm} setForm={setRecForm} onSubmit={saveReceivable} onDelete={deleteReceivable} saving={saving} existingObras={existingObras} />
      <ReceiveSheet open={receiveOpen} onClose={() => setReceiveOpen(false)} receivable={receiveTarget} form={receiveForm} setForm={setReceiveForm} onSubmit={saveReceive} saving={saving} />
      <InstallmentsSheet open={instOpen} onClose={() => setInstOpen(false)} quotes={approvedQuotes} form={instForm} setForm={setInstForm} preview={instPreview} onSubmit={saveInstallments} saving={saving} alreadyHas={Boolean(instQuote) && receivables.some((r) => r.quote_id === instQuote.id)} />
      <WorkerSheet open={workerOpen} onClose={() => setWorkerOpen(false)} form={workerForm} setForm={setWorkerForm} onSubmit={saveWorker} onDelete={deleteWorker} saving={saving} />
      <CloseWeekSheet open={Boolean(closeData)} onClose={() => setCloseData(null)} data={closeData} onConfirm={confirmCloseWeek} saving={saving} />
      <LeadSheet open={leadOpen} onClose={() => setLeadOpen(false)} form={leadForm} setForm={setLeadForm} onSubmit={saveLead} onDelete={deleteLead} saving={saving} origens={LEAD_ORIGENS} statusList={Object.entries(LEAD_STATUS).map(([v, x]) => [v, x.label])} />
      <BulkLeadSheet open={bulkOpen} onClose={() => setBulkOpen(false)} form={bulkForm} setForm={setBulkForm} count={bulkRows.length} onSubmit={saveBulk} saving={saving} origens={LEAD_ORIGENS} />
      <QuoteEditor open={quoteOpen} onClose={() => setQuoteOpen(false)} draft={quoteDraft} setDraft={setQuoteDraft} onSave={saveQuote} saving={saving} pastDescriptions={pastDescriptions} />
      <QuoteSheet
        open={Boolean(viewQuote)}
        quote={viewQuote}
        onClose={() => setViewQuote(null)}
        onEdit={openQuote}
        onCopy={(q) => copy(quoteWhatsAppText(q), 'Orçamento copiado. É só colar no WhatsApp.')}
      />
    </div>
  );
}
