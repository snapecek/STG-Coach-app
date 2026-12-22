import assert from 'node:assert/strict';
import {createClient} from '@supabase/supabase-js';
const base='http://127.0.0.1:54321', mail='http://127.0.0.1:54324';
const site='https://trenomi-ci.example.invalid/';
const anon=process.env.LOCAL_ANON_KEY, service=process.env.LOCAL_SERVICE_ROLE_KEY;
assert(anon&&service,'Missing disposable local credentials');
const opts={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const client=()=>createClient(base,anon,opts), admin=createClient(base,service,opts);
const password='Only-Fictional-CI-9!Password';
const ownerEmail='coach@example.com', sharedEmail='shared@example.com', inviteEmail='invited@example.com';
let count=0;
const pass=label=>console.log('PASS '+(++count)+' '+label);
function ok(result,label){if(result.error)throw new Error(label+': '+(result.error.code||result.error.status||result.error.message));return result.data;}
const rpc=(c,name,params)=>c.rpc(name,params).then(r=>ok(r,name));
const bad=async(p,label)=>{const r=await p;assert(r.error,label);return r.error;};
const request=async(token,email,status)=>{
 const r=await fetch(base+'/functions/v1/request-beta-invite',{method:'POST',headers:{apikey:anon,Authorization:'Bearer '+anon,'Content-Type':'application/json'},body:JSON.stringify({token,email})});
 assert.equal(r.status,status,`Edge request expected ${status}, got ${r.status}`);
};
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function messages(){const r=await fetch(mail+'/api/v1/messages');assert(r.ok,'Mailpit list unavailable');return (await r.json()).messages||[];}
const addressed=(m,email)=>m.To?.some(t=>t.Address.toLowerCase()===email);
async function noMail(emails){await sleep(600);const list=await messages();assert(!list.some(m=>emails.some(e=>addressed(m,e))),'Unexpected test email');}
async function confirm(email,previous=new Set(), expectedToken=null){
 let message;
 for(let i=0;i<60&&!message;i++){const list=await messages();message=list.find(m=>addressed(m,email)&&!previous.has(m.ID));if(!message)await sleep(500);}
 assert(message,'No captured email for fictional user');
 const r=await fetch(mail+'/api/v1/message/'+encodeURIComponent(message.ID));assert(r.ok);
 const body=await r.json();
 const links=[...(body.HTML||'').matchAll(/href=["']([^"']+)["']/gi)].map(m=>m[1].replace(/&amp;/g,'&'));
 const link=links.find(l=>l.includes('/auth/v1/verify?'))|| (body.Text||'').match(/https?:\/\/[^\s<>]+\/auth\/v1\/verify\?[^\s<>]+/)?.[0];
 assert(link,'No verification link in captured email');
 const url=new URL(link);
 assert(['127.0.0.1','localhost'].includes(url.hostname)&&url.port==='54321'&&url.pathname==='/auth/v1/verify','Refusing non-local verification URL');
 const check=await fetch(url,{redirect:'manual'});
 assert([301,302,303,307,308].includes(check.status),'Auth verification did not redirect');
 const redirect=new URL(check.headers.get('location'));
 assert.equal(redirect.origin,new URL(site).origin,'Redirect is not fixed fictional site');
 if(expectedToken)assert.equal(redirect.searchParams.get('join-invite'),expectedToken,'Invite token lost during verification');
 const hash=new URLSearchParams(redirect.hash.slice(1));
 assert(hash.get('access_token')&&hash.get('refresh_token'),'No verified session returned');
 const c=client();ok(await c.auth.setSession({access_token:hash.get('access_token'),refresh_token:hash.get('refresh_token')}),'setSession');
 const user=ok(await c.auth.getUser(),'getUser').user;
 assert.equal(user.email,email);assert(user.email_confirmed_at,'Email not confirmed');
 return c;
}
async function visible(c,expected){const data=ok(await c.from('clubs').select('id').order('id'),'club RLS');assert.deepEqual(data.map(x=>x.id),expected);}
const club='20000000-0000-4000-8000-000000000057',other='20000000-0000-4000-8000-000000000058';
async function run(){
 const blocked=await bad(client().auth.signUp({email:'blocked@example.com',password}),'Public signup was not disabled');
 assert.equal(blocked.code,'signup_disabled','Public signup must be specifically disabled');pass('Direct public Auth signUp rejected');
 const owner=ok(await admin.auth.admin.createUser({email:ownerEmail,password,email_confirm:true}),'fixture owner').user;
 const staff=client();ok(await staff.auth.signInWithPassword({email:ownerEmail,password}),'existing staff sign-in');
 ok(await admin.from('clubs').insert([{id:club,name:'Fictional club A',applications_open:false},{id:other,name:'Fictional club B',applications_open:false}]),'fixture clubs');
 ok(await admin.from('club_roles').insert({club_id:club,user_id:owner.id,role:'owner'}),'fixture role');
 await visible(staff,[club]);pass('Existing account login and isolated club access');
 const shared=await rpc(staff,'issue_join_link',{target_club:club});
 const specific=await rpc(staff,'issue_join_invitation',{target_club:club,target_email:inviteEmail});
 const revoked=await rpc(staff,'issue_join_link',{target_club:club});
 await rpc(staff,'revoke_join_link',{invitation_id:revoked.id});
 await request('f'.repeat(64),'unknown@example.com',403);
 await request(specific.token,'wrong@example.com',403);
 await request(revoked.token,'revoked@example.com',403);
 await noMail(['blocked@example.com','unknown@example.com','wrong@example.com','revoked@example.com']);
 const listed=ok(await admin.auth.admin.listUsers(),'list fixture accounts').users;
 assert.equal(listed.length,1,'Invalid invites created accounts');
 await bad(client().rpc('reserve_beta_invite_email',{invitation_token:shared.token,target_email:sharedEmail}),'Anonymous RPC unexpectedly allowed');
 pass('Unknown, wrong-address and revoked invitations denied; no email or user; public RPC denied');
 async function enroll(token,email,approve){
  await request(token,email,202);
  const c=await confirm(email,new Set(),token);pass('Auth invite and captured confirmation: '+(approve?'shared link':'email-bound'));
  ok(await c.auth.updateUser({password}),'set password');
  const login=client();ok(await login.auth.signInWithPassword({email,password}),'password login');
  await visible(login,[]);
  const possible=await rpc(login,'joinable_clubs',{invitation_token:token});
  assert.deepEqual(possible.map(x=>x.id),[club]);
  await bad(login.rpc('submit_club_application',{target_club:other,given_name:'Test',family_name:'User',invitation_token:token}),'Cross-club application allowed');
  const id=await rpc(login,'submit_club_application',{target_club:club,given_name:'Test',family_name:'User',invitation_token:token});
  const pending=await rpc(login,'my_club_applications',{});
  assert(pending.some(r=>r.id===id&&r.status==='pending'));
  await visible(login,[]);
  await bad(login.rpc('review_club_application',{target_request:id,approve:true}),'User self-approved');
  pass('Password login, pending access denied, cross-club and self-approval blocked');
  if(approve){await rpc(staff,'review_club_application',{target_request:id,approve:true});await visible(login,[club]);pass('Coach approval grants only target club');}
 }
 await enroll(shared.token,sharedEmail,true);
 await enroll(specific.token,inviteEmail,false);
 // Existing account path uses OTP with shouldCreateUser=false; new invite remains valid.
 const old=new Set((await messages()).map(m=>m.ID));
 await request(shared.token,sharedEmail,202);
 const existing=await confirm(sharedEmail,old,shared.token);await visible(existing,[club]);
 assert.equal(ok(await admin.auth.admin.listUsers(),'fixture users').users.length,3,'Duplicate account created');
 pass('Existing account OTP fallback, no duplicate account');
 // Respect the configured one-second local per-address mail cooldown.
 await sleep(2200);
 const recoveryPrevious=new Set((await messages()).map(m=>m.ID));
 ok(await client().auth.resetPasswordForEmail(sharedEmail,{redirectTo:site}),'password recovery');
 const recovered=await confirm(sharedEmail,recoveryPrevious);
 const newPassword=password+'Changed';ok(await recovered.auth.updateUser({password:newPassword}),'recovery change');
 ok(await client().auth.signInWithPassword({email:sharedEmail,password:newPassword}),'login after recovery');
 pass('Existing member password recovery');
 console.log('INTEGRATION PASS '+count+' scenarios; real local Auth, PostgREST, Edge Runtime and mail capture; no hosted credentials');
}
run().catch(e=>{console.error('INTEGRATION FAIL:',e.message);process.exitCode=1;});
