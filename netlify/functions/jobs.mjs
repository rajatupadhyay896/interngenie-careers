const boards={imc:"IMC Trading",towerresearchcapital:"Tower Research",squarepointcapital:"Squarepoint",worldquant:"WorldQuant",alphagrep:"AlphaGrep",acko:"ACKO",atbay:"At-Bay",razorpay:"Razorpay",phonepe:"PhonePe",whatfix:"Whatfix",chargebee:"Chargebee",freshworks:"Freshworks",stripe:"Stripe",groww:"Groww",arcesium:"Arcesium",cleartax:"ClearTax",unitedlex:"UnitedLex",apollo:"Apollo",capco:"Capco"}
async function get([key,company]){
 try{
 const r=await fetch('https://boards-api.greenhouse.io/v1/boards/'+key+'/jobs?content=true',{signal:AbortSignal.timeout(6000)})
 if(!r.ok)return null
 const {jobs}=await r.json()
 return jobs.filter(j=>/india\b|mumbai|pune|bengaluru|bangalore|gurugram|gurgaon|hyderabad|chennai|kolkata|delhi|noida|remote/i.test(j.location?.name)&&/\binterns?(ship)?s?\b|trainee|apprentice|summer analyst|research assistant|graduate analyst/i.test(j.title)&&!/quant(itative)? research/i.test(j.title)).map(j=>({source:'Greenhouse',company,title:j.title,url:j.absolute_url,location:j.location.name,pay:'',body:(j.content||'').replace(/&lt;/g,'<').replace(/&gt;/g,'>').replace(/<[^>]*>/g,' ').replace(/&amp;/g,'&').replace(/&nbsp;|\s+/g,' ').slice(0,4500)}))
 }catch{return null}
}
export default async function(){
 const results=await Promise.all(Object.entries(boards).map(get))
 return Response.json({jobs:results.filter(Boolean).flat().slice(0,250),total:results.length,ok:results.filter(Boolean).length},{headers:{'Netlify-CDN-Cache-Control':'public, s-maxage=14400, stale-while-revalidate=3600','Cache-Control':'public, max-age=900'}})
}
