/**
 * Simulated call analysis: transparent, rule-based, Tamil + English.
 * It runs entirely offline and costs nothing. It is a drafting aid: every result needs human review.
 * By design it has NO notion of eligibility, creditworthiness or risk scoring (see GUARD).
 */
import type { ActionItem, ActionKind, AnalysisBody, Lang, Line, SentimentLabel } from './types.ts'

export const ENGINE = 'Simulated rule-based analyser v1'
const DAY = 86_400_000
const has = (s: string, words: string[]) => words.filter((w) => s.includes(w))

/** Everyday politeness. Weak evidence of satisfaction on its own. */
const POLITE = ['thank', 'நன்றி', 'நல்லது']
const POS = ['great', 'perfect', 'helpful', 'good to', 'happy', 'clear', 'excellent', 'மகிழ்ச்சி', 'பிடித்திருக்கிறது', 'அருமை', 'சந்தோஷ']
const NEG = ['frustrat', 'nobody', 'third time', 'not received', 'complain', 'disappoint', 'angry', 'delay', 'still go to the old', 'worst', 'ஏமாற்ற', 'வரவில்லை', 'பதில் சொல்லவில்லை', 'தாமதம்', 'கோபம்', 'புகார்', 'சிரமம்']
const NEGATED = ['not happy', 'not good', 'not helpful', 'not clear', 'not great', 'no thank']

const TOPICS: [string, string[]][] = [
  ['Joining a group', ['new chit', 'join a group', 'poster', 'new group', 'புதிய சீட்டு', 'சேர விரும்பு', 'join']],
  ['Auction', ['auction', 'ஏலம்']],
  ['Receipt', ['receipt', 'ரசீது', 'ரசீதை']],
  ['Contact details', ['phone number', 'address', 'old number', 'எண் மாற்ற', 'முகவரி']],
  ['Office visit', ['visit', 'office', 'in person', 'நேரில்', 'வருகிறோம்', 'வருகிறேன்']],
  ['Service delay', ['third time', 'nobody', 'delay', 'தாமதம்', 'பதில் சொல்லவில்லை']],
  ['Referral', ['my sister', 'my friend', 'refer', 'என் தங்கை', 'நண்பர்']],
  ['Terms and rules', ['terms', 'rules', 'handbook', 'leaflet', 'விதிமுறை', 'கையேட்']],
]
const TOPIC_TA: Record<string, string> = {
  'Joining a group': 'குழுவில் சேர்வது', Auction: 'ஏலம்', Receipt: 'ரசீது', 'Contact details': 'தொடர்பு விவரங்கள்',
  'Office visit': 'அலுவலக வருகை', 'Service delay': 'சேவை தாமதம்', Referral: 'பரிந்துரை', 'Terms and rules': 'விதிமுறைகள்',
}

const ACTIONS: { kind: ActionKind; text: string; cues: string[]; base: number }[] = [
  { kind: 'callback', text: 'Call back as agreed', base: 0.86, cues: ['call you back', 'will call you', 'call me back', 'call again', 'please call', 'அழைக்கிறேன்', 'மீண்டும் அழையுங்கள்'] },
  { kind: 'send_details', text: 'Send the written details', base: 0.88, cues: ['will send', 'please send', 'send me', 'அனுப்புகிறேன்', 'அனுப்புங்கள்'] },
  { kind: 'check_receipt', text: 'Check the payment receipt', base: 0.9, cues: ['check the receipt', 'ரசீதை சரிபார்க்கிறேன்'] },
  { kind: 'book_visit', text: 'Prepare for the office visit', base: 0.82, cues: ['is booked', 'meet at the office', 'we will come', 'வருகிறோம்', 'வருகிறேன்', 'சந்திப்போம்'] },
  { kind: 'update_contact', text: 'Update contact details', base: 0.9, cues: ['update your contact', 'changed my phone', 'எண்ணை மாற்ற'] },
  { kind: 'explain', text: 'Confirm the group rules with a manager', base: 0.7, cues: ['check the group rules', 'check with my manager'] },
]

const GUARD = ['eligible', 'eligibility', 'credit score', 'cibil', 'salary', 'creditworth', 'loan approval', 'தகுதி', 'சம்பளம்']
export const GUARD_TEXT = 'The caller raised eligibility or income. This app does not assess, score or record that. Refer the person to a manager.'

