// Standalone diagnostic entry point. Never deploy over the existing AXIS application.
// No data, directory, scheduled handler, or production bindings.
import {axisAccessVerify} from './worker.js';
export default {
 async fetch(request,env){
  const url=new URL(request.url);
  const reply=(status,body)=>Response.json(body,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
  if(env.AXIS_DIAGNOSTIC_HOST!=='boat-score-2-auth-diagnostic.saumh-sau-288.workers.dev'||url.hostname!==env.AXIS_DIAGNOSTIC_HOST||url.protocol!=='https:'||url.pathname!=='/verify'||url.search||request.method!=='GET')return reply(404,{ok:false});
  if(env.AXIS_ACCESS_REQUIRED!=='1'||!env.AXIS_ADMIN_EMAILS||!env.AXIS_SERVICE_CLIENT_ID)return reply(503,{ok:false});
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
