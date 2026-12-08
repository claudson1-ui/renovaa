import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase } from '../lib/supabase';
import { Sheet, SectionTitle, Empty } from '../components/ui';
import { brl, formatDateBR, getTodayLocal, payableProgress, receivableProgress, fixedStatus } from '../utils/finance';
import { analisar, effect, parseMoney, r2, STATUS_CONF, totalPistas } from '../utils/contestador';

const isMissing = (e) => e && (e.code === '42P01' || e.code === 'PGRST205' || /does not exist|schema cache/i.test(e.message || ''));
const signed = (v) => `${v > 0 ? '+' : v < 0 ? '−' : ''} ${brl(Math.abs(v))}`;

function TxRow({ t, why, onContest }) {
  const e = effect(t);
  return (
    <li className="border-b border-ink/10 py-3">
      <div className="flex justify-between gap-4">
        <div className="min-w-0">
          <p className="break-words font-semibold">{t.descricao}</p>
          <p className="break-words text-sm text-ink/70">{t.obra} · {formatDateBR(t.data)}</p>
        </div>
        <p className={`shrink-0 font-bold ${e > 0 ? 'text-pos' : ''}`}>{signed(e)}</p>
      </div>
      {why && <p className="mt-1 break-words text-sm">{why}</p>}
      {t.contestado ? (
        <p className="mt-1 break-words text-sm font-semibold text-neg">Contestado{t.contestacao ? `: ${t.contestacao}` : ''}</p>
      ) : (
        <button onClick={() => onContest(t)} className="link mt-1 font-semibold">Contestar este lançamento</button>
      )}
    </li>
  );
}