const WEEKDAYS: [number, string[]][] = [
  [0, ['sunday', 'ஞாயிறு']], [1, ['monday', 'திங்கள்']], [2, ['on tuesday', 'செவ்வாய்']], [3, ['wednesday', 'புதன்']],
  [4, ['thursday', 'வியாழன்']], [5, ['friday', 'வெள்ளி']], [6, ['saturday', 'சனிக்கிழமை']],
]
const HOURS: [number, string[]][] = [
  [11, ['eleven', 'பதினொரு']], [12, ['twelve', 'பன்னிரண்டு']], [10, ['at ten', 'பத்து மணி']], [9, ['at nine', 'ஒன்பது மணி']],
  [16, ['at four', 'நான்கு மணி']], [17, ['at five', 'ஐந்து மணி']], [15, ['at three', 'மூன்று மணி']], [18, ['at six', 'ஆறு மணி']],
]

/** Turns "tomorrow at five" / "திங்கள் காலை பத்து மணிக்கு" into a timestamp. Returns null when no day is stated. */
export function findDue(text: string, from: number): number | null {
  const s = text.toLowerCase(); const d = new Date(from); let found = false
  if (has(s, ['tomorrow', 'நாளை']).length) { d.setDate(d.getDate() + 1); found = true }
  else if (has(s, ['today', 'இன்று']).length) found = true
  else for (const [day, words] of WEEKDAYS) if (has(s, words).length) {
    d.setDate(d.getDate() + ((day - d.getDay() + 7) % 7 || 7)); found = true; break
  }
  if (!found) return null
  let hour = has(s, ['morning', 'காலை']).length ? 10 : 17
  for (const [h, words] of HOURS) if (has(s, words).length) { hour = h; break }
  d.setHours(hour, 0, 0, 0)
  if (d.getTime() <= from) d.setTime(from + 2 * 3_600_000)
  return d.getTime()
}

export function detectLanguage(lines: Line[]): Lang {
  let ta = 0, en = 0
  for (const l of lines) { ta += (l.text.match(/[\u0b80-\u0bff]/g) ?? []).length; en += (l.text.match(/[a-z]/gi) ?? []).length }
  const share = ta / Math.max(1, ta + en)
  return share > 0.85 ? 'ta' : share < 0.05 ? 'en' : 'mixed'
}

/** Accepts "Agent: ..." / "Caller: ..." lines. Lines with no label alternate from the previous speaker. */
export function parseTranscript(raw: string): Line[] {
  let last: 'a' | 'c' = 'c'
  return raw.split(/\r?\n/).map((l) => l.trim()).filter(Boolean).slice(0, 200).map((l) => {
    const m = l.match(/^(agent|staff|a|caller|customer|c|முகவர்|அழைப்பாளர்)\s*[::-]\s*(.+)$/i)
    const who: 'a' | 'c' = m ? (/^(agent|staff|a|முகவர்)$/i.test(m[1]) ? 'a' : 'c') : last === 'a' ? 'c' : 'a'
    last = who
    return { who, text: (m ? m[2] : l).slice(0, 1000), en: '' }
  })
}

const clamp = (n: number) => Math.round(Math.min(0.93, Math.max(0.3, n)) * 100) / 100
const PHRASE: Record<ActionKind, [string, string]> = {
  callback: ['call back', 'மீண்டும் அழைக்க வேண்டும்'], send_details: ['send written details', 'விவரங்களை எழுத்தில் அனுப்ப வேண்டும்'],
  check_receipt: ['check the receipt', 'ரசீதை சரிபார்க்க வேண்டும்'], book_visit: ['prepare for an office visit', 'அலுவலக வருகைக்கு தயாராக வேண்டும்'],
  update_contact: ['update contact details', 'தொடர்பு விவரங்களை மாற்ற வேண்டும்'], referral: ['follow up a referral', 'பரிந்துரையை தொடர வேண்டும்'],
  explain: ['confirm the group rules', 'குழு விதிகளை உறுதி செய்ய வேண்டும்'], custom: ['follow up', 'தொடர வேண்டும்'],
}
const FEEL: Record<SentimentLabel, [string, string]> = {
  positive: ['The caller sounded satisfied.', 'அழைப்பாளர் திருப்தியாக இருந்தார்.'],
  neutral: ['The tone was neutral.', 'உரையாடல் இயல்பாக இருந்தது.'],
  negative: ['The caller was unhappy and needs a careful reply.', 'அழைப்பாளர் அதிருப்தியாக இருந்தார். கவனமாக பதிலளிக்கவும்.'],
}

