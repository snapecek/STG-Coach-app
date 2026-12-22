import {createClient} from 'npm:@supabase/supabase-js@2.58.0';
import {betaInviteHandler,type Admission} from './handler.ts';
const url=Deno.env.get('SUPABASE_URL')!;
const anon=Deno.env.get('SUPABASE_ANON_KEY')!;
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const appUrl=Deno.env.get('APP_URL')||'https://project-ym4q2.vercel.app/';
const options={auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}};
const admin=createClient(url,service,options);
Deno.serve(betaInviteHandler(appUrl,{
 async reserve(token,email){
  const {data,error}=await admin.rpc('reserve_beta_invite_email',{invitation_token:token,target_email:email});
  if(error||!['allowed','invalid','limited'].includes(data))throw new Error('Admission unavailable');
  return data as Admission;
 },
 async deliver(email,redirect){
  const {error}=await admin.auth.admin.inviteUserByEmail(email,{redirectTo:redirect});
  if(!error)return;
  if(!['email_exists','user_already_exists'].includes(error.code||'')&&!/already (?:been )?registered|already exists/i.test(error.message))throw new Error('Delivery unavailable');
  const mail=createClient(url,anon,options);
  const result=await mail.auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:redirect}});
  if(result.error)throw new Error('Delivery unavailable');
 }
}));
