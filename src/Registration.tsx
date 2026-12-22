import {useState} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
export function Registration({client,onBack,invitationToken=''}:{invitationToken?:string;client:SupabaseClient;onBack:()=>void}){
 const [busy,setBusy]=useState(false),[error,setError]=useState(''),[sent,setSent]=useState(false);
 const valid=/^[0-9a-f]{64}$/.test(invitationToken);
 async function submit(form:HTMLFormElement){
  if(!valid||busy||sent)return;
  setBusy(true);setError('');
  try{
   const email=String(new FormData(form).get('email')).trim();
   const {data,error}=await client.functions.invoke('request-beta-invite',{body:{email,token:invitationToken}});
   if(error||data?.status!=='accepted'){
    const status=(error as {context?:{status?:number}}|null)?.context?.status;
    if(status===403||status===400)throw new Error('Pozvánka není platná pro tento e-mail. Požádejte trenéra o novou.');
    if(status===429)throw new Error('Příliš mnoho žádostí. Zkuste to později.');
    throw new Error('Žádost se nepodařilo zpracovat. Zkuste to později nebo se obraťte na trenéra.');
   }
   form.reset();setSent(true);
  }catch(e){setError(e instanceof Error?e.message:'Žádost se nepodařilo zpracovat.');}finally{setBusy(false)}
 }
 return <><h1>Vytvořit účet</h1><p>Trenomi je v uzavřené betě. Na svůj e-mail si nechte poslat ověřovací odkaz. Heslo nastavíte až po ověření e-mailu a potom odešlete přihlášku do klubu.</p>{!valid?<p className="auth-error" role="alert">Pro registraci potřebujete platnou pozvánku od trenéra.</p>:sent?<p className="notice" role="status">Zkontrolujte svou e-mailovou schránku i spam. Otevřete nejnovější zprávu; pokud už účet máte, můžete se také přihlásit.</p>:<form onSubmit={e=>{e.preventDefault();void submit(e.currentTarget)}}><fieldset disabled={busy}><label>E-mail<input name="email" type="email" inputMode="email" autoCapitalize="none" spellCheck={false} autoComplete="email" maxLength={254} required/></label><button className="primary" disabled={busy}>{busy?'Odesílám…':'Poslat ověřovací odkaz'}</button></fieldset></form>}{error&&<p className="auth-error" role="alert">{error}</p>}<button className="text-button" disabled={busy} onClick={onBack}>Zpět k přihlášení</button><a className="text-button" href="/navod-clenove.html" target="_blank" rel="noopener noreferrer">Obrázkový návod pro nové členy</a></>;
}
