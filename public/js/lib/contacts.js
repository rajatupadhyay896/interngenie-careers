// Recruiting contacts, only when the listing itself publishes them for applications.
export function contacts(j){
 const src=String(j.body||''),found=[],unique=new Set()
 for(const m of src.matchAll(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}|(?<!\d)(?:(?:\+?91|0)[ .-]?)?[6-9](?:[ .-]?\d){9}(?!\d)/gi)){
 const around=src.slice(Math.max(0,m.index-100),m.index+m[0].length+55)
 if(/accommodat|disabilit|privacy|fraud|scam|do not|don't|not contact|no calls|no whatsapp|complaint|harassment|helpdesk|grievance|technical support|noreply|no-reply|unsubscribe|accessibility/i.test(around))continue
 const mail=m[0].includes('@'),wa=/whats\s?app/i.test(around),val=mail?m[0]:'+91'+m[0].replace(/\D/g,'').slice(-10)
 if(!/apply (?:to|via|at|by)|(?:send|email|share|submit|forward|drop).{0,38}(?:resume|application|\bcv\b)|(?:resume|\bcv\b|applications?) (?:at|to)|(?:recruiter|hiring manager|hr) (?:email|contact|phone|number)|(?:careers|jobs|recruitment|hiring|hr|talent|internships)@|contact (?:hr|the recruiter)|interested candidates|whats\s?app|call (?:us|hr|at|on|for)/i.test(around))continue
 if(!mail&&!/mobile|phone|call|whats\s?app|contact (?:hr|the recruiter)|hr (?:number|contact)/i.test(around))continue
 if(unique.has(val))continue
 unique.add(val);found.push({mail,wa,val,around});if(found.length===3)break
 }
 return found
}
