import {campType,socialType,specialEventType} from './specialEvents';
import {TrainingIcon,TrainingWatermark} from './TrainingIcon';
import {resolveTrainingIcon} from './trainingIcons';
import {eventTypeColor,overviewEventStyle,type EventTypeColor} from './eventTypeColors';
import {useId,useMemo,useRef,useState} from 'react';
import {ChevronLeft,ChevronRight,Plus,MapPin} from 'lucide-react';
import {weekDates} from './overview';
import type {ClubData,EventRow} from './clubData';
import {participationSummary,calendarCells,eventTimeLabel,lastEventDay,pragueDate} from './management';
function CalendarSportIcon({event}:{event:EventRow}){
 const id=resolveTrainingIcon(event);
 return id?<span aria-hidden="true" className="calendar-sport-icon" data-training-icon={id}><TrainingIcon id={id}/></span>:null;
}
export function ClubCalendar({events,data,initialDate='',colors=data?.eventTypeColors,onOpen,onCreate}:{initialDate?:string;colors?:EventTypeColor[];data?:ClubData;events:EventRow[];onOpen:(id:string)=>void;onCreate?:(date:string)=>void}){
 const [view,setView]=useState('month');
 const agendaHeading=useRef<HTMLHeadingElement>(null);
 const countId=useId();
 function selectDay(date:string,hasEvents:boolean){
  setSelected(date);
  if(view==='month'&&hasEvents&&window.matchMedia('(max-width:359px)').matches){
   requestAnimationFrame(()=>agendaHeading.current?.focus());
  }
 }
 const now=pragueDate(new Date().toISOString());const [month,setMonth]=useState((initialDate||now).slice(0,7)),[selected,setSelected]=useState(initialDate||now),[kind,setKind]=useState('');const [year,monthNumber]=month.split('-').map(Number);
 const ranges=useMemo(()=>events.filter(e=>!kind||(specialEventType(e)||e.event_kind)===kind).map(event=>{
  const start=pragueDate(event.starts_at);
  return {event,start,end:lastEventDay(event,start)};
 }),[events,kind]);
 const visible=ranges.map(({event})=>event);
 const entriesOn=(date:string)=>ranges.filter(({start,end})=>start<=date&&end>=date).map(({event})=>event);
 const selectedEntries=entriesOn(selected);
 const monthly=view==='list'?ranges.filter(({start,end})=>start.slice(0,7)<=month&&end.slice(0,7)>=month).map(({event})=>event):[];
 function move(amount:number){if(view==='week'){const next=new Date(Date.parse(selected+'T12:00:00Z')+amount*7*86400000).toISOString().slice(0,10);setSelected(next);setMonth(next.slice(0,7));return;}const date=new Date(Date.UTC(year,monthNumber-1+amount,1));setMonth(date.toISOString().slice(0,7));setSelected(date.toISOString().slice(0,10));}
 const cells=view==='week'?weekDates(Date.parse(selected+'T12:00:00Z')):calendarCells(year,monthNumber-1);
 const colorStyle=(e:EventRow)=>overviewEventStyle(e,colors);
 const badge=(e:EventRow)=>{const count=data?participationSummary(data,e).yes:undefined;return count===undefined?(e.event_kind==='race'?'Závod':e.type):`${count}${e.capacity!=null?' / '+e.capacity:''} ${e.event_kind==='race'?'přihlášeno':'přijde'}`;};
 return <div className={'calendar '+(view==='week'?'is-week':view==='month'?'is-month':'')}><div className="calendar-heading"><button aria-label={view==='week'?'Předchozí týden':'Předchozí měsíc'} onClick={()=>move(-1)}><ChevronLeft size={19}/></button><h2>{new Date(Date.UTC(year,monthNumber-1,1)).toLocaleDateString('cs-CZ',{timeZone:'UTC',month:'long',year:'numeric'})}</h2><button aria-label={view==='week'?'Následující týden':'Následující měsíc'} onClick={()=>move(1)}><ChevronRight size={19}/></button><button className="text-button" onClick={()=>{setMonth(now.slice(0,7));setSelected(now)}}>Dnes</button><div className="calendar-view-switch" role="group" aria-label="Zobrazení kalendáře">{[['month','Měsíc'],['week','Týden'],['list','Seznam']].map(([id,label])=><button key={id} aria-pressed={view===id} onClick={()=>setView(id)}>{label}</button>)}</div></div><div className="calendar-filters" role="group" aria-label="Filtrovat kalendář">{[{id:'',label:'Vše'},{id:'training',label:'Tréninky'},{id:'race',label:'Závody'},{id:campType,label:'Soustředění'},{id:socialType,label:'Společenské akce'}].map(k=><button key={k.id} aria-pressed={kind===k.id} onClick={()=>setKind(k.id)}>{k.label}</button>)}</div><div className="calendar-color-legend" aria-label="Barvy typů událostí">{[...new Map(visible.map(e=>[e.event_kind+':'+e.type,e])).values()].map(e=><span key={e.event_kind+':'+e.type}><i style={{backgroundColor:eventTypeColor(e,colors)}}/>{e.type}{!specialEventType(e)&&(e.event_kind==='race'?' · závod':' · trénink')}</span>)}</div>{view!=='list'&&<><div className="calendar-week">{['Po','Út','St','Čt','Pá','So','Ne'].map(day=><span key={day}>{day}</span>)}</div><div className={'calendar-grid '+(view==='week'?'calendar-week-view':'')}>{cells.map(date=>{const entries=entriesOn(date);return <div key={date} data-date={date} className={'calendar-day '+(date.startsWith(month)?'':'outside')+(date===now?' today':'')+(date===selected?' selected':'')}><button className="day-number" aria-label={'Zobrazit den '+date} aria-pressed={selected===date} aria-describedby={view==='month'&&entries.length?countId+date:undefined} onClick={()=>selectDay(date,entries.length>0)}>{Number(date.slice(8))}{view==='month'&&entries.length>0&&<span className="calendar-day-count" id={countId+date}><span className="sr-only">Počet událostí: </span>{entries.length}</span>}</button>{entries.map(e=><button key={e.id} style={colorStyle(e)} className={'calendar-event watermark-surface '+e.event_kind+' '+e.status} aria-label={eventTimeLabel(e,date)+' '+e.name+(e.status==='cancelled'?' · zrušeno':'')} title={e.name} onClick={()=>onOpen(e.id)}><TrainingWatermark source={e}/><span className="calendar-event-meta"><CalendarSportIcon event={e}/><time>{eventTimeLabel(e,date)}</time></span><b>{e.name}</b><small>{badge(e)}</small></button>)}</div>})}</div></>}{view==='list'&&<div className="calendar-agenda-list">{monthly.sort((a,b)=>a.starts_at.localeCompare(b.starts_at)).map(e=><button style={colorStyle(e)} className={'agenda-entry watermark-surface '+e.event_kind+' '+e.status} key={e.id} onClick={()=>onOpen(e.id)}><TrainingWatermark source={e}/><CalendarSportIcon event={e}/><strong>{new Date(e.starts_at).toLocaleDateString('cs-CZ',{timeZone:'Europe/Prague',day:'numeric',month:'numeric'})}<small>{eventTimeLabel(e)}</small></strong><span><b>{e.name}</b><small>{e.place} · {badge(e)}{e.status==='cancelled'?' · Zrušeno':''}</small></span><ChevronRight size={17}/></button>)}{!monthly.length&&<p className="empty-day">V tomto měsíci nejsou žádné události.</p>}</div>}<div className="day-agenda"><div className="section-title"><h3 ref={agendaHeading} tabIndex={-1}>{new Date(selected+'T12:00:00Z').toLocaleDateString('cs-CZ',{timeZone:'UTC',weekday:'long',day:'numeric',month:'long'})}</h3>{onCreate&&<button className="text-button" onClick={()=>onCreate(selected)}><Plus size={16}/> Přidat událost</button>}</div>{selectedEntries.map(e=><button style={colorStyle(e)} className={'agenda-entry watermark-surface '+e.event_kind+' '+e.status} key={e.id} onClick={()=>onOpen(e.id)}><TrainingWatermark source={e}/><CalendarSportIcon event={e}/><strong>{eventTimeLabel(e,selected)}</strong><span><b>{e.name}</b><small><MapPin size={12}/>{e.place}{e.status==='cancelled'?' · Zrušeno':''}</small></span><ChevronRight size={17}/></button>)}{!selectedEntries.length&&<p className="empty-day">V tento den není naplánovaná žádná {kind==='race'?'závodní ':''}událost.</p>}</div><p className="muted calendar-help">Vyberte den pro přehled událostí. Barvy rozlišují typy událostí podle klubové palety.</p></div>;
}
