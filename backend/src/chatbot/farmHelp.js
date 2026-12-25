import kb from './knowledge.json' with { type: 'json' }
import { canAccess, companyWide } from '../utils/access.js'
import { productionReviewRoles } from '../controllers/productionReviewController.js'
import { accountHelpIntent, asksAboutCreator, matchFaq } from './policy.js'

const copy = (en, bn, latin) => ({ en, bn, latin })
const workflows = {
  tracker: copy(
    'In Order Tracker, choose a branch and check the assigned amount for each product. Use Assign stock or Adjust assignment to save a new total if you have access. Production plans and forecasts only estimate dates.',
    'অর্ডার ট্র্যাকারে শাখা বেছে প্রতিটি পণ্যের বরাদ্দ দেখুন। অনুমতি থাকলে মজুত বরাদ্দ করুন বা বরাদ্দ পরিবর্তন করুন থেকে নতুন মোট পরিমাণ সংরক্ষণ করুন। পরিকল্পনা ও পূর্বাভাস থেকে তারিখ অনুমান করা হয়।',
    'Order Tracker-e branch bechhe product-er boraddo dekhun. Access thakle Assign stock ba Adjust assignment diye notun total save korun. Plan ar forecast theke tarikh onuman kora hoy.'),
  utilities: copy(
    'Open Utilities to see bills and their payment status. Choose the branch and look for overdue bills or bills with an upcoming due date.',
    'বিল ও পরিশোধের অবস্থা দেখতে ইউটিলিটি খুলুন। শাখা বেছে বকেয়া বিল ও শিগগির পরিশোধ করতে হবে এমন বিল দেখুন।',
    'Bill ar payment status dekhte Utilities khulun. Branch bachhe overdue ar shamner due date-er bill dekhun.'),
  changePassword: copy(
    'Open Profile and find Change Password. Enter the current password and the new password on that page. For lost access, use Forgot password or contact your farm administrator.',
    'প্রোফাইল খুলে পাসওয়ার্ড পরিবর্তন অংশে যান। বর্তমান ও নতুন পাসওয়ার্ড শুধু ওই পাতায় দিন। প্রবেশ করতে না পারলে পাসওয়ার্ড ভুলে গেছেন লিংক বা খামারের প্রশাসকের সহায়তা নিন।',
    'Profile khule Change Password-e jan. Current ar notun password oi page-e din. Access harale Forgot password dekhun ba farm admin-er shathe kotha bolun.'),
  editProfile: copy(
    'Open **Profile** and change the field under your personal details, then select **Save Profile Changes**. Your sign-in phone number is managed here. Use Settings for the farm’s contact details if your role has access.',
    '**প্রোফাইল** খুলে ব্যক্তিগত তথ্যের ঘরটি বদলান, তারপর পরিবর্তন সংরক্ষণ করুন। লগইনের ফোন নম্বর এখানেই বদলাবেন। খামারের যোগাযোগের তথ্য বদলাতে অনুমতি থাকলে সেটিংস ব্যবহার করুন।',
    '**Profile** khule personal details bodle **Save Profile Changes** chapun. Login phone number ekhanei bodlaben. Farm-er contact bodlate access thakle Settings khulun.'),
  branchView: copy(
    'Yes. Open the branch selector at the top of the dashboard and choose a branch. I’ll use that branch for your farm questions. Choose **All branches** to see combined results.',
    'হ্যাঁ। ড্যাশবোর্ডের ওপরে শাখা নির্বাচন থেকে একটি শাখা বেছে নিন। আপনার প্রশ্নের জন্য আমি সেই শাখার রেকর্ড দেখব। একসঙ্গে দেখতে **সব শাখা** বেছে নিন।',
    'Haan. Dashboard-er upore branch selector theke ekta branch bachhun. Ami oi branch-er record dekhbo. Shob eksathe dekhte **All branches** bachhun.'),
  assignedBranch: copy(
    'Your account is scoped to your assigned branch. I can help you check the records your role can access there.',
    'আপনার অ্যাকাউন্ট নির্ধারিত শাখার জন্য। সেখানে আপনার ভূমিকার অনুমতি অনুযায়ী রেকর্ড দেখতে সাহায্য করতে পারি।',
    'Apnar account assigned branch-er jonno. Oi branch-e apnar role je record dekhte pare, shegulo dekhte shahajjo korte pari.'),
  workerDirectory: copy(
    'Open **Workers** to see the roster for the selected branch. Use the branch selector to change the view if your role has access to other branches.',
    '**কর্মী** পাতা খুলে নির্বাচিত শাখার তালিকা দেখুন। অন্য শাখা দেখার অনুমতি থাকলে শাখা নির্বাচন বদলাতে পারেন।',
    '**Workers** page-e selected branch-er talika dekhun. Onno branch dekhar access thakle branch selector bodlate paren.'),
  crops: copy(
    'Open Crops. Add a field and plan a crop cycle, then start the cycle with its planting date. To log irrigation or other work, open the growing cycle and add a work record. Record yield under Harvests.',
    'ফসল পাতা খুলুন। জমি যোগ করে চক্রের পরিকল্পনা করুন এবং রোপণের তারিখ দিয়ে চক্র শুরু করুন। সেচ বা অন্য কাজের জন্য চলমান চক্র খুলে কাজের রেকর্ড যোগ করুন। ফলন ফসল সংগ্রহ অংশে লিখুন।',
    'Crops page khulun. Field jog kore crop cycle plan korun, tarpor roponer date diye start korun. Sech ba onno kaj log korte active cycle khule work record jog korun. Harvests-e folon likhun.'),
  supervisorProduction: copy(
    'Open Production and select Add production. Pick the source, activity, date and quantity, then submit the entry for review. Check My production submissions for approval or a return note.',
    'উৎপাদন পাতায় উৎপাদন যোগ করুন বেছে নিন। উৎস, কাজ, তারিখ ও পরিমাণ বেছে যাচাইয়ের জন্য জমা দিন। অনুমোদন বা ফেরতের মন্তব্য আমার উৎপাদন জমা অংশে দেখুন।',
    'Production page-e Add production chapun. Source, activity, date ar quantity diye review-er jonno submit korun. Approval ba return note My production submissions-e dekhun.'),
  reviewerProduction: copy(
    'Open Production to find the review queue. Check the source, date and quantity. You can approve a pending submission from someone else or return it with a note. Use Add Record to enter your own production.',
    'উৎপাদন পাতায় যাচাইয়ের তালিকা দেখুন। উৎস, তারিখ ও পরিমাণ যাচাই করে অন্যের রেকর্ড অনুমোদন করুন অথবা মন্তব্য দিয়ে ফেরত দিন। নিজের উৎপাদনের জন্য রেকর্ড যোগ করুন।',
    'Production page-e review queue dekhun. Source, date ar quantity check kore onno karor submission approve korun ba note diye ferot din. Nijer entry-r jonno Add Record chapun.'),
  complaints: copy(
    'Open Complaints, choose a category and incident date, then complete the form on that page. A complaint about a supervisor goes privately to the farm owner. Keep the incident details on the Complaints page.',
    'অভিযোগ পাতায় ধরন ও ঘটনার তারিখ বেছে ফর্ম পূরণ করুন। সুপারভাইজারের বিরুদ্ধে অভিযোগ গোপনে মালিকের কাছে যায়। ঘটনার বিস্তারিত অভিযোগ পাতাতেই লিখুন।',
    'Complaints page-e category ar incident date diye form puron korun. Supervisor-er biruddhe obhijog privately owner-er kache jay. Ghotonar details oi page-e din.'),
  ownerComplaints: copy(
    'Open Complaints to review cases visible to you. You can return or resolve a private case and resolve forwarded cases. Use the actions available on the individual case.',
    'আপনার কাছে দৃশ্যমান অভিযোগ দেখতে অভিযোগ পাতা খুলুন। গোপন অভিযোগ ফেরত বা নিষ্পত্তি করতে পারেন, আর পাঠানো অভিযোগ নিষ্পত্তি করতে পারেন।',
    'Apnar dekhar onumoti ache emon case Complaints page-e paben. Private case return ba resolve kora jay. Forward kora case resolve kora jay.'),
  staffAccess: copy(
    'Only the farm owner can invite or suspend staff sign-ins. Ask your farm owner to manage the account from Staff Accounts.',
    'শুধু খামারের মালিক স্টাফদের লগইনের আমন্ত্রণ দিতে বা অ্যাকাউন্ট স্থগিত করতে পারেন। স্টাফ অ্যাকাউন্টের জন্য মালিকের সঙ্গে যোগাযোগ করুন।',
    'Shudhu farm owner staff account invite ba suspend korte paren. Staff Accounts theke eta korte owner-ke bolun.'),
  denied: copy(
    'This page is outside your current role. Ask your farm owner or administrator if you need access.',
    'এই পাতা আপনার বর্তমান ভূমিকার আওতায় নেই। প্রয়োজন হলে খামারের মালিক বা প্রশাসকের কাছে অনুমতি চান।',
    'Ei page apnar current role-er moddhe nei. Dorkar hole farm owner ba admin-er kache access chan.'),
}

