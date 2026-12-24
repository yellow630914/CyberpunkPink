"""該賣沒賣的補上（使用者 2026-12-23「三項都照建議補」）：貨物的貿易類別、抑制劑、設計圖授權。只用標準庫；items.py 呼叫。

- 貨物：ITEMS 5.3 節「貿易類別」欄 → item.trade_category（items.py 逐列寫）。哪間店進貨在 dict/shop_places.json 的 cargo。
- 抑制劑 it_suppressant：ITEMS 5.2 節「80／週」→ price 80（同每週帳單 drug_rule.suppressant.price）；drug { suppressant: true }：吃一劑等於付了這一週。
- 設計圖授權 lic_<設計圖 id>：I～II 級、有原廠組合、不是限定品、不違禁、授權欄沒有括號（ITEMS 1.4）的設計圖一張一件；
  價錢是設計圖的授權價（blueprint.price）。不能轉賣（TRADE 8.3）、建角不能選。
"""
from __future__ import annotations

CARGO_CATEGORY = {'燃料': 'fuel', '食物': 'food', '奢侈品': 'luxury', '素材與帶子': 'material', '電子': 'electronics', '藥': 'medicine', '武器': 'weapon',
                  '生體件': 'bio', '機械義體與零件': 'mech'}
NO_LICENCE: set[str] = set()   # 授權欄寫「數字（原因）」的設計圖：買不到
SUPPRESSANT = {'price': 80, 'trade_category': 'medicine', 'consumable': True, 'drug': {'suppressant': True}}
GRADE_MAX = 2


def licence_of(bp: dict) -> dict | None:
    if bp['grade'] > GRADE_MAX or not bp.get('stock') or bp.get('no_shelf') or bp['legal'] == 'banned' or bp['id'] in NO_LICENCE or not bp.get('price'):
        return None
    tags = [f'blueprint:{bp["kind"]}'] + (['blueprint:doujin'] if bp['brand'] == 'doujin' else [])
    return {'id': f'lic_{bp["id"]}', 'name': f'設計圖授權「{bp["name"]}」', 'category': 'blueprint', 'grade': bp['grade'], 'price': bp['price'], 'legal': bp['legal'], 'size': 0,
            'brand': bp['brand'], 'tags': tags, 'teaches': bp['id'], 'no_sell': True, 'creation': False,
            'desc': f'用掉之後學會{bp["name"]}的組法，可以自己組，或請同人社團照著組。不能轉賣。'}


def apply(item: dict, blueprints: list[dict], bsrc: dict) -> None:
    for e in item['ok']:
        if e['id'] == 'it_suppressant':
            e.update(SUPPRESSANT)
    for bp in blueprints:
        e = licence_of(bp)
        if e:
            item['ok'].append(e)
            s = bsrc.get(bp['id'], {})
            item['src'][e['id']] = {'doc': s.get('doc', 'docs/gear/ITEMS.md'), 'section': 'ITEMS 1.4 節（設計圖的授權價）', 'line': s.get('line', 0), 'blueprint': bp['id']}
