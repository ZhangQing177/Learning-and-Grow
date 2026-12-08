/* =========================================================
 * model.js —— 领域模型与业务规则
 * 全部数据来自真实操作，初始为空；不做任何演示数据填充。
 * ========================================================= */
(function () {
  'use strict';
  var LP = (window.LP = window.LP || {});

  function S() { return LP.state; }
  function save() { return LP.saveState(); }
  function nextId(kind, prefix) {
    S().seq[kind] = (S().seq[kind] || 0) + 1;
    var n = S().seq[kind];
    return prefix + String(n).padStart(4, '0');
  }

  /* ================= 账号 ================= */
  LP.auth = {
    adminLogin: function (empId, password) {
      var a = S().admin;
      return String(empId).trim() === a.empId && String(password) === a.password;
    },
    learnerLogin: function (empId, password) {
      var id = String(empId).trim();
      var e = LP.emp.find(id);
      if (!e) return { ok: false, msg: '工号不存在，请联系管理员添加员工信息' };
      /* 管理员账号自带学员端：密码与管理员密码一致 */
      var isAdminAcc = id === S().admin.empId;
      var pwd = isAdminAcc ? S().admin.password : (e.password || e.empId);
      if (String(password) !== String(pwd)) {
        return { ok: false, msg: isAdminAcc ? '密码不正确（该账号密码即管理员密码）' : '密码不正确（初始密码为本人工号）' };
      }
      return { ok: true, emp: e };
    },
    changeAdminPassword: function (oldPwd, newPwd) {
      if (String(oldPwd) !== S().admin.password) return { ok: false, msg: '原密码不正确' };
      if (!newPwd || String(newPwd).length < 6) return { ok: false, msg: '新密码至少 6 位' };
      S().admin.password = String(newPwd);
      save();
      return { ok: true };
    },
    changeLearnerPassword: function (empId, oldPwd, newPwd) {
      var e = LP.emp.find(empId);
      if (!e) return { ok: false, msg: '账号不存在' };
      if (String(empId) === S().admin.empId) {
        return { ok: false, msg: '该账号与管理员账号共用同一密码，请返回管理员端「系统与备份」中修改' };
      }
      var pwd = e.password || e.empId;
      if (String(oldPwd) !== String(pwd)) return { ok: false, msg: '原密码不正确' };
      if (!newPwd || String(newPwd).length < 6) return { ok: false, msg: '新密码至少 6 位' };
      e.password = String(newPwd);
      save();
      return { ok: true };
    },
    resetLearnerPassword: function (empId) {
      var e = LP.emp.find(empId);
      if (!e) return { ok: false, msg: '账号不存在' };
      if (String(empId) === S().admin.empId) {
        return { ok: false, msg: '管理员账号密码不可重置，请在「系统与备份」中修改' };
      }
      e.password = e.empId;
      save();
      return { ok: true };
    }
  };

  /* ================= 员工 ================= */
  var EMP_FIELDS = ['empId', 'name', 'dept', 'position', 'empType', 'level', 'hireDate'];

  LP.emp = {
    fields: EMP_FIELDS,
    list: function () { return S().employees.slice(); },
    find: function (empId) {
      var id = String(empId);
      for (var i = 0; i < S().employees.length; i++) if (S().employees[i].empId === id) return S().employees[i];
      return null;
    },
    /* 入职日期与参考日期间隔 ≤ 7 天 → 识别为新员工 */
    isNewHire: function (hireDate, refDate) {
      var h = LP.parseDate(hireDate);
      if (!h) return false;
      var r = LP.parseDate(refDate) || new Date();
      return Math.abs(LP.daysBetween(h, r)) <= 7;
    },
    /* 新增或更新单个员工；返回识别结果与触发的新员工之旅下发情况 */
    upsert: function (data, opts) {
      opts = opts || {};
      var refDate = opts.refDate || LP.todayStr();
      var empId = String(data.empId || '').trim();
      var name = String(data.name || '').trim();
      if (!empId) return { ok: false, msg: '工号不能为空' };
      if (!name) return { ok: false, msg: '姓名不能为空' };
      if (empId === S().admin.empId) return { ok: false, msg: '该工号为管理员账号（系统已自动生成其员工档案），不可重复添加或导入' };

      var existed = LP.emp.find(empId);
      if (existed && opts.skipExisting) return { ok: true, skipped: true, emp: existed };

      var hire = LP.parseDate(data.hireDate);
      var emp = existed || { empId: empId, createdAt: Date.now(), password: empId };
      emp.name = name;
      emp.dept = String(data.dept || '').trim();
      emp.position = String(data.position || '').trim();
      emp.empType = String(data.empType || '').trim();
      emp.level = String(data.level || '').trim();
      emp.hireDate = hire ? LP.todayStr(hire) : '';
      emp.isNewbie = LP.emp.isNewHire(emp.hireDate, refDate);
      emp.updatedAt = Date.now();
      if (!existed) S().employees.push(emp);

      var res = { ok: true, emp: emp, isNew: !existed, updated: !!existed, newbie: emp.isNewbie, assigned: [] };
      if (emp.isNewbie) {
        res.assigned = LP.assignNewbieJourney(emp.empId);
      }
      save();
      return res;
    },
    update: function (empId, patch) {
      var e = LP.emp.find(empId);
      if (!e) return { ok: false, msg: '员工不存在' };
      var keys = ['name', 'dept', 'position', 'empType', 'level', 'hireDate'];
      keys.forEach(function (k) {
        if (k in patch) {
          if (k === 'hireDate') {
            var d = LP.parseDate(patch[k]);
            e.hireDate = d ? LP.todayStr(d) : '';
          } else {
            e[k] = String(patch[k] || '').trim();
          }
        }
      });
      if (!e.name) return { ok: false, msg: '姓名不能为空' };
      e.updatedAt = Date.now();
      save();
      return { ok: true, emp: e };
    },
    remove: function (empId) {
      var id = String(empId);
      if (id === S().admin.empId) return { ok: false, msg: '管理员账号的员工档案不可删除（该账号兼具管理员端与学员端）' };
      var before = S().employees.length;
      S().employees = S().employees.filter(function (e) { return e.empId !== id; });
      if (S().employees.length === before) return { ok: false, msg: '员工不存在' };
      S().records = S().records.filter(function (r) { return r.empId !== id; });
      save();
      return { ok: true };
    },
    /* 批量导入：rows 为已映射的对象数组 */
    importRows: function (rows, opts) {
      opts = opts || {};
      var refDate = opts.refDate || LP.todayStr();
      var result = { total: rows.length, added: 0, updated: 0, skipped: 0, failed: [], newbies: [], newbieCourses: 0, refDate: refDate };
      var seen = {};
      rows.forEach(function (row, idx) {
        var rowNo = row.__row || idx + 2;
        var empId = String(row.empId || '').trim();
        if (!empId) { result.failed.push({ row: rowNo, empId: empId, reason: '工号为空' }); return; }
        if (seen[empId]) { result.failed.push({ row: rowNo, empId: empId, reason: '与第 ' + seen[empId] + ' 行工号重复' }); return; }
        seen[empId] = rowNo;
        if (!String(row.name || '').trim()) { result.failed.push({ row: rowNo, empId: empId, reason: '姓名为空' }); return; }
        if (row.hireDate && !LP.parseDate(row.hireDate)) {
          result.failed.push({ row: rowNo, empId: empId, reason: '入职时间格式无法识别（示例：2026-12-01）' });
          return;
        }
        var r = LP.emp.upsert(row, { refDate: refDate, skipExisting: opts.skipExisting });
        if (!r.ok) { result.failed.push({ row: rowNo, empId: empId, reason: r.msg }); return; }
        if (r.skipped) { result.skipped++; return; }
        if (r.isNew) result.added++; else result.updated++;
        if (r.newbie) {
          result.newbies.push({ empId: empId, name: r.emp.name, hireDate: r.emp.hireDate, assigned: r.assigned.length });
          result.newbieCourses += r.assigned.length;
        }
      });
      save();
      return result;
    },
    /* 供筛选器使用的去重字典 */
    dict: function (key) {
      var set = {};
      S().employees.forEach(function (e) { if (e[key]) set[e[key]] = 1; });
      return Object.keys(set).sort();
    }
  };

  /* ================= 课程 ================= */
  LP.course = {
    list: function () { return S().courses.slice(); },
    find: function (id) {
      for (var i = 0; i < S().courses.length; i++) if (S().courses[i].id === id) return S().courses[i];
      return null;
    },
    byCategory: function (cat) {
      return S().courses.filter(function (c) { return c.category === cat; });
    },
    add: function (data) {
      var title = String(data.title || '').trim();
      if (!title) return { ok: false, msg: '课程名称不能为空' };
      if (LP.ALL_CATEGORIES.indexOf(data.category) < 0) return { ok: false, msg: '请选择课程分类' };
      if (!data.videoFileId) return { ok: false, msg: '请上传课程视频' };
      var hasExam = !!data.hasExam;
      if (hasExam) {
        if (!data.questions || !data.questions.length) return { ok: false, msg: '已开启考试，请上传考试资料（Excel）' };
        var ts = Number(data.totalScore), ps = Number(data.passScore);
        if (!(ts > 0)) return { ok: false, msg: '请设置考试总分（大于 0）' };
        if (!(ps >= 0) || ps > ts) return { ok: false, msg: '合格分需在 0 与总分之间' };
      }
      var c = {
        id: nextId('course', 'C'),
        title: title,
        category: data.category,
        points: Math.max(0, Number(data.points) || 0),
        hasExam: hasExam,
        totalScore: hasExam ? Number(data.totalScore) : 0,
        passScore: hasExam ? Number(data.passScore) : 0,
        questions: hasExam ? data.questions : [],
        videoFileId: data.videoFileId,
        videoName: data.videoName || '',
        videoSize: data.videoSize || 0,
        durationSec: Number(data.durationSec) || 0,
        desc: String(data.desc || '').trim(),
        createdAt: Date.now()
      };
      S().courses.push(c);
      save();
      return { ok: true, course: c };
    },
    update: function (id, patch) {
      var c = LP.course.find(id);
      if (!c) return { ok: false, msg: '课程不存在' };
      if ('title' in patch) {
        if (!String(patch.title).trim()) return { ok: false, msg: '课程名称不能为空' };
        c.title = String(patch.title).trim();
      }
      if ('category' in patch && LP.ALL_CATEGORIES.indexOf(patch.category) >= 0) c.category = patch.category;
      if ('points' in patch) c.points = Math.max(0, Number(patch.points) || 0);
      if ('desc' in patch) c.desc = String(patch.desc || '').trim();
      if ('videoFileId' in patch && patch.videoFileId) {
        var old = c.videoFileId;
        c.videoFileId = patch.videoFileId;
        c.videoName = patch.videoName || c.videoName;
        c.videoSize = patch.videoSize || 0;
        c.durationSec = Number(patch.durationSec) || 0;
        if (old && old !== patch.videoFileId) LP.files.del(old).catch(function () {});
      }
      if ('hasExam' in patch) {
        var want = !!patch.hasExam;
        if (want && !(patch.questions && patch.questions.length) && !(c.questions && c.questions.length)) {
          return { ok: false, msg: '开启考试需上传考试资料（Excel）' };
        }
        c.hasExam = want;
        if (want) {
          if (patch.questions && patch.questions.length) c.questions = patch.questions;
          var ts = 'totalScore' in patch ? Number(patch.totalScore) : c.totalScore;
          var ps = 'passScore' in patch ? Number(patch.passScore) : c.passScore;
          if (!(ts > 0)) return { ok: false, msg: '请设置考试总分（大于 0）' };
          if (!(ps >= 0) || ps > ts) return { ok: false, msg: '合格分需在 0 与总分之间' };
          c.totalScore = ts; c.passScore = ps;
        }
      }
      save();
      return { ok: true, course: c };
    },
    remove: function (id) {
      var c = LP.course.find(id);
      if (!c) return { ok: false, msg: '课程不存在' };
      S().courses = S().courses.filter(function (x) { return x.id !== id; });
      S().records = S().records.filter(function (r) { return r.courseId !== id; });
      if (c.videoFileId) LP.files.del(c.videoFileId).catch(function () {});
      save();
      return { ok: true };
    },
    questionScoreSum: function (c) {
      return (c.questions || []).reduce(function (a, q) { return a + (Number(q.score) || 0); }, 0);
    }
  };

  /* ================= 学习记录 / 下发 ================= */
  LP.record = {
    list: function () { return S().records.slice(); },
    find: function (id) {
      for (var i = 0; i < S().records.length; i++) if (S().records[i].id === id) return S().records[i];
      return null;
    },
    findBy: function (empId, courseId) {
      for (var i = 0; i < S().records.length; i++) {
        var r = S().records[i];
        if (r.empId === String(empId) && r.courseId === courseId) return r;
      }
      return null;
    },
    byEmp: function (empId) {
      var id = String(empId);
      return S().records.filter(function (r) { return r.empId === id; });
    },
    create: function (empId, courseId, kind, source) {
      var r = {
        id: nextId('record', 'R'),
        empId: String(empId),
        courseId: courseId,
        kind: kind,            // required 必修 | elective 选修
        source: source,        // assign 管理员下发 | self 学员自选 | newbie 新员工之旅
        status: 'in_progress', // in_progress 进行中 | completed 已完成
        watchedSec: 0,
        maxWatchedSec: 0,
        videoDone: false,
        examAttempts: 0,
        lastScore: null,
        passed: false,
        score: null,
        needRetake: false,
        completedAt: null,
        certNo: null,
        createdAt: Date.now()
      };
      S().records.push(r);
      return r;
    },
    saveWatch: function (id, watchedSec, maxWatchedSec) {
      var r = LP.record.find(id);
      if (!r || r.status === 'completed') return;
      r.watchedSec = Math.max(0, Math.floor(watchedSec || 0));
      r.maxWatchedSec = Math.max(r.maxWatchedSec || 0, Math.floor(maxWatchedSec || 0));
      save();
    },
    markVideoDone: function (id) {
      var r = LP.record.find(id);
      if (!r || r.status === 'completed') return r;
      if (!r.videoDone) { r.videoDone = true; r.watchedSec = Math.max(r.watchedSec, 0); save(); }
      return r;
    },
    /* 未通过后要求继续培训：清空观看进度，需重新完整学习 */
    resetWatch: function (id) {
      var r = LP.record.find(id);
      if (!r) return null;
      r.videoDone = false;
      r.watchedSec = 0;
      r.maxWatchedSec = 0;
      save();
      return r;
    },
    /* 交卷判分 */
    submitExam: function (id, answers) {
      var r = LP.record.find(id);
      if (!r) return { ok: false, msg: '学习记录不存在' };
      if (r.status === 'completed') return { ok: false, msg: '该课程已完成，无需再次考试' };
      var c = LP.course.find(r.courseId);
      if (!c || !c.hasExam) return { ok: false, msg: '该课程未开启考试' };
      if (!r.videoDone) return { ok: false, msg: '请先完整观看课程视频后再参加考试' };

      var g = LP.gradeExam(c, answers);
      r.examAttempts = (r.examAttempts || 0) + 1;
      r.lastScore = g.score;
      r.score = g.score;
      r.passed = g.pass;
      r.lastExamAt = Date.now();
      if (g.pass) {
        r.needRetake = false;
        LP.record.complete(r.id);
      } else {
        r.needRetake = true;
        LP.record.resetWatch(r.id);
      }
      save();
      return { ok: true, grade: g, record: r, course: c };
    },
    complete: function (id) {
      var r = LP.record.find(id);
      if (!r || r.status === 'completed') return r;
      var c = LP.course.find(r.courseId);
      r.status = 'completed';
      r.completedAt = Date.now();
      r.certNo = LP.cert.issue(r, c);
      save();
      return r;
    }
  };

  /* 批量下发：同一课程可下发给单个/多个员工 */
  LP.assign = function (courseIds, empIds) {
    var created = [], skipped = [];
    (courseIds || []).forEach(function (cid) {
      var c = LP.course.find(cid);
      if (!c) return;
      (empIds || []).forEach(function (eid) {
        if (!LP.emp.find(eid)) return;
        if (LP.record.findBy(eid, cid)) { skipped.push({ empId: eid, courseId: cid }); return; }
        var r = LP.record.create(eid, cid, 'required', 'assign');
        created.push({ empId: eid, courseId: cid, recordId: r.id });
      });
    });
    save();
    return { created: created, skipped: skipped };
  };

  /* 新员工之旅：自动下发该分类下全部课程（必修） */
  LP.assignNewbieJourney = function (empId) {
    var list = LP.course.byCategory(LP.NEWBIE_CATEGORY);
    var out = [];
    list.forEach(function (c) {
      if (LP.record.findBy(empId, c.id)) return;
      var r = LP.record.create(empId, c.id, 'required', 'newbie');
      out.push({ courseId: c.id, title: c.title, recordId: r.id });
    });
    save();
    return out;
  };

  /* 学员自由选课（选修） */
  LP.selfEnroll = function (empId, courseId) {
    if (!LP.emp.find(empId)) return { ok: false, msg: '员工不存在' };
    var c = LP.course.find(courseId);
    if (!c) return { ok: false, msg: '课程不存在' };
    var exist = LP.record.findBy(empId, courseId);
    if (exist) return { ok: true, record: exist, existed: true };
    var r = LP.record.create(empId, courseId, 'elective', 'self');
    save();
    return { ok: true, record: r };
  };

  /* ================= 考试判分 ================= */
  function normText(s) {
    var t = String(s == null ? '' : s);
    if (typeof t.normalize === 'function') t = t.normalize('NFKC');
    return t.replace(/\s+/g, '').toLowerCase();
  }
  function normLetters(s) {
    return String(s == null ? '' : s).toUpperCase().replace(/[^A-Z]/g, '').split('').sort().join('');
  }
  function normJudge(s) {
    var t = normText(s);
    if (['正确', '对', '是', 'true', 't', 'yes', 'y', '√', '✓', '1'].indexOf(t) >= 0) return '正确';
    if (['错误', '错', '否', 'false', 'f', 'no', 'n', '×', 'x', '0'].indexOf(t) >= 0) return '错误';
    return t;
  }

  function resolveOptionText(q, v) {
    var s = String(v == null ? '' : v).trim().toUpperCase();
    if (/^[A-F]$/.test(s)) {
      var hit = (q.options || []).filter(function (o) { return o.key === s; })[0];
      if (hit) return hit.text;
    }
    return v;
  }

  LP.exam = {
    normText: normText, normLetters: normLetters, normJudge: normJudge, resolveOptionText: resolveOptionText,
    /* 判分：answers 为 { 题目序号: 学员答案 } */
    grade: function (course, answers) {
      var qs = course.questions || [];
      var total = 0, score = 0, details = [];
      qs.forEach(function (q, i) {
        var full = Number(q.score) || 0;
        total += full;
        var ua = answers ? answers[i] : undefined;
        var ok = false;
        if (q.type === 'single') {
          ok = normLetters(ua) === normLetters(q.answer);
        } else if (q.type === 'multi') {
          ok = normLetters(ua) === normLetters(q.answer);
        } else if (q.type === 'judge') {
          ok = normJudge(resolveOptionText(q, ua)) === normJudge(q.answer);
        } else if (q.type === 'blank') {
          var accept = String(q.answer).split('|').map(normText).filter(Boolean);
          ok = accept.indexOf(normText(ua)) >= 0;
        }
        if (ok) score += full;
        details.push({ index: i, type: q.type, score: full, correct: ok, userAnswer: ua == null ? '' : ua, answer: q.answer });
      });
      var pass = score >= (Number(course.passScore) || 0);
      return { score: score, total: total, passScore: Number(course.passScore) || 0, pass: pass, details: details };
    }
  };
  LP.gradeExam = LP.exam.grade;

  /* ================= 证书 ================= */
  LP.cert = {
    issue: function (record, course) {
      var y = new Date().getFullYear();
      S().seq.cert = (S().seq.cert || 0) + 1;
      return 'CERT-' + y + '-' + String(S().seq.cert).padStart(5, '0');
    },
    find: function (certNo) {
      for (var i = 0; i < S().records.length; i++) if (S().records[i].certNo === certNo) return S().records[i];
      return null;
    },
    info: function (recordId) {
      var r = LP.record.find(recordId);
      if (!r || !r.certNo) return null;
      var c = LP.course.find(r.courseId);
      var e = LP.emp.find(r.empId);
      return {
        certNo: r.certNo,
        empName: e ? e.name : r.empId,
        empId: r.empId,
        dept: e ? e.dept : '',
        courseTitle: c ? c.title : '',
        category: c ? c.category : '',
        hours: c ? LP.fmtHours(c.durationSec) : '0.0',
        score: r.score,
        totalScore: c ? c.totalScore : 0,
        hasExam: c ? c.hasExam : false,
        issuedAt: r.completedAt
      };
    }
  };

  /* ================= 统计 ================= */
  LP.stats = {
    empPoints: function (empId) {
      var pts = 0;
      LP.record.byEmp(empId).forEach(function (r) {
        if (r.status !== 'completed') return;
        var c = LP.course.find(r.courseId);
        if (c) pts += Number(c.points) || 0;
      });
      return pts;
    },
    empSeconds: function (empId) {
      var sec = 0;
      LP.record.byEmp(empId).forEach(function (r) {
        if (r.status !== 'completed') return;
        var c = LP.course.find(r.courseId);
        if (!c) return;
        sec += (Number(c.durationSec) || Number(r.watchedSec) || 0);
      });
      return sec;
    },
    empCounts: function (empId) {
      var pending = 0, done = 0;
      LP.record.byEmp(empId).forEach(function (r) {
        if (r.status === 'completed') done++; else pending++;
      });
      return { pending: pending, done: done, total: pending + done };
    },
    /* 积分排行：仅统计真实完成记录 */
    ranking: function () {
      return S().employees.map(function (e) {
        var cnt = LP.stats.empCounts(e.empId);
        return {
          empId: e.empId, name: e.name, dept: e.dept, position: e.position,
          points: LP.stats.empPoints(e.empId),
          seconds: LP.stats.empSeconds(e.empId),
          completed: cnt.done
        };
      }).sort(function (a, b) {
        if (b.points !== a.points) return b.points - a.points;
        if (b.seconds !== a.seconds) return b.seconds - a.seconds;
        return a.empId.localeCompare(b.empId);
      });
    },
    courseStat: function (courseId) {
      var assigned = 0, completed = 0, failed = 0;
      S().records.forEach(function (r) {
        if (r.courseId !== courseId) return;
        assigned++;
        if (r.status === 'completed') completed++;
        else if (r.needRetake) failed++;
      });
      return { assigned: assigned, completed: completed, failed: failed };
    }
  };

  /* ================= 培训计划 ================= */
  LP.plan = {
    list: function () {
      return S().plans.slice().sort(function (a, b) { return String(a.date).localeCompare(String(b.date)); });
    },
    find: function (id) {
      for (var i = 0; i < S().plans.length; i++) if (S().plans[i].id === id) return S().plans[i];
      return null;
    },
    add: function (data) {
      var v = LP.plan.validate(data);
      if (!v.ok) return v;
      var p = {
        id: nextId('plan', 'P'),
        courseName: String(data.courseName).trim(),
        form: String(data.form || '').trim(),
        headcount: Math.max(0, parseInt(data.headcount, 10) || 0),
        date: LP.fmtDate(data.date),
        duration: Math.max(0, Number(data.duration) || 0),
        status: data.status,
        remark: String(data.remark || '').trim(),
        createdAt: Date.now()
      };
      S().plans.push(p);
      save();
      return { ok: true, plan: p };
    },
    update: function (id, patch) {
      var p = LP.plan.find(id);
      if (!p) return { ok: false, msg: '培训计划不存在' };
      var merged = {};
      ['courseName', 'form', 'headcount', 'date', 'duration', 'status', 'remark'].forEach(function (k) {
        merged[k] = k in patch ? patch[k] : p[k];
      });
      var v = LP.plan.validate(merged);
      if (!v.ok) return v;
      p.courseName = String(merged.courseName).trim();
      p.form = String(merged.form).trim();
      p.headcount = Math.max(0, parseInt(merged.headcount, 10) || 0);
      p.date = LP.fmtDate(merged.date);
      p.duration = Math.max(0, Number(merged.duration) || 0);
      p.status = merged.status;
      p.remark = String(merged.remark || '').trim();
      save();
      return { ok: true, plan: p };
    },
    remove: function (id) {
      var before = S().plans.length;
      S().plans = S().plans.filter(function (p) { return p.id !== id; });
      if (S().plans.length === before) return { ok: false, msg: '培训计划不存在' };
      save();
      return { ok: true };
    },
    validate: function (d) {
      if (!String(d.courseName || '').trim()) return { ok: false, msg: '课程名称不能为空' };
      if (!d.date || !LP.parseDate(d.date)) return { ok: false, msg: '请填写有效的培训时间' };
      if (LP.PLAN_STATUS.indexOf(d.status) < 0) return { ok: false, msg: '培训状态需为：完成 / 延迟 / 取消' };
      if (d.duration !== '' && d.duration != null && (isNaN(Number(d.duration)) || Number(d.duration) < 0)) {
        return { ok: false, msg: '培训时长需为非负数字（小时）' };
      }
      return { ok: true };
    }
  };

  /* ================= 知识库 ================= */
  LP.knowledge = {
    list: function () { return S().knowledge.slice().sort(function (a, b) { return b.uploadedAt - a.uploadedAt; }); },
    find: function (id) {
      for (var i = 0; i < S().knowledge.length; i++) if (S().knowledge[i].id === id) return S().knowledge[i];
      return null;
    },
    add: function (data) {
      var ext = String(data.ext || '').toLowerCase();
      if (LP.EXT_KNOWLEDGE.indexOf(ext) < 0) return { ok: false, msg: '仅支持上传 PPT / Word / Excel 文件' };
      if (!data.fileId) return { ok: false, msg: '文件上传失败' };
      var k = {
        id: nextId('know', 'K'),
        title: String(data.title || data.fileName || '').trim() || data.fileName,
        fileName: data.fileName,
        ext: ext,
        size: data.size || 0,
        fileId: data.fileId,
        uploader: data.uploader || '管理员',
        uploadedAt: Date.now()
      };
      S().knowledge.push(k);
      save();
      return { ok: true, item: k };
    },
    remove: function (id) {
      var k = LP.knowledge.find(id);
      if (!k) return { ok: false, msg: '文件不存在' };
      S().knowledge = S().knowledge.filter(function (x) { return x.id !== id; });
      if (k.fileId) LP.files.del(k.fileId).catch(function () {});
      save();
      return { ok: true };
    }
  };

  /* ================= 备份（本地数据安全兜底） ================= */
  LP.backup = {
    exportJSON: function () {
      return JSON.stringify({ exportedAt: new Date().toISOString(), state: S() }, null, 2);
    },
    importJSON: function (text) {
      var obj;
      try { obj = JSON.parse(text); } catch (e) { return { ok: false, msg: '备份文件不是合法的 JSON' }; }
      var st = obj && obj.state ? obj.state : obj;
      if (!st || !Array.isArray(st.employees) || !Array.isArray(st.courses)) {
        return { ok: false, msg: '备份文件结构不正确' };
      }
      var base = emptyState();
      var next = {};
      Object.keys(base).forEach(function (k) { next[k] = k in st ? st[k] : base[k]; });
      next.seq = Object.assign({}, base.seq, st.seq || {});
      if (!next.admin || next.admin.empId !== '300332') next.admin = base.admin;
      LP.ensureAdminEmployee(next);
      LP.state = next;
      save();
      return { ok: true };
    }
  };
})();
