import React from 'react';
import { Sheet } from './ui';

export const TYPE_OPTIONS = [
  ['receita', 'Entrada (pagamento de obra)'],
  ['contratado', 'Contratados (diária ou empreita)'],
  ['ferramenta', 'Ferramentas e consumíveis'],
  ['operacional', 'Operacional (gasolina, almoço)'],
  ['fixa', 'Despesa fixa (aluguel, internet, imposto)'],
];

export function TxSheet({ open, onClose, form, setForm, onSubmit, saving, settings, existingObras }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={form.id ? 'Editar lançamento' : 'Novo lançamento'}
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn btn-line">
            Cancelar
          </button>
          <button type="submit" form="tx-form" disabled={saving} className="btn btn-primary flex-1 sm:flex-none">
            {saving ? 'Salvando…' : 'Salvar lançamento'}
          </button>
        </div>
      }
    >
      <form id="tx-form" onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="f-valor" className="label">Valor (R$)</label>
          <input
            id="f-valor"
            type="number"
            inputMode="decimal"
            step="0.01"
            min="0.01"
            required
            placeholder="0,00"
            value={form.valor}
            onChange={(e) => setForm({ ...form, valor: e.target.value })}
            className="field"
          />
        </div>

        <div>
          <label htmlFor="f-tipo" className="label">Categoria</label>
          <select
            id="f-tipo"
            value={form.tipo}
            onChange={(e) => setForm({ ...form, tipo: e.target.value })}
            className="field"
          >
            {TYPE_OPTIONS.map(([v, l]) => (
              <option key={v} value={v}>{l}</option>
            ))}
            <option value="retirada_s1">Retirada de {settings.socio1_nome}</option>
            <option value="retirada_s2">Retirada de {settings.socio2_nome}</option>
          </select>
        </div>

        <div>
          <label htmlFor="f-obra" className="label">Obra ou cliente</label>
          <input
            id="f-obra"
            type="text"
            list="obras-datalist"
            required
            placeholder="Apto Centro"
            value={form.obra}
            onChange={(e) => setForm({ ...form, obra: e.target.value })}
            className="field"
          />
          <datalist id="obras-datalist">
            {existingObras.map((o) => (
              <option key={o} value={o} />
            ))}
          </datalist>
        </div>

        <div>
          <label htmlFor="f-desc" className="label">Descrição</label>
          <input
            id="f-desc"
            type="text"
            required
            placeholder="2 diárias de pintor"
            value={form.descricao}
            onChange={(e) => setForm({ ...form, descricao: e.target.value })}
            className="field"
          />
        </div>

        <div>
          <label htmlFor="f-data" className="label">Data</label>
          <input
            id="f-data"
            type="date"
            required
            value={form.data}
            onChange={(e) => setForm({ ...form, data: e.target.value })}
            className="field"
          />
        </div>
      </form>
    </Sheet>
  );
}

export function SettingsSheet({ open, onClose, settings, setSettings, onSubmit, saving }) {
  const num = (k, v) => setSettings({ ...settings, [k]: v });
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Configurações"
      footer={
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn btn-line">
            Cancelar
          </button>
          <button type="submit" form="cfg-form" disabled={saving} className="btn btn-primary flex-1 sm:flex-none">
            {saving ? 'Salvando…' : 'Salvar configurações'}
          </button>
        </div>
      }
    >
      <form id="cfg-form" onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="c-s1" className="label">Nome do sócio 1</label>
          <input id="c-s1" type="text" required value={settings.socio1_nome} onChange={(e) => num('socio1_nome', e.target.value)} className="field" />
        </div>
        <div>
          <label htmlFor="c-s2" className="label">Nome do sócio 2</label>
          <input id="c-s2" type="text" required value={settings.socio2_nome} onChange={(e) => num('socio2_nome', e.target.value)} className="field" />
        </div>
        <div>
          <label htmlFor="c-res" className="label">Reserva da empresa (%)</label>
          <input id="c-res" type="number" inputMode="decimal" min="0" max="50" required value={settings.reserva_pct} onChange={(e) => num('reserva_pct', e.target.value)} className="field" />
        </div>
        <div>
          <label htmlFor="c-ac" className="label">Avisar se contratados passar de (%)</label>
          <input id="c-ac" type="number" inputMode="decimal" min="5" max="95" required value={settings.alerta_contratados_pct} onChange={(e) => num('alerta_contratados_pct', e.target.value)} className="field" />
        </div>
        <div>
          <label htmlFor="c-af" className="label">Avisar se ferramentas passar de (%)</label>
          <input id="c-af" type="number" inputMode="decimal" min="1" max="95" required value={settings.alerta_ferramentas_pct} onChange={(e) => num('alerta_ferramentas_pct', e.target.value)} className="field" />
        </div>
      </form>
    </Sheet>
  );
}

export function FixedSheet({ open, onClose, form, setForm, onSubmit, onDelete, saving }) {
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={form.id ? 'Editar despesa fixa' : 'Nova despesa fixa'}
      footer={
        <div className="flex items-center justify-between gap-2">
          {form.id ? (
            <button type="button" onClick={() => onDelete(form.id)} className="link text-neg">
              Excluir
            </button>
          ) : (
            <span />
          )}
          <button type="submit" form="fixed-form" disabled={saving} className="btn btn-primary">
            {saving ? 'Salvando…' : 'Salvar'}
          </button>
        </div>
      }
    >
      <form id="fixed-form" onSubmit={onSubmit} className="space-y-4">
        <div>
          <label htmlFor="x-nome" className="label">Nome</label>
          <input id="x-nome" type="text" required placeholder="Aluguel do depósito" value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="field" />
        </div>
        <div>
          <label htmlFor="x-valor" className="label">Valor por mês (R$)</label>
          <input id="x-valor" type="number" inputMode="decimal" step="0.01" min="0.01" required placeholder="0,00" value={form.valor} onChange={(e) => setForm({ ...form, valor: e.target.value })} className="field" />
        </div>
        <div>
          <label htmlFor="x-dia" className="label">Vence todo dia</label>
          <input id="x-dia" type="number" inputMode="numeric" min="1" max="31" required value={form.dia_vencimento} onChange={(e) => setForm({ ...form, dia_vencimento: e.target.value })} className="field" />
        </div>
        <label className="flex min-h-[44px] items-center gap-3 text-sm font-semibold">
          <input type="checkbox" checked={form.ativa} onChange={(e) => setForm({ ...form, ativa: e.target.checked })} className="h-5 w-5 accent-[#0F1E3D]" />
          Despesa ativa (desmarque para pausar)
        </label>
      </form>
    </Sheet>
  );
}
