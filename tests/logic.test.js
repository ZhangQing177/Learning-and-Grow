/* 业务逻辑回归测试（在 Node 中加载浏览器脚本，桩替换浏览器 API） */
const path = require('path');
const fs = require('fs');
const assert = require('assert');

const store = {};
global.localStorage = {
  getItem: k => (k in store ? store[k] : null),
  setItem: (k, v) => { store[k] = String(v); },
  removeItem: k => { delete store[k]; }
};
global.window = global;
global.document = { getElementById: () => null, createElement: () => ({ style: {}, setAttribute() {}, addEventListener() {} }) };
global.XLSX = require(path.join(__dirname, '../js/vendor/xlsx.full.min.js'));
global.window.XLSX = global.XLSX;

const base = path.join(__dirname, '../js');
['core.js', 'model.js', 'excel.js'].forEach(f => {
  const code = fs.readFileSync(path.join(base, f), 'utf8');
  new Function('window', 'localStorage', 'document', 'XLSX', code).call(global, global, global.localStorage, global.document, global.XLSX);
});
const LP = global.LP;

/* 1. 初始数据为空（仅管理员账号 + 其自动生成的员工档案），管理员账号可登录 */
assert.strictEqual(LP.state.employees.length, 1, '初始仅自动生成管理员的员工档案');
assert.strictEqual(LP.state.employees[0].empId, '300332');
assert.strictEqual(LP.state.employees[0].isAdminAccount, true);
assert.strictEqual(LP.state.courses.length, 0);
assert.strictEqual(LP.state.records.length, 0);
assert.strictEqual(LP.state.plans.length, 0);
assert.strictEqual(LP.state.knowledge.length, 0);
assert.ok(LP.auth.adminLogin('300332', '888888'));
assert.ok(!LP.auth.adminLogin('300332', 'wrong'));

/* 1b. 管理员账号兼具学员端：学员端登录密码 = 管理员密码；档案不可删除/不可导入重复 */
assert.ok(LP.auth.learnerLogin('300332', '888888').ok, '管理员账号可登录学员端');
assert.ok(!LP.auth.learnerLogin('300332', '300332').ok, '学员端不接受工号作为密码');
assert.ok(!LP.auth.learnerLogin('300332', 'wrong').ok);
assert.ok(!LP.emp.remove('300332').ok, '管理员员工档案不可删除');
assert.ok(!LP.emp.upsert({ empId: '300332', name: '重复导入' }).ok, '不可重复添加管理员工号');
assert.ok(!LP.auth.resetLearnerPassword('300332').ok);
assert.ok(!LP.auth.changeLearnerPassword('300332', '888888', '123456').ok);
assert.strictEqual(LP.emp.list().length, 1);
console.log('✓ 初始数据为空 + 管理员账号 300332/888888 + 双端口员工档案');

/* 2. 课程：分类校验、积分、考试 */
const q = [
  { type: 'single', stem: '单选', options: [{ key: 'A', text: 'a' }, { key: 'B', text: 'b' }], answer: 'A', score: 30 },
  { type: 'multi', stem: '多选', options: [{ key: 'A', text: 'a' }, { key: 'B', text: 'b' }, { key: 'C', text: 'c' }], answer: 'ABC', score: 30 },
  { type: 'judge', stem: '判断', options: [{ key: 'A', text: '正确' }, { key: 'B', text: '错误' }], answer: '错误', score: 20 },
  { type: 'blank', stem: '填空', options: [], answer: 'WZ|wz', score: 20 }
];
const c1 = LP.course.add({ title: '新员工入职指引', category: '新员工之旅', points: 10, videoFileId: 'V1', durationSec: 600 });
assert.ok(c1.ok, c1.msg);
const c2 = LP.course.add({ title: '通用安全培训', category: 'General and Basic', points: 5, hasExam: true, totalScore: 100, passScore: 60, questions: q, videoFileId: 'V2', durationSec: 300 });
assert.ok(c2.ok, c2.msg);
assert.ok(!LP.course.add({ title: 'x', category: '不存在分类', videoFileId: 'V' }).ok);
assert.ok(!LP.course.add({ title: 'x', category: 'Personal Excellence' }).ok, '无视频应失败');
assert.ok(!LP.course.add({ title: 'x', category: 'Personal Excellence', videoFileId: 'V', hasExam: true, questions: q, totalScore: 100, passScore: 120 }).ok, '合格分>总分应失败');
console.log('✓ 课程创建与校验');

