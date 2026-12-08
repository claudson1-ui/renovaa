import React, { useState } from 'react';
import { supabase } from '../lib/supabase';
import Brand from './Brand';

function traduzErro(msg = '') {
  const m = msg.toLowerCase();
  if (m.includes('invalid login')) return 'Usuário ou senha incorretos.';
  if (m.includes('signups not allowed') || m.includes('signup is disabled'))
    return 'Novos cadastros estão desativados. Peça ao dono da Renova para criar o seu acesso.';
  if (m.includes('already registered')) return 'Este e-mail já tem conta. Use Entrar.';
  if (m.includes('email not confirmed')) return 'Confirme o e-mail pelo link que enviamos antes de entrar.';
  if (m.includes('password')) return 'A senha precisa ter pelo menos 6 caracteres.';
  return msg || 'Não foi possível entrar. Tente de novo.';
}

export default function Auth() {
  const [isSignUp, setIsSignUp] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState({ type: '', text: '' });

  // Funcionário pode usar só um nome de usuário (sem @): o painel completa com um e-mail interno
  const toEmail = (v) => {
    const t = v.trim().toLowerCase().replace(/\s+/g, '');
    return t.includes('@') ? t : `${t}@equipe.renova`;
  };

  async function handleSubmit(e) {
    e.preventDefault();
    setLoading(true);
    setMessage({ type: '', text: '' });

    try {
      if (isSignUp) {
        const { error } = await supabase.auth.signUp({ email: toEmail(email), password });
        if (error) throw error;
        setMessage({
          type: 'success',
          text: 'Conta criada. Se o Supabase pedir confirmação, abra o link no seu e-mail. Depois é só entrar.',
        });
        setIsSignUp(false);
      } else {
        const { error } = await supabase.auth.signInWithPassword({ email: toEmail(email), password });
        if (error) throw error;
      }
    } catch (err) {
      setMessage({ type: 'error', text: traduzErro(err.message) });
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col justify-center px-5 py-10">
      <div className="mx-auto w-full max-w-sm">
        <Brand />
        <h1 className="display mt-10 text-3xl leading-tight">
          {isSignUp ? 'Criar acesso' : 'Entrar no financeiro'}
        </h1>
        <p className="mt-2 text-sm text-ink/70">Painel da Renova.</p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-4">
          <div>
            <label htmlFor="email" className="label">E-mail ou usuário</label>
            <input
              id="email"
              type="text"
              autoCapitalize="none"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field"
            />
          </div>

          <div>
            <label htmlFor="senha" className="label">Senha</label>
            <input
              id="senha"
              type="password"
              required
              minLength={6}
              autoComplete={isSignUp ? 'new-password' : 'current-password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field"
            />
          </div>

          {message.text && (
            <p
              role="alert"
              className={`border-l-4 bg-white px-3 py-2 text-sm ${
                message.type === 'error' ? 'border-neg text-neg' : 'border-pos text-pos'
              }`}
            >
              {message.text}
            </p>
          )}

          <button type="submit" disabled={loading} className="btn btn-primary w-full py-2.5">
            {loading ? 'Aguarde…' : isSignUp ? 'Criar conta' : 'Entrar'}
          </button>
        </form>

        <button
          type="button"
          onClick={() => {
            setIsSignUp(!isSignUp);
            setMessage({ type: '', text: '' });
          }}
          className="link mt-6"
        >
          {isSignUp ? 'Já tenho conta' : 'Primeiro acesso? Criar conta'}
        </button>
      </div>
    </div>
  );
}
