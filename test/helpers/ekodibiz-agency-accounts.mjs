// Fake identity service: the bearer token names the account. No network, no real session.
const USERS={
  'owner-token':{email:'joseph@ekodi.kr',platformAdmin:true,contexts:[]},
  'manager-token':{email:'ekodibiz@gmail.com',contexts:[{tenant:'ekodi-biz',authorization_role:'tenant_admin'}]},
  'member-token':{email:'member@example.test',contexts:[{tenant:'ekodi-biz',authorization_role:'member'}]},
  'other-site-token':{email:'store@example.test',contexts:[{tenant:'ekodimall',authorization_role:'tenant_admin'}]},
  'unconfirmed-token':{email:'ekodibiz@gmail.com',unconfirmed:true,platformAdmin:true,contexts:[]}
};
export const OWNER='owner-token';
export async function accountFetcher(url,init){
  const user=USERS[String(init.headers.authorization).slice(7)];
  if(!user)return new Response('{}',{status:401});
  if(url.endsWith('/auth/v1/user'))return Response.json({id:'u-'+user.email,email:user.email,email_confirmed_at:user.unconfirmed?null:'2026-01-01'});
  if(url.endsWith('/rpc/is_platform_admin'))return Response.json(user.platformAdmin===true);
  if(url.endsWith('/rpc/current_site_activity_contexts'))return Response.json(user.contexts);
  throw Error('unexpected identity call '+url);
}
