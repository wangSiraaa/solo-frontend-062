(function () {
'use strict';
var F = window.FE;
var Util = F.util, esc = Util.esc, Store = F.Store, Matrix = F.Matrix, Bus = F.Bus;
var CODE_TEXT = {
OK: '核准通过',
EXAM_FREEZE: '考试周冻结拒批',
EQUIPMENT_LOCK: '多媒体设备检修锁闭拒批',
SCHEDULE_CONFLICT: '调整后课表时段冲突拒批',
BAD_REQUEST: '申请信息无效'
};
var Borrow = F.Borrow = {
evaluate: function (req) {
var room = F.roomMap[req.roomId];
var week = +req.week, day = +req.day, period = +req.period;
if (!room || !(week >= 1 && week <= F.WEEK_COUNT) || !(day >= 1 && day <= 5) || !(period >= 1 && period <= 8)) {
return { decision: 'reject', code: 'BAD_REQUEST', message: '借用周次/星期/节次/教室参数无效' };
}
var campus = F.campusMap[room.campus];
if (F.EXAM_WEEKS.indexOf(week) >= 0 && Store.state.settings.freeze[room.campus]) {
return { decision: 'reject', code: 'EXAM_FREEZE',
message: '第' + week + '周为考试周，' + campus.name + '教室冻结开关已闭合，' +
Util.roomLabel(room.id) + ' 借用当即拒批（可改借未冻结的隔壁校区）' };
}
if (room.maintLock || Store.state.settings.locks[room.id]) {
return { decision: 'reject', code: 'EQUIPMENT_LOCK',
message: Util.roomLabel(room.id) + ' 多媒体设备处于检修锁闭状态，暂不可借用，当即拒批' };
}
var occ = Matrix.weekOccupants(room.id, day, period, week).filter(function (o) {
return o.id !== req.sourceEntry;
});
if (occ.length) {
var o = occ[0];
return { decision: 'reject', code: 'SCHEDULE_CONFLICT', revision: Store.state.revision,
message: '矩阵修订 r' + Store.state.revision + ' 显示 ' + Util.roomLabel(room.id) + ' ' +
F.DAYS[day - 1].label + F.PERIODS[period - 1].label + ' 已有调整后排课「' + o.course +
'」（' + F.deptMap[o.dept].name + '），不可借用' };
}
return { decision: 'approve', code: 'OK', revision: Store.state.revision,
message: (F.EXAM_WEEKS.indexOf(week) >= 0 ? '考试周但该校区未冻结、' : '') +
'教室多媒体完好且调整后矩阵无冲突，准予借用' };
},
_nextOrderId: function () {
if (!Store.state.orderSeq) Store.state.orderSeq = Store.state.orders.length;
Store.state.orderSeq++;
return 'BO-2026-' + Util.pad(Store.state.orderSeq);
},
submit: function (req) {
var dec = this.evaluate(req);
var order = {
id: this._nextOrderId(),
sealed: true,
status: dec.decision === 'approve' ? 'approved' : 'rejected',
code: dec.code,
message: dec.message,
dept: req.dept || 'dCS',
applicant: req.contact || '未填写联系人',
contact: req.contact || '',
week: +req.week, day: +req.day, period: +req.period, room: req.roomId,
reason: req.reason || '（未填事由）',
sourceEntry: req.sourceEntry || null,
replaces: req.replaces || null,
revision: Store.state.revision,
createdAt: new Date().toISOString(),
note: dec.decision === 'approve' ? '核准通过，借单封存' : '拒批留痕，借单封存'
};
try { Object.freeze(order); } catch (e) {}
Store.state.orders.push(order);
Store.persist();
Bus.emit('orders:changed', { order: order });
return { order: order, decision: dec };
},
createReplacement: function (oldOrderId) {
var old = Store.state.orders.find(function (o) { return o.id === oldOrderId; });
if (!old) return { error: '找不到原借单' };
var drift = this.driftOf(old);
var entry = old.sourceEntry ? Store.entry(old.sourceEntry) : null;
var req = {
dept: old.dept, contact: old.applicant,
week: old.week,
day: entry ? entry.day : old.day,
period: entry ? entry.period : old.period,
roomId: entry ? entry.room : old.room,
reason: old.reason + '（随排课调整出新单，替代 ' + old.id + '）',
sourceEntry: old.sourceEntry, replaces: old.id
};
var res = this.submit(req);
return { old: old, entry: entry, drift: drift, order: res.order, decision: res.decision };
},
driftOf: function (order) {
if (!order.sourceEntry) return null;
var e = Store.entry(order.sourceEntry);
if (!e) return null;
var cur = Util.slotOf(e);
var old = { roomId: order.room, day: order.day, period: order.period };
return { old: old, current: cur, drifted: !Util.sameSlot(old, cur) };
},
updateOrder: function () { throw new Error('封存借单不可改写（append-only）'); }
};
var BorrowView = F.BorrowView = {
mount: function (root) {
root.innerHTML =
'<div class="borrow-layout">' +
'<section class="panel" aria-label="借用核准表单" data-testid="borrow-panel">' +
'<div class="panel-h"><h2>教室借用核准台</h2>' +
'<span class="sub">实时读取排课调整后的楼宇教室与节次（矩阵修订 <b data-borrow-rev>r' + Store.state.revision + '</b>）</span></div>' +
'<div class="panel-b">' +
'<form data-borrow-form data-testid="borrow-form" novalidate>' +
'<div class="form-grid">' +
'<div class="field"><label for="bf-dept">申请单位</label>' +
'<select id="bf-dept" data-bf-dept>' + F.DEPARTMENTS.map(function (d) {
return '<option value="' + d.id + '">' + esc(d.name) + '</option>';
}).join('') + '</select></div>' +
'<div class="field"><label for="bf-contact">申请人 / 联系人</label>' +
'<input id="bf-contact" data-bf-contact value="教务经办人" maxlength="40"></div>' +
'<div class="field"><label for="bf-week">借用周次（1–20）</label>' +
'<select id="bf-week" data-bf-week>' + weekOptions(12) + '</select>' +
'<span class="hint">第18/19周为考试周</span></div>' +
'<div class="field"><label for="bf-day">星期</label>' +
'<select id="bf-day" data-bf-day>' + F.DAYS.map(function (d) {
return '<option value="' + d.id + '"' + (d.id === 1 ? ' selected' : '') + '>' + d.label + '</option>';
}).join('') + '</select></div>' +
'<div class="field"><label for="bf-period">节次</label>' +
'<select id="bf-period" data-bf-period>' + F.PERIODS.map(function (p) {
return '<option value="' + p.id + '"' + (p.id === 3 ? ' selected' : '') + '>' + p.label + ' ' + p.time + '</option>';
}).join('') + '</select></div>' +
'<div class="field"><label for="bf-campus">校区</label>' +
'<select id="bf-campus" data-bf-campus>' + F.CAMPUSES.map(function (c) {
return '<option value="' + c.id + '"' + (c.id === 'cS' ? ' selected' : '') + '>' + c.name + '</option>';
}).join('') + '</select></div>' +
'<div class="field full"><label for="bf-room">楼宇教室（读教室主数据 + 设备锁）</label>' +
'<select id="bf-room" data-bf-room data-testid="bf-room"></select>' +
'<span class="hint" data-room-hint></span></div>' +
'<div class="field full"><label for="bf-reason">借用事由</label>' +
'<input id="bf-reason" data-bf-reason placeholder="例如：跨校区联合实训 / 考试宣讲 / 设备调试" maxlength="80"></div>' +
'</div>' +
'<div class="rule-switches" data-freeze-switches aria-label="考试周冻结开关（按校区）">' +
F.CAMPUSES.map(function (c) {
var on = !!Store.state.settings.freeze[c.id];
return '<label class="switch-row"><input type="checkbox" data-freeze-toggle data-campus="' + c.id + '"' +
(on ? ' checked' : '') + '><span class="sw-label">' + c.name + ' · 考试周冻结开关</span>' +
'<span class="sw-state ' + (on ? 'on' : 'off') + '" data-freeze-state="' + c.id + '">' +
(on ? '冻结闭合' : '未冻结') + '</span></label>';
}).join('') +
'</div>' +
'<div style="display:flex;gap:9px;flex-wrap:wrap;margin-top:13px">' +
'<button type="submit" class="btn btn-primary" data-testid="borrow-submit">提交并核准</button>' +
'<button type="button" class="btn" data-action="refresh-matrix" data-testid="refresh-matrix">刷新冲突矩阵</button>' +
'</div>' +
'</form>' +
'<div class="result-banner" data-borrow-result data-testid="borrow-result" role="status" aria-live="polite"></div>' +
'</div>' +
'</section>' +
'<div>' +
'<section class="panel"><div class="panel-h"><h2>排课调整联动</h2>' +
'<span class="sub">同一借用随排课调整生成新单；老单封存</span></div>' +
'<div class="panel-b" data-link-panel data-testid="link-panel"></div></section>' +
'<section class="panel" style="margin-top:16px"><div class="panel-h"><h2>教室状态 · 多媒体检修锁</h2>' +
'<span class="sub">点击右侧开关可模拟检修锁闭/解锁</span></div>' +
'<div class="panel-b"><div class="room-status-grid" data-room-status data-testid="room-status"></div></div></section>' +
'</div>' +
'</div>' +
'<div class="section-title">历史借单封存台账 <span class="cnt" data-orders-count data-testid="orders-count"></span>' +
'<span class="muted" style="font-weight:500;font-size:12px">append-only · 任何调整只追加新单，老单内容与判定不可改写</span></div>' +
'<section class="panel"><div style="overflow:auto"><table class="orders-table" data-orders-table data-testid="orders-list">' +
'<thead><tr><th>借单号</th><th>单位/申请人</th><th>周/日/节</th><th>教室</th><th>事由</th><th>核准</th><th>矩阵修订</th></tr></thead>' +
'<tbody data-orders-body></tbody></table></div></section>';
this.syncRoomOptions();
this.renderLinks();
this.renderRoomStatus();
this.renderOrders();
},
refreshDynamic: function () {
var rev = document.querySelector('[data-borrow-rev]');
if (rev) rev.textContent = 'r' + Store.state.revision;
this.syncRoomOptions();
this.renderLinks();
this.renderRoomStatus();
this.renderOrders();
},
syncRoomOptions: function () {
var campusSel = document.querySelector('[data-bf-campus]');
var roomSel = document.querySelector('[data-bf-room]');
if (!campusSel || !roomSel) return;
var campus = campusSel.value;
var prev = roomSel.value;
var rooms = F.ROOMS.filter(function (r) { return r.campus === campus; });
roomSel.innerHTML = rooms.map(function (r) {
var lock = r.maintLock || Store.state.settings.locks[r.id];
var tag = lock ? '（🔒检修锁）' : (r.mm ? '（多媒体完好）' : '（普通教室）');
return '<option value="' + r.id + '"' + (r.id === prev ? ' selected' : '') + '>' +
esc(r.building + ' ' + r.name) + ' · 容' + r.cap + ' ' + tag + '</option>';
}).join('');
if (!rooms.some(function (r) { return r.id === roomSel.value; })) roomSel.selectedIndex = 0;
var hint = document.querySelector('[data-room-hint]');
if (hint) hint.textContent = '当前校区 ' + F.campusMap[campus].name + ' 共 ' + rooms.length + ' 间；核准实时查冻结开关、设备锁与矩阵。';
},
readForm: function () {
function val(sel) { var el = document.querySelector(sel); return el ? el.value : ''; }
return {
dept: val('[data-bf-dept]'),
contact: val('[data-bf-contact]').trim() || '未填写联系人',
week: +val('[data-bf-week]'),
day: +val('[data-bf-day]'),
period: +val('[data-bf-period]'),
roomId: val('[data-bf-room]'),
reason: val('[data-bf-reason]').trim()
};
},
submitForm: function () {
var req = this.readForm();
var res = Borrow.submit(req);
this.showResult(res.order, res.decision, '新借单已入台账');
this.renderLinks(); this.renderRoomStatus(); this.renderOrders();
F.UI.toast(res.decision.ok ? '核准通过：' + res.order.id : '已拒批留痕：' + res.order.id,
res.decision.ok ? 'ok' : 'err');
return res;
},
showResult: function (order, dec, prefix) {
var box = document.querySelector('[data-borrow-result]');
if (!box) return;
var icon = dec.ok ? '✅' : '⛔';
box.className = 'result-banner show ' + (dec.ok ? 'ok' : 'err');
box.innerHTML = '<span class="rb-icon">' + icon + '</span><div><b>' + esc(prefix || '') + ' ' +
'<span class="order-id">' + esc(order.id) + '</span> · ' + esc(CODE_TEXT[dec.code] || dec.code) + '</b>' +
'<div style="margin-top:3px">' + esc(dec.message) + '</div>' +
'<div class="muted" style="font-size:11.5px;margin-top:3px">落点：' + esc(Util.slotText({ roomId: order.room, day: order.day, period: order.period })) +
' · 周次第' + order.week + '周 · 矩阵修订 r' + order.revision + '</div></div>';
},
renderLinks: function () {
var box = document.querySelector('[data-link-panel]');
if (!box) return;
var linked = Store.state.orders.filter(function (o) { return o.sourceEntry; });
if (!linked.length) { box.innerHTML = '<p class="muted" style="margin:0">暂无联动借单。</p>'; return; }
box.innerHTML = linked.map(function (o) {
var drift = Borrow.driftOf(o);
var replacedBy = Store.state.orders.find(function (x) { return x.replaces === o.id; });
var html = '<div class="link-item' + (drift && drift.drifted ? ' drift' : '') + '" data-link-order="' + o.id + '">' +
'<div class="link-grid">' +
'<div><span class="order-id">' + o.id + '</span> ' +
(o.sealed ? '<span class="seal-ico" title="封存">🔒</span>' : '') +
'<span class="badge ' + (o.status === 'approved' ? 'badge-ok' : 'badge-err') + '">' + esc(CODE_TEXT[o.code] || o.code) + '</span>' +
(replacedBy ? '<span class="badge badge-info">已由 ' + replacedBy.id + ' 替代</span>' : '') +
'</div>' +
'<span class="badge ' + (drift && drift.drifted ? 'badge-warn' : 'badge-gray') + '">' +
(drift && drift.drifted ? '课表已调整' : '与当前课表一致') + '</span>' +
'<div class="link-slot old">原单快照：' + esc(Util.slotText(drift ? drift.old : { roomId: o.room, day: o.day, period: o.period })) + '（第' + o.week + '周）</div>';
if (drift && drift.drifted) {
html += '<div class="link-slot">调整后落点：<b>' + esc(Util.slotText(drift.current)) + '</b> <span class="link-arrow">← 实时矩阵 r' + Store.state.revision + '</span></div>';
html += '<div class="link-actions"><button type="button" class="btn btn-primary btn-sm" data-action="create-replacement" data-order-id="' + o.id + '" data-testid="create-replacement">' +
'按调整后课表生成新借用单</button>' +
'<span class="muted" style="font-size:11.5px;align-self:center">老单 ' + o.id + ' 保持封存不改</span></div>';
} else if (replacedBy) {
html += '<div class="link-slot">已生成新单 <span class="order-id">' + replacedBy.id + '</span>，新单按调整后落点核准。</div>';
} else {
html += '<div class="link-slot muted">排课尚未调整，无需出新单。</div>';
}
return html + '</div></div>';
}).join('');
},
renderRoomStatus: function () {
var box = document.querySelector('[data-room-status]');
if (!box) return;
box.innerHTML = F.ROOMS.map(function (r) {
var c = F.campusMap[r.campus];
var locked = !!(r.maintLock || Store.state.settings.locks[r.id]);
return '<div class="room-status-card' + (locked ? ' locked' : '') + '" data-room-card="' + r.id + '">' +
'<span class="campus-tag campus-' + r.campus + '">' + c.short + '</span>' +
'<span><span class="rs-name">' + esc(r.building + ' ' + r.name) + '</span>' +
'<span class="rs-sub" style="display:block">容' + r.cap + ' · ' + (r.mm ? '多媒体' : '普通') + '</span></span>' +
'<span class="rs-right"><button type="button" class="btn btn-sm ' + (locked ? 'btn-danger' : '') +
'" data-action="lock-toggle" data-room-id="' + r.id + '" aria-pressed="' + locked + '" data-testid="lock-toggle">' +
(locked ? '🔒 检修锁闭' : '设备完好') + '</button></span></div>';
}).join('');
},
renderOrders: function () {
var body = document.querySelector('[data-orders-body]');
var cnt = document.querySelector('[data-orders-count]');
if (!body) return;
if (cnt) cnt.textContent = Store.state.orders.length + ' 单';
body.innerHTML = Store.state.orders.map(function (o) {
var slot = Util.slotText({ roomId: o.room, day: o.day, period: o.period });
return '<tr class="sealed-row" data-order-id="' + o.id + '" data-sealed="1" data-testid="order-row">' +
'<td><span class="seal-ico">🔒</span><span class="order-id">' + esc(o.id) + '</span>' +
(o.replaces ? '<div class="muted" style="font-size:10.5px">替代 ' + esc(o.replaces) + '</div>' : '') + '</td>' +
'<td>' + esc(F.deptMap[o.dept] ? F.deptMap[o.dept].name : o.dept) + '<div class="muted" style="font-size:11px">' + esc(o.applicant) + '</div></td>' +
'<td style="white-space:nowrap">第' + o.week + '周<br>' + F.DAYS[o.day - 1].label + ' ' + F.PERIODS[o.period - 1].label + '</td>' +
'<td style="white-space:nowrap">' + esc(slot) + '</td>' +
'<td style="max-width:220px">' + esc(o.reason) + '</td>' +
'<td><span class="badge ' + (o.status === 'approved' ? 'badge-ok' : 'badge-err') + '">' +
(o.status === 'approved' ? '✅ 核准' : '⛔ 拒批') + '</span><div class="muted" style="font-size:10.5px;margin-top:2px">' + esc(CODE_TEXT[o.code] || o.code) + '</div></td>' +
'<td><span class="badge badge-gray">r' + o.revision + '</span></td>' +
'</tr>';
}).join('');
},
handleClick: function (el) {
var action = el.getAttribute('data-action');
if (action === 'borrow-submit') { this.submitForm(); return true; }
if (action === 'refresh-matrix') {
Matrix.build();
this.refreshDynamic();
F.UI.toast('冲突矩阵已按当前排课刷新至修订 r' + Store.state.revision, 'ok');
return true;
}
if (action === 'create-replacement') {
var id = el.getAttribute('data-order-id');
var res = Borrow.createReplacement(id);
if (res.error) { F.UI.toast(res.error, 'err'); return true; }
this.showResult(res.order, res.decision, '排课调整联动：已出新单');
this.renderLinks(); this.renderRoomStatus(); this.renderOrders();
F.UI.toast('新借单 ' + res.order.id + ' 已生成（' + (res.decision.ok ? '核准' : '拒批') + '），老单 ' + id + ' 封存未改',
res.decision.ok ? 'ok' : 'warn');
return true;
}
if (action === 'lock-toggle') {
var rid = el.getAttribute('data-room-id');
var cur = Store.state.settings.locks[rid];
if (cur === undefined) cur = !!F.SEED_ROOM_LOCKS[rid];
Store.state.settings.locks[rid] = !cur;
F.roomMap[rid].maintLock = !!Store.state.settings.locks[rid];
Store.persist();
Matrix.build();
this.syncRoomOptions(); this.renderRoomStatus();
F.UI.toast(Util.roomLabel(rid) + ' 检修锁已' + (Store.state.settings.locks[rid] ? '闭合' : '解除'),
Store.state.settings.locks[rid] ? 'warn' : 'ok');
return true;
}
return false;
},
handleChange: function (el) {
if (el.hasAttribute('data-bf-campus')) { this.syncRoomOptions(); return true; }
if (el.hasAttribute('data-freeze-toggle')) {
var cid = el.getAttribute('data-campus');
Store.state.settings.freeze[cid] = el.checked;
Store.persist();
var state = document.querySelector('[data-freeze-state="' + cid + '"]');
if (state) { state.textContent = el.checked ? '冻结闭合' : '未冻结'; state.className = 'sw-state ' + (el.checked ? 'on' : 'off'); }
F.UI.toast(F.campusMap[cid].name + ' 考试周冻结开关：' + (el.checked ? '闭合（考试周拒批）' : '断开（可借用）'),
el.checked ? 'warn' : 'ok');
return true;
}
return false;
}
};
function weekOptions(selected) {
var html = '';
for (var w = 1; w <= F.WEEK_COUNT; w++) {
html += '<option value="' + w + '"' + (w === selected ? ' selected' : '') + '>第' + w + '周' +
(F.EXAM_WEEKS.indexOf(w) >= 0 ? '（考试周）' : '') + '</option>';
}
return html;
}
})();
