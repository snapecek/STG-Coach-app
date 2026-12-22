import {BetaWelcome} from './BetaWelcome';
import {hasBetaAuthIntent} from './betaEntry';
import {CoachPushSettings} from './CoachPushSettings';
import {authRedirectUrl,isNativeApp} from './nativePlatform';
import {AppHelp} from './AppHelpDialog';
import {WorkspaceHeader} from './WorkspaceHeader';
import {createPortal} from 'react-dom';
import {NotificationSettings} from './NotificationSettings';
import {useExperience} from './Experience';
import {applyUiPalette,accountUiPalette} from './appearance';
import {configureDiagnostics} from './clientDiagnostics';
import {requestLeave} from './UnsavedChanges';
import {LoadBoundary} from './LoadBoundary';
import {ClubFeesButton} from './ClubFeesEntry';
import {useClubLiveSync} from './clubLiveSync';
import {useAutoRefresh} from './useAutoRefresh';
import {disableCoachPush,reconcilePushIdentity,readPushTarget,type PushTarget} from './coachPush';
import {ClubSwitcher} from './ClubSwitcher';
import {ClubIdentity} from './ClubIdentity';
import {useClubProfile} from './clubSettings';
import {PrimaryClubSetting} from './PrimaryClubSetting';
import {ClubArchiveRecovery} from './ClubArchiveRecovery';
import {ThemeSwitch} from './ThemeSwitch';
import {AppFeedback} from './AppFeedback';
import {BrandLogo} from './BrandLogo';
import {PasswordInput} from './PasswordInput';
import {useEffect,useRef,useState,lazy} from 'react';
import type {Session,SupabaseClient} from '@supabase/supabase-js';
import {MessageCircle,LogOut,ShieldCheck,RefreshCw,UserRound,Mail,KeyRound,UserRoundCheck,Settings,CircleHelp,ChevronDown} from 'lucide-react';
import {configuredClient,loadClubAccess,rememberLoginEnabled,setRememberLogin,type ClubAccess} from './supabase';
import {acceptInvitation} from './memberAccess';
import {parseAuthLink,cleanAuthUrl,validateNewPassword,type AuthLink} from './authLinks';
const Registration=lazy(()=>import('./Registration').then(m=>({default:m.Registration})));
const ApplicantPanel=lazy(()=>import('./ApplicantPanel').then(m=>({default:m.ApplicantPanel})));
const ClubDashboard=lazy(()=>import('./ClubDashboard').then(m=>({default:m.ClubDashboard})));
const MemberDashboard=lazy(()=>import('./MemberDashboard').then(m=>({default:m.MemberDashboard})));
const invitationKey='stg-pending-invitation',passwordSetupKey='stg-password-setup',joinInvitationKey='stg-pending-join-invitation';
let initialLink:AuthLink|undefined,linkPromise:Promise<void>|undefined;
function readInitialLink(){
 if(initialLink)return initialLink;
 const join=new URL(window.location.href).searchParams.get('join-invite');if(join)sessionStorage.setItem(joinInvitationKey,join);
 initialLink=parseAuthLink(window.location.href);
 if(initialLink.passwordSetup)sessionStorage.setItem(passwordSetupKey,'1');else if(sessionStorage.getItem(passwordSetupKey)==='1')initialLink.passwordSetup=true;
 if(initialLink.invite)sessionStorage.setItem(invitationKey,initialLink.invite);else if(new URL(window.location.href).searchParams.has('club-invite'))sessionStorage.removeItem(invitationKey);
 history.replaceState(history.state,'',cleanAuthUrl(window.location.href));
 return initialLink;
}
function initializeAuthLink(client:SupabaseClient,link:AuthLink){
 configureDiagnostics(client);
 if(linkPromise)return linkPromise;
 linkPromise=(async()=>{
  if(link.error)throw new Error('Odkaz je neplatný, vypršel nebo už byl použit. E-mailové odkazy jsou jednorázové. Pokud už máte heslo, přihlaste se e-mailem a heslem. Jinak si níže vyžádejte nový odkaz pro nastavení hesla.');
  if(link.accessToken||link.refreshToken){
   if(!link.accessToken||!link.refreshToken)throw new Error('Odkaz není úplný. Požádejte o nový.');
   const {error}=await client.auth.setSession({access_token:link.accessToken,refresh_token:link.refreshToken});
   if(error)throw new Error('Odkaz nelze ověřit. Požádejte o nový.');
   const user=await client.auth.getUser();if(user.error||!user.data.user)throw new Error('Přihlášení z odkazu nelze ověřit.');
  }else if(link.code){const {error}=await client.auth.exchangeCodeForSession(link.code);if(error)throw new Error('Odkaz nelze ověřit. Otevřete jej v původním prohlížeči nebo požádejte o nový.');}
 })().finally(()=>{
  link.accessToken=null;link.refreshToken=null;link.code=null;
  // Keep the result for concurrent mounts, but consume it before the beta
  // welcome screen can mount a fresh login form after logout.
  linkPromise=Promise.resolve();
 });
 return linkPromise;
}
export function CloudWorkspace(){
 const [brandTarget,setBrandTarget]=useState<HTMLDivElement|null>(null);
 const [pushTarget,setPushTarget]=useState(()=>readPushTarget(window.location.href));
 const [setup]=useState(()=>{try{return {client:configuredClient(),error:''}}catch(error){return {client:undefined,error:error instanceof Error?error.message:'Konfigurace není dostupná.'}}});
 function authIntent(){
  let pending=false;try{pending=[invitationKey,passwordSetupKey,joinInvitationKey].some(key=>!!sessionStorage.getItem(key))}catch{}
  return hasBetaAuthIntent(window.location.href,pending||!!pushTarget);
 }
 const [showWelcome,setShowWelcome]=useState(()=>!isNativeApp()&&!authIntent());
 const [sessionKnown,setSessionKnown]=useState(!setup.client),[hasSession,setHasSession]=useState(false);
 useEffect(()=>{
  if(!setup.client)return;let alive=true,revision=0;
  const {data:{subscription}}=setup.client.auth.onAuthStateChange((event,next)=>{if(alive){revision++;setHasSession(!!next);setSessionKnown(true);if(event==='SIGNED_OUT')setShowWelcome(true)}});
  const snapshot=revision;
  void setup.client.auth.getSession().then(({data})=>{if(alive&&revision===snapshot){setHasSession(!!data.session);setSessionKnown(true)}}).catch(()=>{if(alive)setSessionKnown(true)});
  return()=>{alive=false;subscription.unsubscribe()};
 },[setup.client]);
 useEffect(()=>{
  const receive=(event:MessageEvent)=>{
   if(event.data?.type!=='trenomi-open-event')return;
   try{
    const url=new URL(String(event.data.url),location.origin);if(url.origin!==location.origin||url.pathname!=='/')return;
    const target=readPushTarget(url.href);if(!target)return;
    const current=new URL(location.href);for(const key of ['rsvp-club','rsvp-event'])current.searchParams.delete(key);
    current.searchParams.set('push-club',target.clubId);current.searchParams.set('push-event',target.eventId);
    if(target.kind)current.searchParams.set('push-kind',target.kind);else current.searchParams.delete('push-kind');
    history.replaceState(history.state,'',current.pathname+current.search+current.hash);
    setPushTarget(target);setShowWelcome(false);
   }catch{/* Ignore malformed external messages. */}
  };
  navigator.serviceWorker?.addEventListener('message',receive);return()=>navigator.serviceWorker?.removeEventListener('message',receive);
 },[]);
 if(!isNativeApp()&&showWelcome&&!authIntent()){
  if(!sessionKnown)return <div className="auth-screen"><p role="status">Ověřuji přihlášení…</p></div>;
  if(!hasSession)return <BetaWelcome onEnter={()=>setShowWelcome(false)}/>;
 }
 const brand=<a className="brand" href="/"><BrandLogo/></a>;
 return <div className="auth-screen cloud-screen"><div className="auth-card cloud-card">{brandTarget?createPortal(brand,brandTarget):brand}<div className="eyebrow">KLUBOVÝ PROSTOR</div>{setup.client?<AuthWorkspace client={setup.client} onBrandTarget={setBrandTarget} pushTarget={pushTarget} onPushConsumed={()=>setPushTarget(null)}/>:<><h1>Připoj svůj klub</h1><p role="status">{setup.error}</p><p>Připojení klubu vyžaduje nastavení Supabase. Členské údaje se bez něj nenačítají.</p></>}</div></div>;
}
function AuthWorkspace({client,onBrandTarget,pushTarget,onPushConsumed}:{client:SupabaseClient;onBrandTarget:(node:HTMLDivElement|null)=>void;pushTarget:PushTarget|null;onPushConsumed:()=>void}){
 const [notificationTarget,setNotificationTarget]=useState<HTMLDivElement|null>(null);
 const [navigationTarget,setNavigationTarget]=useState<HTMLDivElement|null>(null);
 const [desktopNavigationTarget,setDesktopNavigationTarget]=useState<HTMLDivElement|null>(null);
 const [guideRequest,setGuideRequest]=useState(0);
 const [helpOpen,setHelpOpen]=useState(false);
 const [rememberLogin,setRememberLoginChecked]=useState(rememberLoginEnabled);
 const [registering,setRegistering]=useState(false),[applying,setApplying]=useState(false),[pendingJoin,setPendingJoin]=useState(()=>sessionStorage.getItem(joinInvitationKey)||'');
 const [archiveVersion,setArchiveVersion]=useState(0);
 const [settingsRequest,setSettingsRequest]=useState<{clubId:string;serial:number}|null>(null);
 const [chatRequest,setChatRequest]=useState<{clubId:string;serial:number}|null>(null),[chatState,setChatState]=useState({unread:0,active:false});
 const userMenu=useRef<HTMLDetailsElement>(null);const [feedbackOpen,setFeedbackOpen]=useState(false);
 useEffect(()=>{setFeedbackOpen(false)},[client]);
 useEffect(()=>{const outside=(e:PointerEvent)=>{if(userMenu.current&&!userMenu.current.contains(e.target as Node))userMenu.current.open=false;};const escape=(e:KeyboardEvent)=>{if(e.key==='Escape'&&userMenu.current)userMenu.current.open=false;};document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape);return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}},[]);

 const [link]=useState(readInitialLink),[pendingInvite,setPendingInvite]=useState(()=>sessionStorage.getItem(invitationKey)||''),[passwordSetup,setPasswordSetup]=useState(link.passwordSetup),[confirmingLink,setConfirmingLink]=useState(!!link.tokenHash&&!link.error),[forgot,setForgot]=useState(false),[notice,setNotice]=useState('');
 const [session,setSession]=useState<Session|null>(null),[initializing,setInitializing]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[clubs,setClubs]=useState<ClubAccess[]>([]),[loadingClubs,setLoadingClubs]=useState(false),[retry,setRetry]=useState(0),[activeClub,setActiveClub]=useState('');
 const experience=useExperience(client,session?.user);
 useEffect(()=>{applyUiPalette(accountUiPalette(session?experience.metadata:{}).id)},[session?.user.id,experience.metadata.ui_palette,experience.metadata.ui_palette_revision]);
 useEffect(()=>{setFeedbackOpen(false);setSettingsRequest(null);setChatRequest(null);setChatState({unread:0,active:false})},[activeClub,session?.user.id]);
 useEffect(()=>{setPendingJoin(sessionStorage.getItem(joinInvitationKey)||'')},[]);
 useEffect(()=>{if(!initializing)void reconcilePushIdentity(session?.user.id||null).catch(()=>{})},[initializing,session?.user.id]);
 useEffect(()=>{if(pushTarget&&clubs.some(c=>c.id===pushTarget.clubId)){setActiveClub(pushTarget.clubId);setApplying(false);setSettingsRequest(null);setChatRequest(null)}},[pushTarget,clubs]);
 const headerBranding=useClubProfile(client,activeClub,0);
 const identityId=useRef<string|undefined>(undefined),preferredClub=useRef('');
 useEffect(()=>{
   let mounted=true,revision=0;
   const {data:{subscription}}=client.auth.onAuthStateChange((_event,next)=>{revision++;if(mounted){if(identityId.current!==next?.user.id){setClubs([]);setActiveClub('');setError('');}identityId.current=next?.user.id;setSession(next);}});
   const snapshot=revision;
   initializeAuthLink(client,link).then(()=>client.auth.getSession()).then(({data,error})=>{if(mounted&&revision===snapshot){if(error)setError('Přihlášení nelze obnovit.');identityId.current=error?undefined:data.session?.user.id;setSession(error?null:data.session);}}).catch(err=>{if(mounted){setError(err instanceof Error?err.message:'Odkaz nelze ověřit.');link.passwordSetup=false;sessionStorage.removeItem(passwordSetupKey);setPasswordSetup(false);setSession(null);}}).finally(()=>{if(mounted)setInitializing(false)});
   return ()=>{mounted=false;subscription.unsubscribe();};
 },[client,link]);
 useEffect(()=>{
   let alive=true;setClubs([]);setActiveClub('');
   if(!session||passwordSetup||pendingInvite||confirmingLink){setLoadingClubs(false);return;}
   setLoadingClubs(true);setError('');
   Promise.all([loadClubAccess(client),client.auth.getUser()]).then(([result,identity])=>{if(identity.error||!identity.data.user)throw new Error('Přihlášení nelze ověřit.');if(alive){setSession(current=>current?.user.id===identity.data.user.id?{...current,user:identity.data.user}:current);setClubs(result);if(preferredClub.current&&result.some(c=>c.id===preferredClub.current)){setActiveClub(preferredClub.current);preferredClub.current=''}else if(pushTarget&&result.some(c=>c.id===pushTarget.clubId)){setActiveClub(pushTarget.clubId)}else {const primary=identity.data.user.user_metadata?.primary_club_id;if(typeof primary==='string'&&result.some(c=>c.id===primary))setActiveClub(primary);else if(result.length===1)setActiveClub(result[0].id);}}}).catch(err=>{if(alive)setError(err instanceof Error?err.message:'Klub se nepodařilo načíst.');}).finally(()=>{if(alive)setLoadingClubs(false);});
   return ()=>{alive=false;};
 },[session?.user.id,client,retry,passwordSetup,pendingInvite,confirmingLink]);
 useClubLiveSync(client,session&&clubs.some(c=>c.id===activeClub)?activeClub:'');
 useAutoRefresh(client,session?.user.id||'',{
  canRefresh:()=>!!session&&!initializing&&!loadingClubs&&!busy&&!passwordSetup&&!pendingInvite&&!confirmingLink,
  load:()=>loadClubAccess(client),
  apply:rows=>{setClubs(previous=>JSON.stringify(previous)===JSON.stringify(rows)?previous:rows);setActiveClub(previous=>rows.some(c=>c.id===previous)?previous:rows.length===1?rows[0].id:'')}
 });
 async function confirmEmailLink(){
  if(!link.tokenHash||!link.verificationType||busy)return;
  setBusy(true);setError('');
  try{
   const {data,error}=await client.auth.verifyOtp({token_hash:link.tokenHash,type:link.verificationType});
   if(error||!data.session)throw new Error('Odkaz nelze ověřit. Mohl vypršet nebo už byl použit. Vyžádejte si nový odkaz a otevřete nejnovější e-mail.');
   link.tokenHash=null;setSession(data.session);setConfirmingLink(false);
  }catch(e){setError(e instanceof Error?e.message:'Ověření se nepodařilo. Zkontrolujte připojení a zkuste to znovu.');}finally{setBusy(false)}
 }
 function leaveEmailConfirmation(recover=false){link.tokenHash=null;link.passwordSetup=false;setConfirmingLink(false);setPasswordSetup(false);sessionStorage.removeItem(passwordSetupKey);setForgot(recover);setError('');setNotice('');}
 async function signIn(form:HTMLFormElement){const fields=new FormData(form);setBusy(true);setError('');try{await setRememberLogin(fields.get('remember_login')==='on');const {error}=await client.auth.signInWithPassword({email:String(fields.get('email')).trim(),password:String(fields.get('password'))});if(error)setError('Přihlášení se nepodařilo. Zkontrolujte údaje a ověření e-mailu.');else form.reset();}catch(e){setError(e instanceof Error&&e.message.startsWith('Zařízení nepovoluje')?e.message:'Přihlášení se nepodařilo. Zkontrolujte připojení.');}finally{setBusy(false);}}
 async function signOut(){setApplying(false);setRegistering(false);setBusy(true);setError('');setClubs([]);setActiveClub('');try{await disableCoachPush(client);const {error}=await client.auth.signOut({scope:'local'});if(error)setError('Odhlášení se nepodařilo.');else {link.error=false;link.passwordSetup=false;sessionStorage.removeItem(passwordSetupKey);setSession(null);setPasswordSetup(false);}}catch{setError('Odhlášení se nepodařilo.');}finally{setBusy(false);}}
 async function resetPassword(form:HTMLFormElement){setBusy(true);setError('');try{const redirect=authRedirectUrl('recovery');if(pendingInvite)redirect.searchParams.set('club-invite',pendingInvite);if(pendingJoin)redirect.searchParams.set('join-invite',pendingJoin);const {error}=await client.auth.resetPasswordForEmail(String(new FormData(form).get('email')).trim(),{redirectTo:redirect.href});if(error)throw new Error();setNotice('Pokud má tento e-mail účet, přijde odkaz na obnovu hesla. Zkontrolujte i nevyžádanou poštu.');}catch{setError('Požadavek na obnovu hesla nelze odeslat. Zkuste to později.');}finally{setBusy(false);}}
 async function setPassword(form:HTMLFormElement){setBusy(true);setError('');try{const f=new FormData(form),password=String(f.get('password'));validateNewPassword(password,String(f.get('confirm')));const {error}=await client.auth.updateUser({password});if(error)throw new Error('Heslo nelze uložit. Ověřovací odkaz mohl vypršet.');form.reset();link.passwordSetup=false;sessionStorage.removeItem(passwordSetupKey);setPasswordSetup(false);setNotice('Heslo je uložené.');}catch(e){setError(e instanceof Error?e.message:'Heslo nelze uložit.');}finally{setBusy(false);}}
 async function accept(){setBusy(true);setError('');try{preferredClub.current=await acceptInvitation(client,pendingInvite);sessionStorage.removeItem(invitationKey);setPendingInvite('');setNotice('Pozvánka přijata. Vaše historie zůstává zachovaná.');setRetry(n=>n+1);}catch(e){setError(e instanceof Error?e.message:'Pozvánku nelze přijmout.');}finally{setBusy(false);}}
 function dismissInvite(){sessionStorage.removeItem(invitationKey);setPendingInvite('');setError('');}
 function consumeEventLink(){onPushConsumed();const u=new URL(location.href);for(const key of ['push-club','push-event','push-kind','rsvp-club','rsvp-event'])u.searchParams.delete(key);history.replaceState(history.state,'',u.pathname+u.search+u.hash)}
 if(initializing)return <p role="status">Ověřuji přihlášení…</p>;
 if(confirmingLink)return <><h1>Potvrďte otevření odkazu</h1><p>Pokračujte tlačítkem níže. Teprve tím se ověří váš e-mail a použije přihlašovací odkaz.</p>{error&&<p className="auth-error" role="alert">{error}</p>}<button className="primary" disabled={busy} onClick={()=>void confirmEmailLink()}>{busy?'Ověřuji…':'Pokračovat do Trenomi'}</button>{error&&<button className="text-button" disabled={busy} onClick={()=>leaveEmailConfirmation(true)}>Získat nový odkaz pro nastavení hesla</button>}<button className="text-button" disabled={busy} onClick={()=>leaveEmailConfirmation()}>Zpět k přihlášení</button></>;
 if(!session&&registering)return <LoadBoundary fallback={<p role="status">Načítám registraci…</p>}><Registration invitationToken={pendingJoin} client={client} onBack={()=>setRegistering(false)}/></LoadBoundary>;
 if(!session)return <><h1>{forgot?'Obnova hesla':'Vítej v Trenomi.'}</h1><p>{pendingInvite?'Přihlaste se e-mailem uvedeným v klubové pozvánce.':pendingJoin?'Otevřeli jste registrační pozvánku. Přihlaste se nebo si vytvořte účet; potom odešlete přihlášku trenérovi.':'Přihlas se účtem pozvaným do svého klubu.'}</p>{error&&<p className="auth-error" role="alert">{error}</p>}{notice&&<p className="notice" role="status">{notice}</p>}{link.error&&!forgot&&<button className="text-button" disabled={busy} onClick={()=>{setForgot(true);setError('');setNotice('Zadejte e-mail z pozvánky. Nový odkaz vám umožní nastavit heslo; použijte vždy nejnovější e-mail.')}}>Získat nový odkaz pro nastavení hesla</button>}<form onSubmit={event=>{event.preventDefault();void (forgot?resetPassword:signIn)(event.currentTarget)}}><label>E-mail<input aria-label="E-mail" name="email" type="email" inputMode="email" autoCapitalize="none" spellCheck={false} autoComplete="username" required disabled={busy}/></label>{!forgot&&<><PasswordInput label="Heslo" name="password" autoComplete="current-password" disabled={busy}/><label className="remember-login"><input name="remember_login" type="checkbox" checked={rememberLogin} disabled={busy} onChange={e=>setRememberLoginChecked(e.target.checked)}/><span>Zapamatovat přihlášení</span></label><p className="muted remember-login-hint">{rememberLogin?'Zůstanete přihlášení i po zavření aplikace na tomto zařízení.':'Přihlášení platí jen pro tuto otevřenou relaci prohlížeče.'}</p></>}<button className="primary" disabled={busy}>{busy?'Odesílám…':forgot?'Poslat odkaz na obnovu':'Přihlásit se'}</button></form><button className="text-button" disabled={busy} onClick={()=>{setForgot(!forgot);setError('');setNotice('')}}>{forgot?'Zpět k přihlášení':'Zapomenuté heslo'}</button>{pendingJoin&&<><p className="muted">Máte pozvánku? Vytvořte účet a odešlete přihlášku trenérovi.</p><button className="text-button" onClick={()=>{setRegistering(true);setError('');setNotice('')}}>Vytvořit účet a přihlásit se do klubu</button></>}<a className="text-button" href="/navod-clenove.html" target="_blank" rel="noopener noreferrer">Obrázkový návod pro nové členy</a>{!isNativeApp()&&<a className="text-button" href="/navod-na-plochu.html" target="_blank" rel="noopener noreferrer">Přidat Trenomi na plochu</a>}{pendingInvite&&<button className="text-button" onClick={dismissInvite}>Zavřít klubovou pozvánku</button>}</>;
 if(passwordSetup)return <><span className="event-symbol training"><KeyRound/></span><h1>Nastavit heslo</h1><p>Zvolte nové heslo pro svůj ověřený účet. Minimálně 12 znaků.</p>{error&&<p role="alert" className="auth-error">{error}</p>}<form onSubmit={e=>{e.preventDefault();void setPassword(e.currentTarget)}}><PasswordInput label="Nové heslo" name="password" autoComplete="new-password" minLength={12} maxLength={128} disabled={busy}/><PasswordInput label="Potvrdit heslo" name="confirm" autoComplete="new-password" minLength={12} maxLength={128} disabled={busy}/><button className="primary" disabled={busy}>Uložit nové heslo</button></form><button className="text-button" disabled={busy} onClick={()=>requestLeave(()=>void signOut())}>Odhlásit se</button></>;
 const selected=clubs.find(club=>club.id===activeClub);
 const notificationSettings=<><CoachPushSettings client={client} staff={selected?.role!=='member'}/><NotificationSettings client={client} club={selected||{id:'',name:'',role:'member'}} experience={experience}/></>;
 const teamSettings=<><PrimaryClubSetting client={client} clubs={clubs} value={typeof session.user.user_metadata?.primary_club_id==='string'?session.user.user_metadata.primary_club_id:''}/><section className="settings-panel" aria-label="Členství v klubech"><h2>Členství v klubech</h2><button className="text-button" onClick={()=>{setApplying(true);if(userMenu.current)userMenu.current.open=false}}>Přihláška do dalšího klubu</button></section></>;
 const personalSettings=<>{notificationSettings}{teamSettings}</>;
 return <><a className="skip-link" href="#main-content">Přeskočit na hlavní obsah</a><WorkspaceHeader><div className="workspace-brand" ref={onBrandTarget}/>{selected&&!pendingInvite&&!applying&&!pendingJoin&&<div className="current-club-identity"><ClubIdentity name={selected.name} logoUrl={headerBranding.logoUrl}/></div>}<div className="account-actions"><ClubSwitcher key={session.user.id} client={client} clubs={clubs} activeClub={activeClub} onSelect={id=>requestLeave(()=>{setActiveClub(id);setApplying(false);sessionStorage.removeItem(joinInvitationKey);setPendingJoin('')})}/>{selected&&!pendingInvite&&!applying&&!pendingJoin&&selected.role==='member'&&<ClubFeesButton key={session.user.id+selected.id+selected.role} client={client} club={selected}/>}{selected&&!pendingInvite&&!applying&&!pendingJoin&&<button className="header-chat" aria-label={chatState.active?'Zavřít chat':'Otevřít chat'} aria-describedby={chatState.unread>0?'header-chat-unread':undefined} aria-pressed={chatState.active} onClick={()=>{setChatRequest(previous=>({clubId:selected.id,serial:(previous?.serial||0)+1}));if(userMenu.current)userMenu.current.open=false}}><MessageCircle size={20}/><span>Chat</span>{chatState.unread>0&&<b id="header-chat-unread" className="chat-badge" aria-label={chatState.unread+' nepřečtených zpráv'}>{chatState.unread}</b>}</button>}<details ref={userMenu} className="user-menu"><summary aria-label="Uživatelské menu"><UserRound size={20}/><span>Můj účet</span></summary><div className="user-menu-panel"><b>{session.user.user_metadata?.full_name||session.user.email||'Uživatel'}</b>{selected?<button className="text-button" onClick={()=>{setApplying(false);sessionStorage.removeItem(joinInvitationKey);setPendingJoin('');setSettingsRequest(previous=>({clubId:selected.id,serial:(previous?.serial||0)+1}));if(userMenu.current)userMenu.current.open=false}}><Settings size={16}/> Nastavení</button>:<ThemeSwitch/>}<details className="user-help"><summary><CircleHelp size={16}/> Nápověda <ChevronDown className="help-chevron" size={14}/></summary><div className="user-help-panel">{selected&&<button className="text-button" onClick={()=>{setHelpOpen(true);if(userMenu.current)userMenu.current.open=false}}>Návod k používání</button>}{selected&&<button className="text-button" disabled={experience.busy} onClick={()=>requestLeave(()=>{void experience.save({["onboarding_"+(selected.role==='member'?'member':'coach')+"_done"]:false}).then(ok=>{if(ok)setGuideRequest(v=>v+1)});if(userMenu.current)userMenu.current.open=false})}>Průvodce aplikací</button>}{!isNativeApp()&&<a className="text-button" href="/navod-na-plochu.html" target="_blank" rel="noopener noreferrer">Přidat Trenomi na plochu</a>}{selected&&!pendingInvite&&<button className="text-button" onClick={()=>{setFeedbackOpen(true);if(userMenu.current)userMenu.current.open=false}}>Podněty k aplikaci</button>}</div></details><button className="text-button" disabled={busy} onClick={()=>requestLeave(()=>{sessionStorage.setItem(passwordSetupKey,'1');setPasswordSetup(true);setError('');setNotice('')})}><KeyRound size={16}/> Změnit heslo</button><button className="text-button" disabled={busy} onClick={()=>requestLeave(()=>void signOut())}><LogOut size={16}/>{busy?'Odhlašuji…':'Odhlásit se'}</button></div></details></div>{selected&&!pendingInvite&&!applying&&!pendingJoin&&<div className="header-notifications" ref={setNotificationTarget}/>}<div className="workspace-tabs" ref={setDesktopNavigationTarget}/></WorkspaceHeader><main id="main-content" tabIndex={-1} className="workspace-scroll" aria-label="Obsah klubu">{helpOpen&&selected&&<AppHelp initialRole={selected.role==='member'?'member':'coach'} returnFocus={userMenu.current?.querySelector<HTMLElement>('summary')} onClose={()=>setHelpOpen(false)}/>}{experience.error&&<p role="alert" className="auth-error">{experience.error}</p>}{feedbackOpen&&selected&&!pendingInvite&&<div className="overlay"><div className="dialog feedback-dialog" role="dialog" aria-modal="true" aria-label="Podněty k aplikaci"><button className="close" aria-label="Zavřít podněty" onClick={()=>setFeedbackOpen(false)}>×</button><h2>Podněty k aplikaci</h2><AppFeedback key={session.user.id+selected.id} client={client} club={selected}/></div></div>}{notice&&<p className="notice" role="status">{notice}</p>}{!pendingInvite&&<ClubArchiveRecovery key={session.user.id} client={client} version={archiveVersion} onRestored={restored=>{setClubs(previous=>[...previous.filter(c=>c.id!==restored.id),restored]);setActiveClub(restored.id);setArchiveVersion(v=>v+1);setNotice('Klub byl obnovený.')}}/>}{pendingInvite?<div className="accept-invitation"><span className="event-symbol training"><UserRoundCheck/></span><h1>Pozvánka do klubu</h1><p>Přijměte pozvánku pro účet <b>{session.user.email}</b>. Propojí se se stávajícím členským záznamem.</p>{error&&<p className="auth-error" role="alert">{error}</p>}<button className="primary" disabled={busy} onClick={()=>void accept()}><Mail size={16}/> Přijmout pozvánku</button><button className="text-button" disabled={busy} onClick={dismissInvite}>Zavřít pozvánku</button><button className="text-button" disabled={busy} onClick={()=>requestLeave(()=>void signOut())}>Přihlásit se jiným účtem</button></div>:<>{!selected&&clubs.length>0&&!applying&&!pendingJoin&&<><h1>Tvůj klub</h1><p><ShieldCheck size={16}/> Přihlášení proběhlo úspěšně.</p></>}{error&&<p className="auth-error" role="alert">{error}</p>}{loadingClubs?<p role="status">Ověřuji přístup ke klubům…</p>:error?<button className="text-button" onClick={()=>setRetry(n=>n+1)}><RefreshCw size={16}/> Ověřit znovu</button>:clubs.length===0||pendingJoin||applying?<LoadBoundary fallback={<p role="status">Načítám přihlášky…</p>}><ApplicantPanel key={session.user.id} client={client} invitationToken={pendingJoin} onDismissInvitation={()=>{sessionStorage.removeItem(joinInvitationKey);setPendingJoin('')}} onApproved={id=>{preferredClub.current=id;sessionStorage.removeItem(joinInvitationKey);setPendingJoin('');setApplying(false);setRetry(v=>v+1)}} onClose={clubs.length?()=>{setApplying(false);sessionStorage.removeItem(joinInvitationKey);setPendingJoin('')}:undefined}/></LoadBoundary>:<>{!selected&&<p className="plan">Vyberte klub přes ikonu dresu vedle chatu.</p>}{selected&&(selected.role==='member'?<LoadBoundary key={session.user.id+':'+selected.id+':'+selected.role} fallback={<p role="status">Načítám členský prostor…</p>}><MemberDashboard navigationTarget={navigationTarget} desktopNavigationTarget={desktopNavigationTarget} notificationTarget={notificationTarget} experience={experience} guideRequest={guideRequest} pushTarget={pushTarget} onPushOpened={consumeEventLink} personalSettings={personalSettings} settingsRequest={settingsRequest} key={session.user.id+':'+selected.id} client={client} club={selected} chatRequest={chatRequest} onChatStateChange={setChatState}/></LoadBoundary>:<LoadBoundary key={session.user.id+':'+selected.id+':'+selected.role} fallback={<p role="status">Načítám trenérský prostor…</p>}><ClubDashboard userId={session.user.id} navigationTarget={navigationTarget} desktopNavigationTarget={desktopNavigationTarget} notificationTarget={notificationTarget} experience={experience} guideRequest={guideRequest} pushTarget={pushTarget} onPushOpened={consumeEventLink} notificationSettings={notificationSettings} personalSettings={teamSettings} onClubUpdated={updated=>setClubs(previous=>previous.map(c=>c.id===updated.id?updated:c))} onClubArchived={()=>{setClubs(previous=>previous.filter(c=>c.id!==selected.id));setActiveClub('');setArchiveVersion(v=>v+1);setNotice('Klub byl archivovaný. Obnova je možná po dobu 3 měsíců.')}} settingsRequest={settingsRequest} onClubCreated={created=>{setClubs(previous=>[...previous.filter(c=>c.id!==created.id),created]);setActiveClub(created.id);setNotice('Klub byl vytvořený.')}} key={session.user.id+':'+selected.id+':'+selected.role} client={client} club={selected} chatRequest={chatRequest} onChatStateChange={setChatState}/></LoadBoundary>)}</>}</>}</main><div className="workspace-nav" ref={setNavigationTarget}/></>;
}
