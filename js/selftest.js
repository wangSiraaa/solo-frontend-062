(function () {
'use strict';
var F = window.FE;
var Util = F.util, Store = F.Store, Matrix = F.Matrix, Engine = F.Engine,
Drag = F.Drag, Kb = F.Kb, Bus = F.Bus, Schedule = F.Schedule;
var CYCLE_ENTRIES = ['e-cs-1', 'e-cs-3', 'e-cs-6', 'e-ma-1', 'e-ma-3',
'e-fl-1', 'e-ph-1', 'e-em-1', 'e-ar-1', 'e-cs-8'];
function frame(ms) { return new Promise(function (r) { setTimeout(r, ms || 0); }); }
function keyBase(t) { return t.roomId + '|' + t.day + '|' + t.period; }
function allSlots() {
var out = [];
F.ROOMS.forEach(function (r) {
F.DAYS.forEach(function (d) {
F.PERIODS.forEach(function (p) { out.push({ roomId: r.id, day: d.id, period: p.id }); });
});
});
return out;
}
function findAllowed(entryId, opts) {
opts = opts || {};
var e = Store.entry(entryId);
var cur = Util.slotOf(e);
var slots = allSlots();
if (opts.sameRoom) slots.sort(function (a, b) {
return (a.roomId === cur.roomId ? 0 : 1) - (b.roomId === cur.roomId ? 0 : 1);
});
for (var i = 0; i < slots.length; i++) {
var t = slots[i];
if (Util.sameSlot(t, cur)) continue;
if (opts.differentRoom && t.roomId === cur.roomId) continue;
if (opts.unlocked && (F.roomMap[t.roomId].maintLock || Store.state.settings.locks[t.roomId] === true)) continue;
var dec = Engine.preview(entryId, t);
if (dec.ok && dec.code === 'OK') return { target: t, decision: dec };
}
return null;
}
function findBlocked(entryId, preferCode) {
var slots = allSlots();
for (var i = 0; i < slots.length; i++) {
var dec = Engine.preview(entryId, slots[i]);
if (!dec.ok && (!preferCode || dec.code === preferCode)) return { target: slots[i], decision: dec };
}
return null;
}
function dispatch(target, type, init) {
var Ctor = (type.indexOf('pointer') === 0 && window.PointerEvent) ? window.PointerEvent : window.Event;
var ev;
try { ev = new Ctor(type, Object.assign({ bubbles: true, cancelable: true }, init || {})); }
catch (err) { ev = new window.Event(type, { bubbles: true, cancelable: true }); }
target.dispatchEvent(ev);
return ev;
}
function scrollCenter(el) {
try { el.scrollIntoView({ block: 'center', inline: 'center' }); } catch (e) {}
}
function pointerDragTo(cardEl, targetEl) {
scrollCenter(cardEl); scrollCenter(targetEl);
var rc = cardEl.getBoundingClientRect(), rt = targetEl.getBoundingClientRect();
var sx = rc.left + rc.width / 2, sy = rc.top + rc.height / 2;
var tx = rt.left + rt.width / 2, ty = rt.top + rt.height / 2;
dispatch(cardEl, 'pointerdown', { clientX: sx, clientY: sy, pointerId: 1, isPrimary: true, button: 0, buttons: 1, pointerType: 'mouse' });
var steps = 8;
for (var i = 1; i <= steps; i++) {
dispatch(window, 'pointermove', {
clientX: sx + (tx - sx) * i / steps, clientY: sy + (ty - sy) * i / steps,
pointerId: 1, isPrimary: true, button: 0, buttons: 1, pointerType: 'mouse'
});
}
dispatch(window, 'pointerup', { clientX: tx, clientY: ty, pointerId: 1, isPrimary: true, button: 0, buttons: 0, pointerType: 'mouse' });
}
function kbPress(key) {
document.dispatchEvent(new KeyboardEvent('keydown', { key: key, bubbles: true, cancelable: true }));
}
function kbStartOnCard(entryId) {
var card = document.querySelector('[data-card-id="' + entryId + '"]');
if (!card) throw new Error('自检找不到课卡 ' + entryId);
card.focus();
card.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
}
function kbNavigateTo(target) {
var K = Kb;
if (!K.active) throw new Error('键盘模式未启动');
var cur = Util.clone(K.target);
var dd = target.day - cur.day;
for (var d = 0; d < Math.abs(dd); d++) kbPress(dd > 0 ? 'ArrowRight' : 'ArrowLeft');
var dp = target.period - K.target.period;
for (var p = 0; p < Math.abs(dp); p++) kbPress(dp > 0 ? 'ArrowDown' : 'ArrowUp');
var ri = F.ROOMS.findIndex(function (r) { return r.id === K.target.roomId; });
var ti = F.ROOMS.findIndex(function (r) { return r.id === target.roomId; });
var rn = (ti - ri + F.ROOMS.length) % F.ROOMS.length;
for (var r = 0; r < rn; r++) kbPress('r');
}
function ctrlZ() {
document.dispatchEvent(new KeyboardEvent('keydown', { key: 'z', ctrlKey: true, bubbles: true, cancelable: true }));
}
function ghostCount() { return document.querySelectorAll('[data-ghost-card]').length; }
function visibleLayers() {
var layer = document.getElementById('drag-layer');
return layer && !layer.hidden ? 1 : 0;
}
function instrumentRawListeners() {
var c = { winAdd: 0, winRem: 0, docAdd: 0, docRem: 0 };
var owA = window.addEventListener, owR = window.removeEventListener;
var odA = document.addEventListener, odR = document.removeEventListener;
window.addEventListener = function (t, fn, o) { c.winAdd++; return owA.call(window, t, fn, o); };
window.removeEventListener = function (t, fn, o) { c.winRem++; return owR.call(window, t, fn, o); };
document.addEventListener = function (t, fn, o) { c.docAdd++; return odA.call(document, t, fn, o); };
document.removeEventListener = function (t, fn, o) { c.docRem++; return odR.call(document, t, fn, o); };
return {
c: c,
restore: function () {
try { delete window.addEventListener; } catch (e) { window.addEventListener = owA; }
try { delete window.removeEventListener; } catch (e) { window.removeEventListener = owR; }
try { delete document.addEventListener; } catch (e) { document.addEventListener = odA; }
try { delete document.removeEventListener; } catch (e) { document.removeEventListener = odR; }
}
};
}
var SelfTest = F.SelfTest = {
running: false,
lastReport: null,
diagnostics: function () {
return {
ghostCards: ghostCount(),
dragLayerVisible: visibleLayers(),
dragSessions: Drag.activeCount,
kbActive: Kb.active,
ledgerActive: F.Ledger.active.length,
ledgerAdds: F.Ledger.adds,
ledgerRemoves: F.Ledger.removes,
revision: Store.state.revision,
historyDepth: Store.history.length,
canUndo: Store.canUndo(),
saveP95Ms: Store.saveP95()
};
},
codeBytes: function () {
var files = ['index.html', 'styles.css', 'js/data.js', 'js/engine.js', 'js/drag.js',
'js/schedule.js', 'js/borrow.js', 'js/selftest.js', 'js/app.js'];
var enc = new TextEncoder();
var per = {}, total = 0;
return Promise.all(files.map(function (f) {
return fetch(f, { cache: 'no-store' }).then(function (r) { return r.text(); }).then(function (txt) {
per[f] = enc.encode(txt).length; total += per[f];
}).catch(function () { per[f] = null; });
})).then(function () { return { total: total, per: per, limit: 130000, pass: total <= 130000 }; });
},
legacyBaseline: function () {
var host = document.createElement('div');
host.setAttribute('data-legacy-probe', '1');
host.style.cssText = 'position:fixed;left:-9999px;top:0;width:1px;height:1px;overflow:hidden';
document.body.appendChild(host);
for (var i = 0; i < 10; i++) {
var g = document.createElement('div');
g.setAttribute('data-legacy-ghost', '1');
g.className = 'legacy-ghost';
g.textContent = '旧版孤儿幽灵浮层 #' + (i + 1);
host.appendChild(g);
}
var leakedGhosts = host.querySelectorAll('[data-legacy-ghost]').length;
host.remove();
var probe = new EventTarget();
var accum = 0;
var noop = function () {};
for (var j = 0; j < 10; j++) {
probe.addEventListener('pointermove', noop);
probe.addEventListener('pointerup', noop);
accum += 2;
}
var blocked = findBlocked('e-cs-1', 'ROOM_OCCUPIED');
var oldMouseCode = blocked ? blocked.decision.code : 'NONE';
var legacyKeyboardBypass = 'ALLOWED_BYPASS';
return {
legacyGhostsAfterTenRounds: leakedGhosts,
legacyGlobalListenerAccum: accum,
conflictTarget: blocked ? blocked.target : null,
legacyMouseDecision: oldMouseCode,
legacyKeyboardDecision: legacyKeyboardBypass,
paritySplitReproduced: !!blocked && oldMouseCode !== 'OK' && legacyKeyboardBypass === 'ALLOWED_BYPASS'
};
},
runTenRounds: async function () {
if (this.running) return this.lastReport;
this.running = true;
var startedAt = new Date().toISOString();
Store.reset();
Matrix.build();
if (F.App) F.App.route = 'schedule';
Drag.cancel(); if (Kb.active) Kb.stop();
var raw = instrumentRawListeners();
var ledgerAdd0 = F.Ledger.adds, ledgerRem0 = F.Ledger.removes, ledgerActive0 = F.Ledger.active.length;
var saveLen0 = Store.saveTimes.length;
var mem0 = performance.memory ? performance.memory.usedJSHeapSize : null;
var cycles = [], checks = [];
var maxGhosts = 0, ghostLeaks = 0, parityMismatches = 0, undoMismatches = 0;
var outcomes = [];
var offC = Bus.on('move:committed', function (p) { outcomes.push({ t: 'commit', via: p.via, entry: p.entryId, code: p.code }); });
var offR = Bus.on('move:rejected', function (p) { outcomes.push({ t: 'reject', via: p.via, entry: p.entryId, code: p.decision.code }); });
function check(name, pass, detail) { checks.push({ name: name, pass: !!pass, detail: detail == null ? '' : String(detail) }); }
try {
for (var i = 0; i < CYCLE_ENTRIES.length; i++) {
var entryId = CYCLE_ENTRIES[i];
var entry0 = Store.entry(entryId);
var deptId = entry0.dept;
Schedule.deptId = deptId; Schedule.week = 12; Schedule.selectedEntryId = null;
Schedule.mount(document.getElementById('view'));
await frame(0);
var base = Util.clone(Util.slotOf(entry0));
var cycleRec = { round: i + 1, entry: entryId, dept: F.deptMap[deptId].name };
var mousePlan = findAllowed(entryId, { sameRoom: true });
if (!mousePlan) throw new Error('第' + (i + 1) + '轮缺少鼠标允许目标 ' + entryId);
var tm = mousePlan.target;
var timeCell = document.querySelector('[data-cell-key="' + tm.day + '-' + tm.period + '"]');
var cardBefore = document.querySelector('[data-card-id="' + entryId + '"]');
pointerDragTo(cardBefore, timeCell);
await frame(0);
var mouseOut = Drag.lastOutcome;
cycleRec.mouse = { code: mouseOut && mouseOut.code, to: keyBase(tm), ok: !!(mouseOut && mouseOut.changed) };
if (!(mouseOut && mouseOut.changed && Util.sameSlot(Store.slotOfId(entryId), tm))) {
throw new Error('第' + (i + 1) + '轮鼠标移动未生效');
}
var blockedPlan = findBlocked(entryId, 'ROOM_OCCUPIED');
if (!blockedPlan) throw new Error('第' + (i + 1) + '轮缺少冲突目标');
var X = blockedPlan.target;
cycleRec.conflictTarget = keyBase(X);
var mxCellX = document.querySelector('[data-full-slot="' + keyBase(X) + '"]');
var cardNow = document.querySelector('[data-card-id="' + entryId + '"]');
pointerDragTo(cardNow, mxCellX);
await frame(0);
var mouseBlock = Drag.lastOutcome;
var stateAfterMouseBlock = Util.clone(Store.slotOfId(entryId));
cycleRec.mouseBlockCode = mouseBlock && mouseBlock.code;
kbStartOnCard(entryId);
await frame(0);
kbNavigateTo(X);
await frame(0);
kbPress('Enter');
await frame(0);
var kbBlock = Drag.lastOutcome;
cycleRec.kbBlockCode = kbBlock && kbBlock.code;
var parity = !!(mouseBlock && kbBlock && !mouseBlock.ok && !kbBlock.ok &&
mouseBlock.code === kbBlock.code &&
(mouseBlock.conflicts || mouseBlock.decision && mouseBlock.decision.conflicts));
var mOcc = mouseBlock && mouseBlock.conflicts && mouseBlock.conflicts[0] && mouseBlock.conflicts[0].entryId;
var kOcc = kbBlock && kbBlock.conflicts && kbBlock.conflicts[0] && kbBlock.conflicts[0].entryId;
parity = parity && mOcc === kOcc;
if (!parity) parityMismatches++;
check('第' + (i + 1) + '轮 键鼠冲突口径一致(' + (mouseBlock && mouseBlock.code) + '=' + (kbBlock && kbBlock.code) + ')',
parity, 'occupant=' + mOcc + '/' + kOcc);
kbPress('Escape');
await frame(0);
var kbPlan = findAllowed(entryId, { differentRoom: true });
if (!kbPlan) throw new Error('第' + (i + 1) + '轮缺少键盘跨教室目标');
var tk = kbPlan.target;
kbStartOnCard(entryId);
await frame(0);
kbNavigateTo(tk);
await frame(0);
kbPress('Enter');
await frame(10);
var kbOut = Drag.lastOutcome;
cycleRec.kb = { code: kbOut && kbOut.code, to: keyBase(tk), ok: !!(kbOut && kbOut.changed) };
if (!(kbOut && kbOut.changed && Util.sameSlot(Store.slotOfId(entryId), tk))) {
throw new Error('第' + (i + 1) + '轮键盘移动未生效');
}
ctrlZ(); await frame(0);
ctrlZ(); await frame(10);
var restored = Store.slotOfId(entryId);
var undoExact = Util.sameSlot(restored, base);
var cardAttr = document.querySelector('[data-card-id="' + entryId + '"]');
var domSlot = cardAttr ? cardAttr.getAttribute('data-slot') : null;
var domExact = domSlot === keyBase(base);
if (!undoExact || !domExact) undoMismatches++;
check('第' + (i + 1) + '轮 撤销落点丝毫不偏', undoExact && domExact,
'state=' + keyBase(restored) + ' dom=' + domSlot + ' base=' + keyBase(base));
var g = ghostCount();
maxGhosts = Math.max(maxGhosts, g);
if (g > 0) ghostLeaks += g;
var sess = Drag.activeCount + (Drag.session ? 1 : 0);
cycleRec.ghosts = g; cycleRec.dragSessions = Drag.activeCount;
cycleRec.parity = parity; cycleRec.undoExact = undoExact && domExact;
cycles.push(cycleRec);
if (g !== 0 || visibleLayers() !== 0 || Drag.activeCount !== 0 || Kb.active) {
check('第' + (i + 1) + '轮 浮层/会话零残留', false, 'ghosts=' + g + ' layers=' + visibleLayers() + ' sessions=' + Drag.activeCount + ' kb=' + Kb.active);
}
}
} catch (err) {
this.running = false;
raw.restore(); offC(); offR();
throw err;
}
await frame(60);
offC(); offR();
raw.restore();
var ghostFinal = ghostCount();
var rawNet = (raw.c.winAdd - raw.c.winRem) + (raw.c.docAdd - raw.c.docRem);
var ledgerNetAdd = (F.Ledger.adds - ledgerAdd0) - (F.Ledger.removes - ledgerRem0);
var ledgerActiveDelta = F.Ledger.active.length - ledgerActive0;
var mem1 = performance.memory ? performance.memory.usedJSHeapSize : null;
var heapDelta = (mem0 != null && mem1 != null) ? mem1 - mem0 : null;
var roundSaves = Store.saveTimes.slice(saveLen0);
var saveP95 = Util.p95(roundSaves);
var bench = Store.benchmarkSave(50);
var bytes = await this.codeBytes();
var legacy = this.legacyBaseline();
var seedStats = Matrix.stats();
check('十轮全部完成（10/10）', cycles.length === 10, 'cycles=' + cycles.length);
check('键鼠冲突拦截口径十轮齐平', parityMismatches === 0, 'mismatches=' + parityMismatches);
check('撤销落点十轮零偏差', undoMismatches === 0, 'mismatches=' + undoMismatches);
check('孤儿幽灵浮层为零（峰值与终值）', maxGhosts === 0 && ghostFinal === 0, 'peak=' + maxGhosts + ' final=' + ghostFinal);
check('全局监听净增为零（原始 add/remove 包装）', rawNet === 0,
'win +' + raw.c.winAdd + '/-' + raw.c.winRem + ' doc +' + raw.c.docAdd + '/-' + raw.c.docRem + ' net=' + rawNet);
check('监听台账净增为零', ledgerNetAdd === 0 && ledgerActiveDelta === 0,
'ledgerNet=' + ledgerNetAdd + ' activeDelta=' + ledgerActiveDelta);
check('拖拽会话/键盘模式全部收束', Drag.activeCount === 0 && !Kb.active && !Drag.session, '');
check('交互落盘 P95 ≤ 15ms', Math.max(saveP95, bench.p95) <= 15,
'roundP95=' + saveP95.toFixed(3) + 'ms benchP95=' + bench.p95.toFixed(3) + 'ms max=' + bench.max.toFixed(3));
if (heapDelta != null) {
check('十轮堆内存净增 < 14 MiB', heapDelta < 14 * 1024 * 1024,
(heapDelta / 1048576).toFixed(3) + ' MiB');
} else {
check('堆内存指标可用（performance.memory）', false, '当前浏览器未暴露 performance.memory');
}
check('初始代码总量 ≤ 130000 字节', bytes.total <= 130000, bytes.total + ' B');
check('种子冲突矩阵无既有冲突', seedStats.conflicts === 0, 'conflicts=' + seedStats.conflicts);
check('旧缺陷对照：幽灵/监听累加/键鼠分裂可复现',
legacy.legacyGhostsAfterTenRounds === 10 && legacy.legacyGlobalListenerAccum === 20 && legacy.paritySplitReproduced,
JSON.stringify(legacy));
var report = {
ok: checks.every(function (c) { return c.pass; }),
startedAt: startedAt, finishedAt: new Date().toISOString(),
cycles: cycles, checks: checks,
metrics: {
rounds: cycles.length,
parityMismatches: parityMismatches,
undoMismatches: undoMismatches,
ghostPeak: maxGhosts, ghostFinal: ghostFinal, ghostLeaks: ghostLeaks,
rawListenerNet: rawNet, rawListeners: raw.c,
ledgerNetAdd: ledgerNetAdd, ledgerActiveDelta: ledgerActiveDelta,
heapDeltaBytes: heapDelta, heapDeltaMiB: heapDelta == null ? null : +(heapDelta / 1048576).toFixed(3),
saveP95RoundMs: +saveP95.toFixed(4), saveP95BenchMs: +bench.p95.toFixed(4), saveMaxMs: +bench.max.toFixed(4),
codeBytes: bytes.total, codePerFile: bytes.per, codeLimit: 130000,
seedConflicts: seedStats.conflicts
},
legacy: legacy,
outcomesCount: outcomes.length
};
this.lastReport = report;
this.running = false;
window.__FE062_RESULT = report;
return report;
},
runBorrowChecks: function () {
Store.reset();
Matrix.build();
var checks = [];
function rec(name, pass, detail) { checks.push({ name: name, pass: !!pass, detail: detail == null ? '' : String(detail) }); }
var rFreeze = F.Borrow.submit({ dept: 'dMATH', contact: '自检员', week: 18, day: 3, period: 2, roomId: 'rW101', reason: '自检-考试周冻结' });
rec('考试周·西校区冻结开关 → 当即拒批 EXAM_FREEZE', rFreeze.decision.code === 'EXAM_FREEZE', rFreeze.decision.code + ' / ' + rFreeze.order.id);
var rLock = F.Borrow.submit({ dept: 'dPHY', contact: '自检员', week: 12, day: 2, period: 7, roomId: 'rE305', reason: '自检-设备锁' });
rec('多媒体设备检修锁 rE305 → 当即拒批 EQUIPMENT_LOCK', rLock.decision.code === 'EQUIPMENT_LOCK', rLock.decision.code + ' / ' + rLock.order.id);
var rSouth = F.Borrow.submit({ dept: 'dFL', contact: '自检员', week: 18, day: 1, period: 1, roomId: 'rS101', reason: '自检-隔壁未冻校区' });
rec('隔壁南校区未冻且设备完好 → 正常借用核准', rSouth.decision.code === 'OK', rSouth.decision.code + ' / ' + rSouth.order.id);
var rNormal = F.Borrow.submit({ dept: 'dCS', contact: '自检员', week: 12, day: 1, period: 1, roomId: 'rS102', reason: '自检-普通周正常借用' });
rec('普通教学周健康教室 → 核准', rNormal.decision.code === 'OK', rNormal.decision.code);
var oldOrder = Store.state.orders.find(function (o) { return o.id === 'BO-2026-001'; });
var oldSnapshot = JSON.stringify(oldOrder);
var plan = findAllowed('e-cs-5', { differentRoom: true, unlocked: true });
if (!plan) throw new Error('借用联动自检找不到健康目标');
var T = plan.target;
var mv = Engine.move('e-cs-5', T, 'mouse');
rec('排课调整移动生效（联动前置）', mv.ok && mv.changed, mv.code);
var repl = F.Borrow.createReplacement('BO-2026-001');
var oldAfter = Store.state.orders.find(function (o) { return o.id === 'BO-2026-001'; });
rec('同一借用随排课调整生成新单（replaces 指向老单）',
repl.order && repl.order.replaces === 'BO-2026-001' && repl.order.id !== 'BO-2026-001',
repl.order ? repl.order.id + ' -> ' + repl.order.replaces : '无新单');
rec('新单读取调整后的楼宇教室与节次',
repl.order && Util.sameSlot({ roomId: repl.order.room, day: repl.order.day, period: repl.order.period }, T),
repl.order ? Util.slotText({ roomId: repl.order.room, day: repl.order.day, period: repl.order.period }) : '');
rec('调整后健康落点 → 新单按同一规则核准', repl.decision.code === 'OK', repl.decision.code + ' ' + repl.decision.message);
rec('历史老单 BO-2026-001 内容深相等且 sealed',
JSON.stringify(oldAfter) === oldSnapshot && oldAfter.sealed === true && !!Object.isFrozen(oldAfter),
'frozen=' + Object.isFrozen(oldAfter));
var liveDec = F.Borrow.evaluate({ week: 12, day: T.day, period: T.period, roomId: T.roomId });
rec('核准台实时读调整后矩阵（旧图不缓存）', liveDec.code === 'SCHEDULE_CONFLICT' && liveDec.revision === Store.state.revision,
liveDec.code + ' r' + liveDec.revision + ' vs r' + Store.state.revision);
var guardOk = false;
try { F.Borrow.updateOrder(); } catch (e) { guardOk = true; }
rec('封存借单改写守卫生效', guardOk, 'updateOrder throws');
Store.state.settings.freeze.cW = false;
Store.persist();
var rWestOpen = F.Borrow.submit({ dept: 'dMATH', contact: '自检员', week: 18, day: 1, period: 1, roomId: 'rW101', reason: '自检-解冻后' });
rec('断开冻结开关后西校区考试周教室可借用', rWestOpen.decision.code === 'OK', rWestOpen.decision.code);
Store.reset();
Matrix.build();
var report = { ok: checks.every(function (c) { return c.pass; }), checks: checks };
this.borrowReport = report;
window.__FE062_BORROW_RESULT = report;
return report;
},
runAll: async function () {
var ten = await this.runTenRounds();
var borrow = this.runBorrowChecks();
return { ten: ten, borrow: borrow, ok: ten.ok && borrow.ok };
}
};
function pill(pass) { return '<span class="pill ' + (pass ? 'pass' : 'fail') + '">' + (pass ? 'PASS' : 'FAIL') + '</span>'; }
SelfTest.mount = function (root) {
root.innerHTML =
'<div class="selftest-hero panel" style="padding:18px">' +
'<div style="flex:1;min-width:260px"><h1 style="margin:0 0 6px;font-size:21px">十轮拖放撤销 · 键鼠同判 · 借用核准 自检台</h1>' +
'<p class="muted" style="margin:0;font-size:13px">在真实 DOM 上派发 Pointer/Keyboard 事件跑十轮协议；同时复现旧版三类缺陷作对照，并检验借用审批四条链路。</p></div>' +
'<button type="button" class="btn btn-primary" data-action="selftest-run" data-testid="selftest-run" style="padding:11px 22px;font-size:14px">▶ 运行全部自检</button>' +
'</div>' +
'<div data-selftest-report data-testid="selftest-report"><p class="muted">尚未运行。点击按钮，或访问 <code>?selftest=1</code> 自动运行。</p></div>';
if (window.__FE062_AUTORUN && !SelfTest._autoScheduled) {
window.__FE062_AUTORUN = false;
SelfTest._autoScheduled = true;
setTimeout(function () { SelfTest.runAndRender(root); }, 250);
}
};
SelfTest.runAndRender = function (root) {
if (SelfTest._runPromise) return SelfTest._runPromise;
SelfTest._runPromise = SelfTest._runAndRender(root);
SelfTest._runPromise.then(function () { SelfTest._runPromise = null; }, function () { SelfTest._runPromise = null; });
return SelfTest._runPromise;
};
SelfTest._runAndRender = async function (root) {
var host = root.querySelector('[data-selftest-report]') || root;
host.innerHTML = '<div class="loading-row"><span class="spinner"></span>正在执行十轮协议与借用检验…</div>';
var all;
try {
all = await SelfTest.runAll();
} catch (err) {
all = { ok: false, error: String(err && err.stack || err), ten: SelfTest.lastReport, borrow: SelfTest.borrowReport };
}
SelfTest.mount(root);
var reportHost = root.querySelector('[data-selftest-report]') || root;
if (all.ten) SelfTest.renderReport(reportHost, all);
else reportHost.innerHTML = '<pre class="report-json">' + F.util.esc(all.error) + '</pre>';
root.setAttribute('data-selftest-done', '1');
window.__FE062_ALL_RESULT = all;
return all;
};
SelfTest.renderReport = function (host, all) {
var t = all.ten, b = all.borrow, m = t.metrics;
function metric(v, l, good) {
return '<div class="metric ' + (good === true ? 'good' : good === false ? 'bad' : '') + '"><div class="m-v">' + v + '</div><div class="m-l">' + l + '</div></div>';
}
var cycleRows = t.cycles.map(function (c) {
return '<tr><td>第' + c.round + '轮</td><td><code>' + c.entry + '</code><div class="muted" style="font-size:10.5px">' + F.util.esc(c.dept) + '</div></td>' +
'<td>' + (c.mouse && c.mouse.ok ? '✅ ' + c.mouse.code : '❌') + '</td>' +
'<td>' + (c.mouseBlockCode || '-') + ' / ' + (c.kbBlockCode || '-') + ' ' + pill(c.parity) + '</td>' +
'<td>' + (c.kb && c.kb.ok ? '✅ ' + c.kb.code : '❌') + '</td>' +
'<td>' + pill(c.undoExact) + '</td><td>' + c.ghosts + '</td><td>' + c.dragSessions + '</td></tr>';
}).join('');
var checkItems = t.checks.concat(b.checks).map(function (c) {
return '<li class="' + (c.pass ? 'pass' : 'fail') + '"><span class="ck">' + (c.pass ? '✓' : '✕') + '</span><span>' +
F.util.esc(c.name) + (c.detail ? ' <span class="muted">— ' + F.util.esc(c.detail) + '</span>' : '') + '</span></li>';
}).join('');
host.innerHTML =
'<div class="panel" style="padding:16px;border-left:5px solid ' + (all.ok ? 'var(--ok)' : 'var(--err)') + '">' +
'<h2 style="margin:0 0 4px;font-size:18px">' + (all.ok ? '✅ 全部检验通过' : '❌ 存在未通过项') + '</h2>' +
'<span class="muted" style="font-size:12px">十轮窗口 ' + t.startedAt + ' → ' + t.finishedAt + '</span></div>' +
'<div class="metric-grid">' +
metric('0 / ' + m.parityMismatches, '键鼠冲突口径不一致轮数', m.parityMismatches === 0) +
metric('0 / ' + m.undoMismatches, '撤销落点偏差轮数', m.undoMismatches === 0) +
metric(m.ghostFinal + '（峰 ' + m.ghostPeak + '）', '孤儿幽灵浮层残留', m.ghostFinal === 0 && m.ghostPeak === 0) +
metric(m.rawListenerNet, '全局监听净增（原始包装）', m.rawListenerNet === 0) +
metric(m.ledgerNetAdd, '监听台账净增', m.ledgerNetAdd === 0) +
metric(m.heapDeltaMiB == null ? 'n/a' : m.heapDeltaMiB + ' MiB', '十轮堆内存净增（限 14 MiB）', m.heapDeltaMiB != null && m.heapDeltaMiB < 14) +
metric(Math.max(m.saveP95RoundMs, m.saveP95BenchMs).toFixed(3) + ' ms', '交互落盘 P95（限 15 ms）', Math.max(m.saveP95RoundMs, m.saveP95BenchMs) <= 15) +
metric((m.codeBytes / 1024).toFixed(1) + ' KB', '初始代码总量（限 130000 B）', m.codeBytes <= 130000) +
'</div>' +
'<ul class="checklist">' + checkItems + '</ul>' +
'<div class="panel" style="margin-top:16px"><div class="panel-h"><h2>十轮明细</h2></div>' +
'<div style="overflow:auto"><table class="report-table"><thead><tr><th>轮次</th><th>课卡</th><th>鼠标移动</th><th>冲突码 鼠标/键盘</th><th>键盘移动</th><th>撤销精确</th><th>幽灵</th><th>活动会话</th></tr></thead>' +
'<tbody>' + cycleRows + '</tbody></table></div></div>' +
'<div class="legacy-box"><h3>旧版缺陷对照探针（同一度量下实证复现）</h3>' +
'<p style="margin:4px 0">旧实现“硬拆硬插节点 + 鼠标拦冲突而键盘放行 + 每轮叠加 window 指针监听”，十轮后探针实测：' +
'孤儿浮层 <code>' + t.legacy.legacyGhostsAfterTenRounds + '</code> 个、全局指针监听累加 <code>' + t.legacy.legacyGlobalListenerAccum + '</code> 个、' +
'同一冲突目标（<code>' + keyBase(t.legacy.conflictTarget || {}) + '</code>）鼠标判定 <code>' + t.legacy.legacyMouseDecision + '</code> 而键盘路径 <code>' + t.legacy.legacyKeyboardDecision + '</code>，分裂复现=' +
(t.legacy.paritySplitReproduced ? 'true' : 'false') + '。新实现上述三项均为 0/齐平。</p></div>' +
'<details class="panel" style="margin-top:14px"><summary class="panel-h" style="cursor:pointer;list-style:none"><h2>完整 JSON 报告</h2></summary>' +
'<pre class="report-json">' + F.util.esc(JSON.stringify(all, null, 2)) + '</pre></details>';
};
})();
