import {createPrivateKey,createPublicKey,createHash,sign} from 'node:crypto';
import {commercialBinding} from './proof-bindings.js';

export const {issuer:PROOF_ISSUER,audience:PROOF_AUDIENCE}=commercialBinding;

// Existing commercial callers keep their original binding and wire format.
export function createProofSigner(privatePem,binding=commercialBinding){
 const {issuer,audience,blockedSpkiSha256}=binding;
 if(typeof issuer!=='string'||!issuer.trim()||typeof audience!=='string'||!audience.trim())
  throw Error('Missing proof binding');
 const key=createPrivateKey(privatePem);
 if(key.asymmetricKeyType!=='rsa'||key.asymmetricKeyDetails.modulusLength<3072)throw Error('RSA 3072+ signing key required');
 if(blockedSpkiSha256!==undefined){
  const spki=createPublicKey(key).export({format:'der',type:'spki'});
  if(createHash('sha256').update(spki).digest('hex')===blockedSpkiSha256)
   throw Error('Invalid signing configuration');
 }
 return claims=>{
  const payload=Buffer.from(JSON.stringify({...claims,issuer,audience})).toString('base64url');
  return payload+'.'+sign('RSA-SHA256',Buffer.from(payload),key).toString('base64url');
 };
}
