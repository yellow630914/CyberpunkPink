// L6 功能 creation：look.body 組成一段字（M6-body；CHARACTER 1.2 節）。獨立成一個小檔，lookBody.ts 與 lookPrivate.ts 都從這裡取（避免兩邊互相 import）。

import { BODY_PARTS, bodyIndex, isRecord } from '../../core'
import type { BodyField } from '../../core'

const textKeyOf = (f: BodyField): `${BodyField}_text` => `${f}_text`

/**
 * 把 look.body 組成一段字（CHARACTER 1.2：先量再形；每個欄位的值本身組一句，NPC_SYSTEM 13.10 的句子表之後補，W51）。
 * 可以給 look.body 本身，也可以給整份 look（取裡面的 body）。每個部位一句：「胸：大小中、類型水滴。」，有自由輸入的接在那一格後面的括號裡；沒寫的格與整個部位略過。
 */
export function bodyText(look: unknown): string {
  const body = isRecord(look) && isRecord(look.body) ? look.body : isRecord(look) ? look : {}
  const sentences: string[] = []
  for (const p of BODY_PARTS) {
    const bits: string[] = []
    p.fields.forEach((f, i) => {
      const v = body[f]
      if (bodyIndex(f, v) < 0) return
      const note = body[textKeyOf(f)]
      bits.push(`${p.names[i]!}${v as string}${typeof note === 'string' && note !== '' ? `（${note}）` : ''}`)
    })
    if (bits.length > 0) sentences.push(`${p.part}：${bits.join('、')}。`)
  }
  return sentences.join('')
}
