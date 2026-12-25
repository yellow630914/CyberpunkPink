// fix-v016 S5 的內容（要重建正式包才會綠）：兩個小場地的種類、燈的四首歌會走時間。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { expect, it } from 'vitest'

type Rec = Record<string, any>
const C = (JSON.parse(readFileSync(fileURLToPath(new URL('../../packs/base/pack.json', import.meta.url)), 'utf8')) as { content: Record<string, Rec[]> }).content
const of = (kind: string, id: string) => C[kind]!.find((x) => x.id === id)!

it('千本通的地下二階是地下室、機甲墳場的表演場是 live house；能做的事、營業時間、小地圖照劇場，只有舞台大小不同', () => {
  expect(of('block', 'b_sakuramachi_senbon').facilities.F1).toMatchObject({ name: '地下二階', type: 'basement' })
  expect(of('block', 'b_rustbelt_mech_graveyard').facilities.F3).toMatchObject({ name: '墳場表演場', type: 'livehouse' })
  const rest = ({ id: _i, name: _n, stage: _s, ...r }: Rec) => r
  for (const id of ['basement', 'livehouse']) {
    expect(of('facility_type', id).stage).toEqual({ size: id })
    expect(rest(of('facility_type', id))).toEqual(rest(of('facility_type', 'theater')))
  }
})

it('櫻町那一條的「四首歌」唱完會走時間（L12 ⑱）', () => {
  const node = of('quest', 'org_sakura').nodes.find((n: Rec) => n.id === '3c')
  expect(node.success.effects).toContainEqual({ kind: 'time', hours: 1 })
})
