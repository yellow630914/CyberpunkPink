// L6 功能 cyberware：回答核心的身體掛點 body.block（M7-ts-body；CHARACTER 1.4、DECISIONS「M7 延後項目的處置」第 11 條；dev/adr/0024 D12）。
// 私密部位（slot intimate）還裝著義體時，不能改性器官或私處的大小與類型（手術、療程都擋）：要先把義體拆下來。只改 look.body 的不擋。
// 裝著就算：休養中、關掉（off）的也算（東西還裝在那裡）。處理函式只讀。

import type { BodyQuery, Kernel } from '../../core'
import { cyberOf, PART_NAME } from './model'
import { pieceBlueprint } from './deck'

export function bodyBlockAnswer(k: Kernel, q: BodyQuery): string | undefined {
  if (q.patch.organs === undefined && q.patch.private === undefined) return undefined
  const names = cyberOf(q.state, q.who).filter((p) => p.slot === 'intimate').map((p) => pieceBlueprint(k, p)?.name ?? p.bp)
  return names.length > 0 ? `${PART_NAME.intimate}部位還裝著${names.join('、')}，要先拆下來。` : undefined
}
