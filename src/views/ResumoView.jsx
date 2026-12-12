import React, { useMemo } from 'react';
import { Chart as ChartJS, CategoryScale, LinearScale, BarElement, Tooltip, Legend } from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { SectionTitle, LedgerRow } from '../components/ui';
import { brl, calcStats, formatDateBR, formatWeekLabel, getWeekStart, obraMargin } from '../utils/finance';

ChartJS.register(CategoryScale, LinearScale, BarElement, Tooltip, Legend);

export const COLORS = {
  ink: '#0F1E3D',
  contratado: '#0F1E3D',
  ferramenta: '#3D5A99',
  operacional: '#8FA3C7',
  fixa: '#2A8C8C',
  reserva: '#F5B800',
  socios: '#1F7A4D',
  retirada: '#C99700',
};

const chartFont = { family: 'Archivo, system-ui, sans-serif', size: 12 };
const compact = new Intl.NumberFormat('pt-BR', { notation: 'compact', maximumFractionDigits: 1 });
function ObraMargem({ o }) {
  const m = obraMargin(o);
  if (!m) return null;
  const bar = m.state === 'estourou' ? 'bg-neg' : m.state === 'perto' ? 'bg-sun' : 'bg-ink';
  return (
    <div className="mt-3 text-sm">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="font-semibold">Custo real x estimado</span>
        <span className={m.state === 'estourou' ? 'font-bold text-neg' : ''}>
          {brl(o.custo)} <span className="text-ink/60">de {brl(o.estimado)}</span>
        </span>
      </div>
      <div className="mt-1.5 h-2.5 w-full bg-ink/10" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.min(100, Math.round(m.usado))} aria-label={`Já usou ${Math.round(m.usado)}% do custo estimado`}>
        <div className={`h-full ${bar}`} style={{ width: `${Math.min(100, m.usado)}%` }} />
      </div>
      <p className="mt-1.5 text-ink/80">
        Margem prevista <strong>{m.prevista.toFixed(0)}%</strong>, margem real até agora{' '}
        <strong className={m.real < 0 ? 'text-neg' : ''}>{m.real.toFixed(0)}%</strong>
        {m.state === 'estourou' && <span className="text-neg"> ({brl(m.estouro)} acima do estimado)</span>}
      </p>
    </div>
  );
}

const alertBar = { red: 'border-neg', amber: 'border-sun', green: 'border-pos' };

