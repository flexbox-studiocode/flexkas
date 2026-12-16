import {TEAM} from './team.js';

// Receipt ownership follows the transaction's member allocation, never the uploader's input.
export function canManageReceipt(profile,transaction,members=[]) {
 if(!profile||!transaction)return false;
 if(profile.member_key==='fakhri'&&profile.access_role==='admin')return true;
 const identity=TEAM.find(m=>m.id===`flexbox-${profile.member_key}`);
 const owner=members.find(m=>m.id===transaction.memberId);
 return !!identity&&!!owner&&String(owner.name).trim().toLowerCase()===identity.name.toLowerCase();
}
