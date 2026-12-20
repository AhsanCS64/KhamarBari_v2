// Social turns stay in the tab. They don't consume a request or replace a farm question.
export function smallTalk(message, bn, signedIn, returning) {
  const q = message.normalize('NFKC').toLowerCase().replace(/[,.!।?，👋]+/gu, ' ').trim()
    .replace(/^(?:chashi|চাষি|চাষী)\s+|\s+(?:chashi|চাষি|চাষী)$/gu, '').trim()
  const language = /[\u0980-\u09ff]/u.test(q) ? 'bn'
    : /\b(?:tumi|apni|kemon|dhonn?obad|shuvo|salam|assalamu|assalamualaikum|tomar|atke)\b/.test(q) ? 'latin' : bn ? 'bn' : 'en'
  const reply = (en, bangla, latin) => ({
    mode: 'social', language, text: { en, bn: bangla, latin }[language], links: [], topics: [],
  })
  if (/^(?:(?:thank you|thanks)(?: so much| a lot)?|thx|ty|ধন্যবাদ|অনেক ধন্যবাদ|dhonn?obad)$/.test(q)) {
    return reply('Happy to help!', 'কাজে লেগেছে জেনে ভালো লাগল!', 'Kaje legeche jene bhalo laglo!')
  }
  if (/^(?:bye|goodbye|see you|বিদায়|আল্লাহ হাফেজ)$/.test(q)) {
    return reply('Take care! Hope the rest of your day on the farm goes well.', 'ভালো থাকবেন। খামারের কাজ ভালো কাটুক!', 'Bhalo thakben!')
  }
  if (/^(?:(?:hi|hello|hey) )?(?:how are you(?: doing)?|how['’]s it going|কেমন আছো?|কেমন আছেন|kemon achen|kemon acho)$/.test(q)) {
    return signedIn
      ? reply('Ready to help! How are things on the farm?', 'সাহায্য করতে তৈরি! আপনার খামার কেমন চলছে?', 'Ami toiri! Apnar khamar kemon cholche?')
      : reply('Ready to help! What brought you to KhamarBari?', 'সাহায্য করতে তৈরি! খামারবাড়ি নিয়ে কী জানতে চান?', 'Ami toiri! KhamarBari niye ki jante chan?')
  }
  if (/^(?:who are you|what(?:['’]s| is) your name|what are you|are you (?:an? )?(?:ai|bot|chatgpt|human)|introduce yourself|তুমি কে|আপনি কে|তোমার নাম কী|tumi ke|apni ke)$/.test(q)) {
    return reply('I’m **Chashi**, KhamarBari’s AI farm assistant. I can walk you through setup and help you make sense of your farm records when you’re signed in.',
      'আমি **চাষি**, খামারবাড়ির এআই সহকারী। খামার সেটআপে সাহায্য করি। লগইন করলে খামারের হিসাবও বুঝিয়ে দিতে পারি।',
      'Ami **Chashi**, KhamarBari-r AI farm assistant. Farm setup ar login korle khamarer hisab bujhte shahajjo korte pari.')
  }
  if (/^(?:salam|assalamu\s?alaikum|আসসালামু আলাইকুম|সালাম)$/.test(q)) {
    return reply('Wa alaikum assalam! What are you working on today?', 'ওয়ালাইকুম আসসালাম! আজ কোন কাজে সাহায্য লাগবে?', 'Wa alaikum assalam! Aj kon kaje shahajjo lagbe?')
  }
  if (/^(?:i(?:['’]m| am) stuck|আটকে গেছি|atke gechi)$/.test(q)) {
    return reply('Tell me where you got stuck. We can take it one step at a time.',
      'কোথায় আটকে গেছেন বলুন। এক ধাপ করে দেখি।', 'Kothay atke gechen bolun. Ek dhap kore dekhi.')
  }
  if (!/^(?:hi+|hey+|hello+|hiya|good (?:morning|evening|afternoon)|হাই|হ্যালো|শুভ সকাল|shuvo shokal|chashi|চাষি|চাষী)$/.test(q)) return null
  if (returning) return reply('Good to see you again! What shall we look at?', 'আবার কথা হচ্ছে, ভালো লাগল! এবার কী দেখব?', 'Abar kotha hochhe, bhalo laglo! Ebar ki dekhbo?')
  return signedIn
    ? reply('Hey! I’m **Chashi**. What are we checking on the farm today?', 'হ্যালো! আমি **চাষি**। আজ খামারের কী দেখে নেব?', 'Hello! Ami **Chashi**. Aj khamarer ki dekhe nebo?')
    : reply('Hey! I’m **Chashi**. Setting up a farm or just looking around? I can help either way.', 'হ্যালো! আমি **চাষি**। খামার সেটআপ করবেন, নাকি আগে একটু ঘুরে দেখবেন?', 'Hello! Ami **Chashi**. Khamar setup korben, naki age ektu ghure dekhben?')
}
