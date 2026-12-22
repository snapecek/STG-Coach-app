import {campType,socialType,specialEventType} from './specialEvents';
import {TrainingIcon,TrainingWatermark} from './TrainingIcon';
import {resolveTrainingIcon} from './trainingIcons';
import {eventTypeColor,overviewEventStyle,type EventTypeColor} from './eventTypeColors';
import {Fragment,useEffect,useId,useMemo,useRef,useState,type KeyboardEvent} from 'react';
import {ChevronLeft,ChevronRight,Plus,MapPin} from 'lucide-react';
import {weekDates} from './overview';
import type {ClubData,EventRow} from './clubData';
import {participationSummary,calendarCells,eventTimeLabel,lastEventDay,pragueDate} from './management';
function CalendarSportIcon({event}:{event:EventRow}){
 const id=resolveTrainingIcon(event);
 return id?<span aria-hidden="true" className="calendar-sport-icon" data-training-icon={id}><TrainingIcon id={id}/></span>:null;
}
export function ClubCalendar({coach=false,events,data,initialDate='',colors=data?.eventTypeColors,onOpen,onCreate,onDateChange,reveal}:{coach?:boolean;initialDate?:string;colors?:EventTypeColor[];data?:ClubData;events:EventRow[];onOpen:(id:string)=>void;onCreate?:(date:string)=>void;onDateChange?:(date:string)=>void;reveal?:EventRow}){
 const [view,setView]=useState(()=>coach&&window.matchMedia('(max-width:760px)').matches?'week':'month');
 const GridWrapper=coach?'div':Fragment;
 const gridRef=useRef<HTMLDivElement>(null);
 function revealDay(date:string){
  const grid=gridRef.current;
  const viewport=grid?.parentElement;
  const cell=grid?.querySelector<HTMLElement>(`[data-date="${date}"]`);
  if(!coach||!viewport||!cell||viewport.scrollWidth<=viewport.clientWidth)return;
  const bounds=viewport.getBoundingClientRect();
  const day=cell.getBoundingClientRect();
  if(day.left<bounds.left||day.right>bounds.right){
   viewport.scrollLeft+=day.left-bounds.left-(bounds.width-day.width)/2;
  }
 }
 const agendaHeading=useRef<HTMLHeadingElement>(null);
 const countId=useId();
 const now=pragueDate(new Date().toISOString());
 const [month,setMonth]=useState((initialDate||now).slice(0,7)),[selected,setSelected]=useState(initialDate||now),[kind,setKind]=useState('');
 const [year,monthNumber]=month.split('-').map(Number);
 useEffect(()=>{revealDay(selected)},[selected,view,month,coach,reveal]);
 useEffect(()=>{if(initialDate){setSelected(initialDate);setMonth(initialDate.slice(0,7))}},[initialDate]);
 useEffect(()=>{
  if(!reveal)return;
  const date=pragueDate(reveal.starts_at);
  setSelected(date);setMonth(date.slice(0,7));setKind('');
 },[reveal]);
 useEffect(()=>{onDateChange?.(selected)},[selected,onDateChange]);
 function selectDay(date:string,hasEvents:boolean,button:HTMLButtonElement){
  setSelected(date);
  if(!coach&&view==='month'&&hasEvents&&button.querySelector('.calendar-day-count')?.getClientRects().length){
   requestAnimationFrame(()=>agendaHeading.current?.focus());
  }
 }
 function moveDayFocus(event:KeyboardEvent<HTMLButtonElement>,date:string){
  const offset:Record<string,number>={ArrowLeft:-1,ArrowRight:1,ArrowUp:-7,ArrowDown:7};
  if(!(event.key in offset))return;
  event.preventDefault();
  const next=new Date(Date.parse(date+'T12:00:00Z')+offset[event.key]*86400000).toISOString().slice(0,10);
  const grid=event.currentTarget.closest('.calendar-grid');
  const button=grid?.querySelector<HTMLButtonElement>(`[data-date="${next}"] .day-number`);
  if(!button)return;
  setSelected(next);button.focus();
 }
 const ranges=useMemo(()=>events.filter(e=>!kind||(specialEventType(e)||e.event_kind)===kind).map(event=>{
  const start=pragueDate(event.starts_at);
  return {event,start,end:lastEventDay(event,start)};
 }),[events,kind]);
 const entriesOn=(date:string)=>ranges.filter(({start,end})=>start<=date&&end>=date).map(({event})=>event);
 const selectedEntries=entriesOn(selected);
 const monthly=ranges.filter(({start,end})=>start.slice(0,7)<=month&&end.slice(0,7)>=month).map(({event})=>event);
 function move(amount:number){if(view==='week'){const next=new Date(Date.parse(selected+'T12:00:00Z')+amount*7*86400000).toISOString().slice(0,10);setSelected(next);setMonth(next.slice(0,7));return;}const date=new Date(Date.UTC(year,monthNumber-1+amount,1));setMonth(date.toISOString().slice(0,7));setSelected(date.toISOString().slice(0,10));}
 const cells=view==='week'?weekDates(Date.parse(selected+'T12:00:00Z')):calendarCells(year,monthNumber-1);
 const visible=view==='list'?monthly:ranges.filter(({start,end})=>start<=cells.at(-1)!&&end>=cells[0]).map(({event})=>event);
 const weekLabel=new Intl.DateTimeFormat('cs-CZ',{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'});
 const periodTitle=view==='week'
  ?weekLabel.formatRange(new Date(cells[0]+'T12:00:00Z'),new Date(cells.at(-1)+'T12:00:00Z'))
  :new Date(Date.UTC(year,monthNumber-1,1)).toLocaleDateString('cs-CZ',{timeZone:'UTC',month:'long',year:'numeric'});
 const colorStyle=(e:EventRow)=>overviewEventStyle(e,colors);
 const badge=(e:EventRow)=>{const count=data?participationSummary(data,e).yes:undefined;return count===undefined?(e.event_kind==='race'?'Závod':e.type):`${count}${e.capacity!=null?' / '+e.capacity:''} ${e.event_kind==='race'?'přihlášeno':'přijde'}`;};
 return <div className={'calendar '+(coach?'coach-calendar ':'')+(view==='week'?'is-week':view==='month'?'is-month':'')+(visible.some(e=>specialEventType(e)===campType)?' has-camp':'')}><div className="calendar-heading"><button aria-label={view==='week'?'Předchozí týden':'Předchozí měsíc'} onClick={()=>move(-1)}><ChevronLeft size={19}/></button><h2>{periodTitle}</h2><button aria-label={view==='week'?'Následující týden':'Následující měsíc'} onClick={()=>move(1)}><ChevronRight size={19}/></button><button className="text-button" onClick={()=>{setMonth(now.slice(0,7));setSelected(now);revealDay(now)}}>Dnes</button><div className="calendar-view-switch" role="group" aria-label="Zobrazení kalendáře">{[['month','Měsíc'],['week','Týden'],['list','Seznam']].map(([id,label])=><button key={id} aria-pressed={view===id} onClick={()=>setView(id)}>{label}</button>)}</div></div><div className="calendar-filters" role="group" aria-label="Filtrovat kalendář">{[{id:'',label:'Vše'},{id:'training',label:'Tréninky'},{id:'race',label:'Závody'},{id:campType,label:'Soustředění'},{id:socialType,label:'Společenské akce'}].map(k=><button key={k.id} aria-pressed={kind===k.id} onClick={()=>setKind(k.id)}>{k.label}</button>)}</div><div className="calendar-color-legend" aria-label="Barvy typů událostí">{[...new Map(visible.map(e=>[e.event_kind+':'+e.type,e])).values()].map(e=><span key={e.event_kind+':'+e.type}><i style={{backgroundColor:eventTypeColor(e,colors)}}/>{e.type}{!specialEventType(e)&&(e.event_kind==='race'?' · závod':' · trénink')}</span>)}</div>{view!=='list'&&<>{!coach&&view==='month'&&<p className="calendar-compact-help muted">Číslo pod datem udává počet událostí. Výběrem dne zobrazíte jejich přehled.</p>}<GridWrapper {...(coach?{className:"coach-calendar-scroll",tabIndex:0,role:"region","aria-label":"Dny kalendáře"}:{})}><div className="calendar-week">{['Po','Út','St','Čt','Pá','So','Ne'].map(day=><span key={day}>{day}</span>)}</div><div ref={gridRef} className={'calendar-grid '+(view==='week'?'calendar-week-view':'')}>{cells.map(date=>{const entries=entriesOn(date);return <div key={date} data-date={date} className={'calendar-day '+(date.startsWith(month)?'':'outside')+(date===now?' today':'')+(date===selected?' selected':'')}><button className="day-number" aria-label={'Zobrazit den '+date} aria-pressed={selected===date} aria-describedby={!coach&&view==='month'&&entries.length?countId+date:undefined} tabIndex={selected===date?0:-1} onKeyDown={event=>moveDayFocus(event,date)} onClick={event=>selectDay(date,entries.length>0,event.currentTarget)}>{Number(date.slice(8))}{!coach&&view==='month'&&entries.length>0&&<span className="calendar-day-count" id={countId+date}><span className="sr-only">Počet událostí: </span>{entries.length}</span>}</button>{entries.map(e=><button key={e.id} style={colorStyle(e)} className={'calendar-event watermark-surface '+e.event_kind+' '+e.status} aria-label={eventTimeLabel(e,date)+' '+e.name+(e.status==='cancelled'?' · zrušeno':'')} title={e.name} onClick={()=>onOpen(e.id)}><TrainingWatermark source={e}/><span className="calendar-event-meta"><CalendarSportIcon event={e}/><time>{eventTimeLabel(e,date)}</time></span><b>{e.name}</b><small>{badge(e)}</small></button>)}</div>})}</div></GridWrapper></>}{view==='list'&&<div className="calendar-agenda-list">{onCreate&&<button className="text-button" onClick={()=>onCreate(selected)}><Plus size={16}/> Přidat událost</button>}{monthly.sort((a,b)=>a.starts_at.localeCompare(b.starts_at)).map(e=><button style={colorStyle(e)} className={'agenda-entry watermark-surface '+e.event_kind+' '+e.status} key={e.id} onClick={()=>onOpen(e.id)}><TrainingWatermark source={e}/><CalendarSportIcon event={e}/>{specialEventType(e)!==campType&&<strong>{new Date(e.starts_at).toLocaleDateString('cs-CZ',{timeZone:'Europe/Prague',day:'numeric',month:'numeric'})}<small>{eventTimeLabel(e)}</small></strong>}<span><b>{e.name}</b>{specialEventType(e)===campType&&<small>{eventTimeLabel(e)}</small>}<small>{e.place} · {badge(e)}{e.status==='cancelled'?' · Zrušeno':''}</small></span><ChevronRight size={17}/></button>)}{!monthly.length&&<p className="empty-day">V tomto měsíci nejsou žádné události.</p>}</div>}{!coach&&view!=='list'&&<div className="day-agenda"><div className="section-title"><h3 ref={agendaHeading} tabIndex={-1}>{new Date(selected+'T12:00:00Z').toLocaleDateString('cs-CZ',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long'})}</h3>{onCreate&&<button className="text-button" onClick={()=>onCreate(selected)}><Plus size={16}/> Přidat událost</button>}</div>{selectedEntries.map(e=><button style={colorStyle(e)} className={'agenda-entry watermark-surface '+e.event_kind+' '+e.status} key={e.id} onClick={()=>onOpen(e.id)}><TrainingWatermark source={e}/><CalendarSportIcon event={e}/><strong>{eventTimeLabel(e,selected)}</strong><span><b>{e.name}</b><small><MapPin size={12}/>{e.place}{e.status==='cancelled'?' · Zrušeno':''}</small></span><ChevronRight size={17}/></button>)}{!selectedEntries.length&&<p className="empty-day">V tento den není naplánovaná žádná {kind==='race'?'závodní ':''}událost.</p>}</div>}<p className="muted calendar-help">{!coach&&view!=='list'&&'Vyberte den pro přehled událostí. '}Barvy rozlišují typy podle klubové palety.</p></div>;
}
