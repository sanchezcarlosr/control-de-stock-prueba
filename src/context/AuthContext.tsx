import {createContext,useContext,useEffect,useState} from 'react';
import type {Session} from '@supabase/supabase-js';
import {supabase,isSupabaseConfigured} from '../lib/supabase';
import type {Perfil} from '../types/database';

type AuthValue = {
  session:Session|null; perfil:Perfil|null; isAdmin:boolean; loading:boolean;
  signIn:(email:string,password:string)=>Promise<void>; signOut:()=>Promise<void>;
};
const C = createContext<AuthValue>(null!);

export function AuthProvider({children}:{children:React.ReactNode}) {
  const [session,setSession] = useState<Session|null>(null);
  const [perfil,setPerfil] = useState<Perfil|null>(null);
  const [loading,setLoading] = useState(true);

  useEffect(()=>{
    if(!isSupabaseConfigured){ setLoading(false); return; }
    supabase.auth.getSession().then(({data})=>{ setSession(data.session); setLoading(false); });
    const {data:{subscription}} = supabase.auth.onAuthStateChange((_e,s)=>setSession(s));
    return ()=>subscription.unsubscribe();
  },[]);

  const userId = session?.user.id;
  useEffect(()=>{
    if(!userId){ setPerfil(null); return; }
    supabase.from('perfiles').select('*').eq('id',userId).maybeSingle()
      .then(({data})=>setPerfil((data as Perfil|null)??null));
  },[userId]);

  const value:AuthValue = {
    session, perfil, isAdmin: perfil?.rol==='admin' && perfil.activo, loading,
    signIn: async (email,password)=>{ const {error}=await supabase.auth.signInWithPassword({email,password}); if(error) throw error; },
    signOut: async ()=>{ const {error}=await supabase.auth.signOut(); if(error) throw error; },
  };
  return <C.Provider value={value}>{children}</C.Provider>;
}
export const useAuth = () => useContext(C);
