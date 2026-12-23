/** Original illustrations, drawn in code. They use theme variables, so they recolour with every theme. */
const A = 'var(--accent)', B = 'var(--accent-2)', G = '#f2a51f', G2 = '#c97a0a', W = 'var(--solid)', INK = 'var(--ink)'

/** A sikku kolam: one closed line woven around a grid of dots. */
export function Kolam({ x = 0, y = 0, r = 90, color = A, width = 3, delay = 0 }: { x?: number; y?: number; r?: number; color?: string; width?: number; delay?: number }) {
  let d = ''
  for (let i = 0; i <= 480; i++) {
    const t = (i / 480) * Math.PI * 2, k = r * (0.66 + 0.34 * Math.cos(8 * t)), a = t + 0.3 * Math.sin(8 * t)
    d += `${i ? 'L' : 'M'}${(x + k * Math.cos(a * 1)).toFixed(1)} ${(y + k * Math.sin(a * 1)).toFixed(1)}`
  }
  const dots: [number, number][] = [[0, 0]]
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; dots.push([Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78]); dots.push([Math.cos(a + Math.PI / 8) * r * 0.5, Math.sin(a + Math.PI / 8) * r * 0.5]) }
  return (
    <g>
      <path d={`${d}Z`} fill="none" stroke={color} strokeWidth={width} strokeLinejoin="round" pathLength={1} className="draw" style={{ animationDelay: `${delay}s` }} />
      <circle cx={x} cy={y} r={r * 0.2} fill="none" stroke={color} strokeWidth={width} pathLength={1} className="draw" style={{ animationDelay: `${delay + 0.8}s` }} />
      {dots.map(([a, b], i) => <circle key={i} cx={x + a} cy={y + b} r={width * 1.05} fill={G} />)}
    </g>
  )
}
function Lamp({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <circle cx="0" cy="-168" r="54" fill={G} opacity=".2" />
      <path className="flame" d="M0-204c15 20 15 34 0 42c-15-8-15-22 0-42Z" fill="#ff7a2f" /><path className="flame" d="M0-190c7 11 7 19 0 24c-7-5-7-13 0-24Z" fill="#ffe08a" />
      <path d="M-42-160h84c-4 20-20 30-42 30s-38-10-42-30Z" fill={G} /><path d="M-42-160h84l-2 7h-80Z" fill="#ffd873" />
      <rect x="-6" y="-132" width="12" height="96" fill={G2} /><ellipse cx="0" cy="-108" rx="15" ry="8" fill={G} /><ellipse cx="0" cy="-74" rx="19" ry="9" fill={G} /><ellipse cx="0" cy="-46" rx="13" ry="7" fill={G} />
      <path d="M-44 0c2-24 20-34 44-36c24 2 42 12 44 36Z" fill={G} /><path d="M-48-6h96v8q0 4-4 4h-88q-4 0-4-4Z" fill={G2} /><path d="M-28-16c5-9 13-13 22-14" stroke="#ffe5a3" strokeWidth="4" fill="none" strokeLinecap="round" />
    </g>
  )
}
function Handset({ x, y, s = 1, ring = false }: { x: number; y: number; s?: number; ring?: boolean }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M-86 0c2-46 22-72 86-72s84 26 86 72q0 10-10 10h-152q-10 0-10-10Z" fill={A} /><path d="M-70-6c4-32 20-50 52-54" stroke="#fff" opacity=".35" strokeWidth="7" fill="none" strokeLinecap="round" />
      <circle cx="0" cy="-26" r="31" fill={W} />{Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * Math.PI * 2; return <circle key={i} cx={Math.cos(a) * 20} cy={-26 + Math.sin(a) * 20} r="4.4" fill={B} /> })}<circle cx="0" cy="-26" r="7" fill={G} />
      <g className={ring ? 'bob' : ''}><path d="M-88-84c-8-34 30-48 88-48s96 14 88 48c-2 12-10 15-22 14l-16-2c-10-1-14-6-14-16c0-8-6-10-36-10s-36 2-36 10c0 10-4 15-14 16l-16 2c-12 1-20-2-22-14Z" fill={B} /><path d="M-66-104c14-10 38-13 66-13" stroke="#fff" opacity=".4" strokeWidth="6" fill="none" strokeLinecap="round" /></g>
    </g>
  )
}
function Bubble({ x, y, w, h, fill, flip, children, b }: { x: number; y: number; w: number; h: number; fill: string; flip?: boolean; children?: React.ReactNode; b?: boolean }) {
  const tail = flip ? `M${w - 46} ${h - 4}l26 26l-2-28Z` : `M46 ${h - 4}l-26 26l2-28Z`
  return <g transform={`translate(${x} ${y})`}><g className={b ? 'bob b' : 'bob'}><rect width={w} height={h} rx="26" fill={fill} /><path d={tail} fill={fill} />{children}</g></g>
}
const Wave = ({ x, y, n = 9, c = '#fff' }: { x: number; y: number; n?: number; c?: string }) => <>{Array.from({ length: n }, (_, i) => { const h = 12 + Math.abs(Math.sin(i * 1.7 + 0.6)) * 30; return <rect key={i} className="wave" style={{ ['--n' as string]: i }} x={x + i * 11} y={y - h / 2} width="6" height={h} rx="3" fill={c} /> })}</>
function Garland({ d }: { d: [number, number][] }) {
  return <>{d.map(([x, y], i) => <g key={i} transform={`translate(${x} ${y})`}>{[0, 60, 120, 180, 240, 300].map((a) => <ellipse key={a} rx="6" ry="9" cy="-7" transform={`rotate(${a})`} fill={i % 2 ? G : '#ff7a2f'} />)}<circle r="5" fill={i % 2 ? '#ff7a2f' : '#ffd873'} /></g>)}</>
}

