// 測試：任務線的現實戰鬥（combat）不能放只存在內海的敵人（蕾絲、程式），內海戰（netfight）不能放打不了內海的；放錯引擎開不了戰，任務卡死（pth_performer 3c，2026-12-26）。
import { expect, it } from 'vitest'
import type { Rec } from '../helpers/0cs-pack'
import { listOf } from '../helpers/0cs-pack'

const enemies = new Map(listOf('enemy').map((e) => [e.id as string, e]))
const NET = ['lace', 'program']
/** 沿著 base 找第一個寫了這一格的 */
function field(id: string, key: string): unknown {
  for (let e = enemies.get(id), n = 0; e && n < 9; e = enemies.get(e.base as string), n++) if (e[key] !== undefined) return e[key]
  return undefined
}

function* fights(o: unknown, at: string): Generator<{ at: string; net: boolean; en: string }> {
  if (Array.isArray(o)) { for (const [i, v] of o.entries()) yield* fights(v, `${at}[${i}]`); return }
  if (o === null || typeof o !== 'object') return
  for (const [key, v] of Object.entries(o as Rec)) {
    if ((key === 'combat' || key === 'netfight') && Array.isArray((v as Rec)?.foes)) {
      for (const f of (v as { foes: Rec[] }).foes) if (typeof f.en === 'string') yield { at, net: key === 'netfight', en: f.en }
    }
    yield* fights(v, `${at}.${key}`)
  }
}

it('任務線的戰鬥，敵人都進得了那個戰場', () => {
  const all = listOf('quest').flatMap((q) => [...fights(q, q.id as string)])
  expect(all.length).toBeGreaterThan(30)
  const bad = all.filter((f) => {
    const isNet = NET.includes(field(f.en, 'kind') as string)
    return f.net ? !isNet && !field(f.en, 'constructs') : isNet
  })
  expect(bad.map((f) => `${f.at}：${f.en}`)).toEqual([])
})