/* 3. 员工导入 + 新员工识别（≤7 天） */
const rows = [
  { __row: 2, empId: 'E001', name: '张三', dept: '生产部', position: '操作工', empType: '正式工', level: 'P3', hireDate: '2026-12-05' },
  { __row: 3, empId: 'E002', name: '李四', dept: '质量部', position: '检验员', empType: '试用期', level: 'P2', hireDate: '2026-11-01' },
  { __row: 4, empId: 'E003', name: '王五', dept: '生产部', position: '班长', empType: '正式工', level: 'M1', hireDate: '2026-12-12' },
  { __row: 5, empId: '', name: '缺工号', hireDate: '2026-12-05' },
  { __row: 6, empId: 'E001', name: '重复', hireDate: '2026-12-05' }
];
const res = LP.emp.importRows(rows, { refDate: '2026-12-07' });
assert.strictEqual(res.added, 3);
assert.strictEqual(res.failed.length, 2);
assert.deepStrictEqual(res.newbies.map(n => n.empId), ['E001', 'E003'], '入职间隔 ≤7 天应识别为新员工（含未来日期）');
assert.strictEqual(res.newbieCourses, 2, '新员工应自动下发新员工之旅全部课程');
assert.ok(LP.record.findBy('E001', c1.course.id), 'E001 应有必修记录');
assert.strictEqual(LP.record.findBy('E001', c1.course.id).kind, 'required');
assert.strictEqual(LP.record.findBy('E001', c1.course.id).source, 'newbie');
assert.strictEqual(LP.record.findBy('E002', c1.course.id), null, '非新员工不应自动下发');
console.log('✓ 批量导入 + 新员工识别与新员工之旅自动下发');

/* 4. 管理员下发（必修）与学员自选（选修） */
const a = LP.assign([c2.course.id], ['E001', 'E002']);
assert.strictEqual(a.created.length, 2);
const again = LP.assign([c2.course.id], ['E001']);
assert.strictEqual(again.created.length, 0);
assert.strictEqual(again.skipped.length, 1);
const se = LP.selfEnroll('E003', c2.course.id);
assert.strictEqual(se.record.kind, 'elective');
assert.strictEqual(LP.record.findBy('E003', c2.course.id).status, 'in_progress');
console.log('✓ 下发=必修 / 自选=选修 / 重复下发跳过');

/* 5. 考试：未看完视频不可考试；判分；通过发证；未通过要求继续培训 */
const rec = LP.record.findBy('E001', c2.course.id);
assert.ok(!LP.record.submitExam(rec.id, { 0: 'A' }).ok, '未看完视频不可考试');
LP.record.markVideoDone(rec.id);
const bad = LP.record.submitExam(rec.id, { 0: 'B', 1: 'AB', 2: 'A', 3: 'wrong' });
assert.ok(bad.ok);
assert.strictEqual(bad.grade.score, 0);
assert.strictEqual(bad.grade.pass, false);
assert.strictEqual(bad.record.status, 'in_progress');
assert.strictEqual(bad.record.needRetake, true);
assert.strictEqual(bad.record.videoDone, false, '未通过应要求继续培训（重置观看进度）');
assert.ok(!LP.record.submitExam(rec.id, { 0: 'A' }).ok, '未重新看完视频不可再次考试');

LP.record.markVideoDone(rec.id);
const good = LP.record.submitExam(rec.id, { 0: 'A', 1: 'CBA', 2: 'B', 3: ' wz ' });
assert.strictEqual(good.grade.score, 100);
assert.strictEqual(good.grade.pass, true);
assert.strictEqual(good.record.status, 'completed');
assert.ok(/^CERT-\d{4}-\d{5}$/.test(good.record.certNo), '应发放证书编号');
assert.strictEqual(LP.stats.empPoints('E001'), 5);
assert.strictEqual(LP.stats.empCounts('E001').pending, 1, '新员工之旅课程仍在进行中');
assert.strictEqual(LP.stats.empCounts('E001').done, 1);
console.log('✓ 考试判分（单选/多选/判断/填空）+ 合格发证 + 未通过继续培训');

