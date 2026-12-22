// Google side of the chapel manuscript: one private document EKODI itself creates in the 02_CHURCH shared-drive folder.
import {ensureCanonicalGoogleDoc,exportCanonicalGoogleDoc,upsertCanonicalGoogleDoc} from './canonical-drive-writer.js';
import {CHAPEL_RECORD,CHAPEL_TITLE} from './chapel-261224-api.js';
const base={storageRoute:'church',recordType:CHAPEL_RECORD,title:CHAPEL_TITLE,sourceModuleId:'chapel-261224'};
export const chapelDocs=env=>({
 read:id=>exportCanonicalGoogleDoc(env,id),
 ensure:text=>ensureCanonicalGoogleDoc(env,{...base,text}),
 write:(fileId,text)=>upsertCanonicalGoogleDoc(env,{...base,fileId,text}),
});
