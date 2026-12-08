import React, { useCallback, useEffect, useState } from 'react';
import { supabase } from './lib/supabase';
import Auth from './components/Auth';
import Dashboard from './components/Dashboard';
import WorkerApp, { ConviteScreen } from './components/WorkerApp';

export default function App() {
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(true);
  const [role, setRole] = useState(null); // { papel: 'dono' | 'funcionario' | 'nenhum', ... }

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session: s } }) => {
      setSession(s);
      setChecking(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      if (!s) setRole(null);
    });

    return () => subscription.unsubscribe();
  }, []);

  const loadRole = useCallback(async () => {
    const { data, error } = await supabase.rpc('meu_papel');
    // Antes de rodar a migracao-9 a funcao nao existe: o painel continua abrindo normal para o dono.
    // (A protecao dos dados vem do banco; esta tela so escolhe qual lado mostrar.)
    if (error) {
      setRole({ papel: /meu_papel|function|schema cache/i.test(error.message || '') ? 'dono' : 'nenhum' });
      return;
    }
    setRole(data);
  }, []);

  useEffect(() => {
    if (session) loadRole();
  }, [session, loadRole]);

  if (checking || (session && !role)) {
    return <div className="min-h-screen grid place-items-center text-sm text-ink/60">Abrindo o painel…</div>;
  }

  if (!session) return <Auth />;
  if (role.papel === 'funcionario') return <WorkerApp session={session} profile={role} />;
  if (role.papel === 'nenhum') return <ConviteScreen email={session.user.email} onDone={loadRole} onSignOut={() => supabase.auth.signOut()} />;
  return <Dashboard session={session} />;
}
