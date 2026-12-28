const walk = async (N = 20, keys = ['ArrowUp', 'ArrowDown'], gap = 250) => {
  const res = await p.evaluate(async ([N, keys, gap]) => {
    const pos = () => { const e = document.querySelector('.tok.t-me'); if (!e) return null; const r = e.getBoundingClientRect(); return Math.round(r.x) + ',' + Math.round(r.y) };
    const longs = []; const po = new PerformanceObserver((l) => { for (const e of l.getEntries()) longs.push(Math.round(e.duration)) }); try { po.observe({ type: 'longtask', buffered: false }) } catch {}
    const out = []; const T0 = performance.now();
    for (let i = 0; i < N; i++) {
      const k = keys[i % keys.length]; const before = pos(); const t0 = performance.now();
      window.dispatchEvent(new KeyboardEvent('keydown', { key: k, code: k, bubbles: true }));
      let dt = null;
      while (performance.now() - t0 < 5000) { await new Promise(r => requestAnimationFrame(r)); if (pos() !== before) { dt = performance.now() - t0; break } }
      window.dispatchEvent(new KeyboardEvent('keyup', { key: k, code: k, bubbles: true }));
      out.push(dt == null ? 'X' : Math.round(dt));
      await new Promise(r => setTimeout(r, gap));
    }
    po.disconnect();
    return { steps: out, total: Math.round(performance.now() - T0), longs };
  }, [N, keys, gap]);
  const ok = res.steps.filter(x => x !== 'X'); res.avg = ok.length ? Math.round(ok.reduce((a, b) => a + b, 0) / ok.length) : null; ok.sort((a,b)=>a-b); res.med = ok[Math.floor(ok.length/2)]; res.max = ok[ok.length-1];
  return res;
};
// trusted keyboard via playwright, time measured in node
const walkPW = async (N = 20, keys = ['ArrowUp', 'ArrowDown']) => {
  const pos = () => p.evaluate(() => { const e = document.querySelector('.tok.t-me'); if (!e) return null; const r = e.getBoundingClientRect(); return Math.round(r.x) + ',' + Math.round(r.y) });
  const out = []; const T0 = Date.now();
  for (let i = 0; i < N; i++) { const b = await pos(); const t0 = Date.now(); await p.keyboard.press(keys[i % keys.length]); let dt = null; while (Date.now() - t0 < 5000) { if ((await pos()) !== b) { dt = Date.now() - t0; break } await wait(10) } out.push(dt ?? 'X'); await wait(250) }
  const ok = out.filter(x => x !== 'X'); return { steps: out, total: Date.now() - T0, avg: ok.length ? Math.round(ok.reduce((a, b) => a + b, 0) / ok.length) : null };
};
const metr = async () => { await cdp.send('Performance.enable'); const m = (await cdp.send('Performance.getMetrics')).metrics; const o = {}; for (const x of m) o[x.name] = x.value; return o };
const bench = async (keys, reps = 3) => { const out = []; for (let i = 0; i < reps; i++) { const m0 = await metr(); const r = await walk(20, keys); const m1 = await metr(); out.push({ avg: r.avg, med: r.med, max: r.max, X: r.steps.filter(x => x === 'X').length, longN: r.longs.length, scriptMsPerStep: Math.round((m1.ScriptDuration - m0.ScriptDuration) * 1000 / 20), layoutMsPerStep: Math.round((m1.LayoutDuration - m0.LayoutDuration) * 1000 / 20), styleMsPerStep: Math.round((m1.RecalcStyleDuration - m0.RecalcStyleDuration) * 1000 / 20), taskMsPerStep: Math.round((m1.TaskDuration - m0.TaskDuration) * 1000 / 20), nodes: m1.Nodes, heapMB: Math.round(m1.JSHeapUsedSize / 1e6) }) } return out };
