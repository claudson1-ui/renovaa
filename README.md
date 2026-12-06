# Renova (@renova.sjt) — Painel Contábil Semanal

Sistema financeiro para empresas de pintura e reforma (2 sócios), com controle semanal automático, rateio de reserva da empresa, acompanhamento por obra, alertas de gastos e sincronização em tempo real via Supabase.

## Setup Rápido

1. Crie um projeto gratuito no **Supabase** (supabase.com).
2. No **SQL Editor** do Supabase, cole e execute o arquivo `supabase/schema.sql`.
3. Em **Project Settings > API**, copie a `Project URL` e a `anon public key`.
4. Crie um arquivo `.env` baseado no `.env.example` e preencha suas chaves.
5. Rode localmente:
   ```bash
   npm install
   npm run dev