import {EventNotificationOption} from './EventNotificationOption';
import {NewRaceGuest} from './NewRaceGuest';
import {addRaceGuest,type RaceGuestDraft} from './raceGuests';
import {EventCompletionPanel} from './EventCompletionPanel';
import {TrainingIconPicker} from './TrainingIcon';
import {validateTrainingIcon} from './trainingIcons';
import {EventDialog} from './EventDialog';
import {DesktopClubNavigation} from './DesktopClubNavigation';
import {eventParticipantGroups} from './eventParticipants';
import {MobileClubNavigation} from './MobileClubNavigation';
import {createPortal} from 'react-dom';
import {loadWorkspaceData,readWorkspaceChanges,applyWorkspaceChanges} from './workspaceSync';
import {FirstSteps,ViewModeSwitch,type Experience} from './Experience';
import {requestLeave} from './UnsavedChanges';
import {LoadBoundary} from './LoadBoundary';
import {useAutoRefresh} from './useAutoRefresh';
import type {PushTarget} from './coachPush';
import {EventLocationSection} from './EventLocationSection';
import type {EventLocation} from './eventLocation';
import {RecordedTrainingGuests} from './RecordedTrainingGuests';
import {addRecordedGuest} from './recordedGuests';
import {CoachSectionNav, memberSections, managementSections} from './CoachSectionNav';
import {RaceRegistrations} from './RaceRegistrations';
import {MembershipAdmissions} from './MembershipAdmissions';
import type {ReactNode} from 'react';
import {ClubSettings} from './ClubSettingsPanel';
import {useClubProfile} from './clubSettings';
import {ChatNotifications} from './ChatNotifications';
import {ChatPanel,ClubChat,useChatThreads} from './TeamChat';
import {saveEventTypeColor,typeColorKey} from './eventTypeColors';
import {MemberInvitationStatus} from './MemberInvitationStatus';
import {ClubMemberExport} from './ClubMemberExport';
import {listClubInvitations,latestMemberInvitations,type MemberInvitation} from './memberAccess';
import {PresetLibrary} from './PresetLibrary';
import {useClubPresets,type PresetKind} from './clubPresets';
import {CoachOverview} from './CoachOverview';
import {changeTrainingSeries,type SeriesAction,type SeriesChange} from './trainingSeries';
import {EventTasks} from './EventTaskList';
import {loadEventTasks,saveEventTask,completeEventTask,deleteEventTask,type EventTask} from './eventTasks';
import {loadTrainingGroups,saveTrainingGroup,archiveTrainingGroup,createGroupTrainings,type TrainingGroup,type GroupDraft} from './trainingGroups';
import {InvitationDialog} from './InvitationDialog';
import type {EventDraft} from './EventEditor';
import type {RaceResult} from './raceResults';
import {useEffect,useRef,useState,useCallback,lazy} from 'react';
import type {SupabaseClient} from '@supabase/supabase-js';
import {Plus,CalendarDays,Users,LayoutDashboard,Settings2,X,RefreshCw,Menu,Pencil,Trash2,ClipboardCheck,Trophy,Repeat2,Copy} from 'lucide-react';
import type {ClubAccess} from './supabase';
import {createClubRace,removeRaceEntrant,addMember,addTemplate,createClubEvents,saveParticipation,emptyClubData,canManage,archiveMember,editTemplate,deleteTemplate,updateEvent,completeEvent,deleteEvent,pragueTimestamp,type ClubData,type EventRow,type TemplateRow} from './clubData';
import {pragueDate,pragueTime,reviewMembers,eventEnd,participationSummary} from './management';
import {TrainingGamesPanel} from './TrainingGamesPanel';
import {TrainingJournalDetail} from './TrainingJournalDetail';
import {AttendanceBoard} from './AttendanceBoard';
import {CoachAppearancePicker} from './CoachAppearancePicker';
import {TrainingTemplateLibrary} from './TrainingTemplateLibrary';
import {AttendanceReview,AttendanceChoices} from './AttendanceReviewPanel';
import {saveAttendanceBatch} from './clubData';
import type {SaveAttendance} from './attendanceReview';
import {JournalList} from './JournalList';
const CoachFinances=lazy(()=>import('./ClubFeesDialog').then(m=>({default:m.ClubFeesDialog})));
const TrainingGroups=lazy(()=>import('./TrainingGroupManager').then(m=>({default:m.TrainingGroups})));
const GroupEditor=lazy(()=>import('./TrainingGroupManager').then(m=>({default:m.GroupEditor})));
const ClubCalendar=lazy(()=>import('./ClubCalendar').then(m=>({default:m.ClubCalendar})));
const JournalPanel=lazy(()=>import('./JournalPanel').then(m=>({default:m.JournalPanel})));
const EventEditor=lazy(()=>import('./EventEditor').then(m=>({default:m.EventEditor})));
const SeriesEditor=lazy(()=>import('./SeriesEditor').then(m=>({default:m.SeriesEditor})));
const EventDetail=lazy(()=>import('./EventDetail').then(m=>({default:m.EventDetail})));
const RaceResultsPanel=lazy(()=>import('./RaceResultsPanel').then(m=>({default:m.RaceResultsPanel})));
const ClubAnalysis=lazy(()=>import('./ClubAnalysis').then(m=>({default:m.ClubAnalysis})));
const dateLabel=(timestamp:string)=>new Date(timestamp).toLocaleString('cs-CZ',{timeZone:'Europe/Prague',weekday:'short',day:'numeric',month:'long',hour:'2-digit',minute:'2-digit'});
type Modal='template'|'event'|'edit-event'|'group'|'series'|'copy-event'|'journal-entry'|null;
type Confirmation={title:string;message:string;label:string;action:(notifyPeople?:boolean)=>Promise<void>;success:string;notify?:boolean};
export function ClubDashboard({userId,pushTarget,onPushOpened,client,club,chatRequest,onChatStateChange,settingsRequest,onClubCreated,onClubUpdated,onClubArchived,personalSettings,notificationSettings,experience,guideRequest,notificationTarget,navigationTarget,desktopNavigationTarget}:{userId?:string;navigationTarget?:HTMLElement|null;desktopNavigationTarget?:HTMLElement|null;notificationTarget?:HTMLElement|null;experience:Experience;guideRequest?:number;pushTarget?:PushTarget|null;onPushOpened?:()=>void;personalSettings?:ReactNode;notificationSettings?:ReactNode;client:SupabaseClient;club:ClubAccess;chatRequest?:{clubId:string;serial:number}|null;settingsRequest?:{clubId:string;serial:number}|null;onClubCreated?:(club:ClubAccess)=>void;onClubUpdated?:(club:ClubAccess)=>void;onClubArchived?:()=>void;onChatStateChange?:(state:{unread:number;active:boolean})=>void}){
 const [data,setData]=useState<ClubData>(emptyClubData),[loading,setLoading]=useState(true),[saving,setSaving]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[retry,setRetry]=useState(0),[page,setPage]=useState('Přehled'),[modal,setModal]=useState<Modal>(null),[editingTemplate,setEditingTemplate]=useState(''),[eventId,setEventId]=useState(''),[search,setSearch]=useState(''),[archived,setArchived]=useState(false),[formDate,setFormDate]=useState(()=>pragueDate(new Date().toISOString())),[confirm,setConfirm]=useState<Confirmation|null>(null),[sidebarOpen,setSidebarOpen]=useState(false);
 useEffect(()=>{
  if(!pushTarget||pushTarget.clubId!==club.id||loading)return;let active=true;
  void openEventNotice(pushTarget.eventId,pushTarget.kind==='change'?'info':'attendance')
   .catch(err=>{if(active)setError(err instanceof Error?err.message:'Událost z oznámení nelze načíst.')})
   .finally(()=>{if(active)onPushOpened?.()});
  return()=>{active=false};
 },[pushTarget,club.id,loading,client]);
 const chat=useChatThreads(client,club.id);
 const [profileVersion,setProfileVersion]=useState(0);const branding=useClubProfile(client,club.id,profileVersion);
 useEffect(()=>{if(settingsRequest?.clubId===club.id)navigate('Nastavení')},[settingsRequest,club.id]);
 const chatReturnPage=useRef('Přehled');
 const [chatTarget,setChatTarget]=useState<{selection:string;serial:number}|null>(null);
 function openMention(selection:string){if(page!=='Chat')chatReturnPage.current=page;setChatTarget({selection,serial:Date.now()});navigate('Chat')}
 const [templateLocation,setTemplateLocation]=useState<EventLocation|null>(null),[templatePlace,setTemplatePlace]=useState('');
 const presets=useClubPresets(client,club);const [presetTab,setPresetTab]=useState<'training'|PresetKind>('training');
 const [detailTab,setDetailTab]=useState('info');const [tasks,setTasks]=useState<EventTask[]>([]),[taskError,setTaskError]=useState('');
 const [groups,setGroups]=useState<TrainingGroup[]>([]),[groupLoading,setGroupLoading]=useState(true),[groupError,setGroupError]=useState(''),[editingGroup,setEditingGroup]=useState(''),[eventGroup,setEventGroup]=useState('');
 const [journalId,setJournalId]=useState('');const [calendarDate,setCalendarDate]=useState('');
 const [membersTab,setMembersTab]=useState<'people'|'groups'>('people');
 const [invitingId,setInvitingId]=useState('');const [invitations,setInvitations]=useState<MemberInvitation[]>([]),[invitationLoading,setInvitationLoading]=useState(true),[invitationError,setInvitationError]=useState(''),[invitationVersion,setInvitationVersion]=useState(0);
 useEffect(()=>{let active=true;setInvitationLoading(true);setInvitationError('');listClubInvitations(client,club).then(rows=>{if(active)setInvitations(rows)}).catch(e=>{if(active)setInvitationError(e.message)}).finally(()=>{if(active)setInvitationLoading(false)});return()=>{active=false}},[client,club.id,retry,invitationVersion]);
 const latestInvitations=latestMemberInvitations(invitations);
 const [raceRows,setRaceRows]=useState<RaceResult[]>([]),[newEntrant,setNewEntrant]=useState('');
 const [raceTeamState,setRaceTeamState]=useState<{eventId:string;ready:boolean;issues:string[]}>({eventId:'',ready:false,issues:[]});
 const onTeamsReady=useCallback((eventId:string,ready:boolean,issues:string[]=[])=>setRaceTeamState(old=>old.eventId===eventId&&old.ready===ready&&JSON.stringify(old.issues)===JSON.stringify(issues)?old:{eventId,ready,issues}),[]);
 const onResultsLoaded=useCallback((rows:RaceResult[])=>setRaceRows(rows),[]);
 const [now,setNow]=useState(Date.now);
 useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),60000);return ()=>clearInterval(timer);},[]);
 const mounted=useRef(true),writeLock=useRef(false),refreshRevision=useRef(0);
 const [refreshError,setRefreshError]=useState('');
 const changeSaving=useCallback((busy:boolean)=>{if(busy)refreshRevision.current++;setSaving(busy)},[]);
 useEffect(()=>{mounted.current=true;return ()=>{mounted.current=false;};},[]);
 useEffect(()=>{const controller=new AbortController();setLoading(true);setError('');setModal(null);setEventId('');setData(emptyClubData());loadWorkspaceData(client,club,controller.signal).then(result=>{if(!controller.signal.aborted)setData(result)}).catch(err=>{if(!controller.signal.aborted)setError(err instanceof Error?err.message:'Data se nepodařilo načíst.')}).finally(()=>{if(!controller.signal.aborted)setLoading(false)});return ()=>controller.abort();},[client,club.id,club.role,retry]);
 useEffect(()=>{const controller=new AbortController();setGroups([]);setGroupLoading(true);setGroupError('');loadTrainingGroups(client,club,controller.signal).then(rows=>{if(!controller.signal.aborted)setGroups(rows)}).catch(err=>{if(!controller.signal.aborted)setGroupError(err.message)}).finally(()=>{if(!controller.signal.aborted)setGroupLoading(false)});return()=>controller.abort()},[client,club.id,club.role,retry]);
 async function refreshGroups(){const rows=await loadTrainingGroups(client,club);if(mounted.current)setGroups(rows);}
 function newGroup(){setEditingGroup('');setModal('group');}
 const saveGroup=(draft:GroupDraft)=>void write(async()=>{await saveTrainingGroup(client,club,editingGroup||crypto.randomUUID(),draft);await refreshGroups();},'Skupina uložena.',true);
 useEffect(()=>{let alive=true;setTasks([]);setTaskError('');loadEventTasks(client,club).then(rows=>{if(alive)setTasks(rows)}).catch(err=>{if(alive)setTaskError(err.message)});return()=>{alive=false}},[client,club.id,club.role,retry]);
 async function refreshTasks(){const rows=await loadEventTasks(client,club);if(mounted.current){setTasks(rows);setTaskError('');}}
 const toggleTask=(task:EventTask)=>void write(async()=>{await completeEventTask(client,club,task.id,!task.completed_at);await refreshTasks()},'Úkol změněn.');
 const saveTask=async(input:Parameters<typeof saveEventTask>[3])=>{if(!current||writeLock.current)return false;let ok=false;await write(async()=>{await saveEventTask(client,club,current.id,input);await refreshTasks();ok=true},'Úkol uložen.');return ok;};
 const [eventSaveError,setEventSaveError]=useState('');
 const [savedEvent,setSavedEvent]=useState<{row:EventRow;message:string}|null>(null);
 const [selectedCalendarDay,setSelectedCalendarDay]=useState('');
 const calendarOpener=useRef<HTMLElement|null>(null);
 const savedEventNotice=useRef<HTMLDivElement>(null);
  useEffect(()=>{
  if(!savedEvent)return;
  const frame=requestAnimationFrame(()=>savedEventNotice.current?.focus());
  return()=>cancelAnimationFrame(frame);
 },[savedEvent]);
 async function write(action:()=>Promise<void>,message:string,close=false,onFailure?:(error:unknown)=>void){
  if(writeLock.current)return;writeLock.current=true;refreshRevision.current++;setSaving(true);setError('');setNotice('');
  try{await action();if(mounted.current){setNotice(message);setConfirm(null);if(close){setModal(null);setEventId('');setDetailTab('info');}}}
  catch(err){if(mounted.current){if(onFailure)onFailure(err);else setError(err instanceof Error?err.message:'Změnu se nepodařilo uložit.');}}
  finally{writeLock.current=false;if(mounted.current)setSaving(false);}
 }
 const journalCurrent=data.events.find(e=>e.id===journalId&&e.event_kind==='training');
 const manage=canManage(club),current=data.events.find(e=>e.id===eventId),editing=data.templates.find(t=>t.id===editingTemplate);
 useAutoRefresh(client,club.id+':'+club.role,{
  canRefresh:()=>!loading&&!saving&&!writeLock.current&&!modal&&!confirm&&!document.querySelector('[data-auto-refresh-blocked="true"]'),revision:()=>refreshRevision.current,
  load:async signal=>{
   const delta=data.workspaceCursor?await readWorkspaceChanges(client,club.id,data.workspaceCursor,signal):null;
   const full=!delta||delta.reset;
   const changed=(...kinds:string[])=>full||delta!.changes.some(c=>kinds.includes(c.kind));
   const [loaded,groups,tasks,invitations]=await Promise.all([full?loadWorkspaceData(client,club,signal):Promise.resolve(applyWorkspaceChanges(data,delta!,club.id)),changed('training_groups','training_group_members','members')?loadTrainingGroups(client,club,signal):null,changed('event_tasks')?loadEventTasks(client,club):null,changed('club_invitations')?listClubInvitations(client,club):null]);
   return {data:loaded,groups,tasks,invitations}
  },
  apply:result=>{setData(result.data);if(result.groups){setGroups(result.groups);setGroupError('')}if(result.tasks){setTasks(result.tasks);setTaskError('')}if(result.invitations){setInvitations(result.invitations);setInvitationError('')}setRefreshError('');setNow(Date.now())},
  onError:()=>setRefreshError('Změny se teď nepodařilo načíst. Automaticky to zkusíme znovu.')
 });
 const advanced=experience.mode==='advanced';
 useEffect(()=>{if(guideRequest)navigate('Přehled')},[guideRequest]);
 const memberSection=memberSections.includes(page);
 const managementSection=managementSections.includes(page);
 const mainPage=memberSection?'Členové':managementSection?'Správa':page;
 const sections=memberSection?memberSections:managementSection?managementSections:null;
 const nav=[{name:'Přehled',icon:LayoutDashboard},{name:'Kalendář',icon:CalendarDays},{name:'Členové',icon:Users},{name:'Deník',icon:ClipboardCheck},{name:'Správa',icon:Settings2}].filter(n=>manage||['Přehled','Kalendář'].includes(n.name));
 const setEvent=(row:EventRow)=>{if(mounted.current)setData(s=>({...s,events:s.events.map(e=>e.id===row.id?row:e).sort((a,b)=>a.starts_at.localeCompare(b.starts_at))}));};
 const setMember=(row:ClubData['members'][number])=>{if(mounted.current)setData(s=>({...s,members:s.members.map(m=>m.id===row.id?row:m)}));};
 useEffect(()=>{if(chatRequest?.clubId!==club.id)return;if(page==='Chat')navigate(chatReturnPage.current);else{chatReturnPage.current=page;navigate('Chat')}},[chatRequest,club.id]);
 useEffect(()=>{onChatStateChange?.({unread:chat.unread,active:page==='Chat'})},[chat.unread,page,onChatStateChange]);
 function navigate(name:string){if(experience.busy)return;if(name==='Členové')name=memberSections[0];if(name==='Správa')name=managementSections[0];requestLeave(()=>{setCalendarDate('');if(name!=='Kalendář'||page!=='Kalendář')setSelectedCalendarDay('');setSavedEvent(null);setJournalId('');setPage(name);setModal(null);setEventId('');setSidebarOpen(false)})}
 function newEvent(date?:string,groupId=''){
  if(modal==='event'||experience.busy)return;
  requestLeave(()=>{
   calendarOpener.current=document.activeElement instanceof HTMLElement?document.activeElement:null;
   setSavedEvent(null);setEventSaveError('');
   setEventGroup(groupId);setFormDate(date||(page==='Kalendář'?(selectedCalendarDay||calendarDate):'')||pragueDate(new Date().toISOString()));
   setEventId('');setModal('event');
  });
 }
 function newTemplate(){setTemplateLocation(null);setTemplatePlace('');setEditingTemplate('');setModal('template');}
 function closeDialog(){
  if(saving)return;
  requestLeave(()=>{
   setModal(null);setError('');setEventSaveError('');
   if(calendarEditing&&current)return;
   setEventId('');setDetailTab('info');
   if(page==='Kalendář')requestAnimationFrame(()=>{
    const opener=calendarOpener.current;
    if(opener?.isConnected)opener.focus();
   });
  });
 }
 async function refreshReservations(){const loaded=await loadWorkspaceData(client,club);if(mounted.current)setData(loaded);}
 function openEventNotice(id:string,tab='info'):Promise<boolean>{
  return new Promise((resolve,reject)=>requestLeave(()=>{
   void (async()=>{const loaded=await loadWorkspaceData(client,club);if(mounted.current)setData(loaded);if(!loaded.events.some(e=>e.id===id))throw new Error('Událost již není dostupná.');setError('');setModal(null);setDetailTab(tab);setEventId(id);resolve(true)})().catch(reject);
  },()=>resolve(false)));
 }

 const addGuestToRace=async(eventId:string,guest:RaceGuestDraft)=>{let ok=false;await write(async()=>{await addRaceGuest(client,club,eventId,guest);await refreshReservations();ok=true;},'Host byl přidán do závodu. Jeho docházku potvrďte zvlášť.');return ok;};
 const recordGuest=async(eventId:string,memberId:string|null,name:string|null)=>{let ok=false;await write(async()=>{await addRecordedGuest(client,club,eventId,memberId,name);await refreshReservations();ok=true;},'Host byl zapsaný jako přítomný a zůstává v evidenci. Trénink znovu zkontrolujte a dokončete.');return ok;};
 const updateParticipation=(event:string,member:string,patch:Parameters<typeof saveParticipation>[4])=>void write(async()=>{await saveParticipation(client,club,event,member,patch);await refreshReservations();},'Účast uložena.');
 const saveAttendance:SaveAttendance=async updates=>{let ok=false;await write(async()=>{await saveAttendanceBatch(client,club,updates);await refreshReservations();ok=true;},'Docházka byla ověřena a uložena.');return ok;};
 const applySeries=(action:SeriesAction,changes:SeriesChange[],notifyPeople:boolean)=>write(async()=>{if(!current?.series_id)throw new Error('Série není dostupná.');await changeTrainingSeries(client,club,current.series_id,action,changes,notifyPeople);await refreshReservations();},'Série byla změněna.',true);
 async function refreshAfterEventSave(){
  const revision=refreshRevision.current;
  try{
   const loaded=await loadWorkspaceData(client,club);
   if(mounted.current&&refreshRevision.current===revision){setData(loaded);setRefreshError('');}
  }catch{
   if(mounted.current&&refreshRevision.current===revision)setRefreshError('Událost je uložená. Aktuální data klubu se načtou, jakmile bude připojení dostupné.');
  }
 }
 function confirmSavedEvent(row:EventRow,count:number,editing:boolean){
  if(!mounted.current)return;
  const message=count>1?`Uloženo termínů: ${count}. První termín: ${row.name}.`:`Událost „${row.name}“ byla ${editing?'změněna':'uložena'}.`;
  setSavedEvent({row,message});
 }
 const saveEventDraft=(draft:EventDraft)=>void write(async()=>{
  setEventSaveError('');setSavedEvent(null);
  const {date,time,count,selectedDates,entrants,group_id,guests,notify_people,...fields}=draft;
  if(modal==='edit-event'&&current){const row=await updateEvent(client,club,current.id,{...(fields.event_location!==undefined?{event_location:fields.event_location}:{}),...(fields.training_icon!==undefined?{training_icon:fields.training_icon}:{}),name:fields.name,place:fields.place,type:fields.type,plan:fields.plan,duration_minutes:fields.duration_minutes,event_kind:fields.event_kind,template_id:fields.template_id,race_distance_km:fields.race_distance_km,race_registration_url:fields.race_registration_url,...(current.capacity!==undefined||fields.capacity!=null?{capacity:fields.capacity}:{}),starts_at:pragueTimestamp(date,time)},notify_people);setEvent(row);confirmSavedEvent(row,1,true);void refreshAfterEventSave();return;}
  if(fields.event_kind==='race'){
   const row=await createClubRace(client,club,{...(guests?.length?{guests}:{}),...(fields.event_location?{event_location:fields.event_location}:{}),id:crypto.randomUUID(),training_icon:fields.training_icon,name:fields.name,place:fields.place,type:fields.type,plan:fields.plan,duration_minutes:fields.duration_minutes,starts_at:pragueTimestamp(date,time),race_distance_km:fields.race_distance_km,race_registration_url:fields.race_registration_url},entrants,notify_people);
   // Creation has committed. A failed read must not invite a duplicate save.
   setData(s=>({...s,events:[...s.events.filter(e=>e.id!==row.id),row].sort((a,b)=>a.starts_at.localeCompare(b.starts_at)),participation:[...s.participation,...entrants.map(member_id=>({club_id:club.id,event_id:row.id,member_id,response:null,attended:null,confirmed_by:null}))]}));
   confirmSavedEvent(row,1,false);void refreshAfterEventSave();
  }else if(group_id){
   const rows=await createGroupTrainings(client,club,group_id,{...fields,date,time,count,selectedDates},notify_people);
   setData(s=>({...s,events:[...s.events,...rows].sort((a,b)=>a.starts_at.localeCompare(b.starts_at))}));
   if(rows[0])confirmSavedEvent(rows[0],rows.length,false);void refreshAfterEventSave();
  }else{const rows=await createClubEvents(client,club,{...fields,date,time,count,selectedDates},notify_people);setData(s=>({...s,events:[...s.events,...rows].sort((a,b)=>a.starts_at.localeCompare(b.starts_at))}));if(rows[0])confirmSavedEvent(rows[0],rows.length,false);}
 },'',true,error=>{
  const detail=error instanceof Error?error.message:'';
  setEventSaveError(/^(?:(?:Tréninky|Událost|Závod) se nepodařilo (?:uložit|vytvořit|změnit)|Data klubu nelze načíst)/i.test(detail)
   ?'Událost se nepodařilo uložit. Údaje zůstaly ve formuláři. Zkontrolujte připojení a zkuste uložení znovu.'
   :detail||'Událost se nepodařilo uložit. Zkuste to znovu.');
 });
 const submit=(event:React.FormEvent<HTMLFormElement>)=>{
  event.preventDefault();const f=new FormData(event.currentTarget);
  const form=event.currentTarget;
  if(page==='Pozvánky'&&!modal)void write(async()=>{const name=String(f.get('name'));if(data.members.some(m=>m.removed_at&&m.name.trim().toLocaleLowerCase('cs')===name.trim().toLocaleLowerCase('cs')))throw new Error('Stejné jméno je v archivu. Pokud jde o stejného člena, obnovte jej v záložce Archiv; zachováte jeho docházku. Pro jinou osobu použijte rozlišující jméno.');const row=await addMember(client,club,name,f.get('kind') as 'member'|'guest');if(mounted.current)setData(s=>({...s,members:[...s.members,row]}));form.reset()},'Člen byl uložen.');
  if(modal==='template')void write(async()=>{const input={...((templateLocation||editing?.event_location)?{event_location:templateLocation}:{}),...(f.get('training_icon')||editing?.training_icon?{training_icon:validateTrainingIcon(f.get('training_icon'))}:{}),name:String(f.get('name')),type:String(f.get('type')),place:String(f.get('place')),minutes:Number(f.get('minutes')),plan:String(f.get('plan'))};const row=editing?await editTemplate(client,club,editing.id,input):await addTemplate(client,club,input);if(mounted.current)setData(s=>({...s,templates:editing?s.templates.map(t=>t.id===row.id?row:t):[...s.templates,row]}))},'Šablona byla uložena.',true);

 };
 const calendarEditing=page==='Kalendář'&&['event','edit-event','copy-event'].includes(modal||'');
 const calendarEditorRef=useRef<HTMLElement>(null);
 useEffect(()=>{
  if(!calendarEditing)return;
  setEventSaveError('');
  const frame=requestAnimationFrame(()=>{
   const editor=calendarEditorRef.current;
   editor?.focus({preventScroll:true});
   if(!window.matchMedia('(max-width:899px)').matches)return;
   const reduceMotion=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
   editor?.scrollIntoView({behavior:reduceMotion?'instant':'smooth',block:'start'});
  });
  return()=>cancelAnimationFrame(frame);
 },[calendarEditing]);
 function confirmDeleteEvent(event:EventRow){
  setConfirm({title:'Trvale smazat událost?',message:`Událost „${event.name}“, její docházka, záznam deníku, výsledky, minihry, úkoly, chat a fotografie budou nevratně smazány. Ostatní termíny opakované série zůstanou.`,label:'Smazat událost',success:'Událost smazána.',action:async()=>{await deleteEvent(client,club,event.id);if(mounted.current){setData(s=>({...s,events:s.events.filter(e=>e.id!==event.id),participation:s.participation.filter(p=>p.event_id!==event.id)}));setTasks(rows=>rows.filter(t=>t.event_id!==event.id));setEventId('');setJournalId('');setModal(null);}}});
 }
 async function changeTypeColor(kind:EventRow['event_kind'],type:string,color:string|null){const row=await saveEventTypeColor(client,club,kind,type,color);if(mounted.current)setData(d=>({...d,eventTypeColors:[...(d.eventTypeColors||[]).filter(c=>c.event_kind!==kind||c.type_key!==typeColorKey(type)),...(row?[row]:[])]}));}
 const renderEventEditor=()=><EventEditor initialKind={page==='Registrace'?'race':'training'} compact={!advanced} client={client} club={club} eventTypes={data.events} colors={data.eventTypeColors} onColorChange={changeTypeColor} key={modal+(current?.id||'')} event={modal==='edit-event'?current:undefined} copyFrom={modal==='copy-event'?current:undefined} initialEntrants={modal==='copy-event'&&current?.event_kind==='race'?data.participation.filter(p=>p.event_id===current.id&&data.members.some(m=>m.id===p.member_id&&!m.removed_at)).map(p=>p.member_id):[]} templates={data.templates} raceTemplates={presets.rows.filter(p=>p.kind==='race')} members={data.members} groups={groups} initialGroup={eventGroup} date={formDate} busy={saving} saveError={eventSaveError} onSave={saveEventDraft} onCancel={closeDialog}/>;
 const pageAction=manage&&!loading&&['Přehled','Kalendář','Deník','Seznam členů','Docházka','Šablony'].includes(page)&&(page!=='Seznam členů'||membersTab==='groups')&&(page!=='Šablony'||presetTab==='training')&&<button disabled={saving} className={'primary'+(page==='Přehled'?' overview-create-event':'')} onClick={()=>page==='Seznam členů'?newGroup():page==='Šablony'?newTemplate():page==='Deník'?setModal('journal-entry'):newEvent()}><Plus size={18}/>{page==='Seznam členů'?'Přidat skupinu':page==='Šablony'?'Přidat šablonu':page==='Deník'?'Nový záznam':'Nová událost'}</button>;
 return <section className={'cloud-dashboard '+(page==='Kalendář'&&['event','edit-event','copy-event'].includes(modal||'')?'calendar-editing':'')}><DesktopClubNavigation target={desktopNavigationTarget}><nav className={'club-sidebar '+(sidebarOpen?'opened':'')} aria-label="Hlavní navigace">{nav.map(n=><button key={n.name} className={mainPage===n.name?'active':''} onClick={()=>navigate(n.name)}><n.icon size={18}/>{n.name}</button>)}</nav></DesktopClubNavigation><MobileClubNavigation target={navigationTarget} count={nav.length}>{nav.map(n=><button key={n.name} className={mainPage===n.name?'active':''} aria-current={mainPage===n.name?'page':undefined} onClick={()=>navigate(n.name)}><n.icon size={19}/>{n.name}</button>)}</MobileClubNavigation><div className="club-content">
 <div className={'page-title'+(page==='Přehled'?' overview-page-title':'')} hidden={page==='Deník'&&!!journalCurrent}><div><div className="eyebrow">{manage?'TRENÉRSKÝ PROSTOR':'KLUBOVÝ PROSTOR'}</div><div className="page-title-heading"><button className="sidebar-toggle" aria-label="Otevřít navigaci" onClick={()=>setSidebarOpen(!sidebarOpen)}><Menu size={22}/></button><h1>{page==='Deník'?'Deník tréninků':mainPage}</h1></div></div>{notificationTarget?createPortal(<ChatNotifications client={client} clubId={club.id} onOpen={openMention} onOpenEvent={openEventNotice}/>,notificationTarget):<ChatNotifications client={client} clubId={club.id} onOpen={openMention} onOpenEvent={openEventNotice}/>}{page!=='Docházka'&&pageAction}</div>
 {error&&<div className="auth-error" role="alert">{error}</div>}{notice&&<div className="notice" role="status">{notice}<button className="text-button" aria-label="Zavřít oznámení" onClick={()=>setNotice('')}><X size={16}/></button></div>}{saving&&<p role="status">Ukládám…</p>}
 {savedEvent&&<div className="notice event-save-notice" ref={savedEventNotice} tabIndex={-1}><span role="status">{savedEvent.message} {new Date(savedEvent.row.starts_at).toLocaleString('cs-CZ',{timeZone:'Europe/Prague',dateStyle:'medium',timeStyle:'short'})}</span><button type="button" className="text-button" onClick={()=>{setDetailTab('info');setEventId(savedEvent.row.id)}}>Otevřít uloženou událost</button><button type="button" className="text-button" aria-label="Zavřít potvrzení uložení" onClick={()=>setSavedEvent(null)}><X size={16}/></button></div>}{refreshError&&<p className="auto-refresh-status muted" role="status">{refreshError}</p>}{loading?<p role="status">Načítám klub…</p>:<>
 {page==='Chat'&&<ClubChat client={client} club={club} events={data.events} threads={chat.threads} countsAvailable={chat.countsAvailable} requested={chatTarget}/>}
 {page==='Přehled'&&<FirstSteps role="coach" experience={experience} steps={[{label:'Pozvěte členy',description:'Přihlášky, pozvánky a hosté na jednom místě.',done:data.members.some(m=>!m.removed_at&&m.kind==='member'),action:()=>navigate('Pozvánky')},{label:'Naplánujte trénink',description:'Vyberte termín, místo a případně uloženou šablonu.',done:data.events.length>0,action:()=>newEvent()},{label:'Potvrďte docházku',description:'Po tréninku zapište účast a v deníku dokončete průběh.',done:data.events.some(e=>!!e.completed_at),action:()=>navigate('Docházka')}]}/>}
 {page==='Přehled'&&<CoachOverview userId={userId} onCreate={()=>newEvent()} createDisabled={saving||loading} client={client} club={club} data={data} tasks={tasks} taskError={taskError} now={now} onOpen={(id,tab='info')=>{setDetailTab(tab);setEventId(id)}} onCalendar={date=>{navigate('Kalendář');setCalendarDate(date||'')}} onAnalysis={advanced?()=>navigate('Analýza'):undefined}/>}
 {page==='Kalendář'&&<div className={'calendar-workspace '+(calendarEditing?'with-editor':'')}><div className="calendar-main"><LoadBoundary fallback={<p role="status">Načítám kalendář…</p>}><ClubCalendar coach={manage} initialDate={calendarDate} onDateChange={setSelectedCalendarDay} reveal={savedEvent?.row} data={data} events={data.events} onOpen={id=>requestLeave(()=>{calendarOpener.current=document.activeElement instanceof HTMLElement?document.activeElement:null;setModal(null);setEventId(id)})} /></LoadBoundary></div>{calendarEditing&&<aside ref={calendarEditorRef} className="calendar-editor" role="region" tabIndex={-1} aria-label="Plánování události" onKeyDown={event=>{if(event.key==='Escape'&&!event.defaultPrevented&&event.target instanceof Node&&event.currentTarget.contains(event.target)){event.stopPropagation();closeDialog()}}}><button className="close" disabled={saving} aria-label="Zavřít plánování" onClick={closeDialog}><X/></button><LoadBoundary fallback={<p role="status">Otevírám formulář…</p>}>{renderEventEditor()}</LoadBoundary></aside>}</div>}
 {page==='Nastavení'&&manage&&<ClubSettings appearanceControls={<><div className="settings-view-mode"><h3>Rozsah zobrazení</h3><ViewModeSwitch mode={experience.mode} busy={experience.busy||saving} onChange={mode=>void experience.save({coach_view:mode})}/><p className="muted">Rozsah zobrazení ovlivňuje formulář události.</p></div><CoachAppearancePicker experience={experience}/></>} notificationSettings={notificationSettings} personalSettings={personalSettings} client={client} club={club} profile={branding.profile} logoUrl={branding.logoUrl} profileError={branding.error} onProfileChanged={()=>{setProfileVersion(v=>v+1);window.dispatchEvent(new Event('trenomi-club-profile-changed'))}} onCreated={created=>onClubCreated?.(created)} onUpdated={updated=>onClubUpdated?.(updated)} onArchived={()=>onClubArchived?.()} onBusyChange={changeSaving}/>}
 {page==='Deník'&&manage&&<><div hidden={!!journalCurrent}><JournalList data={data} onOpen={id=>{if(data.events.find(e=>e.id===id)?.event_kind==='training')setJournalId(id);else{setDetailTab('record');setEventId(id)}}} now={now}/></div>{journalCurrent&&<div inert={!!(modal||current)}><TrainingJournalDetail onCoverSaved={setEvent} clubLogo={branding.logoUrl} key={journalCurrent.id} client={client} club={club} data={data} event={journalCurrent} now={now} busy={saving} onBack={()=>requestLeave(()=>setJournalId(''))} onEdit={()=>{setDetailTab('record');setEventId(journalCurrent.id)}} onAttendance={()=>{setDetailTab('attendance');setEventId(journalCurrent.id)}} onGames={()=>{setDetailTab('games');setEventId(journalCurrent.id)}} onNew={()=>setModal('journal-entry')} onDelete={()=>confirmDeleteEvent(journalCurrent)} guests={<RecordedTrainingGuests data={data} event={journalCurrent} now={now} busy={saving} onAdd={(id,name)=>recordGuest(journalCurrent.id,id,name)}/>} onComplete={()=>void write(async()=>setEvent(await completeEvent(client,club,journalCurrent.id)),'Trénink je dokončený.',true)} onChanged={async()=>{await refreshReservations();setNotice('Záznam změněn. Trénink znovu zkontrolujte a dokončete.')}} onBusyChange={changeSaving}/></div>}</>}
 {sections&&manage&&<div className="coach-section-layout">
 <CoachSectionNav label={mainPage} sections={sections} active={page} disabled={saving} onSelect={navigate}/>
 <div className="coach-section-content">
 {page==='Export'&&manage&&<ClubMemberExport client={client} clubId={club.id}/>}
 {page==='Finance'&&manage&&<LoadBoundary fallback={<p role="status">Načítám příspěvky…</p>}><CoachFinances client={client} club={club} onBusyChange={changeSaving}/></LoadBoundary>}
 {page==='Registrace'&&<RaceRegistrations client={client} club={club} data={data} onCreate={()=>newEvent()} onOpen={id=>{setDetailTab('info');setEventId(id)}}/>}
 {page==='Pozvánky'&&<MembershipAdmissions memberForm={<div className="admission-invite">
   <h2>Přidat člena nebo hosta</h2>
   <form onSubmit={submit}><fieldset disabled={saving} className="race-fields"><label>Jméno<input aria-label="Jméno" required name="name" maxLength={80}/></label><label>Typ<select aria-label="Typ člena" name="kind"><option value="member">Člen</option><option value="guest">Host bez účtu</option></select></label>
   <button className="primary" type="submit">Uložit do klubu</button></fieldset></form>
  </div>} client={client} club={club} members={data.members} onChanged={message=>{setRetry(v=>v+1);if(message)setNotice(message)}}/>}
 {page==='Šablony'&&manage&&<><div className="preset-tabs template-kind-tabs" role="tablist" aria-label="Druhy šablon">{([{id:'training',label:'Tréninky'},{id:'race',label:'Závody'},{id:'equipment',label:'Pomůcky'},{id:'game',label:'Minihry'}] as const).map(t=><button key={t.id} role="tab" aria-selected={presetTab===t.id} onClick={()=>setPresetTab(t.id)}>{t.label}</button>)}</div>{presetTab==='training'&&<TrainingTemplateLibrary templates={data.templates} busy={saving} onEdit={t=>{setTemplateLocation(t.event_location||null);setTemplatePlace(t.place);setEditingTemplate(t.id);setModal('template')}} onDelete={t=>setConfirm({title:'Smazat šablonu?',message:`Šablona „${t.name}“ bude trvale smazána. Existující tréninky a jejich plány zůstanou zachované.`,label:'Smazat šablonu',success:'Šablona smazána.',action:async()=>{await deleteTemplate(client,club,t.id);if(mounted.current)setData(s=>({...s,templates:s.templates.filter(x=>x.id!==t.id),events:s.events.map(e=>e.template_id===t.id?{...e,template_id:null}:e)}))}})}/>}
{presetTab!=='training'&&<PresetLibrary onBusyChange={changeSaving} key={presetTab} client={client} club={club} kind={presetTab} rows={presets.rows} error={presets.error} onChanged={presets.refresh}/>}</>}
 {page==='Seznam členů'&&manage&&<div className="members-tabs" role="tablist" aria-label="Správa členů"><button role="tab" aria-selected={membersTab==='people'} onClick={()=>setMembersTab('people')}>Členové a hosté</button><button role="tab" aria-selected={membersTab==='groups'} onClick={()=>setMembersTab('groups')}>Skupiny</button></div>}
 {page==='Seznam členů'&&membersTab==='people'&&manage&&<>
 {invitationError&&<p role="alert" className="auth-error">{invitationError} <button disabled={invitationLoading} onClick={()=>setInvitationVersion(v=>v+1)}>Obnovit stav pozvánek</button></p>}<div className="member-filters"><button className={!archived?'active':''} onClick={()=>setArchived(false)}>Aktivní</button><button className={archived?'active':''} onClick={()=>setArchived(true)}>Archiv</button></div><input className="search" aria-label="Hledat člena" placeholder="Hledat člena nebo hosta…" value={search} onChange={e=>setSearch(e.target.value)}/><div className="panel">{data.members.filter(m=>!!m.removed_at===archived&&m.name.toLocaleLowerCase('cs').includes(search.toLocaleLowerCase('cs'))).map(m=>{const joined=m.joined_at||latestInvitations.get(m.id)?.accepted_at;return <div className="member-row" key={m.id}><div className="avatar">{m.name.split(' ').slice(0,2).map(n=>n[0]).join('')}</div><div className="member-info"><b>{m.name}</b><small>{m.removed_at?`Archiv do ${new Date(m.purge_after!).toLocaleDateString('cs-CZ')}`:m.kind==='guest'?(m.user_id?'Host s účtem':'Host bez účtu'):'Člen klubu'}</small><small className="member-joined">{joined?<>Přidán <time dateTime={joined}>{new Date(joined).toLocaleDateString('cs-CZ',{timeZone:'Europe/Prague'})}</time></>:'Datum přidání neevidováno'}</small><MemberInvitationStatus invitation={latestInvitations.get(m.id)} linked={!!m.user_id} now={now} loading={invitationLoading} error={invitationError}/></div><div className="row-actions">{!m.removed_at&&(m.user_id?null:<button disabled={saving||invitationLoading||!!invitationError} onClick={()=>setInvitingId(m.id)}>{latestInvitations.has(m.id)?'Spravovat pozvánku':'Pozvat účet'}</button>)}{m.removed_at?<button disabled={saving} onClick={()=>void write(async()=>setMember(await archiveMember(client,club,m.id,true)),'Člen byl obnoven se stejnou historií.')}>Obnovit</button>:<button disabled={saving} onClick={()=>setConfirm({title:'Odebrat člena z týmu?',message:`Opravdu chcete odebrat ${m.name}? Přesune se do archivu a lze jej obnovit se stejnými údaji a historií. Data uchováme nejvýše 3 roky.`,label:'Odebrat člena',success:'Člen přesunut do archivu.',action:async()=>{setMember(await archiveMember(client,club,m.id));await refreshReservations();}})}><Trash2 size={15} aria-hidden="true"/> Odebrat</button>}</div></div>})}</div>{!data.members.filter(m=>!!m.removed_at===archived).length&&<div className="plan">{archived?'Archiv je prázdný.':'Zatím nemáte aktivní členy.'}</div>}</>}
 {page==='Seznam členů'&&membersTab==='groups'&&manage&&<LoadBoundary fallback={<p role="status">Načítám skupiny…</p>}><TrainingGroups groups={groups} members={data.members} loading={groupLoading} error={groupError} busy={saving} onEdit={g=>{setEditingGroup(g.id);setModal('group')}} onPlan={g=>newEvent(undefined,g.id)} onRestore={g=>void write(async()=>{await archiveTrainingGroup(client,club,g.id,true);await refreshGroups()},'Skupina obnovena.')} onArchive={g=>setConfirm({title:'Archivovat skupinu?',message:`Skupina „${g.name}“ se přesune do archivu. Naplánované tréninky, soupisky i historie zůstanou zachované.`,label:'Archivovat skupinu',success:'Skupina archivována.',action:async()=>{await archiveTrainingGroup(client,club,g.id);await refreshGroups()}})}/></LoadBoundary>}
 {page==='Docházka'&&manage&&<AttendanceBoard actions={pageAction} data={data} groups={groups} now={now} busy={saving} client={client} club={club} onOpen={id=>{setDetailTab('attendance');setEventId(id)}} onChange={updateParticipation} onSave={saveAttendance}/>}
 {page==='Analýza'&&manage&&<LoadBoundary fallback={<p role="status">Načítám analýzu…</p>}><ClubAnalysis client={client} club={club} data={data}/></LoadBoundary>}
 </div></div>}</>}
 {(modal||current)&&!calendarEditing&&<EventDialog fullHeight={!modal} label={modal==='edit-event'?'Upravit událost':modal?'Nový záznam':current?.name||'Událost'} busy={saving} onClose={closeDialog}>{error&&<p role="alert" className="auth-error">{error}</p>}<LoadBoundary fallback={<p role="status">Otevírám událost…</p>}>{!modal&&current?<EventDetail colors={data.eventTypeColors} chatUnread={Number(chat.threads.find(t=>t.event_id===current.id)?.unread||0)} chat={<ChatPanel key={current.id} client={client} club={club} eventId={current.id}/>} key={current.id} event={current} initialTab={detailTab} games={manage&&current.event_kind==='training'?<TrainingGamesPanel client={client} club={club} event={current} data={data} busy={saving} onBusyChange={changeSaving} onChange={refreshReservations}/>:undefined} tasks={<>{taskError&&<p role="alert" className="auth-error">{taskError}</p>}<EventTasks tasks={tasks.filter(t=>t.event_id===current.id)} members={data.members.filter(m=>(!m.removed_at||tasks.some(t=>t.assignee_id===m.id))&&(!(current.roster_only||current.event_kind==='race')||data.participation.some(p=>p.event_id===current.id&&p.member_id===m.id)||tasks.some(t=>t.event_id===current.id&&t.assignee_id===m.id)))} staff disabled={saving||current.status==='cancelled'||!!taskError} onComplete={toggleTask} onSave={saveTask} onDelete={task=>setConfirm({title:'Smazat úkol?',message:`Úkol „${task.title}“ bude trvale odstraněn. Docházka a deník zůstanou zachované.`,label:'Smazat úkol',success:'Úkol smazán.',action:async()=>{await deleteEventTask(client,club,task.id);await refreshTasks()}})}/></>} actions={manage?<><div className="event-actions"><button disabled={saving} onClick={()=>{setFormDate(pragueDate(new Date().toISOString()));setEventGroup(groups.some(g=>g.id===current.source_group_id&&!g.archived_at)?current.source_group_id!:'');setModal("copy-event")}}><Copy size={15}/> Zkopírovat</button>{current.series_id&&<button disabled={saving} onClick={()=>setModal('series')}><Repeat2 size={15}/> Spravovat sérii</button>}<div className="event-edit-delete-actions"><button disabled={saving} onClick={()=>setModal('edit-event')}><Pencil size={15}/> Upravit</button><button disabled={saving} className="danger-text" aria-label="Smazat událost" onClick={()=>confirmDeleteEvent(current)}><Trash2 size={15} aria-hidden="true"/> Smazat</button></div><button disabled={saving} onClick={()=>setConfirm({title:current.status==='cancelled'?'Obnovit událost?':'Zrušit událost?',message:current.status==='cancelled'?'Událost se vrátí do kalendáře jako plánovaná.':'Událost zůstane v kalendáři jako zrušená. Docházka a průběh zůstanou zachované.',label:current.status==='cancelled'?'Obnovit událost':'Zrušit událost',success:'Stav události změněn.',notify:true,action:async(notifyPeople)=>setEvent(await updateEvent(client,club,current.id,{status:current.status==='cancelled'?'scheduled':'cancelled'},notifyPeople))})}>{current.status==='cancelled'?'Obnovit událost':'Zrušit událost'}</button></div></>:null} attendance={manage?<AttendanceReview key={current.id} event={current} members={reviewMembers(data,current)} rows={data.participation} now={now} busy={saving} onSave={saveAttendance}>{(attendanceChoice,setAttendanceChoice)=><><RecordedTrainingGuests key={current.id} data={data} event={current} now={now} busy={saving} onAdd={(id,name)=>recordGuest(current.id,id,name)}/><h3>{current.event_kind==='race'?'Soupiska závodu':'Účast na tréninku'}</h3><p className="muted">Odpověď na pozvánku a potvrzená přítomnost jsou dva různé údaje.</p>{(current.event_kind==='race'||current.roster_only)&&<div className="roster-add"><select aria-label={current.event_kind==='race'?'Přidat závodníka':'Přidat účastníka'} value={newEntrant} onChange={e=>setNewEntrant(e.target.value)} disabled={saving||current.status==='cancelled'}><option value="">Vyberte člena nebo hosta</option>{data.members.filter(m=>!m.removed_at&&!data.participation.some(p=>p.event_id===current.id&&p.member_id===m.id)).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select><button disabled={saving||!newEntrant||current.status==='cancelled'} onClick={()=>{updateParticipation(current.id,newEntrant,{response:null});setNewEntrant('')}}>Přidat do soupisky</button></div>}{current.event_kind==='race'&&current.status==='scheduled'&&<NewRaceGuest key={current.id} busy={saving} existingNames={data.members.map(m=>m.name)} onAdd={guest=>addGuestToRace(current.id,guest)}/>}{eventParticipantGroups(reviewMembers(data,current),m=>data.participation.find(p=>p.event_id===current.id&&p.member_id===m.id),current.event_kind==='race').map(group=><section className="event-participant-group" aria-label={group.label} key={group.key}><h4>{group.label} <span>{group.people.length}</span></h4>{group.people.map(m=>{const p=data.participation.find(p=>p.event_id===current.id&&p.member_id===m.id);return <div className="attendance-row" key={m.id}><span className="attendance-name"><span className="avatar small">{m.name.split(' ').slice(0,2).map(n=>n[0]).join('')}</span>{m.name}{p?.seat_status==='waiting'&&<small className="waiting-label">Čekací listina</small>}{current.capacity!=null&&p?.seat_status==='confirmed'&&<small className="confirmed-label">Místo potvrzeno</small>}</span>{eventEnd(current)<=now&&current.event_kind!=='race'?<span className="attendance-rsvp-note" aria-label={'Přihlášení '+m.name}>{p?.response==='yes'?'Přijdu':p?.response==='no'?'Nepřijdu':p?.response==='maybe'?'Možná':p?.response==='companion'?'Doprovod':'Bez odpovědi'}</span>:<select disabled={saving||current.status==='cancelled'} aria-label={(current.event_kind==='race'?'Účast na závodě ':'Přihlášení ')+m.name} value={p?.response||''} onChange={e=>updateParticipation(current.id,m.id,{response:(e.target.value||null) as 'yes'|'no'|'maybe'|'companion'|null})}><option value="">Bez odpovědi</option><option value="yes">{current.event_kind==='race'?'Závodník':'Jdu'}</option><option value="no">{current.event_kind==='race'?'Nezúčastním se':'Nejdu'}</option>{current.event_kind==='race'&&<option value="companion">Doprovod</option>}<option value="maybe">Možná</option></select>}<AttendanceChoices disabled={saving||current.status==='cancelled'||eventEnd(current)>now} label={'Docházka '+m.name} value={attendanceChoice(m.id)} onChange={value=>setAttendanceChoice(m.id,value)}/>{(current.event_kind==='race'||current.roster_only)&&<button className="remove-entrant" disabled={saving||current.status==='cancelled'} aria-label={'Odebrat ze soupisky '+m.name} onClick={()=>setConfirm({title:'Odebrat ze soupisky?',message:current.event_kind==='race'?'Člen zůstane v klubu. Jeho odpověď a docházka k tomuto závodu budou odstraněny. Pokud má výsledek, nejprve jej odeberte.':'Člen zůstane ve skupině i klubu. Jeho odpověď a docházka k tomuto termínu budou odstraněny.',label:'Odebrat ze soupisky',success:'Soupiska byla změněna.',action:async()=>{await removeRaceEntrant(client,club,current.id,m.id);await refreshReservations();setData(s=>({...s,participation:s.participation.filter(p=>p.event_id!==current.id||p.member_id!==m.id),events:s.events.map(e=>e.id===current.id?{...e,completed_at:null,completed_by:null}:e)}));}})}><X size={15}/></button>}</div>})}</section>)}</>}</AttendanceReview>:null} record={manage?<>{current.event_kind==='race'&&<LoadBoundary fallback={<p>Načítám výsledky…</p>}><RaceResultsPanel key={current.id} client={client} club={club} event={current} members={reviewMembers(data,current)} busy={saving} onBusyChange={changeSaving} onLoaded={onResultsLoaded} participation={data.participation} onTeamsReady={onTeamsReady} onChange={()=>setData(s=>({...s,events:s.events.map(e=>e.id===current.id?{...e,completed_at:null,completed_by:null}:e)}))}/></LoadBoundary>}<JournalPanel client={client} club={club} event={current} busy={saving} onBusyChange={changeSaving} onSave={row=>{setEvent(row);setEventId('');setDetailTab('info');setNotice('Skutečný průběh uložen.')}} onGalleryChange={()=>setData(s=>({...s,events:s.events.map(e=>e.id===current.id?{...e,completed_at:null,completed_by:null}:e)}))}/></>:null} footer={manage?<EventCompletionPanel data={data} event={current} now={now} results={raceRows} busy={saving} teamsReady={raceTeamState.eventId===current.id&&raceTeamState.ready} teamIssues={raceTeamState.eventId===current.id?raceTeamState.issues:[]} onComplete={()=>void write(async()=>setEvent(await completeEvent(client,club,current.id)),'Událost je dokončená a připravená k analýze.',true)} onSkip={()=>setConfirm({title:'Ukončit bez doplnění dat?',message:'Událost se označí jako dokončená i s chybějící docházkou, průběhem nebo výsledky. Uložené údaje zůstanou zachované a chybějící se nebudou doplňovat. Pozdější úprava událost znovu otevře.',label:'Ukončit bez doplnění dat',success:'Událost byla ukončena bez doplnění dat.',action:async()=>setEvent(await completeEvent(client,club,current.id,true))})}/>:null}/>:modal==='event'||modal==='edit-event'||modal==='copy-event'?renderEventEditor():modal==='series'&&current?.series_id?<SeriesEditor events={data.events} seriesId={current.series_id} busy={saving} onApply={applySeries}/>:modal==='journal-entry'?<><h2>Nový záznam deníku</h2><p className="muted">Vyberte uplynulý trénink. Doplníte existující událost a její docházku.</p><div className="journal-entry-picker">{data.events.filter(e=>e.event_kind==='training'&&e.status==='scheduled'&&!e.completed_at&&eventEnd(e)<=now).sort((a,b)=>b.starts_at.localeCompare(a.starts_at)).map(e=><button key={e.id} onClick={()=>{setModal(null);setDetailTab('record');setEventId(e.id)}}><b>{e.name}</b><small>{dateLabel(e.starts_at)}</small></button>)}</div><button className="primary" onClick={()=>newEvent(pragueDate(new Date(now-86400000).toISOString()))}>Zapsat neplánovaný trénink</button></>:modal==='group'?<GroupEditor key={editingGroup} group={groups.find(g=>g.id===editingGroup)} members={data.members} busy={saving} onSave={saveGroup}/>:<><h2>{editing?'Upravit šablonu':'Nová tréninková šablona'}</h2><form key={String(modal)+editingTemplate} onSubmit={submit}><fieldset disabled={saving}><label>Název<input aria-label="Název" required name="name" maxLength={80} defaultValue={editing?.name}/></label><TrainingIconPicker initial={editing?.training_icon} type={editing?.type||'Kondice'}/><label>Místo<input aria-label="Místo" required name="place" maxLength={200} value={templatePlace} onChange={e=>setTemplatePlace(e.target.value)}/></label><EventLocationSection client={client} club={club} value={templateLocation} onChange={setTemplateLocation} place={templatePlace} onPlaceChange={setTemplatePlace} disabled={saving}/><div className="form-grid"><label>Zaměření<select aria-label="Zaměření" name="type" defaultValue={editing?.type||'Kondice'}>{[...new Set(['Kondice','Síla','Běh','Mobilita','Plavání','Kolo','Bojová umění',...(editing?[editing.type]:[])])].map(t=><option key={t}>{t}</option>)}</select></label><label>Délka (min)<input required name="minutes" type="number" min={5} max={480} defaultValue={editing?.minutes||60}/></label></div><label>Plán<textarea aria-label="Plán" name="plan" maxLength={5000} rows={3} defaultValue={editing?.plan}/></label><button disabled={saving} className="primary" type="submit">{saving?'Ukládám…':'Uložit do klubu'}</button></fieldset></form></>}</LoadBoundary></EventDialog>}
 {invitingId&&data.members.find(m=>m.id===invitingId)&&<InvitationDialog client={client} club={club} member={data.members.find(m=>m.id===invitingId)!} onClose={()=>setInvitingId('')} onChanged={()=>setInvitationVersion(v=>v+1)}/>}
 {confirm&&<div className="overlay confirmation-overlay"><div className="dialog" role="alertdialog" aria-modal="true" aria-label={confirm.title}><h2>{confirm.title}</h2><p>{confirm.message}</p>{confirm.notify!==undefined&&<EventNotificationOption checked={confirm.notify} onChange={notify=>setConfirm(c=>c?{...c,notify}:null)}/>} {error&&<p role="alert" className="auth-error">{error}</p>}<div className="confirmation-actions"><button disabled={saving} className="text-button" onClick={()=>{setConfirm(null);setError('')}}>Zpět</button><button disabled={saving} className="primary danger" onClick={()=>void write(()=>confirm.action(confirm.notify),confirm.success)}>{saving?'Ukládám…':confirm.label}</button></div></div></div>}
 </div></section>;
}
