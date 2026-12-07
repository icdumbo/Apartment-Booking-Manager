import test from 'node:test';
import assert from 'node:assert/strict';
import {createOptionalAndroidAuth,LICENSE_ENDPOINT} from '../src/native-auth.js';

test('commercial login and restored sessions only verify; explicit trial activation is the sole start request',async()=>{
 const previousFetch=globalThis.fetch;
 const requests=[];
 let currentUser={uid:'fictional-trial-user'},listener,trial=false;
 globalThis.fetch=async(url,request)=>{
  assert.equal(url,LICENSE_ENDPOINT);
  const body=JSON.parse(request.body);requests.push(body);
  if(body.action==='startTrial'){assert.equal(body.terms,'trial-15d-v1');trial=true;}
  return {ok:true,status:200,json:async()=>({version:1,proof:'fictional-signed-proof'})};
 };
 try{
  const native=createOptionalAndroidAuth({getPlatform:()=> 'android',Plugins:{
   BookingAuth:{addListener:async(_,callback)=>{listener=callback;return {remove:async()=>{}};},getCurrentUser:async()=>({user:currentUser}),getIdToken:async()=>({token:'fictional-token'}),signInWithGoogle:async()=>({user:currentUser}),signOut:async()=>{}},
   BookingAccess:{beginVerification:async()=>({nonce:'fictional-nonce'}),acceptProof:async()=>{},clear:async()=>{},getAccess:async()=>({subject:currentUser.uid,state:trial?'TRIAL':'BASIC',...(trial?{remainingMs:15*86400000,expiresAt:Date.now()+15*86400000}:{})})}
  }});
  await native.initialize();await native.secure.refresh();
  await native.signIn();await native.secure.refresh();
  assert.ok(requests.length>0);assert.ok(requests.every(request=>request.action==='verify'));
  assert.equal(native.provider.getVerifiedAccess().state,'BASIC');
  await native.secure.activateTrial();
  assert.equal(requests.filter(request=>request.action==='startTrial').length,1);
  assert.equal(native.provider.getVerifiedAccess().state,'TRIAL');
  await native.signOut();assert.equal(native.provider.getVerifiedAccess(),null);
  await native.signIn();await native.secure.refresh();
  listener({user:currentUser});await native.secure.refresh();
  assert.equal(requests.filter(request=>request.action==='startTrial').length,1);
  assert.equal(native.provider.getVerifiedAccess().state,'TRIAL');
  await native.bridge.dispose();
 }finally{globalThis.fetch=previousFetch;}
});