export default function ContestadorView({ transactions, settings, caixa, payables, receivables, fixed, session, say, onBack }) {
  const [confs, setConfs] = useState([]);
  const [missing, setMissing] = useState(false);
  const [real, setReal] = useState('');
  const [data, setData] = useState(getTodayLocal());
  const [obs, setObs] = useState('');
  const [busy, setBusy] = useState(false);
  const [sheetTx, setSheetTx] = useState(null);
  const [nota, setNota] = useState('');

  const load = useCallback(async () => {
    const { data: rows, error } = await supabase.from('conferencias').select('*').order('data', { ascending: false }).order('id', { ascending: false }).limit(30);
    if (isMissing(error)) return setMissing(true);
    setMissing(false);
    setConfs(rows || []);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const colOk = !transactions.length || 'contestado' in transactions[0];
  const painel = r2(caixa.caixa);
  const realNum = parseMoney(real);
  const diff = realNum === null ? null : r2(realNum - painel);

  const contas = useMemo(() => payables.map((p) => payableProgress(p, transactions)), [payables, transactions]);
  const parcelas = useMemo(() => receivables.map((r) => receivableProgress(r, transactions)), [receivables, transactions]);
  const fixas = useMemo(() => fixedStatus(fixed, transactions), [fixed, transactions]);

  const pistas = useMemo(
    () => (diff === null ? null : analisar({ transactions, diff, payables: contas, receivables: parcelas, fixed: fixas })),
    [transactions, diff, contas, parcelas, fixas]
  );

  const ultima = confs.find((c) => c.status === 'bateu' || c.status === 'ajustada' || c.status === 'lancada' || c.status === 'resolvida');
  const recentes = useMemo(() => {
    const base = ultima ? transactions.filter((t) => t.data >= ultima.data) : transactions;
    return base.slice(0, 40);
  }, [transactions, ultima]);
  const contestados = transactions.filter((t) => t.contestado);

  const fail = (error) => {
    say('error', 'Não deu certo: ' + (error.message || error));
    setBusy(false);
  };

  async function registrar(status, ajuste = null) {
    const { error } = await supabase.from('conferencias').insert([
      { data, saldo_painel: painel, saldo_real: realNum, diferenca: diff, observacao: obs.trim() || null, status, ajuste_aplicado: ajuste, created_by_email: session.user.email },
    ]);
    if (error) return fail(error);
    setBusy(false);
    setReal('');
    setObs('');
    load();
  }

  async function guardar() {
    setBusy(true);
    await registrar(diff === 0 ? 'bateu' : 'aberta');
    say('ok', diff === 0 ? 'Conferência registrada: bateu.' : 'Diferença guardada como contestada. Ela fica no histórico até você resolver.');
  }

  async function acertarSaldo() {
    if (!window.confirm(`Acertar o painel para ${brl(realNum)}? O saldo inicial muda ${signed(diff)} e os lançamentos continuam como estão.`)) return;
    setBusy(true);
    const novo = r2((Number(settings.saldo_inicial) || 0) + diff);
    const { error } = await supabase.from('app_settings').update({ saldo_inicial: novo, updated_at: new Date().toISOString() }).eq('id', 1);
    if (error) return fail(error);
    await registrar('ajustada', diff);
    say('ok', 'Saldo do painel acertado.');
  }

  async function lancar() {
    const gasto = diff < 0;
    if (!window.confirm(`Lançar ${brl(Math.abs(diff))} como ${gasto ? 'gasto operacional' : 'entrada (receita)'}? Isso entra nos relatórios e no lucro do período.`)) return;
    setBusy(true);
    const { error } = await supabase.from('transactions').insert([
      { data, tipo: gasto ? 'operacional' : 'receita', obra: 'Geral / Empresa', descricao: `Diferença de caixa (conferência de ${formatDateBR(data)})`, valor: Math.abs(diff), created_by_email: session.user.email },
    ]);
    if (error) return fail(error);
    await registrar('lancada', diff);
    say('ok', 'Diferença lançada.');
  }

  async function resolverConf(c) {
    const { error } = await supabase.from('conferencias').update({ status: 'resolvida' }).eq('id', c.id);
    if (error) return fail(error);
    load();
  }

  async function contestar(e) {
    e.preventDefault();
    setBusy(true);
    const { error } = await supabase.from('transactions').update({ contestado: true, contestacao: nota.trim() || null }).eq('id', sheetTx.id);
    setBusy(false);
    if (error) return fail(error);
    setSheetTx(null);
    setNota('');
    say('ok', 'Lançamento marcado como contestado.');
  }

  async function limparContestacao(t) {
    const { error } = await supabase.from('transactions').update({ contestado: false, contestacao: null }).eq('id', t.id);
    if (error) fail(error);
  }

  const openContest = (t) => {
    setNota(t.contestacao || '');
    setSheetTx(t);
  };

  if (missing || !colOk) {
    return (
      <div className="space-y-4 pt-6">
        <button onClick={onBack} className="link font-semibold">‹ Voltar</button>
        <p className="break-words border-l-4 border-sun bg-white px-4 py-3 text-sm">
          Falta rodar a atualização do banco. No Supabase, abra o SQL Editor e execute <b>migracao-10.sql</b> (depois da migracao-9). Depois recarregue esta página.
        </p>
      </div>
    );
  }

  const total = pistas ? totalPistas(pistas) : 0;

  return (
    <div className="space-y-5 pt-6">
      <button onClick={onBack} className="link font-semibold">‹ Voltar</button>
      <div>
        <h1 className="display text-2xl">Contestar o caixa</h1>
        <p className="mt-1 text-sm text-ink/70">Conte o dinheiro que você realmente tem, digite abaixo, e o painel mostra a diferença e onde ela pode estar.</p>
      </div>

      <div className="space-y-4 bg-white px-4 py-4">
        <div className="flex items-baseline justify-between gap-3">
          <p className="text-sm text-ink/70">O painel diz que o caixa é</p>
          <p className="break-words text-xl font-bold">{brl(painel)}</p>
        </div>
        <div>
          <label htmlFor="c-real" className="label">Quanto você tem de verdade (R$)</label>
          <input id="c-real" inputMode="decimal" placeholder="Ex.: 1.250,00" value={real} onChange={(e) => setReal(e.target.value)} className="field" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="c-data" className="label">Data da contagem</label>
            <input id="c-data" type="date" value={data} onChange={(e) => setData(e.target.value)} className="field" />
          </div>
          <div>
            <label htmlFor="c-obs" className="label">Observação (opcional)</label>
            <input id="c-obs" placeholder="Ex.: carteira + gaveta" value={obs} onChange={(e) => setObs(e.target.value)} className="field" />
          </div>
        </div>
      </div>

      {diff !== null && (
        <section className="space-y-4">
          <div className={`border-l-4 bg-white px-4 py-3 ${diff === 0 ? 'border-pos' : 'border-neg'}`}>
            <p className="text-sm text-ink/70">Resultado</p>
            <p className="break-words text-2xl font-bold">
              {diff === 0 ? 'Bateu certinho' : diff < 0 ? `Faltam ${brl(-diff)} na carteira` : `Sobram ${brl(diff)} na carteira`}
            </p>
            {diff !== 0 && (
              <p className="mt-1 break-words text-sm text-ink/70">
                {diff < 0 ? 'O painel acha que você tem mais dinheiro do que tem.' : 'Você tem mais dinheiro do que o painel mostra.'}
              </p>
            )}
          </div>

          {diff !== 0 && pistas && (
            <>
              <SectionTitle>{total ? `Onde pode estar (${total} pistas)` : 'Onde pode estar'}</SectionTitle>
              {!total && <p className="text-sm text-ink/70">Nenhum lançamento explica o valor sozinho. Veja as dicas abaixo e confira lançamento por lançamento.</p>}

              {pistas.exatos.length > 0 && (
                <>
                  <h3 className="font-semibold">Valor igual à diferença</h3>
                  <ul>
                    {pistas.exatos.slice(0, 6).map((t) => (
                      <TxRow key={t.id} t={t} onContest={openContest} why={effect(t) > 0 ? 'Esse valor é exatamente o que falta. Pode ser uma entrada lançada que ainda não chegou na carteira (PIX em outra conta, a receber).' : 'Esse valor é exatamente o que sobra. Pode ser um gasto lançado que não saiu da carteira, ou saiu menor.'} />
                    ))}
                  </ul>
                </>
              )}
              {pistas.sinal.length > 0 && (
                <>
                  <h3 className="font-semibold">Pode estar com entrada e saída trocadas</h3>
                  <ul>
                    {pistas.sinal.slice(0, 6).map((t) => (
                      <TxRow key={t.id} t={t} onContest={openContest} why={effect(t) > 0 ? 'Lançado como entrada. Se na verdade foi uma saída, a conta fecha.' : 'Lançado como saída. Se na verdade foi uma entrada, a conta fecha.'} />
                    ))}
                  </ul>
                </>
              )}
              {(pistas.zeroMais.length > 0 || pistas.zeroMenos.length > 0) && (
                <>
                  <h3 className="font-semibold">Pode ter erro de digitação no valor</h3>
                  <ul>
                    {pistas.zeroMais.slice(0, 4).map((t) => (
                      <TxRow key={`m${t.id}`} t={t} onContest={openContest} why={`Se tiver um zero a mais, o certo seria ${brl(Number(t.valor) / 10)} e a conta fecha.`} />
                    ))}
                    {pistas.zeroMenos.slice(0, 4).map((t) => (
                      <TxRow key={`n${t.id}`} t={t} onContest={openContest} why={`Se faltou um zero, o certo seria ${brl(Number(t.valor) * 10)} e a conta fecha.`} />
                    ))}
                  </ul>
                </>
              )}
              {pistas.duplicados.length > 0 && (
                <>
                  <h3 className="font-semibold">Lançamentos repetidos</h3>
                  <ul>
                    {pistas.duplicados.map((g) => (
                      <TxRow key={g.list[0].id} t={g.list[0]} onContest={openContest} why={`Aparece ${g.list.length} vezes igual no mesmo dia.${g.explica ? ' Tirar a cópia fecha a conta.' : ''}`} />
                    ))}
                  </ul>
                </>
              )}
              {pistas.pares.length > 0 && (
                <>
                  <h3 className="font-semibold">Dois lançamentos que juntos explicam</h3>
                  <ul>
                    {pistas.pares.map((p) => (
                      <li key={`${p[0].id}-${p[1].id}`} className="border-b border-ink/10 py-3 text-sm">
                        <p className="break-words">{p[0].descricao} ({signed(effect(p[0]))}) e {p[1].descricao} ({signed(effect(p[1]))})</p>
                        <p className="mt-1 flex gap-4">
                          {[p[0], p[1]].map((t) => (t.contestado ? <span key={t.id} className="font-semibold text-neg">Contestado</span> : <button key={t.id} onClick={() => openContest(t)} className="link font-semibold">Contestar {formatDateBR(t.data)}</button>))}
                        </p>
                      </li>
                    ))}
                  </ul>
                </>
              )}
              {(pistas.contas.length > 0 || pistas.fixas.length > 0) && (
                <>
                  <h3 className="font-semibold">Será que já pagou e não deu baixa?</h3>
                  <ul className="text-sm">
                    {pistas.contas.map((p) => (
                      <li key={`p${p.id}`} className="border-b border-ink/10 py-3 break-words">Conta a pagar em aberto: <b>{p.descricao || p.fornecedor || 'sem nome'}</b>, falta {brl(p.falta)}. Se já pagou, dê baixa em Contas.</li>
                    ))}
                    {pistas.fixas.map((f) => (
                      <li key={`f${f.id}`} className="border-b border-ink/10 py-3 break-words">Despesa fixa deste mês sem pagamento: <b>{f.nome}</b>, {brl(f.valor)}. Se já pagou, dê baixa em Contas.</li>
                    ))}
                  </ul>
                </>
              )}
              {pistas.parcelas.length > 0 && (
                <>
                  <h3 className="font-semibold">Será que já recebeu e não deu baixa?</h3>
                  <ul className="text-sm">
                    {pistas.parcelas.map((r) => (
                      <li key={r.id} className="border-b border-ink/10 py-3 break-words">Parcela a receber em aberto: <b>{r.cliente || r.descricao || 'sem nome'}</b>, falta {brl(r.falta)}. Se já recebeu, dê baixa em Receber.</li>
                    ))}
                  </ul>
                </>
              )}

              <div className="border-l-4 border-ink/30 pl-3 text-sm text-ink/70">
                <p className="font-semibold text-ink">Outras causas comuns</p>
                <p>
                  {diff < 0
                    ? 'Gasto pequeno que saiu e não foi lançado (combustível, lanche, material), retirada de sócio esquecida, ou dinheiro emprestado.'
                    : 'Recebimento em dinheiro que não foi lançado, gasto lançado a mais, ou saldo inicial do painel menor que o real.'}
                </p>
              </div>
            </>
          )}

          <div className="space-y-2">
            {diff === 0 ? (
              <button onClick={guardar} disabled={busy} className="btn btn-primary w-full sm:w-auto">Registrar que bateu</button>
            ) : (
              <>
                <p className="text-sm text-ink/70">Depois de procurar, escolha o que fazer com a diferença de {signed(diff)}:</p>
                <button onClick={acertarSaldo} disabled={busy} className="btn btn-primary w-full sm:w-auto">Acertar o saldo do painel</button>
                <p className="text-xs text-ink/60">Muda o saldo inicial e não mexe nos relatórios. Boa para diferença que você não vai conseguir explicar.</p>
                <button onClick={lancar} disabled={busy} className="btn btn-line w-full sm:w-auto">Lançar a diferença como {diff < 0 ? 'gasto' : 'entrada'}</button>
                <p className="text-xs text-ink/60">Aparece no extrato e entra no lucro do período.</p>
                <button onClick={guardar} disabled={busy} className="btn btn-line w-full sm:w-auto">Guardar como contestada e resolver depois</button>
              </>
            )}
          </div>
        </section>
      )}

      {contestados.length > 0 && (
        <>
          <SectionTitle>Lançamentos contestados ({contestados.length})</SectionTitle>
          <ul>
            {contestados.map((t) => (
              <li key={t.id}>
                <TxRow t={t} onContest={openContest} />
                <div className="-mt-2 mb-1 flex gap-4 border-b border-ink/10 pb-2">
                  <button onClick={() => openContest(t)} className="link">Editar nota</button>
                  <button onClick={() => limparContestacao(t)} className="link font-semibold">Está certo, tirar a contestação</button>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}

      <SectionTitle aside={<span className="text-sm text-ink/60">{recentes.length} lançamentos</span>}>
        {ultima ? `Desde a última conferência (${formatDateBR(ultima.data)})` : 'Lançamentos mais recentes'}
      </SectionTitle>
      <p className="text-sm text-ink/70">Compare com o que realmente aconteceu e toque em contestar nos que não batem.</p>
      {!recentes.length && <Empty>Nenhum lançamento ainda.</Empty>}
      <ul>
        {recentes.map((t) => <TxRow key={t.id} t={t} onContest={openContest} />)}
      </ul>

      <SectionTitle>Histórico de conferências</SectionTitle>
      {!confs.length && <Empty>Você ainda não registrou nenhuma conferência.</Empty>}
      <ul>
        {confs.map((c) => (
          <li key={c.id} className="border-b border-ink/10 py-3 text-sm">
            <div className="flex justify-between gap-3">
              <p className="font-semibold">{formatDateBR(c.data)}</p>
              <p className={`shrink-0 font-bold ${Number(c.diferenca) === 0 ? 'text-pos' : ''}`}>{Number(c.diferenca) === 0 ? 'Bateu' : signed(Number(c.diferenca))}</p>
            </div>
            <p className="break-words text-ink/70">Painel {brl(c.saldo_painel)} · carteira {brl(c.saldo_real)} · {STATUS_CONF[c.status]}</p>
            {c.observacao && <p className="break-words text-ink/60">{c.observacao}</p>}
            {c.status === 'aberta' && <button onClick={() => resolverConf(c)} className="link mt-1 font-semibold">Marcar como resolvida</button>}
          </li>
        ))}
      </ul>

      <Sheet
        open={Boolean(sheetTx)}
        onClose={() => setSheetTx(null)}
        title="Contestar lançamento"
        footer={<button type="submit" form="contest-form" disabled={busy} className="btn btn-primary w-full sm:w-auto">{busy ? 'Salvando…' : 'Marcar como contestado'}</button>}
      >
        {sheetTx && (
          <form id="contest-form" onSubmit={contestar} className="space-y-4">
            <p className="break-words text-sm"><b>{sheetTx.descricao}</b> · {signed(effect(sheetTx))} · {formatDateBR(sheetTx.data)}</p>
            <div>
              <label htmlFor="c-nota" className="label">O que está estranho? (opcional)</label>
              <textarea id="c-nota" rows={3} placeholder="Ex.: acho que foi R$ 150, não R$ 1.500" value={nota} onChange={(e) => setNota(e.target.value)} className="field" />
            </div>
            <p className="text-sm text-ink/70">O lançamento continua valendo. Ele só ganha a etiqueta “Contestado” no extrato até você corrigir ou confirmar.</p>
          </form>
        )}
      </Sheet>
    </div>
  );
}
