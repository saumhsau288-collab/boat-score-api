// Standalone diagnostic entry point. Never deploy over the existing AXIS application.
// No data, directory, scheduled handler, or production bindings.
import {axisAccessVerify} from './worker.js';
export default {
 async fetch(request,env,ctx){
  const url=new URL(request.url);
  const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  if(env.AXIS_DIAGNOSTIC_HOST!=='boat-score-2-auth-diagnostic.saumh-sau-288.workers.dev'||url.hostname!==env.AXIS_DIAGNOSTIC_HOST||url.protocol!=='https:'||url.pathname!=='/verify'||url.search||request.method!=='GET')return reply(404,{ok:false});
  if(env.AXIS_ACCESS_REQUIRED!=='1'||!env.AXIS_ADMIN_EMAILS||!env.AXIS_SERVICE_CLIENT_ID)return reply(503,{ok:false});
  // Compare trusted runtime context with the existing JWT path without using it to grant access.
  const access=ctx?.access;
  let identityAvailable=false,adminMatches=false;
  if(access&&access.aud===env.AXIS_ACCESS_AUD&&typeof access.getIdentity==='function'){
   try{
    const identity=await access.getIdentity();
    identityAvailable=!!identity;
    adminMatches=typeof identity?.email==='string'&&identity.email.trim().toLowerCase()===env.AXIS_ADMIN_EMAILS.trim().toLowerCase();
   }catch{}
  }
  console.log('AXIS_INGRESS_CHECK',JSON.stringify({assertionPresent:request.headers.has('Cf-Access-Jwt-Assertion'),accessContextPresent:!!access,contextAudienceMatches:!!access&&access.aud===env.AXIS_ACCESS_AUD,identityAvailable,adminMatches}));
  const result=await axisAccessVerify(request,{
   AXIS_ACCESS_ISSUER:env.AXIS_ACCESS_ISSUER,
   AXIS_ACCESS_AUD:env.AXIS_ACCESS_AUD,
   AXIS_ADMIN_EMAILS:env.AXIS_ADMIN_EMAILS,
   AXIS_SERVICE_CLIENT_ID:env.AXIS_SERVICE_CLIENT_ID,
   AXIS_DIRECTORY_REQUIRED:'1'
  });
  if(result.status===200&&['admin','service'].includes(result.role))return reply(200,{ok:true,role:result.role});
  return reply(result.status===200?403:result.status,{ok:false});
 }
};