export default function ResumoView({ caixa, stats, settings, periodText, alerts, recs, obrasList, transactions, availableWeeks, onCopy, onGo, onContest }) {
  const pct = (v) => (stats.receita > 0 ? ((v / stats.receita) * 100).toFixed(0) : '0');

  const split = [
    { label: 'Contratados', value: stats.contratado, color: COLORS.contratado },
    { label: 'Ferramentas', value: stats.ferramenta, color: COLORS.ferramenta },
    { label: 'Operacional', value: stats.operacional, color: COLORS.operacional },
    { label: 'Despesas fixas', value: stats.fixa, color: COLORS.fixa },
    { label: `Reserva (${stats.reservaPct}%)`, value: stats.reservaValor, color: COLORS.reserva },
    { label: 'Livre para os sócios', value: stats.lucroDisponivel, color: COLORS.socios },
  ];
  const splitTotal = split.reduce((a, s) => a + s.value, 0);

  const socios = [
    { nome: settings.socio1_nome, retirado: stats.s1, cota: stats.cota1, ausente: stats.aus1, volta: settings.socio1_volta },
    { nome: settings.socio2_nome, retirado: stats.s2, cota: stats.cota2, ausente: stats.aus2, volta: settings.socio2_volta },
  ];
  const ausentes = socios.filter((s) => s.ausente);
  const presentes = socios.filter((s) => !s.ausente);
  const tituloCota = ausentes.length === 0 ? 'Cada sócio recebe' : presentes.length === 1 ? `${presentes[0].nome} recebe` : 'Cota dos sócios';

  const chartData = useMemo(() => {
    const lastWeeks = [...availableWeeks].slice(0, 6).reverse();
    const rec = [];
    const gas = [];
    const luc = [];
    lastWeeks.forEach((w) => {
      const s = calcStats(transactions.filter((t) => getWeekStart(t.data) === w), settings);
      rec.push(s.receita);
      gas.push(s.gastosEmpresa);
      luc.push(s.lucro);
    });
    return {
      labels: lastWeeks.map((w) => formatWeekLabel(w).replace('Atual: ', '').slice(0, 5)),
      datasets: [
        { label: 'Faturamento', data: rec, backgroundColor: COLORS.ink },
        { label: 'Gastos', data: gas, backgroundColor: COLORS.operacional },
        { label: 'Lucro', data: luc, backgroundColor: COLORS.reserva },
      ],
    };
  }, [availableWeeks, transactions, settings]);

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'bottom', labels: { boxWidth: 10, boxHeight: 10, font: chartFont, color: COLORS.ink } },
      tooltip: { callbacks: { label: (ctx) => `${ctx.dataset.label}: ${brl(ctx.parsed.y)}` } },
    },
    scales: {
      x: { grid: { display: false }, ticks: { font: chartFont, color: COLORS.ink } },
      y: {
        grid: { color: 'rgba(15,30,61,0.08)' },
        border: { display: false },
        ticks: { font: chartFont, color: COLORS.ink, callback: (v) => compact.format(v) },
      },
    },
  };

  return (
    <div className="space-y-10">
      <section className="grid gap-6 pt-6 lg:grid-cols-[1.4fr_1fr] lg:items-end">
        <div className="min-w-0">
          <h1 className="sr-only">Resumo financeiro da Renova</h1>
          <p className="text-sm text-ink/70">{periodText}</p>
          <p
            className={`display mt-1 break-words text-4xl sm:text-6xl lg:text-7xl ${stats.lucro < 0 ? 'text-neg' : ''}`}
            aria-label={`Lucro real ${brl(stats.lucro)}`}
          >
            {brl(stats.lucro)}
          </p>
          <p className="mt-2 max-w-md text-ink/80">
            de lucro real, {stats.margem.toFixed(1)}% de margem sobre {brl(stats.receita)} faturados.
          </p>
        </div>

        <div className="border-l-4 border-sun pl-4">
          <p className="text-sm text-ink/70">{tituloCota}</p>
          <p className="display break-words text-3xl sm:text-4xl">{brl(stats.porSocio)}</p>
          <p className="mt-1 text-sm text-ink/80">
            Já separamos {brl(stats.reservaValor)} de reserva ({stats.reservaPct}%).
          </p>
          {ausentes.length > 0 && (
            <p className="mt-1 text-sm text-ink/80">
              {stats.modo === 'repassar'
                ? `${ausentes.map((s) => s.nome).join(' e ')} está ausente: a parte ${ausentes.length === 1 ? 'dele' : 'deles'} vai para quem ficou.`
                : `${ausentes.map((s) => s.nome).join(' e ')} está ausente: ${brl(stats.guardado)} ficam guardados na empresa.`}
            </p>
          )}
        </div>
      </section>

      <button onClick={onCopy} className="btn btn-line -mt-4 w-full sm:w-auto">
        Copiar resumo para o WhatsApp
      </button>

      <section className="space-y-3">
        <SectionTitle aside={<span className="text-sm text-ink/60">Hoje, sem filtro de período</span>}>Caixa</SectionTitle>
        <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
          <div className="bg-white px-4 py-3 sm:px-5">
            <LedgerRow label="Caixa atual" value={caixa.caixa} tone={caixa.caixa < 0 ? 'neg' : ''} />
            <LedgerRow label="Contas a pagar" value={caixa.aPagarContas} sign="− " />
            <LedgerRow label="Fixas deste mês ainda não pagas" value={caixa.aPagarFixas} sign="− " />
            <LedgerRow label="Sobra se pagar tudo" value={caixa.sobra} strong tone={caixa.sobra < 0 ? 'neg' : ''} />
            <LedgerRow label={`Reserva mínima (${caixa.reservaMeses} ${caixa.reservaMeses === 1 ? 'mês' : 'meses'} de fixas)`} value={caixa.reservaMin} sign="− " />
            <LedgerRow label="Pode retirar com segurança" value={caixa.retiradaSegura} strong />
          </div>
          <div className="space-y-3 text-sm">
            <div className="border-l-4 border-brand pl-3">
              <p className="text-ink/70">A receber de obras aprovadas</p>
              <p className="break-words text-lg font-bold">{brl(caixa.aReceber)}</p>
            </div>
            <div className="border-l-4 border-ink pl-3">
              <p className="text-ink/70">Fôlego do caixa</p>
              <p className="text-lg font-bold">
                {caixa.folegoSemanas === null ? 'sem gastos recentes' : `${caixa.folegoSemanas.toFixed(1).replace('.', ',')} semanas de gastos`}
              </p>
            </div>
            <p className="text-ink/60">Retire só o que passa da reserva mínima. Se o caixa não bater com o dinheiro que você tem, use o contestador.</p>
            <button onClick={onContest} className="btn btn-line w-full sm:w-auto">Conferir com a carteira</button>
          </div>
        </div>
      </section>

      <section className="space-y-4">
        <SectionTitle>Para onde foi o faturamento</SectionTitle>
        {splitTotal > 0 ? (
          <div className="flex h-4 w-full overflow-hidden bg-ink/10" role="img" aria-label="Divisão do faturamento entre custos, reserva e lucro livre">
            {split.map((s) => (
              <div key={s.label} style={{ width: `${(s.value / splitTotal) * 100}%`, background: s.color }} />
            ))}
          </div>
        ) : (
          <p className="text-sm text-ink/60">Nenhum lançamento neste período ainda.</p>
        )}
        <dl className="grid grid-cols-2 gap-x-4 gap-y-4 text-sm sm:grid-cols-3 lg:grid-cols-6">
          {split.map((s) => (
            <div key={s.label} className="min-w-0">
              <dt className="flex items-center gap-2 text-ink/70">
                <span className="h-2.5 w-2.5 shrink-0" style={{ background: s.color }} />
                <span className="min-w-0 break-words">{s.label}</span>
              </dt>
              <dd className="mt-0.5 break-words text-base font-bold">{brl(s.value)}</dd>
              <dd className="text-ink/60">{pct(s.value)}% do faturamento</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid gap-10 lg:grid-cols-2">
        <section className="space-y-3">
          <SectionTitle>Fechamento</SectionTitle>
          <div className="bg-white px-4 py-3 sm:px-5">
            <LedgerRow label="Faturamento" value={stats.receita} />
            <LedgerRow label="Contratados" value={stats.contratado} sign="− " />
            <LedgerRow label="Ferramentas" value={stats.ferramenta} sign="− " />
            <LedgerRow label="Operacional" value={stats.operacional} sign="− " />
            <LedgerRow label="Despesas fixas" value={stats.fixa} sign="− " />
            <LedgerRow label="Lucro real" value={stats.lucro} strong />
            <LedgerRow label={`Reserva (${stats.reservaPct}%)`} value={stats.reservaValor} sign="− " />
            <LedgerRow label="Livre para os sócios" value={stats.lucroDisponivel} strong />
          </div>
        </section>

        <section className="space-y-6">
          <div className="space-y-3">
            <SectionTitle>Avisos</SectionTitle>
            <ul className="space-y-2">
              {alerts.map((a, idx) => (
                <li key={idx} className={`break-words border-l-4 bg-white px-4 py-3 text-sm ${alertBar[a.level] || 'border-ink'}`}>
                  {a.text}
                  {a.go && (
                    <button onClick={() => onGo(a.go)} className="link ml-2 font-semibold">
                      Ver
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
          <div className="space-y-3">
            <SectionTitle>O que fazer</SectionTitle>
            <ul className="space-y-3 text-sm leading-relaxed">
              {recs.map((r, idx) => (
                <li key={idx} className="break-words">{r}</li>
              ))}
            </ul>
          </div>
        </section>
      </div>

      <section className="space-y-4">
        <SectionTitle aside={<span className={`text-sm font-semibold ${stats.saldoRestanteSocios < 0 ? 'text-neg' : ''}`}>Ainda livre: {brl(stats.saldoRestanteSocios)}</span>}>
          Retiradas dos sócios
        </SectionTitle>
        <div className="grid gap-5 sm:grid-cols-2">
          {socios.map((s) => {
            const ratio = s.cota > 0 ? s.retirado / s.cota : s.retirado > 0 ? 2 : 0;
            return (
              <div key={s.nome} className={`min-w-0 ${s.ausente ? 'opacity-70' : ''}`}>
                <div className="flex flex-wrap items-baseline justify-between gap-x-3 text-sm">
                  <span className="font-semibold">
                    {s.nome}
                    {s.ausente && <span className="ml-2 border border-ink/40 px-1.5 py-0.5 text-xs font-semibold">Ausente</span>}
                  </span>
                  <span>
                    {brl(s.retirado)} <span className="text-ink/60">de {brl(s.cota)}</span>
                  </span>
                </div>
                <div className="mt-2 h-2 w-full bg-ink/10">
                  <div className={ratio > 1 ? 'h-full bg-neg' : 'h-full bg-ink'} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
                </div>
                {s.ausente && (
                  <p className="mt-1 text-sm text-ink/70">{s.volta ? `Volta em ${formatDateBR(s.volta)}.` : 'Sem data de volta definida.'}</p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="space-y-4">
        <SectionTitle>Últimas semanas</SectionTitle>
        <div className="relative h-64 min-w-0 bg-white p-3">
          <Bar data={chartData} options={chartOptions} />
        </div>
      </section>

      <section className="space-y-2">
        <SectionTitle>Resultado por obra</SectionTitle>
        {obrasList.length === 0 ? (
          <p className="py-4 text-sm text-ink/60">Ainda não há obras. Ao lançar uma entrada, escreva o nome da obra (por exemplo, Apto Centro).</p>
        ) : (
          <ul>
            {obrasList.map((o) => (
              <li key={o.nome} className="border-b border-ink/10 py-4">
                <div className="flex items-baseline justify-between gap-3">
                  <p className="min-w-0 break-words font-semibold">{o.nome}</p>
                  <p className={`shrink-0 text-sm ${o.pctCusto > 70 ? 'font-bold text-neg' : 'text-ink/70'}`}>{o.pctCusto.toFixed(0)}% de custo</p>
                </div>
                <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-5">
                  <div className="min-w-0"><dt className="text-ink/60">Orçado</dt><dd className="break-words">{o.orcado > 0 ? brl(o.orcado) : 'sem orçamento'}</dd></div>
                  <div className="min-w-0"><dt className="text-ink/60">Recebido</dt><dd className="break-words">{brl(o.receita)}</dd></div>
                  <div className="min-w-0"><dt className="text-ink/60">A receber</dt><dd className="break-words">{o.orcado > 0 ? brl(o.aReceber) : '—'}</dd></div>
                  <div className="min-w-0"><dt className="text-ink/60">Gasto</dt><dd className="break-words">{brl(o.custo)}</dd></div>
                  <div className="min-w-0"><dt className="text-ink/60">Saldo</dt><dd className={`break-words font-bold ${o.saldo < 0 ? 'text-neg' : 'text-pos'}`}>{brl(o.saldo)}</dd></div>
                </dl>
                <ObraMargem o={o} />
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
