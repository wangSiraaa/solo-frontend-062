(function () {
'use strict';
var F = window.FE;
var Util = F.util, Ledger = F.Ledger, Engine = F.Engine, Bus = F.Bus;
var DRAG_THRESHOLD = 5;
var Drag = F.Drag = {
session: null,
activeCount: 0,
lastOutcome: null,
suppressCardClickUntil: 0,
_inited: false,
init: function () {
if (this._inited) return;
this._inited = true;
var view = document.getElementById('view');
Ledger.add(view, 'pointerdown', this._onPointerDown.bind(this));
Ledger.add(view, 'keydown', Kb._onCardKeydown.bind(Kb));
Ledger.add(window, 'blur', function () { Drag.cancel(); });
Ledger.add(document, 'visibilitychange', function () {
if (document.hidden) Drag.cancel();
});
Bus.on('store:reset', function () { Drag.cancel(); F.Kb.stop && F.Kb.stop(); });
},
_onPointerDown: function (e) {
if (e.button !== undefined && e.pointerType === 'mouse' && e.button !== 0) return;
var card = e.target.closest ? e.target.closest('[data-card-id]') : null;
if (!card) return;
if (this.session) this.cancel();
var id = card.getAttribute('data-card-id');
var entry = F.Store.entry(id);
if (!entry) return;
e.preventDefault();
var S = {
entryId: id, cardEl: card,
startX: e.clientX, startY: e.clientY, x: e.clientX, y: e.clientY,
pointerId: e.pointerId, armed: false, disposed: false,
ghost: null, hoverEl: null, hoverKey: null, cache: {},
disposers: []
};
this.session = S;
this.activeCount++;
S.disposers.push(Ledger.add(window, 'pointermove', function (ev) { Drag._onMove(ev); }));
S.disposers.push(Ledger.add(window, 'pointerup', function (ev) { Drag._onUp(ev); }));
S.disposers.push(Ledger.add(window, 'pointercancel', function () { Drag.cancel(); }));
},
_arm: function (S) {
S.armed = true;
var entry = F.Store.entry(S.entryId);
var layer = document.getElementById('drag-layer');
var g = document.createElement('div');
g.className = 'fe-ghost';
g.setAttribute('data-ghost-card', '1');
g.setAttribute('aria-hidden', 'true');
g.style.setProperty('--gc', F.deptMap[entry.dept].color);
g.innerHTML = '<span class="g-name"></span><span class="g-sub"></span><span class="g-verdict"></span>';
g.querySelector('.g-name').textContent = entry.course;
g.querySelector('.g-sub').textContent =
F.deptMap[entry.dept].name + ' · ' + entry.teacher + '<br>' + Util.slotText(Util.slotOf(entry));
layer.appendChild(g);
layer.hidden = false;
S.ghost = g;
S.cardEl.classList.add('drag-source');
document.body.classList.add('drag-active');
this._placeGhost(S);
this._setStatus('拖动中：松开到高亮格提交；红格为冲突，不会落位', null);
},
_placeGhost: function (S) {
if (!S.ghost) return;
var w = S.ghost.offsetWidth || 218;
var x = Math.min(S.x + 14, window.innerWidth - w - 8);
var y = Math.min(S.y + 14, window.innerHeight - 90);
S.ghost.style.transform = 'translate(' + Math.max(6, x) + 'px,' + Math.max(6, y) + 'px) rotate(-1.2deg)';
},
_onMove: function (e) {
var S = this.session;
if (!S || S.disposed) return;
S.x = e.clientX; S.y = e.clientY;
if (!S.armed) {
if (Math.hypot(S.x - S.startX, S.y - S.startY) < DRAG_THRESHOLD) return;
this._arm(S);
}
this._placeGhost(S);
var target = this._hitTarget(S.x, S.y);
this._setHover(S, target);
},
_hitTarget: function (x, y) {
var el = document.elementFromPoint(x, y);
if (!el || !el.closest) return null;
var cell = el.closest('[data-drop-target]');
if (!cell) return null;
return this._targetFromCell(cell, this.session);
},
_targetFromCell: function (cell, S) {
var roomId = cell.getAttribute('data-room-id');
if (!roomId && S) { var en = F.Store.entry(S.entryId); roomId = en ? en.room : null; }
return {
cell: cell,
roomId: roomId,
day: +cell.getAttribute('data-day'),
period: +cell.getAttribute('data-period')
};
},
_setHover: function (S, target) {
var key = target ? (target.roomId + '|' + target.day + '|' + target.period) : null;
if (key === S.hoverKey) return;
this._clearHover(S);
S.hoverKey = key;
S.hoverEl = target ? target.cell : null;
if (!target) {
if (S.ghost) { S.ghost.className = 'fe-ghost'; var v0 = S.ghost.querySelector('.g-verdict'); if (v0) v0.textContent = ''; }
this._setStatus('拖到网格时段格或下方冲突矩阵的教室格', null);
return;
}
var dec = S.cache[key] || (S.cache[key] = Engine.preview(S.entryId, target));
target.cell.classList.add('cell-hover');
target.cell.classList.add(dec.ok ? 'drop-ok' : 'drop-bad');
if (S.ghost) {
S.ghost.className = 'fe-ghost ' + (dec.ok ? 'ghost-ok' : 'ghost-bad');
var v = S.ghost.querySelector('.g-verdict');
if (v) v.textContent = dec.ok ? ('✓ ' + (dec.code === 'SAME' ? '原时段' : '可落位')) : ('✕ ' + dec.code);
}
this._setStatus(dec.message, dec.ok ? 'ok' : 'bad');
},
_clearHover: function (S) {
if (S.hoverEl) S.hoverEl.classList.remove('cell-hover', 'drop-ok', 'drop-bad');
var all = document.querySelectorAll('.drop-ok,.drop-bad,.cell-hover');
for (var i = 0; i < all.length; i++) all[i].classList.remove('drop-ok', 'drop-bad', 'cell-hover');
S.hoverEl = null;
},
_onUp: function (e) {
var S = this.session;
if (!S || S.disposed) return;
S.x = e.clientX; S.y = e.clientY;
if (!S.armed) { this._dispose(S); return; }
var target = this._hitTarget(S.x, S.y);
var outcome = null;
if (target) {
var t = this._targetFromCell(target.cell, S);
outcome = Engine.move(S.entryId, t, 'mouse');
this.lastOutcome = outcome;
if (!outcome.ok) {
F.UI && F.UI.toast(outcome.message, 'err');
this._flashBlocked(target.cell);
} else if (outcome.changed) {
F.UI && F.UI.toast('已移动（鼠标）：' + outcome.message, 'ok');
}
} else {
F.UI && F.UI.toast('未落到有效格，已原位保留', 'warn');
}
this.suppressCardClickUntil = performance.now() + 350;
this._dispose(S);
},
_flashBlocked: function (cell) {
if (!cell) return;
cell.classList.add('drop-bad');
setTimeout(function () { cell.classList.remove('drop-bad'); }, 420);
},
_dispose: function (S) {
if (!S || S.disposed) return;
S.disposed = true;
S.disposers.forEach(function (d) { try { d(); } catch (err) {} });
S.disposers = [];
this._clearHover(S);
if (S.ghost && S.ghost.parentNode) S.ghost.parentNode.removeChild(S.ghost);
S.ghost = null;
var layer = document.getElementById('drag-layer');
if (layer) { layer.hidden = true; layer.innerHTML = ''; }
if (S.cardEl) S.cardEl.classList.remove('drag-source');
document.body.classList.remove('drag-active');
if (this.session === S) this.session = null;
this.activeCount = Math.max(0, this.activeCount - 1);
this._setStatus('就绪：拖课卡跨时段/跨教室；或聚焦课卡按 Enter 走键盘搬移', null);
},
cancel: function () { if (this.session) this._dispose(this.session); },
_setStatus: function (text, kind) {
var bar = document.querySelector('[data-drag-status]');
if (bar) bar.innerHTML = '<span class="verdict ' + (kind || '') + '"></span><span></span>';
if (bar) {
var v = bar.querySelector('.verdict'), s = bar.querySelectorAll('span')[1];
if (kind) v.textContent = kind === 'ok' ? '● 可提交' : '● 冲突拒止';
if (s) s.textContent = text;
}
var live = document.getElementById('live-region');
if (live) live.textContent = text;
}
};
var Kb = F.Kb = {
active: false,
entryId: null,
target: null,
origin: null,
cursorEls: [],
lastDecision: null,
_onCardKeydown: function (e) {
var card = e.target.closest ? e.target.closest('[data-card-id]') : null;
if (!card) return;
if (Kb.active) return;
if (e.key === 'Enter' || e.key === ' ' || e.key === 'Spacebar') {
e.preventDefault();
e.stopPropagation();
this.start(card.getAttribute('data-card-id'));
}
},
start: function (entryId) {
Drag.cancel();
var entry = F.Store.entry(entryId);
if (!entry) return false;
this.active = true;
this.entryId = entryId;
this.origin = Util.slotOf(entry);
this.target = Util.clone(this.origin);
this.lastDecision = Engine.preview(entryId, this.target);
this.paint();
var card = document.querySelector('[data-card-id="' + entryId + '"]');
if (card && card.focus) card.focus();
F.UI && F.UI.announce('进入键盘搬移：' + Util.slotText(this.target) + '。方向键改时段，R 切换教室，Enter 确认，Esc 取消。');
Bus.emit('kb:start', { entryId: entryId, target: this.target });
return true;
},
handleKey: function (e) {
if (!this.active) return false;
var k = e.key;
var moved = false;
if (k === 'Escape') { e.preventDefault(); this.cancel(); return true; }
if (k === 'Tab') { this.stop(); return false; }
if (k === 'Enter' || k === ' ' || k === 'Spacebar') {
e.preventDefault();
this.commit();
return true;
}
if (k === 'ArrowLeft') { this.target.day = Util.clamp(this.target.day - 1, 1, 5); moved = true; }
else if (k === 'ArrowRight') { this.target.day = Util.clamp(this.target.day + 1, 1, 5); moved = true; }
else if (k === 'ArrowUp') { this.target.period = Util.clamp(this.target.period - 1, 1, 8); moved = true; }
else if (k === 'ArrowDown') { this.target.period = Util.clamp(this.target.period + 1, 1, 8); moved = true; }
else if (k === 'r' || k === 'R') {
var self = this;
var idx = F.ROOMS.findIndex(function (r) { return r.id === self.target.roomId; });
this.target.roomId = F.ROOMS[(idx + 1) % F.ROOMS.length].id;
moved = true;
}
if (moved) {
e.preventDefault();
this.lastDecision = Engine.preview(this.entryId, this.target);
this.paint();
F.UI && F.UI.announce(this.lastDecision.message);
return true;
}
return false;
},
commit: function () {
var outcome = Engine.move(this.entryId, this.target, 'keyboard');
Drag.lastOutcome = outcome;
if (outcome.ok && outcome.changed) {
var id = this.entryId;
this.stop();
F.UI && F.UI.toast('已移动（键盘）：' + outcome.message, 'ok');
setTimeout(function () { F.Schedule && F.Schedule.focusCard && F.Schedule.focusCard(id); }, 0);
} else if (outcome.ok && outcome.code === 'SAME') {
F.UI && F.UI.announce('目标仍是原时段，未产生移动。');
} else {
this.lastDecision = outcome;
this.paint();
F.UI && F.UI.toast(outcome.message, 'err');
F.UI && F.UI.announce('冲突拒止：' + outcome.message + '。可换目标或按 Esc 取消。');
}
return outcome;
},
paint: function () {
this.clearCursor();
var sel = '[data-cell-key="' + this.target.day + '-' + this.target.period + '"]';
var timeCell = document.querySelector(sel);
var fullSel = '[data-full-slot="' + this.target.roomId + '|' + this.target.day + '|' + this.target.period + '"]';
var mxCell = document.querySelector(fullSel);
this.cursorEls = [];
[timeCell, mxCell].forEach(function (el) {
if (!el) return;
el.classList.add('kb-cursor');
if (this.lastDecision && !this.lastDecision.ok) el.classList.add('kb-target-bad');
this.cursorEls.push(el);
}, this);
var bar = document.querySelector('[data-drag-status]');
if (bar) {
var bad = this.lastDecision && !this.lastDecision.ok;
bar.innerHTML = '<span class="verdict ' + (bad ? 'bad' : 'ok') + '">键盘移动模式</span><span>目标：<b>' +
Util.esc(Util.slotText(this.target)) + '</b>　←→ 星期 · ↑↓ 节次 · R 换教室(跨校区) · Enter 确认 · Esc 取消' +
(bad ? '　<b style="color:var(--err)">' + Util.esc(this.lastDecision.message) + '</b>' : '') + '</span>';
}
var live = document.getElementById('live-region');
if (live) live.textContent = '键盘目标 ' + Util.slotText(this.target) + (this.lastDecision && !this.lastDecision.ok ? '，冲突：' + this.lastDecision.message : '，可提交');
},
clearCursor: function () {
var old = document.querySelectorAll('.kb-cursor');
for (var i = 0; i < old.length; i++) old[i].classList.remove('kb-cursor', 'kb-target-bad');
this.cursorEls = [];
},
stop: function () {
this.clearCursor();
this.active = false; this.entryId = null; this.target = null; this.origin = null; this.lastDecision = null;
Drag._setStatus('就绪：拖课卡跨时段/跨教室；或聚焦课卡按 Enter 走键盘搬移', null);
Bus.emit('kb:stop');
},
cancel: function () {
var id = this.entryId;
this.stop();
F.UI && F.UI.announce('已取消键盘搬移，课卡留在原位。');
if (id && F.Schedule && F.Schedule.focusCard) F.Schedule.focusCard(id);
}
};
})();