export const helpTopics = [...Object.keys(kb), 'tracker', 'utilities', 'editProfile', 'branchView', 'workerDirectory']
export const helpPages = {
  branch: 'branches', poultry: 'animals', fish: 'animals', changePassword: 'profile',
  editProfile: 'profile', workerDirectory: 'workers', ...Object.fromEntries(
    ['animals', 'crops', 'inventory', 'workers', 'sales', 'orders', 'expenses', 'utilities', 'reports',
      'production', 'tracker', 'complaints', 'staff', 'settings', 'profile'].map(page => [page, page]),
  ),
}
export const canOpen = (user, page) => Boolean(user && (page === 'profile' || canAccess(user, page)))

export function farmHelp(user, topic, lang) {
  const page = helpPages[topic]
  const accessible = !page || canOpen(user, page)
  let row = workflows[topic] || kb[topic]
  if (topic === 'branchView' && !companyWide(user.role)) row = workflows.assignedBranch
  else if (topic === 'staff' && !accessible) row = workflows.staffAccess
  else if (!accessible) row = workflows.denied
  else if (topic === 'production') {
    if (user.role === 'supervisor') row = workflows.supervisorProduction
    else if (productionReviewRoles.includes(user.role)) row = workflows.reviewerProduction
  } else if (topic === 'complaints' && user.role === 'owner') row = workflows.ownerComplaints
  else if (topic === 'complaints' && user.role === 'admin') row = copy(
    'You can open Complaints to check cases visible to your account. Complaint submissions are for branch staff.',
    'অ্যাকাউন্টে দৃশ্যমান অভিযোগ দেখতে অভিযোগ পাতা খুলুন। শাখার স্টাফরা অভিযোগ জমা দিতে পারেন।',
    'Apnar account-e visible case dekhte Complaints khulun. Branch staff obhijog submit korte paren.')
  return { text: row[lang] || row.en, routes: accessible && page ? [page] : [], links: row.links || [] }
}

