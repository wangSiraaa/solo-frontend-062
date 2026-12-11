(function () {
'use strict';
var F = window.FE = window.FE || {};
F.CAMPUSES = [
{ id: 'cE', name: '东校区', short: '东', color: '#2563eb' },
{ id: 'cW', name: '西校区', short: '西', color: '#0d9488' },
{ id: 'cS', name: '南校区', short: '南', color: '#9333ea' }
];
F.campusMap = {};
F.CAMPUSES.forEach(function (c) { F.campusMap[c.id] = c; });
F.ROOMS = [
{ id: 'rE101', campus: 'cE', building: '明德楼', name: 'A101', cap: 120, mm: true,  maintLock: false },
{ id: 'rE102', campus: 'cE', building: '明德楼', name: 'A102', cap: 90,  mm: true,  maintLock: false },
{ id: 'rE201', campus: 'cE', building: '明德楼', name: 'B201', cap: 60,  mm: true,  maintLock: false },
{ id: 'rE305', campus: 'cE', building: '明德楼', name: 'A305', cap: 80,  mm: true,  maintLock: true  },
{ id: 'rE401', campus: 'cE', building: '求真楼', name: 'E401', cap: 200, mm: true,  maintLock: false },
{ id: 'rW101', campus: 'cW', building: '博学楼', name: 'B101', cap: 100, mm: true,  maintLock: false },
{ id: 'rW202', campus: 'cW', building: '博学楼', name: 'B202', cap: 70,  mm: true,  maintLock: false },
{ id: 'rW302', campus: 'cW', building: '博学楼', name: 'B302', cap: 60,  mm: true,  maintLock: false },
{ id: 'rW303', campus: 'cW', building: '博学楼', name: 'B303', cap: 45,  mm: false, maintLock: false },
{ id: 'rW401', campus: 'cW', building: '行知楼', name: 'W401', cap: 150, mm: true,  maintLock: false },
{ id: 'rS101', campus: 'cS', building: '致远楼', name: 'C101', cap: 110, mm: true,  maintLock: false },
{ id: 'rS102', campus: 'cS', building: '致远楼', name: 'C102', cap: 80,  mm: true,  maintLock: false },
{ id: 'rS203', campus: 'cS', building: '致远楼', name: 'C203', cap: 50,  mm: true,  maintLock: false },
{ id: 'rS301', campus: 'cS', building: '笃行楼', name: 'S301', cap: 160, mm: true,  maintLock: false },
{ id: 'rS302', campus: 'cS', building: '笃行楼', name: 'S302', cap: 60,  mm: false, maintLock: false }
];
F.roomMap = {};
F.ROOMS.forEach(function (r) { F.roomMap[r.id] = r; });
F.SEED_ROOM_LOCKS = {};
F.ROOMS.forEach(function (r) { F.SEED_ROOM_LOCKS[r.id] = !!r.maintLock; });
F.PERIODS = [
{ id: 1, label: '第1节', time: '08:00–08:45' },
{ id: 2, label: '第2节', time: '08:55–09:40' },
{ id: 3, label: '第3节', time: '10:00–10:45' },
{ id: 4, label: '第4节', time: '10:55–11:40' },
{ id: 5, label: '第5节', time: '14:00–14:45' },
{ id: 6, label: '第6节', time: '14:55–15:40' },
{ id: 7, label: '第7节', time: '16:00–16:45' },
{ id: 8, label: '第8节', time: '16:55–17:40' }
];
F.DAYS = [
{ id: 1, label: '周一' }, { id: 2, label: '周二' }, { id: 3, label: '周三' },
{ id: 4, label: '周四' }, { id: 5, label: '周五' }
];
F.WEEK_COUNT = 20;
F.EXAM_WEEKS = [18, 19];
F.DEPARTMENTS = [
{ id: 'dCS',   code: 'CS',  name: '计算机学院',     short: '计', color: '#2563eb' },
{ id: 'dMATH', code: 'MATH',name: '数学学院',       short: '数', color: '#059669' },
{ id: 'dFL',   code: 'FL',  name: '外国语学院',     short: '外', color: '#d97706' },
{ id: 'dPHY',  code: 'PHY', name: '物理学院',       short: '物', color: '#dc2626' },
{ id: 'dEM',   code: 'EM',  name: '经济管理学院',   short: '经', color: '#7c3aed' },
{ id: 'dART',  code: 'ART', name: '艺术设计学院',   short: '艺', color: '#db2777' }
];
F.deptMap = {};
F.DEPARTMENTS.forEach(function (d) { F.deptMap[d.id] = d; });
F.SEED_ENTRIES = [
{ id: 'e-cs-1', dept: 'dCS', course: '数据结构', teacher: '王砚秋', room: 'rE101', day: 1, period: 1, weeks: [1, 16] },
{ id: 'e-cs-2', dept: 'dCS', course: '数据结构', teacher: '王砚秋', room: 'rE101', day: 1, period: 3, weeks: [1, 16] },
{ id: 'e-cs-3', dept: 'dCS', course: '操作系统', teacher: '林澜',   room: 'rE102', day: 2, period: 2, weeks: [1, 16] },
{ id: 'e-cs-4', dept: 'dCS', course: '操作系统', teacher: '林澜',   room: 'rE102', day: 2, period: 4, weeks: [1, 16] },
{ id: 'e-cs-5', dept: 'dCS', course: '软件工程实训', teacher: '李知行', room: 'rW302', day: 1, period: 3, weeks: [1, 16] },
{ id: 'e-cs-6', dept: 'dCS', course: '计算机网络', teacher: '赵启铭', room: 'rE201', day: 3, period: 1, weeks: [1, 16] },
{ id: 'e-cs-7', dept: 'dCS', course: '计算机网络', teacher: '赵启铭', room: 'rE201', day: 3, period: 3, weeks: [1, 16] },
{ id: 'e-cs-8', dept: 'dCS', course: '数据库原理', teacher: '陈墨',   room: 'rE101', day: 4, period: 2, weeks: [1, 16] },
{ id: 'e-cs-9', dept: 'dCS', course: '人工智能导论', teacher: '周岚', room: 'rS101', day: 5, period: 5, weeks: [3, 16] },
{ id: 'e-ma-1', dept: 'dMATH', course: '高等数学', teacher: '顾清源', room: 'rE101', day: 1, period: 2, weeks: [1, 18] },
{ id: 'e-ma-2', dept: 'dMATH', course: '高等数学', teacher: '顾清源', room: 'rE101', day: 3, period: 2, weeks: [1, 18] },
{ id: 'e-ma-3', dept: 'dMATH', course: '线性代数', teacher: '沈知微', room: 'rW101', day: 2, period: 1, weeks: [1, 16] },
{ id: 'e-ma-4', dept: 'dMATH', course: '线性代数', teacher: '沈知微', room: 'rW101', day: 2, period: 3, weeks: [1, 16] },
{ id: 'e-ma-5', dept: 'dMATH', course: '概率论与统计', teacher: '韩松', room: 'rS102', day: 4, period: 1, weeks: [1, 16] },
{ id: 'e-ma-6', dept: 'dMATH', course: '数学建模', teacher: '苏晚',   room: 'rW202', day: 5, period: 6, weeks: [2, 17] },
{ id: 'e-fl-1', dept: 'dFL', course: '综合英语', teacher: '何静',   room: 'rW303', day: 1, period: 4, weeks: [1, 16] },
{ id: 'e-fl-2', dept: 'dFL', course: '综合英语', teacher: '何静',   room: 'rW303', day: 3, period: 4, weeks: [1, 16] },
{ id: 'e-fl-3', dept: 'dFL', course: '大学英语', teacher: '罗依',   room: 'rE102', day: 4, period: 3, weeks: [1, 16] },
{ id: 'e-fl-4', dept: 'dFL', course: '日语入门', teacher: '叶知秋', room: 'rS101', day: 2, period: 5, weeks: [1, 16] },
{ id: 'e-fl-5', dept: 'dFL', course: '英语口译', teacher: '黎南',   room: 'rW101', day: 5, period: 2, weeks: [1, 16] },
{ id: 'e-ph-1', dept: 'dPHY', course: '大学物理', teacher: '秦朗', room: 'rE201', day: 1, period: 5, weeks: [1, 16] },
{ id: 'e-ph-2', dept: 'dPHY', course: '物理实验', teacher: '秦朗', room: 'rE201', day: 2, period: 7, weeks: [1, 16] },
{ id: 'e-ph-3', dept: 'dPHY', course: '电磁学', teacher: '魏征',   room: 'rS301', day: 3, period: 4, weeks: [1, 16] },
{ id: 'e-ph-4', dept: 'dPHY', course: '光学实验', teacher: '魏征',   room: 'rS302', day: 4, period: 6, weeks: [1, 16] },
{ id: 'e-ph-5', dept: 'dPHY', course: '力学', teacher: '高岩',   room: 'rE102', day: 5, period: 1, weeks: [1, 16] },
{ id: 'e-em-1', dept: 'dEM', course: '微观经济学', teacher: '孟德', room: 'rW401', day: 1, period: 6, weeks: [1, 16] },
{ id: 'e-em-2', dept: 'dEM', course: '宏观经济学', teacher: '孟德', room: 'rW401', day: 3, period: 6, weeks: [1, 16] },
{ id: 'e-em-3', dept: 'dEM', course: '会计学基础', teacher: '简宁', room: 'rS101', day: 4, period: 3, weeks: [1, 16] },
{ id: 'e-em-4', dept: 'dEM', course: '市场营销', teacher: '程实', room: 'rW202', day: 2, period: 6, weeks: [1, 16] },
{ id: 'e-em-5', dept: 'dEM', course: '统计学', teacher: '谷雨',   room: 'rS203', day: 5, period: 3, weeks: [1, 16] },
{ id: 'e-ar-1', dept: 'dART', course: '设计基础', teacher: '林栖', room: 'rS301', day: 1, period: 7, weeks: [1, 16] },
{ id: 'e-ar-2', dept: 'dART', course: '视觉传达', teacher: '林栖', room: 'rS301', day: 3, period: 7, weeks: [1, 16] },
{ id: 'e-ar-3', dept: 'dART', course: '素描', teacher: '白石',     room: 'rS302', day: 2, period: 8, weeks: [1, 16] },
{ id: 'e-ar-4', dept: 'dART', course: '数字媒体艺术', teacher: '唐糖', room: 'rE401', day: 4, period: 8, weeks: [1, 16] },
{ id: 'e-ar-5', dept: 'dART', course: '环境设计', teacher: '原野', room: 'rS203', day: 5, period: 7, weeks: [1, 16] }
];
F.SEED_ORDERS = [
{
id: 'BO-2026-001', sealed: true, status: 'approved', code: 'OK',
dept: 'dCS', applicant: '陈立（计算机学院教务办）', contact: '138-0000-0621',
week: 12, day: 1, period: 3, room: 'rW302', reason: '软件工程实训·跨校区联合实训',
sourceEntry: 'e-cs-5', revision: 0,
createdAt: '2026-09-02T09:12:00+08:00', note: '历史借单，已封存不可改写'
},
{
id: 'BO-2026-002', sealed: true, status: 'rejected', code: 'EXAM_FREEZE',
dept: 'dMATH', applicant: '沈知微', contact: '138-0000-0622',
week: 18, day: 3, period: 2, room: 'rW101', reason: '期末考试命题研讨',
sourceEntry: null, revision: 0,
createdAt: '2026-12-01T14:05:00+08:00', note: '考试周西校区冻结，当即拒批'
},
{
id: 'BO-2026-003', sealed: true, status: 'approved', code: 'OK',
dept: 'dFL', applicant: '何静', contact: '138-0000-0623',
week: 12, day: 4, period: 5, room: 'rS101', reason: '英语听力模拟考试',
sourceEntry: null, revision: 0,
createdAt: '2026-09-20T10:30:00+08:00', note: '南校区教室，设备完好'
},
{
id: 'BO-2026-004', sealed: true, status: 'rejected', code: 'EQUIPMENT_LOCK',
dept: 'dPHY', applicant: '秦朗', contact: '138-0000-0624',
week: 12, day: 2, period: 7, room: 'rE305', reason: '大学物理演示实验借用',
sourceEntry: null, revision: 0,
createdAt: '2026-10-08T16:40:00+08:00', note: '多媒体设备检修锁闭，当即拒批'
}
];
F.DEFAULT_SETTINGS = {
examWeeks: F.EXAM_WEEKS.slice(),
freeze: { cE: false, cW: true, cS: false },
locks: { rE305: true }
};
})();
