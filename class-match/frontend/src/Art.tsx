import type { JSX } from 'react'

const scenes: Record<string, [string, JSX.Element]> = {
  pottery: ['#f3c9b0', <>
    <ellipse cx="160" cy="158" rx="92" ry="16" fill="#8d5a41" /><ellipse cx="160" cy="151" rx="92" ry="16" fill="#b27a5b" />
    <path d="M118 70h72c0 30 4 52-8 76h-56c-12-24-8-46-8-76z" fill="#d9482b" /><ellipse cx="154" cy="70" rx="36" ry="8" fill="#8f2c18" />
    <path d="M189 84c30-6 32 38-3 38" fill="none" stroke="#d9482b" strokeWidth="10" /><path d="M119 98h71M119 108h72" stroke="#f3c9b0" strokeWidth="3" /></>],
  guitar: ['#bfdad4', <g transform="rotate(-32 160 100)">
    <path d="M208 92h92v14h-92z" fill="#5b3a29" /><path d="M294 86h26v26h-26z" fill="#3c261b" />
    <path d="M70 99c0-34 34-48 62-36 14 6 22 6 34 0 26-10 48 8 48 36s-22 46-48 36c-12-6-20-6-34 0-28 12-62-2-62-36z" fill="#c9742e" />
    <circle cx="166" cy="99" r="17" fill="#3c261b" /><path d="M96 82v34" stroke="#3c261b" strokeWidth="7" /><path d="M96 94h204M96 99h204M96 104h204" stroke="#f6e7d2" strokeWidth="1.3" /></g>],
  yoga: ['#d9cdea', <>
    <circle cx="232" cy="62" r="30" fill="#f7e3b0" /><rect x="66" y="160" width="188" height="9" rx="4.5" fill="#7a5aa6" />
    <circle cx="160" cy="52" r="15" fill="#5a3c34" /><path d="M160 70c-20 0-22 20-20 56h40c2-36 0-56-20-56z" fill="#5e4090" />
    <path d="M144 82c-18 18-34 32-44 48M176 82c18 18 34 32 44 48" stroke="#e7b797" strokeWidth="10" strokeLinecap="round" />
    <path d="M100 150c20-26 50-26 60-10 10-16 40-16 60 10-20 14-100 14-120 0z" fill="#3e2a63" /></>],
  baking: ['#f6dfae', <>
    <ellipse cx="160" cy="146" rx="104" ry="18" fill="#fffaf0" /><path d="M72 132c4-52 46-78 88-78s84 26 88 78c-18 8-30-2-40-16-26-18-70-18-96 0-10 14-22 24-40 16z" fill="#c67a22" />
    <path d="M104 74c2 18 6 32 12 42M136 58c-2 18-2 32 0 47M184 58c2 18 2 32 0 47M216 74c-2 18-6 32-12 42" stroke="#8f4f0f" strokeWidth="6" strokeLinecap="round" fill="none" /></>],
  drawing: ['#c8d5f2', <>
    <rect x="84" y="34" width="152" height="132" rx="12" fill="#22304f" /><rect x="94" y="44" width="132" height="112" rx="4" fill="#fffaf0" />
    <circle cx="198" cy="72" r="12" fill="#e9a13b" /><path d="M94 140l38-52 26 34 18-20 50 44v10H94z" fill="#3f64b5" /><path d="M94 150c40-18 84-14 132 0v6H94z" fill="#6fae8c" />
    <path d="M206 150l58-78 10 8-58 76-13 5z" fill="#d9482b" /></>],
  plate: ['#ecd9c6', <>
    <circle cx="128" cy="100" r="58" fill="#fffaf0" /><circle cx="128" cy="100" r="40" fill="none" stroke="#d9a58c" strokeWidth="3" />
    <circle cx="204" cy="112" r="50" fill="#2d6a6a" /><circle cx="204" cy="112" r="34" fill="none" stroke="#a9cdc6" strokeWidth="3" /></>],
}
export default function Art({ name }: { name: string }) {
  const [bg, body] = scenes[name]
  return <svg className="art" viewBox="0 0 320 200" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><rect x="-200" width="720" height="200" fill={bg} />{body}</svg>
}
