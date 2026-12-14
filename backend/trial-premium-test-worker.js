// Isolated entry point for abm-trial-premium-test. Never imported by production.
import {createWorker} from './index.js';
import {createFirebaseVerifier} from './firebase-token.js';

const testProject = 'abm-security-test-abea5';

export function createTrialPremiumTestWorker({verifyFirebase = createFirebaseVerifier} = {}) {
 return {
  async fetch(request, env) {
   const project = env.FIREBASE_PROJECT_ID;
   // Never default to the commercial verifier or silently accept another project.
   if (project !== testProject) {
    return Response.json({error:'verificationUnavailable'}, {
     status:503, headers:{'Cache-Control':'no-store'}
    });
   }
   const worker = createWorker({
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
