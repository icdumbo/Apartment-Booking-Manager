// Isolated entry point for abm-trial-premium-test. Never imported by production.
import {createWorker} from './index.js';
import {createFirebaseVerifier} from './firebase-token.js';

import {createProofSigner} from './proof.js';

const testProject = 'abm-security-test-abea5';
const testAudience = 'ro.icdapps.apartmentbookingmanager.test';
// SHA-256 of the public SPKI in Android res/values/access_config.xml (1.0.39).
// Recheck this denylist whenever the commercial public pin changes.
const blockedSpkiSha256 = 'b1b824910b63070655bbca590ce8c843c7761914789c490a02eb893a13b5b15c';

export function createTrialPremiumTestWorker({verifyFirebase = createFirebaseVerifier} = {}) {
 return {
  async fetch(request, env) {
   const project = env.FIREBASE_PROJECT_ID;
   // Never default to the commercial verifier or silently accept another project.
   const issuer = env.PROOF_ISSUER;
   const audience = env.PROOF_AUDIENCE;
   if (project !== testProject || issuer !== testProject || audience !== testAudience) {
    return Response.json({error:'verificationUnavailable'}, {
     status:503, headers:{'Cache-Control':'no-store'}
    });
   }
   const worker = createWorker({
    makeSigner: pem => createProofSigner(pem, {issuer, audience, blockedSpkiSha256}),
    makeVerifier: options => verifyFirebase({...options, project})
   });
   // Allowlist bindings. Never pass Play credentials or enable real purchases.
   return worker.fetch(request, {
    DB: env.DB,
    FIREBASE_API_KEY: env.FIREBASE_API_KEY,
    FIREBASE_WEB_API_KEY: env.FIREBASE_WEB_API_KEY,
    NEW_TRIALS_ENABLED: env.NEW_TRIALS_ENABLED,
    OWNER_SUBJECT: env.OWNER_SUBJECT,
    ACCESS_PRIVATE_KEY: env.ACCESS_PRIVATE_KEY ?? env.ACCES_PRIVATE_KEY
   });
  }
 };
}

export default createTrialPremiumTestWorker();
