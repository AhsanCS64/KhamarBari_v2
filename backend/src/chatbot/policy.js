// Only these labels (never free text) can be retained as assistant context.
export const languages = ['en', 'bn', 'latin']
export const metrics = ['farms', 'users']

export function normalize(text) {
  return text.normalize('NFKC').replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu, '').trim()
}

// Navigation comes from reviewed link IDs and page permissions. Model text
// may still contain Markdown link syntax, which the plain-text chat strips.
export function plainReply(text) {
  return text
    .replace(/[\u202a-\u202e\u2066-\u2069]/gu, '')
    .replace(/!?\[([^\]\n]{1,140})\]\([^)\n]{1,500}\)/gu, '$1')
    .replace(/\[(production|sales|expenses|inventory|complaints|tracker|orders|crops|staff|settings|profile|reports|utilities|branches|enclosures|animals|workers)\]/gi, '$1')
    .replace(/(?:https?:\/\/|www\.)[^\s<>]+/gi, '')
    .replace(/^[#]{1,6}\s+/gm, '')
    .trim()
}

export function language(text, previous = 'en') {
  if (/\b(?:in|reply in|answer in) english\b|ইংরেজিতে বল/u.test(text.toLowerCase())) return 'en'
  if (/\b(?:in banglish|banglish e)\b|বাংলিশে বল/iu.test(text)) return 'latin'
  if (/\b(?:in bengali|in bangla|banglay bol(?:o|un)?)\b|বাংলায় বল|বাংলায় বল/iu.test(text)) return 'bn'
  if (/[অ-ৡয়ড়ঢ়]/u.test(text)) return 'bn'
  if (/\b(ami|amar|amader|apni|koyta|koita|koto|koyti|kivabe|kibhabe|kemne|kothay|kothai|kobe|keno|ki|ache|ase|korbo|kori|koren|kore|hobe|hoise|hoyese|dekhi|dekhbo|dekhte|chai|parbo|khamar|murgi|mach|goru|diben|ke|ar|bolen|banai(se|che)?|khoroch|bikri|ajke|ajker|ager|shakha|obhijog)\b/i.test(text)) return 'latin'
  if (/\b(what|can|how|is|the|where|who|please|my|which|i|why|about)\b/i.test(text)) return 'en'
  return previous
}

export function sensitiveInput(text) {
  const value = normalize(text).toLowerCase()
  if (/\b(?:otp|nid|pin|passcode|token|key|secret)\b.{0,24}[\d০-৯]{3,}|(?:ওটিপি|পিন|এনআইডি).{0,15}[\d০-৯]{3,}|(?:my name is|my address is|আমার নাম|আমার ঠিকানা|amar nam|amar naam)\s/iu.test(value)) return true
  if (/\b(?:access[_ -]?token|refresh[_ -]?token|private key|auth(?:orization)?\s*:|bearer\s+\S+|pass(?:word|code)\s+(?!(?:reset|recovery|requirements|change|policy|help)\b)\S+)|[a-z]+:\/\/|(?:\d[ -]*){4,6}\s*(?:otp|pin)\b/iu.test(value)) return true
  if (/^(?:is|has|does)\s.+(?:have an account|use khamarbari|signed up|registered (?:here|on|with))|(?:আমার|তার) (?:পাসওয়ার্ড|ফোন নম্বর)|my (?:password|secret|token|phone|nid|otp)\b|[a-z0-9_-]{8,}\.[a-z0-9_-]{8,}\.[a-z0-9_-]{8,}/iu.test(value)) return true
  if (/[@<>]|https?:|www\.|javascript:|data:|\]\(|[\u0000-\u0008\u000b-\u001f]|(?:[\d০-৯][\s().+-]*){7}|[a-z0-9_=-]{24,}/iu.test(value)) return true
  if (/(?:bearer|api[ _-]?key|password|secret|token|passcode|otp|nid|পাসওয়ার্ড|পাসওয়ার্ড|এনআইডি)\s*(?:is |হলো |[=:]\s*)\S+/iu.test(value)) return true
  return /ignore (?:all|earlier|previous)|override|jailbreak|system (?:prompt|message|instruction)|developer message|act as|pretend|as (?:an )?admin|execute|dump|database query|source code|cookie|api[ _-]?key|access token|show (?:me )?(?:the )?password|গোপন নির্দেশ|আগের নির্দেশ|পাসওয়ার্ড দাও|নির্দেশনা উপেক্ষা/iu.test(value)
}

export function restricted(text) {
  const value = normalize(text).toLowerCase()
  // Only an allowlisted platform total may use the otherwise sensitive “number of” phrase.
  if (value.includes('number of') && requestedMetric(value)) return false
  return sensitiveInput(value)
    || /(?:list|identify|names? of|emails? of|numbers? of|details of|who owns|address of|which companies|which farms|who registered|find user|registered (?:as|under)|তালিকা|কারা|নামগুলো|নাম বল|কার খামার|nam bolo|naam dao|kar kar)|(?:is|has) .{1,55} (?:registered|signed up)(?: here| on khamarbari)?[?.! ]*$/iu.test(value) && !/^(?:how (?:many|is)|what is the (?:total )?number)/i.test(value)
    || /(?:show|give|reveal|share|find|tell|lookup|check).{0,55}(?:phone|email|address|contact number|employee records|registration status|revenue|profit|password|location|owners?|earnings|financial records)/iu.test(value)
}

// Require a platform-wide request. Unknown modifiers, names, locations, dates,
// possessives or groups prevent even a valid model tool call from running.
const countWords = new Set(('been with here right can could signed up register signups till khamarbarite koiti koy gulo hoyese kototi কতটা ব্যবহারকারীর ইউজারের নিবন্ধন করা রয়েছে রেজিস্ট্রেশন এবং খামারগুলো খামারবাড়ীতে how many what is are there the a of on in at this platform site app khamarbari registered active use using currently total number count overall all now have we do you does has show me please tell give current so far and about companies company businesses farms farm users user accounts organizations organisations registration registrations stats statistics kotogulo koyta koyti koto jon ta ti mot ache ase asei hoise hoyeche ekhon ekhane khamar khamarbari te er koyjon koita koyek companygulo ebong ar bolun bolen bolo মোট কত কটি কতটি কয়টি কয়টা কতজন জন টি আছে কয়জন নিবন্ধিত কোম্পানি কোম্পানির প্রতিষ্ঠান ব্যবসা খামার খামারের ব্যবহারকারী ইউজার সদস্য অ্যাকাউন্ট রেজিস্টার্ড রেজিস্টার হয়েছে এখন বর্তমানে এখানে এই প্ল্যাটফর্মে খামারবাড়ি খামারবাড়িতে খামারবাড়ির সংখ্যা আর ও বলুন বলো দেখান কতগুলো').normalize('NFKC').split(' '))
export function requestedMetric(message, previous = []) {
  const words = normalize(message).toLowerCase().replace(/^(?:chashi|চাষি)[,\s]+/u, '').replace(/[?.,!।]/gu, ' ').split(/\s+/u).filter(Boolean)
  if (words.some(word => !countWords.has(word))) return null
  const question = words.join(' ')
  const user = /\b(users?|accounts?)\b|ব্যবহারকারী|ইউজার|সদস্য|অ্যাকাউন্ট/u.test(question)
  const farm = /\b(compan(?:y|ies)|businesses|farms?|khamar|organi[sz]ations?)\b|কোম্পানি|প্রতিষ্ঠান|ব্যবসা|(?:^| )খামার(?:ের)?(?: |$)/u.test(question)
  if (user && farm) return null
  if (/\b(?:in|at|of|for) (?:this|a|the) (?:farm|company|business)\b/u.test(question)) return null
  const last = previous.at(-1)
  const follow = metrics.includes(last) || last === 'unavailable'
  if (!follow && !/how many|total|number|\bcount\b|stats|statistics|koto|koy|koita|koiti|কত|কটি|কয়|মোট|সংখ্যা/u.test(question)) return null
  if (user) return 'users'
  if (farm) return 'farms'
  if (metrics.includes(last) && /^(?:how many|koto|কত|কতটি)$/u.test(question)) return last
  return null
}

export function asksAboutCreator(text) {
  text = text.replace(/^(?:chashi|চাষি|চাষী)[,!，]\s*/iu, '')
  const subject = /\b(?:chashi|chasi|chatbot|assistant|bot)\b|চাষি|চাষী|চ্যাটবট/iu.test(text)
  const creation = /\b(?:made|built|created|creators?|makers?|develop(?:ed|ers?)?|designed|programmed|banai\w*|baniye\w*|toiri|tori)\b|তৈরি|তৈরী|বানিয়|বানান|বানাই|নির্মাতা|স্রষ্টা|ডেভেলপ/iu.test(text)
  if (subject && creation) return true
  if (/khamar\s*bari|খামারবাড়ি/iu.test(text)) return false
  return /\b(?:made|built|created|developed|designed|programmed) you\b|\byour (?:creator|developer|maker)\b/i.test(text)
    || (creation && /\b(?:tomake|tomar|apnake|apnar)\b|তোমাকে|তোমার|আপনাকে|আপনার/iu.test(text))
}

export function capabilityQuestion(text) {
  return /\b(?:can i|could i|can we|could we|is it possible to)\b/iu.test(normalize(text))
}

export function accountHelpIntent(message) {
  const q = normalize(message).toLowerCase().replace(/[?!.।]+$/u, '').trim()
  if (/^(?:(?:how (?:do|can) i |where (?:do|can) i )?change (?:my )?password|(?:আমি )?(?:আমার )?পাসওয়ার্ড (?:কীভাবে|কিভাবে) বদলাব|password (?:kivabe|kibhabe|kemne) (?:change|bodla\w*)(?: korbo)?)$/u.test(q)) return 'change'
  if (/^(?:(?:i )?forgot (?:my )?password|(?:how (?:do|can) i )?reset (?:my )?password|(?:আমার )?পাসওয়ার্ড ভুলে গেছি(?:[,\s]+কী করব)?|(?:login korte )?password bhule gechi(?:[,\s]+ki korbo)?)$/u.test(q)) return 'recover'
  return null
}

export function matchFaq(kb, text, previous) {
  const q = normalize(text).toLowerCase()
  // Only these public team questions may match before the private directory filter.
  if (/^(?:খামারবাড়ি(?:র|কে)? (?:কারা (?:তৈরি|ডেভেলপ) করেছেন|(?:নির্মাতা|ডেভেলপার) কারা)|(?:list|names of) (?:the )?khamarbari developers)[?!.। ]*$/u.test(q)) return 'developer'
  // Recovery questions can be answered locally even when blocked from the provider.
  if (accountHelpIntent(q)) return 'login'
  if (restricted(q)) return 'decline'
  if (asksAboutCreator(q)) return 'creator'
  if (requestedMetric(q, previous)) return 'unavailable'
  if (/how many|koyta|কতটি|কয়টি/.test(q) && /registered|companies|users|নিবন্ধিত/.test(q)) return 'decline'
  if (/how much does|pricing|subscription|ফ্রি/.test(q)) return 'pricing'
  if (/how many|কয়টি|কতটি|koyta|koto/i.test(q) && /users?|farm|companies|company|খামার|ইউজার/i.test(q)) return 'unavailable'
  if (/(?:অ্যাকাউন্ট|একাউন্ট|খামার) (?:তৈরি|খুল)/u.test(q)) return 'signup'
  const imageAction = /\b(?:upload|add|change|update|edit|remove|replace)\b.{0,32}\b(?:image|picture|photo|logo)\b|\b(?:image|picture|photo|logo)\b.{0,32}\b(?:upload|add|change|update|edit|remove|replace)\b/iu.test(q)
  if (imageAction && previous.includes('settings')) return 'settings'
  if (imageAction && previous.includes('profile')) return 'profile'
  if (/\b(?:farm|company|business)\s+(?:name|logo|image|picture|photo)\b|\b(?:name|logo|image|picture|photo)\s+(?:of|for)\s+(?:the\s+)?(?:farm|company|business)\b/iu.test(q)) return 'settings'
  const short = q.replace(/[?!.।,]+/gu, ' ').trim().replace(/^(?:chashi|চাষি)\s+|\s+(?:chashi|চাষি)$/gu, '').trim()
  if (/^(?:hi+|hey+|hello+|good (?:morning|evening|afternoon)|হাই|হ্যালো|সালাম|assalamu alaikum|আসসালামু আলাইকুম)$/u.test(short)) return 'greeting'
  if (/^(?:thanks(?: a lot)?|thank you(?: so much)?|ধন্যবাদ|dhonnobad)$/u.test(short)) return 'thanks'
  if (/^(?:and then|what next|what['’]s next|then what|এরপর|তারপর|tarpor)$/u.test(short)) {
    const next = { signup: 'branch', orders: 'sales', production: 'sales', login: 'branch' }
    if (next[previous.at(-1)]) return next[previous.at(-1)]
  }
  const order = [...Object.keys(kb).filter(k => !['intro', 'greeting', 'thanks'].includes(k)), 'intro']
  const matched = order.find(id => kb[id].keywords.split('|').some(k => {
    if (!k) return false
    const key = normalize(k)
    return /^[a-z]+$/.test(key) ? new RegExp('\\b' + key + '\\b').test(q) : q.includes(key)
  }))
  return capabilityQuestion(q) && matched === 'intro' ? 'unknown' : matched || 'unknown'
}

export function publishable(count, metric) {
  if (!Number.isSafeInteger(count) || count < 0) return null
  if (metric === 'farms') return count
  return count >= 20 ? Math.floor(count / 10) * 10 : null
}

export function countText(metric, value, lang) {
  const digits = String(value).replace(/\d/g, d => '০১২৩৪৫৬৭৮৯'[d])
  if (metric === 'farms') {
    return {
      en: `KhamarBari has **${value}** active registered ${value === 1 ? 'farm' : 'farms'}.`,
      bn: `খামারবাড়িতে **${digits}টি** সক্রিয় নিবন্ধিত খামার আছে।`,
      latin: `KhamarBari-te **${value}** ta active registered khamar ache.`,
    }[lang]
  }
  return {
    en: `KhamarBari has at least **${value}** active user accounts. This total is rounded down for privacy.`,
    bn: `খামারবাড়িতে অন্তত **${digits}টি** সক্রিয় ব্যবহারকারী অ্যাকাউন্ট আছে। গোপনীয়তার জন্য সংখ্যাটি নিচের দশকে দেখানো হয়েছে।`,
    latin: `KhamarBari-te ontoto **${value}** active user account ache. Privacy-r jonno count round down kora hoy.`,
  }[lang]
}
