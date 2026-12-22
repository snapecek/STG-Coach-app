import {useEffect,useRef,useState} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {ClubAccess} from './supabase';
import type {ClubData,EventRow} from './clubData';
import {pragueDate} from './management';
import './raceRegistrations.css';

const categories=['Spartan','Běžecké','Triatlon','Ostatní'];
const labels={interest:'Zájem o závod',request:'Chci registrovat',unpaid:'Registrováno · nezaplaceno',paid:'Zaplaceno',cancelled:'Registrace zrušena'};
type Entry={event_id:string;member_id:string;status:keyof typeof labels;due:string|null;amount:number|null;updated_at:string};
type Schedule={event_id:string;category:string;increases:string[]};
type Props={client:SupabaseClient;club:ClubAccess;data:ClubData;memberId?:string;onCreate?:()=>void;onOpen:(id:string)=>void};
const dateLabel=(date:string)=>new Date(date).toLocaleDateString('cs-CZ',{timeZone:'Europe/Prague'});
const keyFor=(entry:Entry)=>entry.event_id+'/'+entry.member_id;

async function readRows<T>(client:SupabaseClient,club:string,table:string){
 const rows:T[]=[];
 for(let offset=0;;offset+=500){
  let query=client.from(table).select('*').eq('club_id',club).order('event_id');
  if(table==='race_registrations')query=query.order('member_id');
  const {data,error}=await query.range(offset,offset+499);
  if(error)throw error;
  rows.push(...data as T[]);
  if(data.length<500)return rows;
 }
}

function CategoryEditor({race,schedule,save}:{race:EventRow;schedule?:Schedule;save:(category:string,dates:string[])=>void}){
 const [category,setCategory]=useState(schedule?.category||'Ostatní');
 const [dates,setDates]=useState(schedule?.increases||[]);
 return <form className="race-fields" onSubmit={e=>{e.preventDefault();save(category,category==='Spartan'?dates:[])}}>
  <label>Kategorie<select value={category} onChange={e=>setCategory(e.target.value)}>
   {categories.map(c=><option key={c}>{c}</option>)}
  </select></label>
  {category==='Spartan'&&<>
   {dates.map((day,index)=><label key={index}>Navýšení startovného
    <input required type="date" max={pragueDate(race.starts_at)} value={day}
     onChange={e=>setDates(dates.map((value,i)=>index===i?e.target.value:value))}/>
    <button type="button" className="text-button" onClick={()=>setDates(dates.filter((_,i)=>i!==index))}>Odebrat termín</button>
   </label>)}
   <button type="button" disabled={dates.length>=50} onClick={()=>setDates([...dates,''])}>+ Termín zdražení</button>
   <small>Trenéři a zájemci dostanou upozornění 7, 2 a 1 den před zdražením.</small>
  </>}
  <button className="primary">Uložit termíny</button>
 </form>;
}

