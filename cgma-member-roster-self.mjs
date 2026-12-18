// Server-only CGMA roster self-service. No role or membership grants.
export function createRosterSelfService(deps){
  const response=(data,status=200)=>({status,data});
  const validId=value=>typeof value==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
  const pending=()=>response({status:'review_pending'},202);
  const unavailable=()=>response({status:'unavailable'},503);
  const person=async request=>{
    const identity=await deps.identity(request);
    return identity?.authenticated===true&&identity.canonical===true&&validId(identity.person_id)&&validId(identity.auth_user_id)?identity:null;
  };
  const candidate=async(rows,proof)=>{
    const matches=[];
    for(const row of rows)if(await deps.proof({store:row.store,name:row.name,phone:row.phone})===proof)matches.push(row);
    return matches.length===1&&rows.filter(row=>row.no===matches[0].no).length===1?matches[0]:null;
  };
  async function read(request){
    try{
      const who=await person(request);
      if(!who)return response({status:'identity_required'},401);
      // Signup approval already verifies the account. Do not require a second
      // claim; resolve the reviewed fee subject to exactly one current roster/store.
      if(typeof deps.joinStatus==='function'){
        const join=await deps.joinStatus(who);
        if(!['approved','unlinked','blocked','unverified'].includes(join?.state))return unavailable();
        if(join.state==='blocked'||join.state==='unverified')return response({status:'verification_required'});
        if(join.state==='approved'){
          const norm=v=>String(v??'').normalize('NFC').trim().replace(/\s+/gu,' ');
          const store=norm(join.feeSubject?.store),name=norm(join.feeSubject?.name);
          if(!store||!name)return response({status:'verification_required'});
          const rows=await deps.rows();
          const matches=rows.filter(r=>norm(r.store)===store&&norm(r.name)===name);
          if(matches.length!==1||rows.filter(r=>r.no===matches[0].no).length!==1)return response({status:'verification_required'});
          const match=matches[0],storeId=await deps.resolveStore(match);
          if(!validId(storeId)||!await deps.storeAllowed(storeId,match))return response({status:'verification_required'});
          const membership=await deps.joinGrade(join.feeSubject);
          if(!['regular','associate','review_required'].includes(membership))return unavailable();
          return response({status:'confirmed',membership,profile:{storeId,store:match.store,name:match.name,phone:match.phone}});
        }
      }
      const record=await deps.store.find(who.person_id);
      if(!record)return response({status:'verification_required'});
      if(record.state==='pending')return response({status:'review_pending'});
      if(record.state!=='approved')return response({status:'verification_required'});
      if(record.person_id!==who.person_id||record.tenant!=='cheonggye'||!record.reviewer_id||!record.store_id)return response({status:'verification_required'});
      const match=await candidate(await deps.rows(),record.proof);
      if(!match||match.no!==record.roster_no||!await deps.storeAllowed(record.store_id,match))return response({status:'verification_required'});
      // The account link survives annual dues changes; only the effective grade changes.
      const membership=typeof deps.membershipGrade==='function'?await deps.membershipGrade(who,record,match):'review_required';
      if(!['regular','associate','review_required'].includes(membership))return unavailable();
      return response({status:'confirmed',membership,profile:{storeId:record.store_id,store:match.store,name:match.name,phone:match.phone}});
    }catch{return unavailable();}
  }
  async function submit(request,input){
    try{
      const who=await person(request);
      if(!who)return response({status:'identity_required'},401);
      const values=deps.normalize(input);
      if(!values)return response({status:'invalid_input'},400);
      const proof=await deps.proof(values);
      // Uniform pending response, even if the inputs do not match a roster row.
      // No lookup is exposed until a trusted reviewer has independently approved.
      const outcome=await deps.store.submit(who.person_id,who.auth_user_id,proof);
      if(outcome==='limited')return response({status:'retry_later'},429);
      if(outcome==='already_approved')return response({status:'already_linked'},409);
      if(outcome!=='pending')return unavailable();
      return pending();
    }catch{return unavailable();}
  }
  async function queue(request){
    try{
      const who=await person(request);
      if(!who)return response({status:'identity_required'},401);
      if(!await deps.authorizeReviewer(request,who))return response({status:'forbidden'},403);
      const records=await deps.store.pending();
      const rows=await deps.rows();
      const matches=[];
      for(const record of records){
        if(record.person_id===who.person_id)continue;
        if(!await deps.targetActive(record.auth_user_id,record.person_id))continue;
        const match=await candidate(rows,record.proof);
        const base={personId:record.person_id,version:record.version,requestedAt:record.updated_at};
        if(!match){matches.push({...base,status:'review_required'});continue;}
        const shop=await deps.resolveStore(match);
        if(!shop){matches.push({...base,status:'review_required'});continue;}
        matches.push({...base,status:'candidate',rosterNo:match.no,storeId:shop,store:match.store,name:match.name,phoneMasked:match.phone.slice(0,3)+'****'+match.phone.slice(-4)});
      }
      return response({status:'review_queue',items:matches});
    }catch{return unavailable();}
  }
  async function review(request,input){
    try{
      const who=await person(request);
      if(!who)return response({status:'identity_required'},401);
      if(!await deps.authorizeReviewer(request,who))return response({status:'forbidden'},403);
      if(!validId(input?.personId)||!validId(input?.storeId)||typeof input?.version!=='string'||!['in_person','registered_contact'].includes(input?.reviewMethod)||input.personId===who.person_id)return response({status:'invalid_input'},400);
      const record=await deps.store.find(input.personId);
      if(!record||record.person_id!==input.personId||record.tenant!=='cheonggye'||record.state!=='pending'||record.version!==input.version)return response({status:'conflict'},409);
      if(!await deps.targetActive(record.auth_user_id,input.personId))return response({status:'review_required'},409);
      const match=await candidate(await deps.rows(),record.proof);
      if(!match||!await deps.storeAllowed(input.storeId,match))return response({status:'review_required'},409);
      // Atomic compare-and-set and a unique active proof constraint are mandatory.
      if(!await deps.authorizeReviewer(request,who))return response({status:'forbidden'},403);
      const ok=await deps.store.approve({personId:input.personId,version:record.version,proof:record.proof,rosterNo:match.no,storeId:input.storeId,reviewerId:who.auth_user_id,reviewMethod:input.reviewMethod});
      return ok?response({status:'confirmed'}):response({status:'conflict'},409);
    }catch{return unavailable();}
  }
  return {read,submit,queue,review};
}
