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

## Atualização 4: parcelas a receber

No SQL Editor do Supabase, rode `supabase/migracao-4.sql` (depois da migracao-3). Na aba Contas aparece o botão **A receber**: cadastre parcelas ou gere de um orçamento aprovado (entrada + parcelas), registre recebimentos parciais e cobre o cliente pelo WhatsApp com a mensagem pronta.

## Atualização 5: margem do orçamento

Rode `supabase/migracao-5.sql`. No orçamento há o campo **Custo estimado da obra** (interno, não aparece para o cliente). Nos orçamentos aprovados, o Resumo compara esse valor com o que foi gasto na obra e avisa quando chega perto ou estoura.

## Atualização 6: diárias dos funcionários

Rode `supabase/migracao-6.sql`. Em Contas, aba **Diárias**: cadastre cada funcionário com o valor da diária, toque nos dias trabalhados (1 diária, meia, apagar) e, no fim da semana, feche para gerar uma conta a pagar por funcionário e obra. O pagamento (parcial ou total) continua em A pagar.

## Atualização 7: clientes em potencial, agenda e grupo

Rode `supabase/migracao-7.sql`. Na aba **Vendas**, escolha **Clientes**: cadastre contatos (ou cole vários), e o painel mostra a próxima mensagem de cada etapa, abre o Instagram (direct) ou o WhatsApp do contato e agenda o retorno sozinho depois que você confirma o envio. Em **Mais**: mande o resumo do dia no grupo do WhatsApp (você escolhe o grupo e toca em enviar) e baixe a agenda completa (.ics) para o celular.

## Atualização 8: andamento da obra

Rode `supabase/migracao-8.sql` (cria as tabelas e a pasta privada de fotos `obra-fotos`). Na aba **Obras**: escolha a obra, crie as etapas (ou use as prontas de pintura), toque na etapa para marcar *fazendo agora* / *pronta*, registre o dia com texto e fotos, e defina o prazo. Se a obra demorar mais, mude a previsão: o painel guarda a primeira data e mostra quanto foi empurrada. Dá para copiar ou mandar a atualização pronta para o cliente no WhatsApp.

## Atualização 9: dono x funcionários

Rode `supabase/migracao-9.sql` UMA vez, depois da migracao-8 e antes de qualquer funcionário criar conta. Quem já tem conta (você e seu sócio) vira dono automaticamente. A partir daí o banco só entrega o financeiro ao dono.

- **Dono:** aba Obras > Equipe. Cadastre o funcionário, gere o convite e mande pelo WhatsApp. Escale quem vai em qual obra e dia (isso libera a obra no celular dele), publique avisos, confira o ponto e transforme em diária. Para cada funcionário, escolha se ele vê o endereço e o prazo.
- **Funcionário:** cria conta (usuário e senha), digita o código e cai numa tela própria com ponto (entrada e saída, hora do servidor), avisos, próxima obra, e a aba Obra para marcar etapas e mandar fotos. Não vê dinheiro, orçamentos, clientes nem outros funcionários.
- Contas sem código não veem nada. Por isso os cadastros podem ficar abertos no Supabase; se preferir fechar, crie o usuário em Authentication > Users e ele só digita o código no primeiro acesso.

## Atualização 10: contestador do caixa

Rode `supabase/migracao-10.sql` (depois da 9). Em **Mais > Contestar o caixa** (ou o botão "Conferir com a carteira" no Resumo) você digita quanto tem de verdade. O painel mostra a diferença e aponta pistas: lançamento com valor igual à diferença, entrada e saída trocadas, zero a mais ou a menos, lançamentos repetidos, dois lançamentos que somam a diferença, e contas ou parcelas que talvez já foram pagas ou recebidas sem baixa. Cada lançamento pode ser contestado (etiqueta no extrato). A diferença pode ser acertada pelo saldo inicial, lançada como gasto/entrada ou guardada em aberto. Tudo fica no histórico de conferências.

## Atualização 11: sócio ausente

Rode `supabase/migracao-11.sql`. Em Configurações, marque o sócio como ausente (desativado) e informe a data de volta (já vem 6 meses à frente). Enquanto ausente, ele não aparece nas retiradas e a cota dele fica guardada na empresa (ou vai toda para o outro sócio, à escolha). Na data de volta ele reativa sozinho, e as semanas anteriores à ausência não mudam.
