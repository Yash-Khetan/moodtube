// Prints picks for test moods so you can judge them: npm run eval -- 5
// Each new mood spends 3 YouTube searches; repeats within a day come from the cache.
import { recommend } from './engine.js'

const MOODS = [
  ["tired but can't sleep, nothing heavy", 30],
  ['want something funny but not stupid', 15],
  ['just got dumped, distract me', 60],
  ['eating alone, want company', 30],
  ['bored of everything, surprise me', 15],
  ['stressed about exams, need to switch off', 15],
  ['feeling curious, teach me something weird', 30],
  ['nostalgic', 30],
  ['angry at my boss', 15],
  ['sunday evening dread', 60],
  ['yaar bahut thak gaya hoon, kuch halka sa dikha do', 15],
  ['want a podcast but not business bros', 60],
  ['feeling lazy and guilty about it', 15],
  ['homesick', 30],
  ['hyped, just finished a big project', 30],
  ['anxious, brain is too loud', 60],
  ['meh', 15],
  ['want to cry a bit honestly', 30],
  ['cooking dinner, need something I can mostly listen to', 60],
  ['rainy evening, want something cosy and slow', 60],
]

process.loadEnvFile(new URL('../.env', import.meta.url))
const count = Number(process.argv[2] ?? 3)
let failed = 0
for (const [mood, minutes] of MOODS.slice(0, count)) {
  const start = Date.now()
  console.log(`\n"${mood}" (${minutes} min)`)
  try {
    const { reading, picks } = await recommend({ mood, minutes, missing: '', rejected: [] })
    console.log(`  ${reading}`)
    for (const p of picks) console.log(`  [${p.role}] ${p.title} | ${p.channel} | ${p.minutes} min\n      ${p.reason}`)
    console.log(`  ${picks.length} picks, ${new Set(picks.map((p) => p.channel)).size} channels, ${((Date.now() - start) / 1000).toFixed(1)}s`)
  } catch (err) {
    failed++
    console.log(`  FAILED: ${err.message}`)
  }
}
process.exitCode = failed ? 1 : 0