export function fallbackHelp(user, message, lang) {
  if (asksAboutCreator(message)) return farmHelp(user, 'creator', lang)
  // A local help answer is safe when the question is explicitly about a workflow.
  // Live-data questions continue to the scoped report fallback.
  if (!/\b(?:where (?:do|can)|how (?:do|can|to)|kothay|kivabe|kibhabe)\b|কীভাবে|কিভাবে|কোথায়|কোথায়/iu.test(message) ||
      /\b(?:koto|koyta|how (?:many|much)|total)\b|মোট|কতটি/iu.test(message)) return null
  const choices = [
    ['utilities', /\b(?:utility|utilities|bills?)\b|বিল/iu],
    ['tracker', /order tracker|অর্ডার ট্র্যাকার/iu],
    ['crops', /\birrigation\b|সেচ/iu],
    ['production', /\bproduction\b|উৎপাদন/iu],
    ['settings', /\bfarm(?:[ -]er|'s)? (?:name|logo)\b|খামারের (?:নাম|লোগো)/iu],
  ]
  const topic = choices.find(([, words]) => words.test(message))?.[0] || matchFaq(kb, message, [])
  return Object.hasOwn(helpPages, topic) ? farmHelp(user, topic, lang) : null
}

export function workflowGuide(user, message, lang) {
  const q = message.trim().replace(/[?!.।]+$/u, '').toLowerCase()
  // These short navigation requests have a single verified destination.
  // Compound questions continue to Gemini so their other parts are answered.
  if (/^(?:where (?:do|can) i (?:see|find|check|view|open) (?:my |the )?(?:utility )?bills?|(?:utility )?bill(?:s)? kothay (?:dekhbo|pabo)|(?:ইউটিলিটি )?বিল কোথা[য়য়] (?:দেখব|পাব))$/iu.test(q)) {
    return farmHelp(user, 'utilities', lang)
  }
  if (/^(?:where (?:do|can) i (?:log|record|add) irrigation(?: for (?:an? |the )?(?:active |growing )?crop)?|sech kothay (?:log|record) korbo|সেচ কোথা[য়য়] (?:লিখব|রেকর্ড করব))$/iu.test(q)) {
    return farmHelp(user, 'crops', lang)
  }
  if (/^(?:can i|how (?:can|do) i) (?:check(?: on)?|view|switch between|select|filter by) (?:my |the )?(?:individual |different |separate )?branches?(?: of my farm)?$/iu.test(q)) {
    return farmHelp(user, 'branchView', lang)
  }
  return null
}

export function accountGuide(user, message, lang) {
  const intent = accountHelpIntent(message)
  if (intent === 'change') return { ...farmHelp(user, 'changePassword', lang), anchor: 'password' }
  if (intent === 'recover') return farmHelp(user, 'login', lang)
  const q = message.trim().replace(/[?!.।]+$/u, '')
  if (/^(?:(?:where (?:do|can)|how (?:do|can)|can|may) i )?(?:change|edit|update) (?:my |the )?(?:login |profile )?(?:phone number|mobile number|contact number|email(?: address)?|profile name|bio)(?: (?:in|from|under) (?:my |the )?(?:profile|settings))?$/iu.test(q)) {
    return farmHelp(user, 'editProfile', lang)
  }
  return null
}