export const HeroArt = () => (
  <svg viewBox="0 0 600 500" role="img" aria-label="A telephone beside a lit brass lamp, with Tamil and English speech bubbles over a kolam">
    <ellipse cx="306" cy="408" rx="262" ry="70" fill="var(--tint-3)" /><g transform="translate(306 404) scale(1 .3)"><Kolam r={220} width={5} color={B} /></g>
    <Kolam x={506} y={96} r={80} color={A} width={2.6} delay={0.4} />
    <Bubble x={44} y={52} w={214} h={106} fill={A}><text x="24" y="68" fontSize="50" fontWeight="700" fill="var(--on-accent)" fontFamily="var(--font)">அ</text><Wave x={96} y={53} c="var(--on-accent)" /></Bubble>
    <Bubble x={232} y={140} w={190} h={92} fill={B} flip b><text x="22" y="62" fontSize="46" fontWeight="700" fill="var(--on-accent)" fontFamily="var(--font)">A</text><Wave x={76} y={46} c="var(--on-accent)" /></Bubble>
    <Handset x={218} y={402} s={1.22} ring /><Lamp x={482} y={418} s={0.94} />
    <Garland d={[[80, 420], [104, 434], [130, 443], [330, 446], [356, 440]]} />
  </svg>
)
export const DeskArt = () => (
  <svg viewBox="0 0 300 240" aria-hidden="true"><Kolam x={206} y={92} r={74} color={B} width={2.4} /><Bubble x={24} y={22} w={122} h={62} fill={A}><Wave x={16} y={31} n={8} c="var(--on-accent)" /></Bubble><Handset x={118} y={206} s={0.86} ring /><Lamp x={238} y={212} s={0.62} /></svg>
)
export const LampArt = () => <svg viewBox="0 0 240 190" aria-hidden="true"><Kolam x={120} y={92} r={84} color={A} width={2.4} /><Lamp x={120} y={180} s={0.72} /></svg>
export const PhoneArt = () => <svg viewBox="0 0 240 180" aria-hidden="true"><Kolam x={120} y={84} r={78} color={B} width={2.4} /><Handset x={120} y={162} s={0.86} /></svg>
export const PeopleArt = () => (
  <svg viewBox="0 0 240 180" aria-hidden="true"><Kolam x={120} y={90} r={82} color={B} width={2.2} />
    {([[62, 112, A, '#7c4a2b'], [178, 112, B, '#9a6240'], [120, 96, '#c8571b', '#6d3f24']] as const).map(([x, y, c, skin], i) => <g key={i} transform={`translate(${x} ${y})`}><path d="M-34 62c0-34 14-46 34-46s34 12 34 46Z" fill={c} /><circle r="19" fill={skin} /><path d="M-20-2c-2-22 40-24 40 0c-8-10-28-12-40 0Z" fill={INK} opacity=".85" /><circle cy="-6" r="2" fill="#d62246" /></g>)}</svg>
)