export function analyze(lines: Line[], at: number): AnalysisBody {
  const language = detectLanguage(lines)
  const texts = lines.map((l) => l.text.toLowerCase())
  const joined = texts.join('\n')

  let pos = 0, neg = 0; const posLines: number[] = [], negLines: number[] = []
  texts.forEach((s, i) => {
    if (lines[i].who !== 'c') return
    const bad = has(s, NEGATED).length
    const n = has(s, NEG).length + bad; const p = bad ? 0 : has(s, POS).length + has(s, POLITE).length * 0.5
    if (p) { pos += p; posLines.push(i) } if (n) { neg += n * 1.4; negLines.push(i) }
  })
  const total = pos + neg
  const label: SentimentLabel = neg > pos ? 'negative' : pos >= 1.5 && pos > neg ? 'positive' : 'neutral'
  const margin = total ? Math.abs(pos - neg) / total : 0
  const sConf = clamp((label === 'neutral' ? 0.6 : 0.55 + 0.25 * margin + 0.04 * total) - (language === 'mixed' ? 0.08 : 0))

  const topics = TOPICS.filter(([, w]) => has(joined, w).length).map(([t]) => t)

  const actions: ActionItem[] = []
  for (const a of ACTIONS) {
    const hits = texts.map((s, i) => (has(s, a.cues).length ? i : -1)).filter((i) => i >= 0)
    if (!hits.length) continue
    const line = hits.find((i) => lines[i].who === 'a') ?? hits[0]
    // Read the day from the sentence with the promise first ("I will check today. I will call tomorrow."),
    // then from the whole line, then from the line before it, where the day may have been agreed.
    const own = [line, ...hits].flatMap((i) => texts[i].split(/[.?!]+/).filter((x) => has(x, a.cues).length)).map((x) => findDue(x, at))
    const dues = [...own, ...[line, ...hits, line - 1].filter((i) => i >= 0).map((i) => findDue(texts[i], at))]
    const due = dues.find((x) => x !== null) ?? null
    actions.push({
      id: `x${actions.length + 1}`, kind: a.kind, text: a.text, due, line, status: 'open',
      confidence: clamp(a.base + (due ? 0.05 : -0.12) + (lines[line].who === 'a' ? 0.02 : -0.08)),
    })
  }
  if (topics.includes('Referral')) actions.push({
    id: `x${actions.length + 1}`, kind: 'referral', text: 'Get consent before contacting the referred person', due: at + 2 * DAY,
    confidence: 0.62, line: texts.findIndex((s) => has(s, ['my sister', 'my friend', 'refer', 'என் தங்கை', 'நண்பர்']).length > 0), status: 'open',
  })

  const main = topics.slice(0, 2)
  const todo = actions.slice(0, 3)
  const en = [
    main.length ? `The call was about ${main.map((t) => t.toLowerCase()).join(' and ')}.` : 'The purpose of the call was not clear from the transcript.',
    todo.length ? `Agreed next steps: ${todo.map((a) => PHRASE[a.kind][0]).join(', ')}.` : 'No next step was agreed.',
    FEEL[label][0],
  ].join(' ')
  const ta = [
    main.length ? `அழைப்பின் பொருள்: ${main.map((t) => TOPIC_TA[t]).join(', ')}.` : 'அழைப்பின் நோக்கம் தெளிவாக இல்லை.',
    todo.length ? `அடுத்த பணிகள்: ${todo.map((a) => PHRASE[a.kind][1]).join('; ')}.` : 'அடுத்த பணி எதுவும் ஒப்புக்கொள்ளப்படவில்லை.',
    FEEL[label][1],
  ].join(' ')

  return {
    language, topics,
    sentiment: { label, confidence: sConf, lines: label === 'negative' ? negLines : label === 'positive' ? posLines : [] },
    summary: { en, ta, confidence: clamp(0.5 + 0.1 * Math.min(3, main.length) + 0.05 * Math.min(3, actions.length) - (lines.length < 4 ? 0.15 : 0)) },
    actions, guardrails: has(joined, GUARD).length ? [GUARD_TEXT] : [],
  }
}