/* 6. 无考试课程：看完视频即完成并计积分/学时 */
const rec1 = LP.record.findBy('E001', c1.course.id);
LP.record.markVideoDone(rec1.id);
LP.record.complete(rec1.id);
assert.strictEqual(rec1.status, 'completed');
assert.strictEqual(LP.stats.empPoints('E001'), 15);
assert.strictEqual(LP.fmtHours(LP.stats.empSeconds('E001')), '0.3'); // 600s + 300s = 0.25h
console.log('✓ 无考试课程完成 + 积分/学时累计');

/* 7. 培训计划 */
assert.ok(!LP.plan.add({ courseName: '', date: '2026-12-20', status: '完成' }).ok);
assert.ok(!LP.plan.add({ courseName: 'x', date: '2026-12-20', status: '进行中' }).ok, '状态仅限 完成/延迟/取消');
const p = LP.plan.add({ courseName: '班组长能力提升', form: '线下集中', headcount: 30, date: '2026-12-20', duration: 4, status: '延迟' });
assert.ok(p.ok);
assert.ok(LP.plan.update(p.plan.id, { status: '完成' }).ok);
assert.strictEqual(LP.plan.find(p.plan.id).status, '完成');
console.log('✓ 培训计划维护');

/* 8. 排行榜按真实数据排序 */
const rank = LP.stats.ranking();
assert.strictEqual(rank[0].empId, 'E001');
assert.strictEqual(rank[0].points, 15);
assert.strictEqual(rank[rank.length - 1].points, 0);
console.log('✓ 积分排行来自真实完成记录');

/* 9. Excel 解析：员工表头别名 + 考试题型 */
const wb = XLSX.utils.book_new();
XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([
  ['工号', '姓名', '部门', '岗位', '员工类型', '职级', '入职时间'],
  ['E010', '赵六', '生产部', '操作工', '正式工', 'P3', '2026-12-06']
]), '员工信息');
const buf = XLSX.write(wb, { type: 'array', bookType: 'xlsx' });
const fakeFile = { name: 'emp.xlsx', size: buf.length, type: '' };
LP.readFileAsArrayBuffer = () => Promise.resolve(buf);
LP.excel.parseEmployees(fakeFile).then(r => {
  assert.strictEqual(r.rows.length, 1);
  assert.strictEqual(r.rows[0].empId, 'E010');
  assert.strictEqual(r.rows[0].level, 'P3');

  const wb2 = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb2, XLSX.utils.aoa_to_sheet([
    ['题型', '题干', '选项A', '选项B', '选项C', '选项D', '答案', '分值'],
    ['单选', '1+1=?', '1', '2', '3', '4', 'B', 10],
    ['多选', '下列偶数', '1', '2', '3', '4', 'B,D', 20],
    ['判断', '地球是圆的', '', '', '', '', '对', 10],
    ['填空', '公司英文缩写', '', '', '', '', 'WZ|wz', 10],
    ['单选', '坏题', '1', '2', '', '', 'Z', 10]
  ]), '考试题目');
  const buf2 = XLSX.write(wb2, { type: 'array', bookType: 'xlsx' });
  LP.readFileAsArrayBuffer = () => Promise.resolve(buf2);
  return LP.excel.parseExam({ name: 'exam.xlsx' }).then(er => {
    assert.strictEqual(er.questions.length, 4);
    assert.strictEqual(er.sum, 50);
    assert.strictEqual(er.errors.length, 1, '非法答案应报错');
    assert.strictEqual(er.questions[1].answer, 'BD');
    assert.strictEqual(er.questions[2].answer, '正确');
    console.log('✓ Excel 导入解析（员工 + 考试四类题型）');

    /* 10. 知识库类型限制 */
    assert.ok(!LP.knowledge.add({ ext: 'pdf', fileId: 'F' }).ok);
    assert.ok(LP.knowledge.add({ ext: 'pptx', fileName: 'a.pptx', fileId: 'F1', size: 100 }).ok);
    console.log('✓ 知识库仅允许 PPT/Word/Excel');

    console.log('\n全部业务逻辑测试通过');
  });
}).catch(e => { console.error('FAILED:', e); process.exit(1); });