export function RaceRegistrations({client,club,data,memberId,onCreate,onOpen}:Props){
 const staff=club.role==='owner'||club.role==='coach';
 const [entries,setEntries]=useState<Entry[]>([]);
 const [schedules,setSchedules]=useState<Schedule[]>([]);
 const [category,setCategory]=useState('');
 const [status,setStatus]=useState('');
 const [person,setPerson]=useState('');
 const [history,setHistory]=useState(false);
 const [selected,setSelected]=useState('');
 const [editing,setEditing]=useState('');
 const [version,setVersion]=useState(0);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState('');
 const [message,setMessage]=useState('');
 const lock=useRef(false);
 useEffect(()=>{
  let active=true;
  setLoading(true);
  setError('');
  Promise.all([readRows<Entry>(client,club.id,'race_registrations'),readRows<Schedule>(client,club.id,'race_schedule')])
   .then(([rows,calendar])=>{if(active){setEntries(rows);setSchedules(calendar)}})
   .catch(err=>{if(active)setError(err.code==='PGRST205'?'Registrace vyžadují databázovou migraci 063.':'Registrace se nepodařilo načíst.')})
   .finally(()=>{if(active)setLoading(false)});
  return()=>{active=false};
 },[club.id,client,version]);

 async function save(rpc:string,args:Record<string,unknown>){
  if(lock.current)return;
  lock.current=true;
  setBusy(true);setError('');setMessage('');
  try{
   const result=await client.rpc(rpc,{target_club:club.id,...args});
   if(result.error)throw result.error;
   setMessage('Změny uloženy.');setEditing('');setVersion(v=>v+1);
  }catch(err){
   setError((err as Error).message==='Registration changed'?'Registraci mezitím někdo upravil. Obnovte seznam.':'Uložení se nezdařilo. Zkontrolujte termíny a připojení.');
  }finally{lock.current=false;setBusy(false)}
 }
 const calendar=new Map(schedules.map(s=>[s.event_id,s]));
 const members=data.members.filter(m=>m.kind==='member'&&!m.removed_at);
 const names=new Map(data.members.map(m=>[m.id,m.name]));
 const races=data.events.filter(e=>e.event_kind==='race');
 const rowsFor=(id:string)=>entries.filter(r=>r.event_id===id&&(!person||r.member_id===person)&&(!status||r.status===status));
 const visible=races.filter(e=>{
  const past=e.status==='cancelled'||Date.parse(e.starts_at)<=Date.now();
  return past===history&&(!category||(calendar.get(e.id)?.category||'Ostatní')===category)
   &&(!(status||person)||rowsFor(e.id).length>0);
 });
 if(history)visible.reverse();
 const today=pragueDate(new Date().toISOString());
 return <div className="race-register">
  <header className="panel-title"><h2>Termínovník závodů</h2>
   <button className="text-button" disabled={loading||busy} onClick={()=>{setEditing('');setVersion(v=>v+1)}}>Obnovit</button>
   {onCreate&&<button className="primary" onClick={onCreate}>+ Nový závod</button>}
  </header>
  <div className="race-fields">
   <label>Období<select value={history?'past':'future'} onChange={e=>setHistory(e.target.value==='past')}>
    <option value="future">Nadcházející</option><option value="past">Minulé a zrušené</option>
   </select></label>
   <label>Kategorie<select value={category} onChange={e=>setCategory(e.target.value)}>
    <option value="">Všechny</option>{categories.map(c=><option key={c}>{c}</option>)}
   </select></label>
   {staff&&<label>Člen<select value={person} onChange={e=>setPerson(e.target.value)}>
    <option value="">Všichni</option>{members.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
   </select></label>}
   <label>Registrace<select value={status} onChange={e=>setStatus(e.target.value)}>
    <option value="">Všechny stavy</option>{Object.entries(labels).map(([value,label])=><option key={value} value={value}>{label}</option>)}
   </select></label>
  </div>
  {error&&<p role="alert" className="auth-error">{error}</p>}
  {message&&<p role="status" className="notice">{message}</p>}
  {loading?<p role="status">Načítám registrace…</p>:!error&&!visible.length&&<p className="plan">Pro tento výběr nejsou žádné závody.</p>}
  {!loading&&visible.map(race=>{
   const schedule=calendar.get(race.id);
   const spartan=schedule?.category==='Spartan';
   const records=entries.filter(r=>r.event_id===race.id);
   const own=records.find(r=>r.member_id===memberId);
   const interested=own?.status==='interest'||own?.status==='request';
   const available=members.filter(m=>!records.some(r=>r.member_id===m.id));
   const editRow=records.find(r=>keyFor(r)===editing);
   const chosen=editRow?.member_id||selected;
   const update=(member:string,next:string,due:string|null=null,amount:string|null=null)=>{
    const row=records.find(r=>r.member_id===member);
    void save('save_race_registration',{target_event:race.id,target_member:member,new_status:next,deadline:due||null,fee:amount||null,expected:row?.updated_at??null});
   };
   return <fieldset key={race.id} className="settings-panel race-card" disabled={busy}>
    <div className="panel-title"><div><small>{dateLabel(race.starts_at)} · {schedule?.category||'Ostatní'} · {race.place}</small>
     <h3>{race.name}{race.status==='cancelled'?' · Zrušeno':''}</h3></div>
     <button className="text-button" onClick={()=>onOpen(race.id)}>Detail závodu</button>
    </div>
    {spartan&&(staff||interested)&&schedule.increases.filter(day=>day>=today).map(day=><p key={day}>Zdražení startovného <b>{dateLabel(day)}</b></p>)}
    {rowsFor(race.id).map(row=><div key={row.member_id} className="registration-line">
     {staff&&<strong>{names.get(row.member_id)||'Bývalý člen'}</strong>}
     <span data-state={row.status}>{labels[row.status]}</span>
     {row.amount!=null&&<span>{row.amount.toLocaleString('cs-CZ')} Kč</span>}
     {row.due&&row.status==='unpaid'&&<b>{row.due<today?'Po splatnosti od':'Zaplatit do'} {dateLabel(row.due)}</b>}
     {staff&&<button onClick={()=>setEditing(keyFor(row))}>Upravit</button>}
    </div>)}
    {staff?<><div className="row-actions">
     <button onClick={()=>setEditing('schedule/'+race.id)}>Kategorie a termíny</button>
     {!!available.length&&race.status!=='cancelled'&&<button onClick={()=>{setSelected(available.find(m=>m.id===person)?.id||'');setEditing(race.id)}}>+ Evidovat registraci</button>}
    </div>
    {editing==='schedule/'+race.id&&<CategoryEditor race={race} schedule={schedule} save={(category_name,dates)=>void save('save_race_schedule',{target_event:race.id,category_name,dates})}/>}
    {(editing===race.id||editRow)&&<RegistrationForm key={editing} existing={editRow} race={race} spartan={spartan}
     member={data.members.find(m=>m.id===chosen)} select={setSelected} options={available} update={update}/>}
    {(editing===race.id||editing==='schedule/'+race.id||editRow)&&<button className="text-button" onClick={()=>setEditing('')}>Zavřít úpravy</button>}
    </>:memberId&&!history&&(!own||interested)&&<div className="row-actions">
     <button aria-pressed={own?.status==='interest'} disabled={own?.status==='interest'} onClick={()=>update(memberId,'interest')}>Mám zájem</button>
     <button className="primary" disabled={own?.status==='request'} onClick={()=>update(memberId,'request')}>Chci registrovat</button>
     {own&&<button onClick={()=>update(memberId,'withdraw')}>Odvolat zájem</button>}
    </div>}
   </fieldset>;
  })}
 </div>;
}

function RegistrationForm({existing,race,member,options,select,update,spartan}:{
 existing?:Entry;race:EventRow;member?:ClubData['members'][number];options:ClubData['members'];select:(id:string)=>void;
 update:(member:string,status:string,due:string|null,amount:string)=>void;spartan:boolean;
}){
 const [status,setStatus]=useState(existing?.status==='paid'||existing?.status==='cancelled'?existing.status:'unpaid');
 return <form className="race-fields" onSubmit={e=>{
  e.preventDefault();
  const values=new FormData(e.currentTarget);
  if(member)update(member.id,status,String(values.get('due')||''),String(values.get('amount')||''));
 }}>
  {existing?<strong>{member?.name}</strong>:<label>Člen<select required value={member?.id||''} onChange={e=>select(e.target.value)}>
   <option value="">Vyberte člena</option>{options.map(m=><option key={m.id} value={m.id}>{m.name}</option>)}
  </select></label>}
  <label>Stav<select value={status} onChange={e=>setStatus(e.target.value as typeof status)}>
   <option value="unpaid">Čeká na platbu</option><option value="paid">Zaplaceno</option><option value="cancelled">Zrušeno</option>
  </select></label>
  <label>Startovné v Kč<input name="amount" type="number" step="0.01" min="0" max="99999999.99" defaultValue={existing?.amount??''}/></label>
  <label>Zaplatit do<input name="due" required={status==='unpaid'} type="date" max={pragueDate(race.starts_at)} defaultValue={existing?.due||''}/></label>
  {spartan&&status==='unpaid'&&<small>{member&&!member.user_id?'Člen nemá připojený účet pro upozornění.':'Připomínky v 8 a 18 hodin do dne splatnosti.'}</small>}
  <button className="primary">Uložit registraci</button>
 </form>;
}
