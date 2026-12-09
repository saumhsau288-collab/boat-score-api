import worker, { AXIS_PUBLIC_LEGACY_ADMIN_GET } from './worker.js';

const HOST='axis6.saumh-sau-288.workers.dev';
const routes=new Map([
 ['/', ['GET']], ['/index.html',['GET']],
 ['/api/version',['GET']], ['/api/access/session',['GET']],
 // Directory routes are forwarded to worker.js for authenticated administrator-only enforcement.
 ['/admin/access',['GET']], ['/api/access/users',['GET','POST']],
 ['/api/access/consent',['POST']], ['/api/access/apply',['POST']], ['/api/member/saved',['GET']],
 ['/api/member/morning',['GET']], ['/api/member/venue-rates',['GET']],
 ['/axis6.webmanifest',['GET','HEAD']], ['/axis6-icon.svg',['GET','HEAD']],
 ['/robots.txt',['GET','HEAD']]
]);
function deny(status){return new Response('AXIS 6',{status,headers:{'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow, noarchive','Content-Type':'text/plain; charset=utf-8'}});}
export default {
 async fetch(request,env,ctx){
  const url=new URL(request.url);
  if(url.hostname!==HOST||url.protocol!=='https:')return deny(403);
  if(env.AXIS_PUBLIC_HOST_ONLY!=='1'||env.AXIS_MEMBER_PILOT!=='1'||env.AXIS_ACCESS_REQUIRED!=='1'||env.AXIS_DIRECTORY_REQUIRED!=='1'||env.AXIS_MEMBER_DATA_APPROVED!=='0'||!env.AXIS_ACCESS_DIRECTORY||!env.MORNING_KV)return deny(503);
  const legacyAdminCandidate=request.method==='GET'&&AXIS_PUBLIC_LEGACY_ADMIN_GET.includes(url.pathname)&&!url.searchParams.has('refreshDeadlines');
  if(!legacyAdminCandidate&&(!routes.has(url.pathname)||!routes.get(url.pathname).includes(request.method)))return deny(403);
  // Worker performs authentication and role checks; the gateway never grants administrator access.
  return worker.fetch(request,env,ctx);
 }
};
