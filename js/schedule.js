(function () {
'use strict';
var F = window.FE;
var Util = F.util, esc = Util.esc;
var Drag = F.Drag, Kb = F.Kb;
var Api = F.Api = {
listDepartments: function () {
return Promise.resolve(F.DEPARTMENTS.map(function (d) {
var entries = F.Store.state.entries.filter(function (e) { return e.dept === d.id; });
var rooms = {};
entries.forEach(function (e) { rooms[e.room] = true; });
var campuses = {};
Object.keys(rooms).forEach(function (rid) { campuses[F.roomMap[rid].campus] = true; });
return { dept: d, cardCount: entries.length, roomCount: Object.keys(rooms).length, campusCount: Object.keys(campuses).length };
}));
},
getSchedulePage: function (deptId, week) {
return new Promise(function (resolve) {
setTimeout(function () {
resolve({ deptId: deptId, week: week, entries: F.Store.entriesOfDept(deptId) });
}, 24);
});
}
};
var DeptPage = F.DeptPage = {
mount: function (root) {
var stats = F.Matrix.stats();
root.innerHTML =
'<div class="page-head" data-testid="dept-page-head">' +
'<h1>院系列表</h1>' +
'<p>选择院系后，再加载该系的分页课表网格（按周次分页）；课卡支持鼠标跨时段/跨校区拖放与键盘无障碍搬移。</p></div>' +
'<div class="stat-strip">' +
statChip(F.DEPARTMENTS.length, '开设院系') +
statChip(F.CAMPUSES.length, '校区') +
statChip(F.ROOMS.length, '可用教室') +
statChip(F.Store.state.entries.length, '课卡（周模板）') +
statChip(stats.cells, '冲突矩阵单元') +
'</div>' +
'<div class="dept-grid" data-testid="dept-list" aria-label="院系列表">' +
F.DEPARTMENTS.map(deptCardHtml).join('') +
'</div>' +
'<p class="footer-note">本地跨校区排课台 · 数据与判定全部在浏览器内完成 · 无外部依赖</p>';
}
};
function statChip(n, label) {
return '<div class="stat-chip"><div class="n">' + n + '</div><div class="l">' + esc(label) + '</div></div>';
}
function deptCardHtml(d) {
var entries = F.Store.state.entries.filter(function (e) { return e.dept === d.id; });
var rooms = {};
entries.forEach(function (e) { rooms[e.room] = true; });
var campuses = {};
Object.keys(rooms).forEach(function (rid) { campuses[F.roomMap[rid].campus] = true; });
return '<div class="dept-card" role="button" tabindex="0" data-action="open-dept" ' +
'data-dept-id="' + d.id + '" data-testid="dept-card" aria-label="进入' + d.name + '分页课表" ' +
'style="--dc:' + d.color + '">' +
'<span class="dc-top"><span class="dept-logo" style="background:' + d.color + '">' + d.short + '</span>' +
'<span><span class="dc-name" style="font-size:16.5px;font-weight:800;display:block">' + esc(d.name) + '</span>' +
'<span class="dc-code">' + esc(d.code) + ' · ' + entries.length + ' 张课卡</span></span></span>' +
'<span class="dc-stats">' +
'<span>教室 <b>' + Object.keys(rooms).length + '</b> 间</span>' +
'<span>跨校区 <b>' + Object.keys(campuses).length + '</b> 个</span>' +
'<span>周页 <b>' + F.WEEK_COUNT + '</b></span>' +
'</span>' +
'<span class="dc-go">进入分页网格 <span class="dc-arrow" aria-hidden="true">→</span></span>' +
'</div>';
}
var Schedule = F.Schedule = {
deptId: null, week: 12, selectedEntryId: null, loading: false,
open: function (deptId) {
var self = this;
this.deptId = deptId;
this.selectedEntryId = null;
var root = document.getElementById('view');
root.innerHTML = '<div class="loading-row" data-testid="grid-loading"><span class="spinner"></span>正在分页调取 ' +
esc(F.deptMap[deptId].name) + ' 课表…</div>';
this.loading = true;
Api.getSchedulePage(deptId, this.week).then(function () {
self.loading = false;
self.mount(root);
});
},
refresh: function () {
if (!this.deptId || this.loading) return;
if (F.App.route !== 'schedule') return;
this.mount(document.getElementById('view'));
},
mount: function (root) {
var dept = F.deptMap[this.deptId];
if (!dept) { DeptPage.mount(root); return; }
this._renderToolbar(root, dept);
root.insertAdjacentHTML('beforeend', '<div id="schedule-body">' + this._gridHtml(dept) + this._matrixHtml() +
this._detailHtml() +
'<div class="drag-status" data-drag-status role="status" data-testid="drag-status"></div>' +
'<p class="footer-note">判定口径：鼠标拖放与键盘搬移共用 FE.Engine 冲突检查（教室占用 + 教师冲突，按周区间重叠）；撤销为增量逆操作，落点精确还原。</p>' +
'</div>');
Drag._setStatus('就绪：拖课卡跨时段/跨教室；或聚焦课卡按 Enter 走键盘搬移', null);
this._renderDetail();
this._syncUndoButtons();
},
_renderToolbar: function (root, dept) {
var weekOpts = '';
for (var w = 1; w <= F.WEEK_COUNT; w++) {
weekOpts += '<option value="' + w + '"' + (w === this.week ? ' selected' : '') + '>第' + w + '周</option>';
}
root.innerHTML =
'<div class="sched-toolbar" data-testid="schedule-toolbar">' +
'<button type="button" class="btn btn-sm" data-action="back-depts" data-testid="back-depts">← 院系列表</button>' +
'<span class="crumb"><span style="width:10px;height:10px;border-radius:50%;background:' + dept.color + ';display:inline-block"></span>' +
'<b data-testid="dept-title">' + esc(dept.name) + '</b><span class="badge badge-info">' + esc(dept.code) + '</span></span>' +
'<div class="pager" role="group" aria-label="周次分页">' +
'<button type="button" class="btn btn-sm icon-btn" data-action="pager-prev" data-testid="pager-prev" aria-label="上一周">‹</button>' +
'<span class="pg-label" data-week-indicator data-testid="week-indicator">第 ' + this.week + ' 周 / 共 ' + F.WEEK_COUNT + ' 页</span>' +
'<button type="button" class="btn btn-sm icon-btn" data-action="pager-next" data-testid="pager-next" aria-label="下一周">›</button>' +
'<select data-week-select data-testid="week-select" aria-label="跳转周次页">' + weekOpts + '</select>' +
'</div>' +
'<div class="tool-group">' +
'<button type="button" class="btn" data-action="undo" data-testid="undo-btn" title="撤销 (Ctrl+Z)">↶ 撤销</button>' +
'<button type="button" class="btn" data-action="redo" data-testid="redo-btn" title="重做 (Ctrl+Shift+Z)">↷ 重做</button>' +
'<button type="button" class="btn btn-danger btn-sm" data-action="reset-data" data-testid="reset-btn">重置演示</button>' +
'</div>' +
'</div>';
},
_cardHtml: function (e) {
var d = F.deptMap[e.dept], r = F.roomMap[e.room], c = F.campusMap[r.campus];
return '<div class="course-card" data-card-id="' + e.id + '" data-entry-id="' + e.id + '" ' +
'data-slot="' + e.room + '|' + e.day + '|' + e.period + '" ' +
'role="button" tabindex="0" aria-label="' + esc(e.course + '，' + e.teacher + '，' +
Util.roomLabel(e.room) + '，' + F.DAYS[e.day - 1].label + F.PERIODS[e.period - 1].label +
'。按 Enter 进入键盘移动，鼠标可拖拽') + '" style="--cc:' + d.color + '" data-testid="course-card">' +
'<span class="cc-name">' + esc(e.course) + '</span>' +
'<span class="cc-teacher">' + esc(e.teacher) + '</span>' +
'<span class="cc-room"><span class="campus-tag campus-' + r.campus + '">' + c.short + '</span>' +
'<span>' + esc(r.building + r.name) + '</span>' +
(r.maintLock ? '<span class="badge badge-lock" style="padding:0 5px">检修</span>' : '') +
'</span>' +
'</div>';
},
_gridHtml: function (dept) {
var self = this;
var entries = F.Store.entriesOfDept(dept.id).filter(function (e) { return Util.weekActive(e.weeks, self.week); });
var rows = '';
F.PERIODS.forEach(function (p) {
var cells = '';
F.DAYS.forEach(function (d) {
var here = entries.filter(function (e) { return e.day === d.id && e.period === p.id; })
.sort(function (a, b) { return a.room < b.room ? -1 : 1; });
cells += '<td class="tt-cell" data-drop-target data-kind="time" data-day="' + d.id + '" data-period="' + p.id +
'" data-cell-key="' + d.id + '-' + p.id + '" data-testid="grid-cell">' +
here.map(self._cardHtml, self).join('') + '</td>';
});
rows += '<tr><th class="tt-rowhead" scope="row"><span class="pn">' + p.label + '</span>' +
'<span class="pt">' + p.time + '</span></th>' + cells + '</tr>';
});
var head = '<tr><th class="tt-corner" scope="col">节次 ＼ 星期</th>' +
F.DAYS.map(function (d) { return '<th scope="col"><span class="wd">' + d.label + '</span><span class="dt">第' + self.week + '周</span></th>'; }).join('') + '</tr>';
return '<section class="panel" aria-label="院系分页课表网格" data-testid="schedule-grid-panel">' +
'<div class="panel-h"><h2>' + esc(dept.name) + ' · 分页课表网格</h2>' +
'<span class="sub">第 ' + this.week + ' 周 · 行=节次 · 列=星期 · 格内为该院系课卡；拖到时段格改时间，拖到下方矩阵格可改教室/跨校区</span></div>' +
'<div class="grid-scroll"><table class="tt-grid" data-testid="schedule-grid"><thead>' + head + '</thead><tbody>' + rows + '</tbody></table></div>' +
'<div class="matrix-legend"><span><i style="background:#1d4ed8"></i>课卡（颜色按院系）</span>' +
'<span><i style="background:var(--ok)"></i>可落位</span><span><i style="background:var(--err)"></i>冲突拒止（键鼠同判）</span>' +
'<span>键盘：课卡聚焦后 Enter → 方向键 / R 换教室 → Enter 确认 / Esc 取消</span></div>' +
'</section>';
},
_matrixHtml: function () {
var self = this;
var stats = F.Matrix.stats();
var dayHead1 = '<tr class="mx-day"><th class="mx-roomhead" rowspan="2">教室冲突矩阵 · 全校区（启动自动生成）</th>' +
F.DAYS.map(function (d) { return '<th colspan="8">' + d.label + '</th>'; }).join('') + '</tr>';
var dayHead2 = '<tr class="mx-per">' + F.DAYS.map(function () {
return F.PERIODS.map(function (p) { return '<th>' + p.id + '</th>'; }).join('');
}).join('') + '</tr>';
var body = F.ROOMS.map(function (r) {
var c = F.campusMap[r.campus];
var cells = F.DAYS.map(function (d) {
return F.PERIODS.map(function (p) {
var weekList = F.Matrix.weekOccupants(r.id, d.id, p.id, self.week);
var all = F.Matrix.occupants(r.id, d.id, p.id);
var cls = 'mx-cell';
var inner = '', color = '#1d4ed8', title = Util.roomLabel(r.id) + ' ' + d.label + p.label;
if (weekList.length) {
color = F.deptMap[weekList[0].dept].color;
cls += ' occupied';
inner = weekList.length > 1 ? '×' + weekList.length : esc(weekList[0].course.slice(0, 2));
title += '：' + weekList.map(function (e) { return e.course + '(' + F.deptMap[e.dept].name + ')'; }).join('；');
} else if (all.length) {
title += '（本周未生效）';
}
var conflict = weekList.length > 1 && weekList.some(function (a, i) {
return weekList.some(function (b, j) { return i < j && Util.weeksOverlap(a.weeks, b.weeks); });
});
if (conflict) cls += ' mx-conflict';
return '<td class="' + cls + '" data-drop-target data-kind="slot" data-room-id="' + r.id +
'" data-day="' + d.id + '" data-period="' + p.id +
'" data-full-slot="' + r.id + '|' + d.id + '|' + p.id + '" title="' + esc(title) + '" ' +
'data-testid="matrix-cell"><span class="mx-inner" style="--mc:' + color + '">' + inner + '</span></td>';
}).join('');
}).join('');
var equip = r.maintLock
? '<span class="badge badge-lock">🔒 多媒体检修</span>'
: (r.mm ? '<span class="badge badge-ok">多媒体完好</span>' : '<span class="badge badge-gray">普通教室</span>');
return '<tr><th class="mx-roomhead" scope="row"><span class="rm-name"><span class="campus-tag campus-' + r.campus + '">' + c.short + '</span>' +
esc(r.building + ' ' + r.name) + '</span><span class="rm-sub">容' + r.cap + ' · ' + equip + '</span></th>' + cells + '</tr>';
}).join('');
return '<section class="panel matrix-wrap" aria-label="教室冲突矩阵" data-testid="matrix-panel">' +
'<div class="panel-h"><h2>教室冲突矩阵</h2>' +
'<span class="sub" data-matrix-stats>修订 r' + F.Store.state.revision + ' · ' + stats.usedCells + '/' + stats.cells + ' 单元有课 · 种子冲突 ' + stats.conflicts + ' · 矩阵随每次移动/撤销重建</span></div>' +
'<div class="mx-scroll"><table class="mx-grid" data-testid="matrix-grid"><thead>' + dayHead1 + dayHead2 + '</thead><tbody>' + body + '</tbody></table></div>' +
'</section>';
},
_detailHtml: function () {
return '<section class="panel detail-bar" data-card-detail data-testid="card-detail" aria-live="polite"></section>';
},
selectCard: function (id) {
this.selectedEntryId = id;
var cards = document.querySelectorAll('.course-card.selected');
for (var i = 0; i < cards.length; i++) cards[i].classList.remove('selected');
var el = document.querySelector('[data-card-id="' + id + '"]');
if (el) el.classList.add('selected');
this._renderDetail();
},
_renderDetail: function () {
var bar = document.querySelector('[data-card-detail]');
if (!bar) return;
var e = this.selectedEntryId ? F.Store.entry(this.selectedEntryId) : null;
if (!e) { bar.classList.remove('show'); bar.innerHTML = ''; return; }
var d = F.deptMap[e.dept];
bar.classList.add('show');
bar.innerHTML =
'<span class="db-title" style="color:' + d.color + '">' + esc(e.course) + '</span>' +
'<span>' + esc(e.teacher) + ' · ' + esc(d.name) + '</span>' +
'<span class="db-slot" data-detail-slot>' + esc(Util.slotText(Util.slotOf(e))) + '</span>' +
'<span class="muted">周区间 第' + e.weeks[0] + '–' + e.weeks[1] + '周</span>' +
'<span style="margin-left:auto;display:flex;gap:8px">' +
'<button type="button" class="btn btn-primary btn-sm" data-action="kb-move" data-entry-id="' + e.id + '" data-testid="kb-move-btn">⌨ 键盘移动此卡</button>' +
'<button type="button" class="btn btn-sm" data-action="clear-selection">取消选中</button></span>';
},
_syncUndoButtons: function () {
var u = document.querySelector('[data-action="undo"]');
var r = document.querySelector('[data-action="redo"]');
if (u) u.disabled = !F.Store.canUndo();
if (r) r.disabled = !F.Store.canRedo();
},
focusCard: function (id) {
var el = document.querySelector('[data-card-id="' + id + '"]');
if (el && el.focus) el.focus();
},
changeWeek: function (w) {
this.week = Util.clamp(+w, 1, F.WEEK_COUNT);
this.mount(document.getElementById('view'));
}
};
F.DeptPage = DeptPage;
F.Schedule = Schedule;
})();
