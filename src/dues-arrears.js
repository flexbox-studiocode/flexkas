import {duesForPeriod,jakartaDate,memberDues} from './account-policy.js';

// Only scheduled periods that have ended are overdue. The ongoing week is
// shown separately; future payments and overpayments stay in their allocation.
export function duesArrears(state,profile,date=jakartaDate()) {
 if(state?.duesFrequency!=='weekly')return null;
 const member=state.members.find(m=>m.name.trim().toLowerCase()===profile?.member_key);
 if(!member)return null;
 const seen=new Set(),overdue=[];
 for(const period of state.duesPeriods||[]){
  if(seen.has(period.id))continue;seen.add(period.id);
  if(period.end>=date)continue;
  const due=duesForPeriod(state,profile,period.id);
  if(due?.remaining>0)overdue.push(due);
 }
 overdue.sort((a,b)=>a.period.end.localeCompare(b.period.end));
 return {member,current:memberDues(state,profile,date),overdue,total:overdue.reduce((sum,due)=>sum+due.remaining,0)};
}
