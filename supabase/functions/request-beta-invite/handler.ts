export type Admission = 'allowed' | 'invalid' | 'limited';
export type Dependencies = {
  reserve: (token: string, email: string) => Promise<Admission>;
  deliver: (email: string, redirect: string) => Promise<void>;
};
const tokenFormat = /^[0-9a-f]{64}$/;
const emailFormat = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
export function betaInviteHandler(appUrl: string, deps: Dependencies) {
  const site = new URL(appUrl);
  if (site.protocol !== 'https:' || site.username || site.password || site.pathname !== '/' || site.search || site.hash) throw new Error('APP_URL must be a fixed HTTPS origin');
  const allowedOrigins = new Set([site.origin, 'capacitor://localhost', 'https://localhost', 'http://localhost']);
  return async (request: Request): Promise<Response> => {
    const origin = request.headers.get('Origin');
    const headers = {'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin','Access-Control-Allow-Headers':'authorization, apikey, x-client-info, content-type','Access-Control-Allow-Methods':'POST, OPTIONS'} as Record<string,string>;
    if (origin && allowedOrigins.has(origin)) headers['Access-Control-Allow-Origin'] = origin;
    const reply = (status: number, body: object) => new Response(JSON.stringify(body), {status, headers});
    if (origin && !allowedOrigins.has(origin)) return reply(403,{error:'Nepovolený původ požadavku.'});
    if (request.method === 'OPTIONS') return new Response(null,{status:204,headers});
    if (request.method !== 'POST') return reply(405,{error:'Použijte POST.'});
    if (!request.headers.get('content-type')?.toLowerCase().startsWith('application/json')) return reply(415,{error:'Neplatný požadavek.'});
    let input: unknown;
    try {
      const reader=request.body?.getReader(); if(!reader) return reply(400,{error:'Neplatný požadavek.'});
      const decoder=new TextDecoder();let size=0,body='';
      while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>2048){await reader.cancel();return reply(413,{error:'Požadavek je příliš dlouhý.'});}body+=decoder.decode(value,{stream:true});}
      body+=decoder.decode();input=JSON.parse(body);
    } catch {return reply(400,{error:'Neplatný požadavek.'});}
    if(!input || typeof input!=='object' || Array.isArray(input)) return reply(400,{error:'Neplatný požadavek.'});
    const data=input as Record<string,unknown>;
    if(Object.keys(data).some(key=>key!=='token'&&key!=='email') || typeof data.token!=='string' || !tokenFormat.test(data.token) || typeof data.email!=='string') return reply(400,{error:'Zkontrolujte pozvánku a e-mail.'});
    const email=data.email.trim().toLowerCase();
    if(email.length>254||!emailFormat.test(email)) return reply(400,{error:'Zadejte platný e-mail.'});
    try {
      const result=await deps.reserve(data.token,email);
      if(result==='invalid')return reply(403,{error:'Pozvánka není platná pro tento e-mail. Požádejte trenéra o novou.'});
      if(result==='limited')return reply(429,{error:'Příliš mnoho žádostí. Zkuste to později.'});
      if(result!=='allowed')throw new Error('Unknown reservation result');
      const redirect=new URL(site.href);redirect.searchParams.set('join-invite',data.token);
      await deps.deliver(email,redirect.href);
      return reply(202,{status:'accepted'});
    } catch {return reply(502,{error:'Žádost se nepodařilo zpracovat. Zkuste to později nebo se obraťte na trenéra.'});}
  };
}
