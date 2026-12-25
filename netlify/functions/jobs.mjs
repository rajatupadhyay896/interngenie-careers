const boards={blackrock:'BlackRock',point72:'Point72',alphasense:'AlphaSense',aon:'Aon',adyen:'Adyen',clearwateranalytics:'Clearwater',bolt:'Bolt',roku:'Roku',apolloio:'Apollo.io',adyenindia:'Adyen India',pwc:'PwC',fiserv:'Fiserv',affirm:'Affirm',sofi:'SoFi',bloomberg:'Bloomberg',carta:'Carta',tide:'Tide',falconx:'FalconX',imc:"IMC Trading",towerresearchcapital:"Tower Research",squarepointcapital:"Squarepoint",worldquant:"WorldQuant",alphagrep:"AlphaGrep",acko:"ACKO",atbay:"At-Bay",razorpay:"Razorpay",phonepe:"PhonePe",whatfix:"Whatfix",chargebee:"Chargebee",freshworks:"Freshworks",stripe:"Stripe",groww:"Groww",arcesium:"Arcesium",cleartax:"ClearTax",unitedlex:"UnitedLex",apollo:"Apollo",capco:"Capco"}
async function get([key,company]){
 try{
 const r=await fetch('https://boards-api.greenhouse.io/v1/boards/'+key+'/jobs?content=true',{signal:AbortSignal.timeout(6000)})
 if(!r.ok)return null
 const {jobs}=await r.json()
 return jobs.filter(j=>/india\b|mumbai|pune|bengaluru|bangalore|gurugram|gurgaon|hyderabad|chennai|kolkata|delhi|noida|remote/i.test(j.location?.name)&&/\binterns?(ship)?s?\b|trainee|apprentice|summer analyst|research assistant|graduate analyst/i.test(j.title)&&!/quant(itative)? research/i.test(j.title)).map(j=>({source:'Greenhouse',company,title:j.title,url:j.absolute_url,location:j.location.name,pay:'',body:(j.content||'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&nbsp;|\s+/g,' ').slice(0,4500)}))
 }catch{return null}
}
export default async function(request){
 const src=new URL(request.url).searchParams.get('source')||'Greenhouse'
 const keys=Object.hasOwn(extra,src)?extra[src]:null
 if(!keys&&src!=='Greenhouse')return new Response('Unknown source',{status:400})
 const results=await Promise.all(keys?keys.map(k=>other([src,k])):Object.entries(boards).map(get))
 return Response.json({jobs:results.filter(Boolean).flat().filter(j=>india.test(j.location)&&!/quant(?:itative)?[- ]research/i.test(j.title)).slice(0,180),reached:results.flatMap((r,i)=>r?[(keys||Object.keys(boards))[i]]:[]),total:results.length,ok:results.filter(Boolean).length},{headers:{'Netlify-CDN-Cache-Control':'public, s-maxage=14400, stale-while-revalidate=3600','Cache-Control':'public, max-age=900'}})
}
const extra={
 Lever:['paytm','cred','zepto','slice','navi','meesho','upstox','groww','plaid','dunnhumby','accurate','fampay','peoplenstrong','welocalize','zeta','zeta-tech','rackspace','fynd','jar','atlan','Nielsen','citi','aspiresys','dnb','c2fo','porterm','plum','jupiter','ditto','sprinto','quizizz','uniphore','apna','wadhwaniai','Boku'],
 Ashby:['deel','remote','rippling','notion','revolut','cleartax','postman','carta','atlan','turing','mercor','sprinto','openai','cohere','razorpay','fi','smallcase','slice','ramp','wise','monzo','brex','airwallex','sarvam','supabase','perplexity','elevenlabs','synthesia','linear','vanta'],
 SmartRecruiters:['Visa','Experian','Sutherland','BoschGroup','NielsenIQ','WNSGlobalServices','PublicisGroupe','WesternDigital','AccorHotel','Eurofins','AVERYDENNISON','ServiceNow','insightsoftware','PaloAltoNetworks','Freshworks','TurnerTownsend','Daxko','AECOM','FISGlobal','Addepar','JobsForHumanity','Cielo2','Ramboll3','SopraSteria1','InformaGroupPlc','Ubisoft2','SyngentaGroup','EgisGroup','Dentsu','SocieteGenerale']
}
const early=/\binterns?(ship)?s?\b|trainee|apprentice|summer analyst|research assistant|graduate analyst|industrial training|articleship|management intern/i
const india=/\bindia\b|mumbai|pune|bengaluru|bangalore|gurugram|gurgaon|hyderabad|chennai|kolkata|delhi|noida|ahmedabad|kochi|jaipur|surat|coimbatore|gurugram|trivandrum|vadodara|bhopal|mysore|mysuru|chandigarh|maharashtra|karnataka|telangana|gurgaon|gujarat|uttar pradesh|kolkata|,\s*IN$/i
async function other([source,k]){
 const address={Lever:'https://api.lever.co/v0/postings/'+k+'?mode=json',Ashby:'https://api.ashbyhq.com/posting-api/job-board/'+k,SmartRecruiters:'https://api.smartrecruiters.com/v1/companies/'+k+'/postings?country=in&limit=100&q=intern'}[source]
 try{
 const r=await fetch(address,{signal:AbortSignal.timeout(4900)})
 if(!r.ok)return null
 const v=await r.json(),l=source==='Lever',a=source==='Ashby'
 return (l?v:a?v.jobs:v.content).filter(j=>j.isListed!==false&&early.test(j.text||j.title||j.name)).map(j=>({
 source,title:j.text||j.title||j.name,company:j.company?.name||k,location:l?j.categories?.location:a?[j.location,j.address?.postalAddress?.addressCountry==='IN'?'India':''].filter(Boolean).join(', '):[j.location?.city,j.location?.country?.toLowerCase()==='in'?'India':j.location?.country].join(', '),
 url:l?j.hostedUrl:a?j.jobUrl:'https://jobs.smartrecruiters.com/'+k+'/'+j.id,
 body:[j.descriptionPlain,j.descriptionPlainText,...(j.lists||[]).map(x=>x.content)].filter(Boolean).join(' ').replace(/<[^>]+>/g,' ').slice(0,4500),pay:''
 })).filter(j=>india.test(j.location)&&j.url)
 }catch{return null}
}
