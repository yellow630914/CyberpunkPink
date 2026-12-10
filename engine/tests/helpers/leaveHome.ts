// 0cg：開局主角在自己家裡（建角提交後 home 接一份進門）。測試要走街上時先用這個出門：
// 出門時若有出身線的開頭那一幕（door 開頭）彈出來，選「現在不管」（線不開頭、之後走街上不被擋）。
import type { Game } from '../../src'
import { exitBlock, exitDraft } from '../../src/features/home'
import { introView, skipIntro } from '../../src/features/quest'

/** 人在家裡就出門，並把出門彈出的開頭那一幕略過；回傳有沒有出門。 */
export function leaveHome(g: Game): boolean {
  if (exitBlock(g.k, g.state) !== null) return false
  g.commit(exitDraft(g.k, g.state))
  while (introView(g.k, g.state) !== null) g.commit(skipIntro(g.k, g.state))
  return true
}
