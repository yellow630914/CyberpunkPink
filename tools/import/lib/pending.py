"""設計書的「（待補）」「（待平衡）」「（待街區）」是故意留空的格子（DOC-L-fields）：該欄不寫，必填欄就整筆不進包。"""
from __future__ import annotations

import re

MARKS = ('待補', '待平衡', '待街區')
_RE = re.compile(r'（(待補|待平衡|待街區)）|\((待補|待平衡|待街區)\)')


def is_pending(s) -> bool:
    """整格就是待補（允許前後空白、粗體、代碼符號）。"""
    if not isinstance(s, str):
        return False
    t = s.strip().strip('*`').strip()
    return bool(_RE.fullmatch(t)) or t in ('待補', '待平衡', '待街區')


def has_pending(s) -> bool:
    """句子裡任何地方提到待補／待平衡／待街區（含「（待補：原因）」「（「有拍攝時」的鍵待補）」這種寫法）。"""
    return isinstance(s, str) and any(m in s for m in MARKS)


def which(s) -> str | None:
    m = _RE.search(s or '')
    return (m.group(1) or m.group(2)) if m else None
