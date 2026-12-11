(function () {
'use strict';
var F = window.FE;
var Store = F.Store, Matrix = F.Matrix, Bus = F.Bus, Ledger = F.Ledger;
var Drag = F.Drag, Kb = F.Kb, Schedule = F.Schedule, DeptPage = F.DeptPage,
BorrowView = F.BorrowView, SelfTest = F.SelfTest;
var UI = F.UI = {
toast: function (msg, type) {
var host = document.getElementById('toast-host');
if (!host) return;
while (host.children.length >= 3) host.removeChild(host.firstChild);
var t = document.createElement('div');
t.className = 'toast' + (type ? ' ' + type : '');
t.setAttribute('data-toast', '1');
t.textContent = msg;
host.appendChild(t);
setTimeout(function () { if (t.parentNode) t.parentNode.removeChild(t); }, 2600);
},
announce: function (msg) {
var live = document.getElementById('live-region');
if (live) live.textContent = msg;
}
};
var App = F.App = {
route: 'depts',
resetArmed: false,
resetTimer: null,
parse: function () {
var path = (location.hash || '').replace(/^#\/?/, '');
var parts = path.split('/');
if (parts[0] === 'schedule' && parts[1] && F.deptMap[parts[1]]) return { name: 'schedule', dept: parts[1] };
if (parts[0] === 'borrow') return { name: 'borrow' };
if (parts[0] === 'selftest') return { name: 'selftest' };
return { name: 'depts' };
},
go: function (target) {
var h = '#/' + target;
if (location.hash === h) this.renderRoute();
else location.hash = h;
},
updateNav: function () {
var map = { schedule: 'depts', depts: 'depts', borrow: 'borrow', selftest: 'selftest' };
var cur = map[this.route] || 'depts';
var btns = document.querySelectorAll('.nav-btn[data-route]');
for (var i = 0; i < btns.length; i++) {
var on = btns[i].getAttribute('data-route') === cur;
btns[i].classList.toggle('active', on);
btns[i].setAttribute('aria-selected', on ? 'true' : 'false');
}
},
updateChrome: function () {
var rev = document.querySelector('[data-matrix-rev]');
if (rev) rev.textContent = 'r' + Store.state.revision;
var ss = document.querySelector('[data-save-state]');
if (ss) ss.textContent = '本地已落盘 · P95 ' + Store.saveP95().toFixed(2) + 'ms';
},
renderRoute: function () {
var r = this.parse();
this.route = r.name;
this.updateNav();
this.updateChrome();
Drag.cancel();
if (Kb.active) Kb.stop();
var root = document.getElementById('view');
if (r.name === 'schedule') {
Schedule.open(r.dept);
} else if (r.name === 'borrow') {
BorrowView.mount(root);
} else if (r.name === 'selftest') {
SelfTest.mount(root);
} else {
DeptPage.mount(root);
}
document.documentElement.setAttribute('data-app-route', this.route);
},
handleAction: function (el) {
var a = el.getAttribute('data-action');
switch (a) {
case 'open-dept': this.go('schedule/' + el.getAttribute('data-dept-id')); return true;
case 'back-depts': this.go('depts'); return true;
case 'pager-prev': Schedule.changeWeek(Schedule.week - 1); return true;
case 'pager-next': Schedule.changeWeek(Schedule.week + 1); return true;
case 'undo': Store.undo(); return true;
case 'redo': Store.redo(); return true;
case 'kb-move': Kb.start(el.getAttribute('data-entry-id')); return true;
case 'clear-selection':
Schedule.selectedEntryId = null;
var bar = document.querySelector('[data-card-detail]');
if (bar) { bar.classList.remove('show'); bar.innerHTML = ''; }
var sel = document.querySelectorAll('.course-card.selected');
for (var i = 0; i < sel.length; i++) sel[i].classList.remove('selected');
return true;
case 'reset-data': this.armReset(el); return true;
case 'selftest-run': SelfTest.runAndRender(document.getElementById('view')); return true;
default:
return BorrowView.handleClick(el);
}
},
armReset: function (btn) {
var self = this;
if (this.resetArmed) {
clearTimeout(this.resetTimer);
this.resetArmed = false;
Store.reset();
Matrix.build();
UI.toast('演示数据已重置为种子状态', 'ok');
this.renderRoute();
return;
}
this.resetArmed = true;
var old = btn.textContent;
btn.textContent = '确认重置？再点一次';
btn.classList.add('btn-danger');
this.resetTimer = setTimeout(function () {
self.resetArmed = false;
btn.textContent = old;
btn.classList.remove('btn-danger');
}, 3200);
}
};
function bindGlobal() {
var view = document.getElementById('view');
/* 点击委托挂 document：顶栏导航在 #view 之外，视图内动作也统一经此路由 */
Ledger.add(document, 'click', function (e) {
if (performance.now() < Drag.suppressCardClickUntil) {
var c0 = e.target.closest && e.target.closest('[data-card-id]');
if (c0) { e.preventDefault(); e.stopPropagation(); return; }
}
var nav = e.target.closest ? e.target.closest('button.nav-btn[data-route]') : null;
if (nav) { e.preventDefault(); App.go(nav.getAttribute('data-route')); return; }
var actionEl = e.target.closest ? e.target.closest('[data-action]') : null;
if (actionEl) { App.handleAction(actionEl); return; }
var card = e.target.closest ? e.target.closest('[data-card-id]') : null;
if (card) Schedule.selectCard(card.getAttribute('data-card-id'));
});
Ledger.add(view, 'change', function (e) {
var el = e.target;
if (el.hasAttribute && el.hasAttribute('data-week-select')) { Schedule.changeWeek(el.value); return; }
if (BorrowView.handleChange(el)) return;
});
Ledger.add(view, 'submit', function (e) {
if (e.target.matches && e.target.matches('[data-borrow-form]')) {
e.preventDefault();
BorrowView.submitForm();
}
});
Ledger.add(view, 'keydown', function (e) {
if (e.key !== 'Enter' && e.key !== ' ' && e.key !== 'Spacebar') return;
var el = e.target.closest ? e.target.closest('[data-action][role="button"]') : null;
if (el) { e.preventDefault(); el.click(); }
});
Ledger.add(document, 'keydown', function (e) {
if (Kb.active && Kb.handleKey(e)) return;
var key = (e.key || '').toLowerCase();
if ((e.ctrlKey || e.metaKey) && key === 'z') {
e.preventDefault();
if (e.shiftKey) Store.redo(); else Store.undo();
} else if ((e.ctrlKey || e.metaKey) && key === 'y') {
e.preventDefault();
Store.redo();
}
});
Ledger.add(window, 'hashchange', function () { App.renderRoute(); });
}
Bus.on('matrix:changed', function (p) {
/* 任何移动/撤销/重置后先重建矩阵，保证借用台与矩阵面板读到“调整后”的图（不缓存旧图） */
Matrix.build();
App.updateChrome();
if (App.route === 'schedule') Schedule.refresh();
if (App.route === 'borrow') BorrowView.refreshDynamic();
});
Bus.on('history:changed', function () {
if (App.route === 'schedule') Schedule._syncUndoButtons();
});
Bus.on('undo:done', function () { if (Kb.active) Kb.stop(); });
Bus.on('orders:changed', function () { App.updateChrome(); });
function boot() {
Store.init();
Matrix.build();
Drag.init();
bindGlobal();
if (/[?&]selftest=1/.test(location.search)) {
window.__FE062_AUTORUN = true;
if (!location.hash) location.hash = '#/selftest';
} else if (!location.hash) {
location.hash = '#/depts';
}
App.renderRoute();
document.documentElement.setAttribute('data-app-ready', '1');
window.FE = F;
window.__FE062 = F;
F.runTenRounds = function () { return SelfTest.runTenRounds(); };
F.runBorrowChecks = function () { return SelfTest.runBorrowChecks(); };
F.runAllChecks = function () { return SelfTest.runAll(); };
F.resetApp = function () { Store.reset(); Matrix.build(); App.renderRoute(); };
F.diagnostics = function () { return SelfTest.diagnostics(); };
window.__FE062_BOOTED = true;
console.log('[FE-SEC-062] boot ok', Matrix.stats());
}
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
})();
