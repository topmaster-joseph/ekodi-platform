// Server-only roster proof: a keyed, domain-separated digest, never a raw PII hash.
import { normalizeText, normalizePhone } from './cgma-member-roster-match.mjs';
const enc = new TextEncoder();
const domain = 'ekodi/cgma/roster-proof/v1';
export function normalizeRosterInput(input) {
  const store=normalizeText(input?.store), name=normalizeText(input?.name), phone=normalizePhone(input?.phone);
  if(!store||!name||!phone||store.length>160||name.length>100) return null;
  return {store,name,phone};
}
export async function createRosterProof(secret, subtle=globalThis.crypto?.subtle) {
  if(!(secret instanceof Uint8Array)||secret.byteLength<32||!subtle) throw Error('roster_proof_unavailable');
  const base=await subtle.importKey('raw',secret,'HKDF',false,['deriveKey']);
  const key=await subtle.deriveKey({name:'HKDF',hash:'SHA-256',salt:enc.encode('ekodi-cgma'),info:enc.encode(domain)},base,{name:'HMAC',hash:'SHA-256',length:256},false,['sign']);
  return async input=>{
    const normalized=normalizeRosterInput(input);
    if(!normalized) throw Error('roster_input_invalid');
    const message=enc.encode(JSON.stringify([domain,normalized.store,normalized.name,normalized.phone]));
    const bytes=new Uint8Array(await subtle.sign('HMAC',key,message));
    return 'v1:'+Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('');
  };
}
