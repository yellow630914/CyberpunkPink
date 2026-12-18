// 主套件的 setupFiles（0kt：測試加速；dev/test-harness.md 第 8.3 節）。每個測試檔開始前跑一次。
//
// 主套件 isolate: false：同一個 worker 依序跑很多個測試檔，引擎、資料、testkit 這些模組只載入一次、各檔共用（以前每個檔都重新載入整個引擎，約 1～3 秒）。
// 共用就怕一個檔改了共用的資料、污染後面的檔。所以這裡把各檔共用的「純資料」整棵凍結：engine/data 的每一個匯出（RULES_PACK、BASE_PACK、CORE_PACK……）、
// 引擎入口（src、src/features）匯出的常數（DEFAULT_NUMBERS 這類數字表、種類清單），與 testkit 匯出的純資料（TEST_WORLD、CM_OFFICE……）。
// 誰去改它就當場丟 TypeError（ESM 是嚴格模式），不會默默影響別的檔。要改一份來測：先複製（structuredClone、展開），改複本。
// 只凍結整棵都是純資料的匯出（一般物件、陣列、基本值）：功能（Feature）、類別、Map 不動。已經凍結的直接跳過（同一個 worker 的第二個檔起幾乎不花時間）。
// 引擎模組內部沒有匯出的常數這裡碰不到：拿到一個物件（例：戰場的 run.n）要改之前，一樣先複製。

import * as data from '../../data'
import * as engine from '../../src'
import * as features from '../../src/features'
import * as testkit from '../../src/testkit'
import { freezeSharedData } from './freeze'

freezeSharedData(data)
freezeSharedData(engine)
freezeSharedData(features)
freezeSharedData(testkit)
