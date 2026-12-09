import {campType,specialEventType} from './specialEvents';
import type {RaceResult} from './raceResults';
import type {ClubData,EventRow,MemberRow} from './clubData';
const pragueDateFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Prague',year:'numeric',month:'2-digit',day:'2-digit'});
const pragueTimeFormat=new Intl.DateTimeFormat('cs-CZ',{timeZone:'Europe/Prague',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export const pragueDate=(timestamp:string)=>pragueDateFormat.format(new Date(timestamp));
export const pragueTime=(timestamp:string)=>pragueTimeFormat.format(new Date(timestamp));
export const eventEnd=(event:EventRow)=>new Date(event.starts_at).getTime()+event.duration_minutes*60000;
export function lastEventDay(event:EventRow,startDay=pragueDate(event.starts_at)){
 return specialEventType(event)===campType
  ?pragueDate(new Date(eventEnd(event)-1).toISOString()):startDay;
}
export function eventOnDay(event:EventRow,day:string){
 const startDay=pragueDate(event.starts_at);
 return startDay<=day&&lastEventDay(event,startDay)>=day;
}
export function eventTimeLabel(event:EventRow,day?:string){
 const time=pragueTime(event.starts_at);
 if(specialEventType(event)!==campType)return time;
 if(day)return day===pragueDate(event.starts_at)?time:'Pokračuje';
 const end=new Date(eventEnd(event)).toISOString();
 const displayDay=(timestamp:string)=>new Date(timestamp).toLocaleDateString('cs-CZ',{timeZone:'Europe/Prague',day:'numeric',month:'numeric'});
 return `${displayDay(event.starts_at)} ${time} – ${displayDay(end)} ${pragueTime(end)}`;
}

export const pendingReviews=(events:EventRow[],now=Date.now())=>events.filter(e=>e.status==='scheduled'&&!e.completed_at&&eventEnd(e)<=now).sort((a,b)=>a.starts_at.localeCompare(b.starts_at));
export function reviewMembers(data:ClubData,event:EventRow):MemberRow[]{return data.members.filter(m=>(!m.event_guest||data.participation.some(p=>p.member_id===m.id&&p.event_id===event.id))&&((event.event_kind==='race'||event.roster_only)?data.participation.some(p=>p.member_id===m.id&&p.event_id===event.id):!m.removed_at||Date.parse(m.removed_at)>Date.parse(event.starts_at)||data.participation.some(p=>p.member_id===m.id&&p.event_id===event.id&&p.attended!=null)));}
export function reviewReady(data:ClubData,event:EventRow,now=Date.now(),results:RaceResult[]=[]){const roster=reviewMembers(data,event);if(event.event_kind==='race')return event.status==='scheduled'&&eventEnd(event)<=now&&roster.length>0&&roster.every(m=>{const p=data.participation.find(p=>p.event_id===event.id&&p.member_id===m.id),r=results.find(r=>r.event_id===event.id&&r.member_id===m.id);return p?.response==='companion'?p.attended!=null:!!r&&p?.attended===(r.status!=='dns')});return event.status==='scheduled'&&eventEnd(event)<=now&&!!event.actual_notes.trim()&&roster.length>0&&roster.every(m=>data.participation.some(p=>p.member_id===m.id&&p.event_id===event.id&&p.attended!==null));}
export function calendarCells(year:number,month:number){const first=new Date(Date.UTC(year,month,1));const mondayOffset=(first.getUTCDay()+6)%7;return Array.from({length:42},(_,i)=>new Date(Date.UTC(year,month,1-mondayOffset+i)).toISOString().slice(0,10));}
export function participationSummary(data:ClubData,event:EventRow){const roster=reviewMembers(data,event);const responses=roster.map(m=>data.participation.find(p=>p.event_id===event.id&&p.member_id===m.id));return {yes:responses.filter(p=>p?.response==='yes'&&p.seat_status!=='waiting').length,waiting:responses.filter(p=>p?.response==='yes'&&p.seat_status==='waiting').length,no:responses.filter(p=>p?.response==='no').length,maybe:responses.filter(p=>p?.response==='maybe').length,unknown:responses.filter(p=>!p?.response).length,unconfirmed:responses.filter(p=>p?.attended==null).length};}

export type TrainingCompletionIssue={kind:'cancelled'|'time'|'notes'|'attendance'|'empty';members?:MemberRow[]};
export function trainingCompletionIssues(data:ClubData,event:EventRow,now:number):TrainingCompletionIssue[]{
 if(event.completed_at)return [];
 if(event.status==='cancelled')return [{kind:'cancelled'}];
 const issues:TrainingCompletionIssue[]=[];
 if(eventEnd(event)>now)issues.push({kind:'time'});
 if(!event.actual_notes.trim())issues.push({kind:'notes'});
 const roster=reviewMembers(data,event);
 if(!roster.length)issues.push({kind:'empty'});
 else{const missing=roster.filter(m=>!data.participation.some(p=>p.event_id===event.id&&p.member_id===m.id&&p.attended!=null));if(missing.length)issues.push({kind:'attendance',members:missing});}
 return issues;
}

export type EventCompletionIssue={kind:TrainingCompletionIssue['kind']|'results'|'conflict';members?:MemberRow[]};
export function eventCompletionIssues(data:ClubData,event:EventRow,now:number,results:RaceResult[]=[]):EventCompletionIssue[]{
 if(event.event_kind!=='race')return trainingCompletionIssues(data,event,now);
 if(event.completed_at)return [];
 if(event.status==='cancelled')return [{kind:'cancelled'}];
 const issues:EventCompletionIssue[]=[];
 if(eventEnd(event)>now)issues.push({kind:'time'});
 const roster=reviewMembers(data,event);
 if(!roster.length)issues.push({kind:'empty'});
 const attendance:MemberRow[]=[],missing:MemberRow[]=[],conflicts:MemberRow[]=[];
 for(const member of roster){
  const p=data.participation.find(p=>p.event_id===event.id&&p.member_id===member.id);
  const result=results.find(r=>r.event_id===event.id&&r.member_id===member.id);
  if(p?.attended==null)attendance.push(member);
  if(p?.response==='companion')continue;
  if(!result)missing.push(member);
  else if(p?.attended!=null&&p.attended!==(result.status!=='dns'))conflicts.push(member);
 }
 if(attendance.length)issues.push({kind:'attendance',members:attendance});
 if(missing.length)issues.push({kind:'results',members:missing});
 if(conflicts.length)issues.push({kind:'conflict',members:conflicts});
 return issues;
}
