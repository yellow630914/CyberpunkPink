// L6 功能 netcombat：全隊的武器構裝都破損、也沒有別的辦法還手時，戰鬥不能卡死（0lh-C；測試 session r44：迷宮館新手組四件比賽版全破損，
// 戰鬥中只剩「監視」能按，敵人也打不死人，打了 108 回合沒有結果）。
// 最後一件攻擊構裝現在不壞（jam.ts，使用者 2026-12-25），新的戰鬥走不到這裡；接的是舊存檔裡已經全壞的那幾場。
// 內海沒有現實那一把「空手」（現實的人手上沒武器時有拳頭，所以不會打不下去）：構裝全壞又沒有腳本，我方就是沒有任何一個行動傷得到對面。
// 規格是投降由玩家選（CYBERSPACE 6.7 節、COMBAT_SYSTEM 8.5 節），所以只告訴玩家一次，可以選「投降」或「拔線」結束這一場；
// 不替他按投降（使用者 2026-12-21：和「戰鬥不設硬回合上限、只給提示」一致）。
// 條件很保守，不誤殺：場上至少有一個「帶著武器、而且每一把都破損」的人，而且場上每個人都沒有能用的武器、也沒有網內用得上的腳本；
// 被干擾停用只有一回合、不算；本來就沒有武器的隊伍（只帶工具、腳本的）不算；修好一把、換上一把能用的、拿到腳本，數的輪數就歸零。
// 輪數（只計數、不觸發任何結果）記在這場戰鬥的 field（net:disarmed），戰鬥結束跟著不見。

import type { BattleRun, Kernel } from '../../core'
import { unitTag, unitsOf } from '../../core'
import { scriptsOf } from './actions'
import { OWNER, brokenOf } from './model'

export const DISARM_KEY = 'net:disarmed'

/** 場上的我方：至少有一個人的武器全破損，而且每個人都沒有能用的武器、也沒有腳本。 */
export function disarmedAlly(run: BattleRun): boolean {
  const allies = unitsOf(run.battle, 'ally')
  if (!allies.length) return false
  const spent = (u: (typeof allies)[number]): boolean => u.weapons.every((w) => brokenOf(u).includes(w.id))
  if (!allies.some((u) => u.weapons.length > 0 && spent(u))) return false
  return allies.every((u) => spent(u) && scriptsOf(run, u).length === 0)
}

/**
 * 沒有橋的我方（核心的標籤 unbridged、沒有感載那一條）在網戰裡一條軌都沒有：打不倒、也幾乎出不了手，主角倒下之後戰鬥永遠打不完（L5 錯誤 13）。
 * 帶隊進網的功能本來就不會把他們放進來；這裡接的是舊存檔裡已經開打的那幾場：一輪的開頭請他們離開（和拔線同一種退出，不算倒下），剩下的照平常分勝負。
 */
function leaveUnbridged(run: BattleRun): void {
  for (const u of unitsOf(run.battle, 'ally')) {
    if (run.over) return
    if (!u.actor || u.load || u.hull || !u.tags.includes('unbridged')) continue
    run.say(`${unitTag(u)} 沒有橋，留在艙外。`, undefined, { unit: u.id })
    run.setOut(u, 'jacked_out')
  }
}

export function installStalemate(k: Kernel): void {
  k.battle.on('round.start', OWNER, ({ run }) => {
    if (run.mode.layer !== 'net' || run.over) return
    leaveUnbridged(run)
    if (run.over) return
    const b = run.battle
    if (!disarmedAlly(run)) {
      delete b.field[DISARM_KEY]
      return
    }
    const n = (typeof b.field[DISARM_KEY] === 'number' ? (b.field[DISARM_KEY] as number) : 0) + 1
    b.field[DISARM_KEY] = n
    if (n === 1) {
      run.say('全隊的武器構裝都破損了，沒有東西可以還手。可以選「投降」或「拔線」結束這一場。', 'disarmed')
    }
  })
}
