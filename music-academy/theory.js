// 음악이론 문제 생성기. 정답은 규칙으로 계산하므로 틀린 답이 나오지 않는다.
const L = ['C', 'D', 'E', 'F', 'G', 'A', 'B']
const KO = ['도', '레', '미', '파', '솔', '라', '시']
const SEMI = [0, 2, 4, 5, 7, 9, 11]
const pick = a => a[Math.floor(Math.random() * a.length)]
const range = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i)
const midi = step => Math.floor(step / 7) * 12 + SEMI[step % 7] // step = 옥타브*7 + 음이름

export function intervalName(low, high) {
  const degree = high - low + 1, semis = midi(high) - midi(low)
  const perfect = { 1: 0, 4: 5, 5: 7, 8: 12 }, major = { 2: 2, 3: 4, 6: 9, 7: 11 }
  const q = degree in perfect
    ? { 0: '완전', 1: '증', '-1': '감' }[semis - perfect[degree]]
    : { 0: '장', '-1': '단' }[semis - major[degree]]
  return `${q} ${degree}도`
}

export function triadName(root) {
  const third = midi(root + 2) - midi(root), fifth = midi(root + 4) - midi(root)
  const kind = fifth === 6 ? '감3화음' : third === 4 ? '장3화음' : '단3화음'
  return `${KO[root % 7]} ${kind}`
}

const KEYS = [['다', 0], ['사', 1], ['라', 2], ['가', 3], ['마', 4], ['바', -1], ['내림나', -2], ['내림마', -3], ['내림가', -4]]

export const TYPES = {
  note: { label: '계이름 읽기', make: level => {
    const clef = level === 1 ? 'treble' : pick(['treble', 'bass'])
    const [a, b] = clef === 'treble' ? (level === 1 ? [28, 37] : [28, 40]) : (level === 2 ? [18, 28] : [16, 28])
    const step = pick(range(a, b))
    return { q: '다음 음의 계이름을 쓰세요.', clef, notes: [step], a: `${KO[step % 7]} (${L[step % 7]})` }
  } },
  beat: { label: '음표의 길이', make: level => {
    const notes = [['온음표', 4], ['2분음표', 2], ['4분음표', 1], ['8분음표', 0.5], ['점2분음표', 3], ['점4분음표', 1.5]]
    const set = notes.slice(0, level === 1 ? 3 : level === 2 ? 4 : 6)
    const x = pick(set), y = pick(set)
    return level === 1
      ? { q: `4/4박자에서 ${x[0]}는 몇 박일까요?`, a: `${x[1]}박` }
      : { q: `4/4박자에서 ${x[0]}와 ${y[0]}를 더하면 몇 박일까요?`, a: `${x[1] + y[1]}박` }
  } },
  interval: { label: '음정', make: level => {
    const low = pick(range(28, 35)), high = low + pick(level === 1 ? [1, 2] : level === 2 ? [1, 2, 3, 4] : [1, 2, 3, 4, 5, 6, 7])
    return { q: '두 음 사이의 음정을 쓰세요.', clef: 'treble', notes: [low, high], a: intervalName(low, high) }
  } },
  key: { label: '장조 조표', make: level => {
    const [name, n] = pick(KEYS.filter(k => Math.abs(k[1]) <= (level === 1 ? 1 : level === 2 ? 2 : 4)))
    return { q: '다음 조표의 장조 이름을 쓰세요.', clef: 'treble', notes: [], sig: n, a: `${name}장조` }
  } },
  triad: { label: '3화음', make: level => {
    const root = pick(level === 3 ? range(28, 34) : [28, 29, 30, 31, 32, 33])
    return { q: '다음 화음의 이름을 쓰세요.', clef: 'treble', notes: [root, root + 2, root + 4], chord: true, a: triadName(root) }
  } },
}

export function generate(types, level, count) {
  const seen = new Set(), out = []
  for (let i = 0; out.length < count && i < count * 40; i++) {
    const type = types[out.length % types.length]
    const item = TYPES[type].make(level)
    const id = JSON.stringify(item)
    if (!seen.has(id)) { seen.add(id); out.push(item) }
  }
  return out
}
