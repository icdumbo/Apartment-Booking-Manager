import test, {before, after} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync, verify} from 'node:crypto';
import {readFile} from 'node:fs/promises';
import {SignJWT} from 'jose';
import {localD1SQLite} from './local-d1-sqlite.mjs';
import {createFirebaseVerifier, FIREBASE_PROJECT} from '../firebase-token.js';
import {createTrialPremiumTestWorker} from '../trial-premium-test-worker.js';

const read = path => readFile(new URL('../'+path,import.meta.url),'utf8');
const config = JSON.parse(await read('wrangler.trial-premium-test.jsonc'));
const project = config.vars.FIREBASE_PROJECT_ID;
const identity = generateKeyPairSync('rsa',{modulusLength:2048});
const proof = generateKeyPairSync('rsa',{modulusLength:3072});
const pem = proof.privateKey.export({format:'pem',type:'pkcs8'});
const local = await localD1SQLite();
before(async()=>{
 for(const line of (await read('migrations/0001_access.sql')).split('\n').filter(Boolean))
  await local.db.prepare(line).run();
});
after(()=>local.dispose());
const worker = createTrialPremiumTestWorker({
 verifyFirebase: options => createFirebaseVerifier({...options,
  resolveKey:async()=>identity.publicKey,
  fetchImpl:async()=>Response.json({users:[{localId:'fixture',validSince:'0'}]})
 })
});
async function post(bindings, {issuer=project,audience=project,path='/access',action='verify'}={}) {
 const now = Math.floor(Date.now()/1000);
 const jwt = await new SignJWT({auth_time:now,firebase:{sign_in_provider:'google.com'}})
  .setProtectedHeader({alg:'RS256',kid:'fixture'}).setIssuedAt(now).setExpirationTime(now+300)
  .setSubject('fixture').setIssuer('https://securetoken.google.com/'+issuer)
  .setAudience(audience).sign(identity.privateKey);
 return worker.fetch(new Request('https://fixture.invalid'+path,{
  method:'POST',headers:{Authorization:'Bearer '+jwt,'Content-Type':'application/json'},
  body:JSON.stringify({action,nonce:'x'.repeat(32),terms:'trial-15d-v1'})
 }),{...config.vars,DB:local.db,FIREBASE_API_KEY:'fixture',...bindings});
}
async function signedState(bindings,options){
 const response = await post(bindings,options);
 assert.equal(response.status,200);
 const [payload,signature] = (await response.json()).proof.split('.');
 assert.ok(verify('RSA-SHA256',Buffer.from(payload),proof.publicKey,Buffer.from(signature,'base64url')));
 return JSON.parse(Buffer.from(payload,'base64url')).state;
}

test('test entry and DB differ from commercial configuration',async()=>{
 const commercial=JSON.parse(await read('wrangler.jsonc'));
 assert.equal(config.name,'abm-trial-premium-test');
 assert.notEqual(config.main,commercial.main);
 assert.equal(project,'abm-security-test-abea5');
 assert.notEqual(project,FIREBASE_PROJECT);
 const [binding]=config.d1_databases;
 assert.equal(binding.binding,'DB');
 assert.equal(binding.database_name,'abm-security-test-d1');
 assert.ok(commercial.d1_databases.every(d=>d.database_id!==binding.database_id));
});
test('existing spelling signs verified test identities',async()=>{
 assert.equal(await signedState({ACCES_PRIVATE_KEY:pem}),'BASIC');
});
test('canonical signing key works and takes precedence',async()=>{
 assert.equal(await signedState({ACCESS_PRIVATE_KEY:pem}),'BASIC');
 assert.equal(await signedState({ACCESS_PRIVATE_KEY:pem,ACCES_PRIVATE_KEY:'invalid'}),'BASIC');
});
test('missing or invalid signing configuration fails closed',async()=>{
 for(const env of [{},{ACCESS_PRIVATE_KEY:'invalid',ACCES_PRIVATE_KEY:pem}]){
  const res=await post(env);
  assert.equal(res.status,503);
  assert.deepEqual(await res.json(),{error:'verificationUnavailable'});
 }
});
test('missing, commercial or arbitrary project configuration fails closed',async()=>{
 for(const id of [undefined,'',FIREBASE_PROJECT,'other'])
  assert.equal((await post({FIREBASE_PROJECT_ID:id,ACCES_PRIVATE_KEY:pem})).status,503);
});
test('reject commercial issuer and audience independently and together',async()=>{
 for(const claims of [{issuer:FIREBASE_PROJECT},{audience:FIREBASE_PROJECT},{issuer:FIREBASE_PROJECT,audience:FIREBASE_PROJECT}])
  assert.equal((await post({ACCES_PRIVATE_KEY:pem},claims)).status,401);
});
test('test worker excludes Play even if product is configured',async()=>{
 const env={ACCES_PRIVATE_KEY:pem,PLAY_PRODUCT_ID:'fixture'};
 assert.equal((await post(env,{path:'/purchase'})).status,503);
 assert.equal(await signedState(env),'BASIC');
});
test('explicit trial only in local in-memory DB',async()=>{
 assert.equal(await signedState({ACCES_PRIVATE_KEY:pem},{action:'startTrial'}),'TRIAL');
 assert.equal(await signedState({ACCESS_PRIVATE_KEY:pem}),'TRIAL');
});

