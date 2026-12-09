export const campType = 'Soustředění';
export const socialType = 'Společenská akce';

export function specialEventType(event?: {event_kind?: string; type: string}) {
 if (event?.event_kind !== 'training') return null;
 return event.type === campType || event.type === socialType ? event.type : null;
}

export const maxCampMinutes = 2147483647;
