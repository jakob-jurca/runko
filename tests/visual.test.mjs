// Visual rules from the audit (V2-V11) that can be read from the source.
import fs from 'node:fs'
import path from 'node:path'
import { check, summary } from './harness.mjs'

const files = []
const walk = (dir) => {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) { if (e.name !== 'landing') walk(p) } else if (p.endsWith('.jsx')) files.push(p)
  }
}
walk('src')
const src = Object.fromEntries(files.map((f) => [f, fs.readFileSync(f, 'utf8')]))

console.log('\n=== V3: one radius system ===')
for (const [f, s] of Object.entries(src)) {
  check(`${f}: only rounded-xl / rounded-card / rounded-full (and tails)`, !/rounded-(sm|md|lg|2xl|3xl)\b/.test(s.replace(/rounded-(tl|tr|bl|br)-md/g, '')))
}

console.log('\n=== V2: done is not disabled ===')
const card = src[path.join('src', 'components', 'WorkoutCard.jsx')]
// Redesign (DECISIONS P5): a day is a row, not a card. Done is an orange mark.
check('a done day is never dimmed', !/completed[^\n]{0,40}opacity-/.test(card))
check('a done day gets a check mark with a name for screen readers', /completed \? \([\s\S]{0,200}bg-primary[\s\S]{0,200}aria-label=\{t\.today\.done\}/.test(card))

console.log('\n=== V4: no text under 12px ===')
for (const [f, s] of Object.entries(src)) check(`${f}: no 9/10/11px text`, !/text-\[(8|9|10|11)px\]/.test(s))

console.log('\n=== V5: readable grey text ===')
for (const [f, s] of Object.entries(src)) check(`${f}: no text-zinc-600/700 for text (disabled states excepted)`, !/(^|[^:])text-zinc-(600|700)\b/m.test(s))

console.log('\n=== V1: today is the dominant object ===')
const dashV = src[path.join('src', 'pages', 'Dashboard.jsx')]
check('the session is the page title, the largest text on it', /<h1 id="today-title" className="text-5xl[^"]*">\{todayDay\.title\}<\/h1>/.test(dashV) && !/text-6xl|text-7xl/.test(dashV.replace(/sm:text-6xl/g, '')))
check('today is shown in full, with the orange log button', /<SessionBody day=\{todayDay\}[^>]*featured/.test(dashV) && /featured \? 'bg-primary text-canvas/.test(card))
check('nothing else on the page uses the orange button while a session waits', !/btn-primary/.test(dashV.slice(dashV.indexOf('</header>'), dashV.indexOf('const MORE_ROW'))))

console.log('\n=== V7: skeletons, not spinners, while screens load ===')
check('Chat loads with a skeleton', /if \(loading\) return <ChatSkeleton \/>/.test(src[path.join('src', 'pages', 'Chat.jsx')]))
check('Plan loads with a skeleton', /if \(loading\) return <PlanSkeleton \/>/.test(src[path.join('src', 'pages', 'Plan.jsx')]))

console.log('\n=== V8: no fake online status ===')
const chatV = src[path.join('src', 'pages', 'Chat.jsx')]
check('Chat header does not claim "online"', !/t\.chat\.online/.test(chatV))
check('header shows messages left when there is a limit', /left !== null && <p[^>]*>\{t\.chat\.leftHeader\(left\)\}/.test(chatV))

console.log('\n=== V9: entry animation once per session ===')
const css = fs.readFileSync('src/index.css', 'utf8')
check('fade-up is switched off after the first screen', /html\.motion-seen \.animate-fade-up \{\s*animation: none;/.test(css))
check('the flag is per session', /sessionStorage\.getItem\(SEEN_KEY\)/.test(fs.readFileSync('src/app-entry.jsx', 'utf8')))

console.log('\n=== V10: the share image exists ===')
const html = fs.readFileSync('index.html', 'utf8')
const og = html.match(/property="og:image" content="([^"]+)"/)?.[1] || ''
check('og:image is an absolute URL', /^https:\/\//.test(og))
check('the file it names is in public/', fs.existsSync(path.join('public', og.split('/').pop())))
const png = fs.readFileSync(path.join('public', 'og-image.png'))
check('og-image.png is 1200x630', png.readUInt32BE(16) === 1200 && png.readUInt32BE(20) === 630)

console.log('\n=== V11: no em-dash in what a runner reads ===')
const stringsSrc = fs.readFileSync('src/core/strings.js', 'utf8')
const visible = stringsSrc.split('\n').filter((l) => /['`]/.test(l) && !/^\s*(\/\/|\*|\/\*)/.test(l))
const EM = String.fromCharCode(0x2014)
const EN = String.fromCharCode(0x2013)
check('no em-dash in strings.js copy', !visible.some((l) => l.split('//')[0].includes(EM)))
check('no en-dash in number ranges', !new RegExp('\\d' + EN + '\\d').test(stringsSrc))

console.log('\n=== F10: installable ===')
const manifest = JSON.parse(fs.readFileSync(path.join('public', 'manifest.webmanifest'), 'utf8'))
check('manifest: name, start_url, standalone', manifest.name === 'Runko' && manifest.start_url === '/' && manifest.display === 'standalone')
for (const icon of manifest.icons) {
  const file = path.join('public', icon.src)
  const size = Number(icon.sizes.split('x')[0])
  const buf = fs.existsSync(file) ? fs.readFileSync(file) : null
  check(`icon ${icon.src} exists at ${icon.sizes}`, Boolean(buf) && buf.readUInt32BE(16) === size && buf.readUInt32BE(20) === size)
}
check('index.html links the manifest and the apple-touch-icon', /rel="manifest" href="\/manifest\.webmanifest"/.test(html) && /rel="apple-touch-icon"/.test(html) && fs.existsSync(path.join('public', 'apple-touch-icon.png')))

export default summary('visual')
