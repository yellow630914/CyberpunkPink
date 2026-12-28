// 輿論戰測試的小工具：讓對手只動一次。
// 輪流先手之後（v0.1.8 G1），結束單數回合時對手接連動兩次（這一回合的後手、下一回合的先手）；要看「對手動一次做了什麼」的測試，
// 把戰役擺成「雙數回合、你先手、對手還沒動」（v0.1.8 之前的存檔打到一半的樣子）：結束回合時對手動一次，換到單數回合、輪到你。
// 接連兩回合的規則本身在 tests/features/fix-v018-g1-turn-order.test.ts。
import type { War } from '../../src/features/opinion'

export function solo(w: War): void {
  if (w.round % 2 === 1) w.round += 1
  delete w.first
  delete w.foe_done
}
