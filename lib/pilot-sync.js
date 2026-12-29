import {createHash} from 'node:crypto';
// opaque, account-specific invalidation token; never transmit the raw database revision.
export function pilotSyncToken(revision,userId,date){
 return createHash('sha256').update(JSON.stringify(['pilot-sync-v1',revision,userId,date])).digest('hex');
}
export const samePilotRevision=(before,after)=>typeof before==='string'&&before===after;
