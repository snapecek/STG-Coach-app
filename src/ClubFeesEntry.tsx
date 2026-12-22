import {LoadBoundary} from './LoadBoundary';
import {lazy,useEffect,useRef,useState} from 'react';
import {WalletCards} from 'lucide-react';
import type {SupabaseClient} from '@supabase/supabase-js';
import type {ClubAccess} from './supabase';
import {useFeesEnabled} from './clubFees';
const ClubFeesDialog=lazy(()=>import('./ClubFeesDialog').then(m=>({default:m.ClubFeesDialog})));
export function ClubFeesButton({client,club}:{client:SupabaseClient;club:ClubAccess}){
 const state=useFeesEnabled(client,club.id),[open,setOpen]=useState(false),trigger=useRef<HTMLButtonElement>(null),[chargeId,setChargeId]=useState('');
 useEffect(()=>{const openCharge=(e:Event)=>{const detail=(e as CustomEvent<{clubId:string;chargeId:string}>).detail;if(detail?.clubId===club.id&&detail.chargeId){setChargeId(detail.chargeId);setOpen(true)}};window.addEventListener('trenomi-open-fee',openCharge);return()=>window.removeEventListener('trenomi-open-fee',openCharge)},[club.id]);
 if(!state.enabled)return null;
 return <><button ref={trigger} className="header-chat header-fees" aria-label="Klubové příspěvky" aria-haspopup="dialog" aria-expanded={open} onClick={()=>{setChargeId('');setOpen(v=>!v)}}><WalletCards size={20}/><span>Příspěvky</span></button>{open&&<LoadBoundary fallback={<span role="status" className="sr-only">Načítám příspěvky…</span>}><ClubFeesDialog initialChargeId={chargeId} key={club.id+chargeId} client={client} club={club} onClose={()=>{setOpen(false);requestAnimationFrame(()=>trigger.current?.focus())}}/></LoadBoundary>}</>;
}
