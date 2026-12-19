// Social turns stay in the tab. They don't consume a request or replace a farm question.
export function smallTalk(message, bn, signedIn, returning) {
  const q = message.normalize('NFKC').toLowerCase().replace(/[,.!।?，👋]+/gu, ' ').trim()
    .replace(/^(?:chashi|চাষি|চাষী)\s+|\s+(?:chashi|চাষি|চাষী)$/gu, '').trim()
  const language = /[\u0980-\u09ff]/u.test(q) ? 'bn'
    : /\b(?:tumi|apni|kemon|dhonnobad|shuvo|salam|tomar)\b/.test(q) ? 'latin' : bn ? 'bn' : 'en'
  const reply = (en, bangla, latin) => ({
    mode: 'social', language, text: { en, bn: bangla, latin }[language], links: [], topics: [],
  })
  if (/^(?:(?:thank you|thanks)(?: so much| a lot)?|thx|ty|ধন্যবাদ|অনেক ধন্যবাদ|dhonnobad)$/.test(q)) {
    return reply('You’re welcome!', 'স্বাগতম!', 'Shagotom!')
  }
  if (/^(?:bye|goodbye|see you|বিদায়|আল্লাহ হাফেজ)$/.test(q)) {
    return reply('Take care! Hope the rest of your day on the farm goes well.', 'ভালো থাকবেন। খামারের কাজ ভালো কাটুক!', 'Bhalo thakben!')
  }
  if (/^(?:(?:hi|hello|hey) )?(?:how are you(?: doing)?|how['’]s it going|কেমন আছো?|কেমন আছেন|kemon achen|kemon acho)$/.test(q)) {
    return reply('Ready to dig into the numbers! How’s the farm doing?', 'খামারের হিসাব দেখতে আমি প্রস্তুত! খামার কেমন চলছে?', 'Ami prostut! Khamar kemon cholche?')
  }
  if (/^(?:who are you|what(?:['’]s| is) your name|what are you|are you (?:an? )?(?:ai|bot|chatgpt|human)|introduce yourself|তুমি কে|আপনি কে|তোমার নাম কী|tumi ke|apni ke)$/.test(q)) {
    return reply('I’m **Chashi**, KhamarBari’s AI farm assistant. I can walk you through setup and help you make sense of your farm records when you’re signed in.',
      'আমি **চাষি**, খামারবাড়ির এআই সহকারী। খামার সেটআপে সাহায্য করি। লগইন করলে খামারের হিসাবও বুঝিয়ে দিতে পারি।',
      'Ami **Chashi**, KhamarBari-r AI farm assistant. Farm setup ar login korle khamarer hisab bujhte shahajjo korte pari.')
  }
  if (/^(?:salam|assalamu alaikum|আসসালামু আলাইকুম|সালাম)$/.test(q)) {
    return reply('Wa alaikum assalam! How can I help today?', 'ওয়ালাইকুম আসসালাম! আজ কী নিয়ে সাহায্য করতে পারি?', 'Wa alaikum assalam! Aj ki niye shahajjo korte pari?')
  }
  if (!/^(?:hi+|hey+|hello+|hiya|good (?:morning|evening|afternoon)|হাই|হ্যালো|শুভ সকাল|shuvo shokal|chashi|চাষি|চাষী)$/.test(q)) return null
  if (returning) return reply('Hey again! What’s on your mind?', 'আবারও স্বাগতম! কী জানতে চান?', 'Abaro shagotom! Ki jante chan?')
  return signedIn
    ? reply('Hi! I’m **Chashi**. What would you like to check on your farm today?', 'হ্যালো! আমি **চাষি**। আজ খামারের কোন হিসাব দেখতে চান?', 'Hello! Ami **Chashi**. Aj khamarer kon hisab dekhte chan?')
    : reply('Hi! I’m **Chashi**, KhamarBari’s farm assistant. What are you working on today?', 'হ্যালো! আমি **চাষি**, খামারবাড়ির সহকারী। আজ কী নিয়ে সাহায্য করতে পারি?', 'Hello! Ami **Chashi**. Aj ki niye shahajjo korte pari?')
}
