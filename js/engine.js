(function () {
'use strict';
var F = window.FE = window.FE || {};
var Util = F.util = {
clone: function (o) { return JSON.parse(JSON.stringify(o)); },
clamp: function (v, lo, hi) { return Math.max(lo, Math.min(hi, v)); },
pad: function (n) { return (n < 10 ? '0' : '') + n; },
slotKey: function (room, day, period) { return room + '|' + day + '|' + period; },
slotOf: function (e) { return { roomId: e.room, day: e.day, period: e.period }; },
sameSlot: function (a, b) { return a.roomId === b.roomId && a.day === b.day && a.period === b.period; },
weeksOverlap: function (wa, wb) { return wa[0] <= wb[1] && wb[0] <= wa[1]; },
weekActive: function (weeks, w) { return weeks[0] <= w && w <= weeks[1]; },
p95: function (arr) {
if (!arr.length) return 0;
var s = arr.slice().sort(function (a, b) { return a - b; });
var idx = Math.min(s.length - 1, Math.ceil(s.length * 0.95) - 1);
return s[Math.max(0, idx)];
},
esc: function (s) {
return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
});
},
roomLabel: function (roomId) {
var r = F.roomMap[roomId];
return r ? F.campusMap[r.campus].name + '·' + r.building + r.name : roomId;
},
slotText: function (t) {
var d = F.DAYS[t.day - 1] ? F.DAYS[t.day - 1].label : ('周' + t.day);
var p = F.PERIODS[t.period - 1] ? F.PERIODS[t.period - 1].label : ('第' + t.period + '节');
return Util.roomLabel(t.roomId) + ' ' + d + ' ' + p;
}
};
var Bus = F.Bus = {
_m: {},
on: function (ev, fn) { (this._m[ev] = this._m[ev] || []).push(fn); return function () { Bus.off(ev, fn); }; },
off: function (ev, fn) { var a = this._m[ev]; if (a) { var i = a.indexOf(fn); if (i >= 0) a.splice(i, 1); } },
emit: function (ev, payload) { (this._m[ev] || []).slice().forEach(function (fn) { try { fn(payload); } catch (err) { console.error('[bus]', ev, err); } }); }
};
var Ledger = F.Ledger = {
adds: 0, removes: 0,
active: [],
add: function (target, type, fn, opts) {
target.addEventListener(type, fn, opts);
this.adds++;
var rec = { target: target, type: type, fn: fn, opts: opts };
this.active.push(rec);
return function dispose() { Ledger.remove(rec); };
},
remove: function (rec) {
var i = this.active.indexOf(rec);
if (i < 0) return;
this.active.splice(i, 1);
try { rec.target.removeEventListener(rec.type, rec.fn, rec.opts); } catch (e) {}
this.removes++;
},
resetCounters: function () { this.adds = 0; this.removes = 0; }
};
var SAVE_KEY = 'fe062.state.v2';
var Store = F.Store = {
state: null,
history: [],
hIndex: -1,
saveTimes: [],
memoryOnly: false,
init: function () {
var saved = null;
try { saved = JSON.parse(localStorage.getItem(SAVE_KEY) || 'null'); } catch (e) { saved = null; }
if (saved && saved.v === 2 && Array.isArray(saved.entries) && saved.entries.length) {
this.state = {
entries: saved.entries,
orders: saved.orders || Util.clone(F.SEED_ORDERS),
settings: saved.settings || Util.clone(F.DEFAULT_SETTINGS),
seq: saved.seq || 2026004,
orderSeq: saved.orderSeq || (saved.orders ? saved.orders.length : 4),
revision: saved.revision || 0
};
} else {
this.state = {
entries: Util.clone(F.SEED_ENTRIES),
orders: Util.clone(F.SEED_ORDERS),
settings: Util.clone(F.DEFAULT_SETTINGS),
seq: 2026004,
orderSeq: F.SEED_ORDERS.length,
revision: 0
};
}
if (!this.state.settings.locks) this.state.settings.locks = Util.clone(F.DEFAULT_SETTINGS.locks);
F.ROOMS.forEach(function (r) {
var ov = this.state.settings.locks[r.id];
r.maintLock = (ov !== undefined) ? !!ov : !!F.SEED_ROOM_LOCKS[r.id];
}, this);
this.history = []; this.hIndex = -1; this.saveTimes = [];
this._freezeOrders();
return this.state;
},
_freezeOrders: function () {
this.state.orders.forEach(function (o) { try { Object.freeze(o); } catch (e) {} });
},
persist: function () {
var t0 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
try {
var payload = JSON.stringify({
v: 2,
entries: this.state.entries,
orders: this.state.orders,
settings: this.state.settings,
seq: this.state.seq,
orderSeq: this.state.orderSeq,
revision: this.state.revision
});
localStorage.setItem(SAVE_KEY, payload);
} catch (e) { this.memoryOnly = true; }
var t1 = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
this.saveTimes.push(t1 - t0);
if (this.saveTimes.length > 240) this.saveTimes.shift();
},
saveP95: function () { return Util.p95(this.saveTimes); },
benchmarkSave: function (n) {
n = n || 60;
var samples = [];
for (var i = 0; i < n; i++) {
var t0 = performance.now();
try {
localStorage.setItem(SAVE_KEY, JSON.stringify({
v: 2, entries: this.state.entries, orders: this.state.orders,
settings: this.state.settings, seq: this.state.seq, orderSeq: this.state.orderSeq,
revision: this.state.revision
}));
} catch (e) {}
samples.push(performance.now() - t0);
}
this.saveTimes = this.saveTimes.concat(samples).slice(-240);
return { p95: Util.p95(samples), max: Math.max.apply(null, samples), n: n };
},
reset: function () {
try { localStorage.removeItem(SAVE_KEY); } catch (e) {}
this.init();
Bus.emit('store:reset');
Bus.emit('matrix:changed', { revision: 0 });
},
entry: function (id) {
return this.state.entries.find(function (e) { return e.id === id; });
},
slotOfId: function (id) {
var e = this.entry(id);
return e ? Util.slotOf(e) : null;
},
entriesOfDept: function (deptId) {
return this.state.entries.filter(function (e) { return e.dept === deptId; });
},
weekActiveEntries: function (week) {
return this.state.entries.filter(function (e) { return Util.weekActive(e.weeks, week); });
},
pushMove: function (entryId, from, to) {
this.history.length = this.hIndex + 1;
this.history.push({ kind: 'move', entryId: entryId, from: from, to: Util.clone(to) });
if (this.history.length > 200) { this.history.shift(); this.hIndex--; }
this.hIndex = this.history.length - 1;
this._apply(entryId, to);
this.state.revision++;
this.persist();
Bus.emit('matrix:changed', { revision: this.state.revision });
Bus.emit('history:changed', { canUndo: this.canUndo(), canRedo: this.canRedo() });
},
_apply: function (entryId, slot) {
var e = this.entry(entryId);
if (!e) return;
e.room = slot.roomId; e.day = slot.day; e.period = slot.period;
},
undo: function () {
if (!this.canUndo()) return false;
var cmd = this.history[this.hIndex];
this.hIndex--;
if (cmd.kind === 'move') this._apply(cmd.entryId, cmd.from);
this.state.revision++;
this.persist();
Bus.emit('matrix:changed', { revision: this.state.revision });
Bus.emit('history:changed', { canUndo: this.canUndo(), canRedo: this.canRedo() });
Bus.emit('undo:done', { cmd: cmd });
return true;
},
redo: function () {
if (!this.canRedo()) return false;
var cmd = this.history[this.hIndex + 1];
this.hIndex++;
if (cmd.kind === 'move') this._apply(cmd.entryId, cmd.to);
this.state.revision++;
this.persist();
Bus.emit('matrix:changed', { revision: this.state.revision });
Bus.emit('history:changed', { canUndo: this.canUndo(), canRedo: this.canRedo() });
return true;
},
canUndo: function () { return this.hIndex >= 0; },
canRedo: function () { return this.hIndex < this.history.length - 1; },
historyDepth: function () { return this.history.length; }
};
var Matrix = F.Matrix = {
revision: -1,
occupancy: {},
teacherSlots: {},
build: function () {
var occ = {}, tea = {};
Store.state.entries.forEach(function (e) {
var k = Util.slotKey(e.room, e.day, e.period);
(occ[k] = occ[k] || []).push(e);
var tk = e.teacher + '|' + e.day + '|' + e.period;
(tea[tk] = tea[tk] || []).push(e);
});
this.occupancy = occ; this.teacherSlots = tea;
this.revision = Store.state.revision;
return this;
},
occupants: function (roomId, day, period) {
return this.occupancy[Util.slotKey(roomId, day, period)] || [];
},
weekOccupants: function (roomId, day, period, week) {
return this.occupants(roomId, day, period).filter(function (e) { return Util.weekActive(e.weeks, week); });
},
stats: function () {
var cells = 0, used = 0, conflicts = 0;
F.ROOMS.forEach(function (r) {
F.DAYS.forEach(function (d) {
F.PERIODS.forEach(function (p) {
cells++;
var list = Matrix.occupants(r.id, d.id, p.id);
if (list.length) used++;
var rooms = {};
list.forEach(function (e) { rooms[e.room] = true; });
for (var i = 0; i < list.length; i++) for (var j = i + 1; j < list.length; j++) {
if (Util.weeksOverlap(list[i].weeks, list[j].weeks)) conflicts++;
}
});
});
});
return { rooms: F.ROOMS.length, days: F.DAYS.length, periods: F.PERIODS.length, cells: cells, usedCells: used, conflicts: conflicts };
}
};
var Engine = F.Engine = {
preview: function (entryId, target) {
var e = Store.entry(entryId);
if (!e) return { ok: false, code: 'NO_ENTRY', message: '课卡不存在' };
var t = { roomId: target.roomId, day: +target.day, period: +target.period };
if (!F.roomMap[t.roomId] || !(t.day >= 1 && t.day <= 5) || !(t.period >= 1 && t.period <= 8)) {
return { ok: false, code: 'BAD_TARGET', message: '目标时段无效' };
}
var cur = Util.slotOf(e);
if (Util.sameSlot(cur, t)) return { ok: true, code: 'SAME', same: true, message: '仍在原时段', target: t };
var conflicts = [];
Matrix.occupants(t.roomId, t.day, t.period).forEach(function (o) {
if (o.id === e.id) return;
if (Util.weeksOverlap(o.weeks, e.weeks)) {
conflicts.push({ type: 'ROOM_OCCUPIED', entryId: o.id, course: o.course, teacher: o.teacher, dept: o.dept,
roomId: t.roomId, day: t.day, period: t.period });
}
});
var tk = e.teacher + '|' + t.day + '|' + t.period;
(Matrix.teacherSlots[tk] || []).forEach(function (o) {
if (o.id === e.id) return;
if (Util.weeksOverlap(o.weeks, e.weeks)) {
conflicts.push({ type: 'TEACHER_BUSY', entryId: o.id, course: o.course, teacher: o.teacher,
roomId: o.room, day: t.day, period: t.period });
}
});
if (conflicts.length) {
var c0 = conflicts[0];
var msg;
if (c0.type === 'ROOM_OCCUPIED') {
msg = '教室冲突：' + Util.roomLabel(t.roomId) + ' ' + F.DAYS[t.day - 1].label + F.PERIODS[t.period - 1].label +
' 已被「' + c0.course + '」(' + F.deptMap[c0.dept].name + ')占用';
} else {
msg = '教师冲突：' + e.teacher + ' 在 ' + F.DAYS[t.day - 1].label + F.PERIODS[t.period - 1].label + ' 已有「' + c0.course + '」';
}
return { ok: false, code: c0.type, message: msg, conflicts: conflicts, target: t };
}
return { ok: true, code: 'OK', same: false, message: '可移动：' + Util.slotText(t), target: t };
},
move: function (entryId, target, via) {
var dec = this.preview(entryId, target);
if (!dec.ok) {
Bus.emit('move:rejected', { entryId: entryId, target: target, via: via || 'unknown', decision: dec, at: Date.now() });
return dec;
}
if (dec.code === 'SAME') {
Bus.emit('move:noop', { entryId: entryId, via: via || 'unknown' });
return dec;
}
var e = Store.entry(entryId);
var from = Util.slotOf(e);
Store.pushMove(entryId, from, dec.target);
var out = { ok: true, code: 'OK', changed: true, via: via || 'unknown', from: from, to: dec.target, message: dec.message };
Bus.emit('move:committed', out);
return out;
}
};
F.__coreReady = true;
})();
