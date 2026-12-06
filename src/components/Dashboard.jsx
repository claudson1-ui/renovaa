import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import Brand from './Brand';
import { Icon } from './ui';
import { TxSheet, SettingsSheet, FixedSheet } from './Sheets';
import QuoteEditor, { emptyQuote, quoteToDraft } from './QuoteEditor';
import QuoteSheet from './QuoteSheet';
import ResumoView, { COLORS } from '../views/ResumoView';
import LancamentosView from '../views/LancamentosView';
import OrcamentosView from '../views/OrcamentosView';
import FixasView from '../views/FixasView';
import MaisView from '../views/MaisView';
import {
  brl,
  buildAlertsAndRecs,
  calcStats,
  fixedStatus,
  formatWeekLabel,
  getMonthKey,
  getTodayLocal,
  getWeekStart,
  quoteTotals,
  quoteWhatsAppText,
} from '../utils/finance';

const EMPTY_FORM = { id: null, data: getTodayLocal(), tipo: 'receita', obra: '', descricao: '', valor: '' };
const EMPTY_FIXED = { id: null, nome: '', valor: '', dia_vencimento: 5, ativa: true };

const TABS = [
  { id: 'resumo', label: 'Resumo', icon: 'home' },
  { id: 'lancamentos', label: 'Extrato', icon: 'list' },
  { id: 'orcamentos', label: 'Orçamentos', icon: 'doc' },
  { id: 'fixas', label: 'Fixas', icon: 'cal' },
  { id: 'mais', label: 'Mais', icon: 'more' },
];
const TAB_IDS = TABS.map((t) => t.id);
const readTab = () => {
  const h = window.location.hash.replace('#', '');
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
  const [settings, setSettings] = useState({
    id: 1,
    reserva_pct: 15,
    socio1_nome: 'Sócio 1',
    socio2_nome: 'Sócio 2',
    alerta_contratados_pct: 42,
    alerta_ferramentas_pct: 14,
  });
  const [missing, setMissing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState(readTab);
  const [period, setPeriod] = useState(getWeekStart(getTodayLocal()));
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState(null);

  const [txOpen, setTxOpen] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [fixedOpen, setFixedOpen] = useState(false);
  const [fixedForm, setFixedForm] = useState(EMPTY_FIXED);
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [quoteDraft, setQuoteDraft] = useState(emptyQuote);
  const [viewQuote, setViewQuote] = useState(null);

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
    window.location.hash = id;
    setTab(id);
    window.scrollTo(0, 0);
  }, []);

  async function fetchAll() {
    setLoading(true);
    const [tx, st, fx, qt] = await Promise.all([
      supabase.from('transactions').select('*').order('data', { ascending: false }).order('id', { ascending: false }),
      supabase.from('app_settings').select('*').eq('id', 1).single(),
      supabase.from('fixed_expenses').select('*').order('dia_vencimento').order('nome'),
      supabase.from('quotes').select('*').order('id', { ascending: false }),
    ]);

    if (tx.error) say('error', 'Não foi possível carregar os lançamentos: ' + tx.error.message);
    else setTransactions(tx.data || []);
    if (st.data) setSettings(st.data);
    setMissing(Boolean(isMissing(fx.error) || isMissing(qt.error)));
    if (!fx.error) setFixed(fx.data || []);
    if (!qt.error) setQuotes(qt.data || []);
    setLoading(false);
  }

  useEffect(() => {
    fetchAll();
    const channel = supabase.channel('renova-realtime');
    ['transactions', 'app_settings', 'fixed_expenses', 'quotes'].forEach((table) => {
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

  const stats = useMemo(() => calcStats(filteredTx, settings), [filteredTx, settings]);

  const obrasList = useMemo(() => {
    const map = {};
    const get = (nome) => {
      const k = nome.trim().toLowerCase();
      if (!map[k]) map[k] = { nome: nome.trim(), receita: 0, custo: 0, orcado: 0 };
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
        get(q.obra).orcado += quoteTotals(q).total;
      });
    return Object.values(map).map((o) => ({
      ...o,
      saldo: o.receita - o.custo,
      aReceber: Math.max(0, o.orcado - o.receita),
      pctCusto: o.receita > 0 ? (o.custo / o.receita) * 100 : o.custo > 0 ? 100 : 0,
    }));
  }, [transactions, quotes]);

  const { alerts, recs } = useMemo(() => {
    const base = buildAlertsAndRecs(stats, settings, obrasList);
    const extra = [];
    const fx = fixedStatus(fixed, transactions).filter((f) => f.state === 'vencida' || f.state === 'proxima');
    fx.slice(0, 3).forEach((f) => {
      extra.push(
        f.state === 'vencida'
          ? { level: 'red', go: 'fixas', text: `${f.nome} (${brl(f.valor)}) venceu há ${Math.abs(f.diff)} ${Math.abs(f.diff) === 1 ? 'dia' : 'dias'} e ainda não foi marcada como paga.` }
          : { level: 'amber', go: 'fixas', text: `${f.nome} (${brl(f.valor)}) ${f.diff === 0 ? 'vence hoje' : `vence em ${f.diff} ${f.diff === 1 ? 'dia' : 'dias'}`}.` }
      );
    });
    if (fx.length > 3) extra.push({ level: 'amber', go: 'fixas', text: `Mais ${fx.length - 3} despesas fixas pedem atenção.` });
    const quotesWaiting = quotes.filter((q) => q.status === 'enviado' && q.validade && q.validade < getTodayLocal());
    if (quotesWaiting.length) extra.push({ level: 'amber', go: 'orcamentos', text: `${quotesWaiting.length} ${quotesWaiting.length === 1 ? 'orçamento enviado passou' : 'orçamentos enviados passaram'} da validade sem resposta.` });
    return { alerts: extra.length ? [...extra, ...base.alerts.filter((a) => a.level !== 'green')] : base.alerts, recs: base.recs };
  }, [stats, settings, obrasList, fixed, transactions, quotes]);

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
    setSaving(true);
    const { error } = await supabase
      .from('app_settings')
      .update({
        reserva_pct: Number(settings.reserva_pct),
        socio1_nome: settings.socio1_nome.trim() || 'Sócio 1',
        socio2_nome: settings.socio2_nome.trim() || 'Sócio 2',
        alerta_contratados_pct: Number(settings.alerta_contratados_pct),
        alerta_ferramentas_pct: Number(settings.alerta_ferramentas_pct),
        updated_at: new Date().toISOString(),
      })
      .eq('id', 1);
    setSaving(false);
    if (error) say('error', 'Não foi possível salvar as configurações: ' + error.message);
    else {
      setSettingsOpen(false);
      say('ok', 'Configurações salvas.');
    }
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
    if (res.error) return say('error', 'Não foi possível salvar o orçamento: ' + res.error.message);
    setQuoteOpen(false);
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

  function copyReport() {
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
      `🤝 *Cota p/ Cada Sócio:* ${brl(stats.porSocio)}\n\n` +
      `Já sacado -> ${settings.socio1_nome}: ${brl(stats.s1)} | ${settings.socio2_nome}: ${brl(stats.s2)}`;
    copy(text, 'Resumo copiado. É só colar no WhatsApp.');
  }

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
    orcamentos: { label: 'Novo orçamento', fn: () => openQuote() },
    fixas: { label: 'Nova despesa fixa', fn: () => openFixed() },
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
        {missing && (
          <p className="mt-4 break-words border-l-4 border-sun bg-white px-4 py-3 text-sm">
            Falta rodar a atualização do banco para liberar orçamentos e despesas fixas. No Supabase, abra o SQL Editor e execute o arquivo migracao-2.sql.
          </p>
        )}
        {loading && <p className="pt-2 text-xs text-ink/50">Sincronizando…</p>}

        {tab === 'resumo' && (
          <ResumoView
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
          />
        )}
        {tab === 'lancamentos' && (
          <LancamentosView transactions={filteredTx} typeMeta={typeMeta} periodText={periodText} onEdit={openEditTx} onDelete={deleteTx} />
        )}
        {tab === 'orcamentos' && (
          <OrcamentosView
            quotes={quotes}
            onNew={() => openQuote()}
            onView={setViewQuote}
            onEdit={openQuote}
            onDuplicate={duplicateQuote}
            onDelete={deleteQuote}
            onStatus={setQuoteStatus}
            onEntrada={(q) => openNewTx({ tipo: 'receita', obra: q.obra, descricao: `Entrada do orçamento nº ${q.id}` })}
          />
        )}
        {tab === 'fixas' && (
          <FixasView fixed={fixed} transactions={transactions} onNew={() => openFixed()} onEdit={openFixed} onPay={payFixed} onUndo={undoFixed} />
        )}
        {tab === 'mais' && (
          <MaisView
            email={session.user.email}
            periodText={periodText}
            onCopy={copyReport}
            onCsv={exportCSV}
            onSettings={() => setSettingsOpen(true)}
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
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-ink/15 bg-white pb-[env(safe-area-inset-bottom)] sm:hidden"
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
