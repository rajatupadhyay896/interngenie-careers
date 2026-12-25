export function clean(x = '') {
  return String(x)
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<\/?(p|ul|ol|h\d|li|div|br|tr)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;|\u00a0/g, ' ').replace(/&#39;|&apos;|&rsquo;/g, "'").replace(/&quot;|&ldquo;|&rdquo;/g, '"')
    .replace(/&ndash;|&mdash;/g, '-').replace(/&#8377;|&#x20b9;/gi, '₹').replace(/&amp;/g, '&')
    .replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim()
}

export const early = /\binterns?(?:ship)?s?\b|\btrainee\b|apprentice|summer (?:analyst|associate)|research assistant|graduate analyst|industrial training|articleship|articled assistant/i

const cities = 'mumbai|navi mumbai|thane|pune|bengaluru|bangalore|gurugram|gurgaon|hyderabad|chennai|kolkata|new delhi|delhi|noida|ahmedabad|kochi|jaipur|surat|coimbatore|trivandrum|thiruvananthapuram|vadodara|bhopal|mysuru|mysore|chandigarh|mohali|indore|nagpur|lucknow|gandhinagar|gift city|bhubaneswar|visakhapatnam|nashik|goa'
const states = 'maharashtra|karnataka|telangana|gujarat|uttar pradesh|tamil nadu|haryana|west bengal|kerala|rajasthan|punjab|madhya pradesh'
export const indiaPlace = new RegExp(`\\b(?:india|${cities}|${states})\\b`, 'i')
export const cityPattern = new RegExp(`\\b(?:${cities})\\b`, 'i')

// India-based, or remote with explicit evidence that India is eligible.
export function indiaEligible(location = '', body = '') {
  if (indiaPlace.test(location)) return true
  if (!/remote|anywhere|worldwide|work from home/i.test(location)) return false
  if (/\b(us|usa|united states|uk|europe|emea|latam|canada|americas)\b(?!.*\bindia\b)/i.test(location)) return false
  return /(?:remote|based|candidates?|applicants?|located|open)[^.\n]{0,50}\bindia\b|\bindia\b[^.\n]{0,30}remote|\b(?:anywhere in the world|work from anywhere|worldwide)\b/i.test(location + '\n' + body)
}