// Verify the same RSA signature + exact binding checks used by the Android client.
// Keep expectations independent of the signer and use ONE ephemeral key on purpose.
const commercialClient={issuer:'apartment-booking-manage-2d218',audience:'ro.icdapps.apartmentbookingmanager'};
const testClient={issuer:'abm-security-test-abea5',audience:'ro.icdapps.apartmentbookingmanager.test'};
function accepts(token,expected){
 const [body,sig]=token.split('.');
 if(!verify('RSA-SHA256',Buffer.from(body),proof.publicKey,Buffer.from(sig,'base64url')))return false;
 const claims=JSON.parse(Buffer.from(body,'base64url'));
 return claims.version===1 && claims.subject==='fixture' &&
  claims.issuer===expected.issuer && claims.audience===expected.audience;
}

test('TRIAL and PREMIUM proofs cannot cross environments even under the same RSA key',async()=>{
 const {createProofSigner}=await import('../proof.js');
 const signCommercial=createProofSigner(pem);
 for(const owner of [false,true]){
  const res=await post({ACCES_PRIVATE_KEY:pem,...(owner?{OWNER_SUBJECT:'fixture'}:{})},
   {action:owner?'verify':'startTrial'});
  assert.equal(res.status,200);
  const {proof:token}=await res.json();
  const claims=JSON.parse(Buffer.from(token.split('.')[0],'base64url'));
  assert.equal(claims.state,owner?'PREMIUM':'TRIAL');
  const commercial=signCommercial(claims); // incoming IDs must be overwritten
  assert.ok(accepts(token,testClient));
  assert.ok(!accepts(token,commercialClient));
  assert.ok(accepts(commercial,commercialClient));
  assert.ok(!accepts(commercial,testClient));
  for(const field of ['issuer','audience']){
   assert.ok(!accepts(token,{...testClient,[field]:commercialClient[field]}));
   assert.ok(!accepts(commercial,{...commercialClient,[field]:testClient[field]}));
  }
 }
});

test('missing, mixed or commercial proof bindings fail before trial enrollment',async()=>{
 for(const [name,value] of [['PROOF_ISSUER',commercialClient.issuer],['PROOF_AUDIENCE',commercialClient.audience]]){
  for(const wrong of [undefined,'',value,'unexpected']){
   const res=await post({ACCESS_PRIVATE_KEY:pem,[name]:wrong},{action:'startTrial'});
   assert.equal(res.status,503);
  }
 }
});

test('key matching a blocked public SPKI cannot sign',async()=>{
 const {createHash}=await import('node:crypto');
 const {createProofSigner}=await import('../proof.js');
 const spki=proof.publicKey.export({format:'der',type:'spki'});
 const blockedSpkiSha256=createHash('sha256').update(spki).digest('hex');
 assert.throws(()=>createProofSigner(pem,{...testClient,blockedSpkiSha256}),/Invalid signing configuration/);
});

test('test worker guard tracks the public pin bundled with commercial Android',async()=>{
 const {createHash}=await import('node:crypto');
 const xml=await read('../android/app/src/main/res/values/access_config.xml');
 const pin=xml.match(/name="access_public_key_spki"[^>]*>([^<]+)</)[1];
 const fingerprint=createHash('sha256').update(Buffer.from(pin,'base64')).digest('hex');
 const source=await read('trial-premium-test-worker.js');
 assert.ok(source.includes("const blockedSpkiSha256 = '"+fingerprint+"'"));
});
