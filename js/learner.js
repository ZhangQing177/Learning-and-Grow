/* =========================================================
 * learner.js —— 学员端
 * ========================================================= */
(function () {
  'use strict';
  var LP = (window.LP = window.LP || {});
  var esc = LP.esc;

  var ui = {
    cal: null,
    rec: [],
    lib: { kw: '', cat: 'all' },
    study: { tab: 'in_progress' },
    learnRecordId: null
  };
  var currentPlayer = null;

  var NAV = [
    { id: 'home', name: '我的首页', ico: '🏠' },
    { id: 'library', name: '课程库', ico: '🎬' },
    { id: 'study', name: '我的学习', ico: '📖' },
    { id: 'knowledge', name: '知识库', ico: '📚' },
    { id: 'profile', name: '个人设置', ico: '👤' }
  ];

  function me() { return LP.app.currentEmp(); }

  LP.learner = {
    nav: NAV,
    ui: ui,
    cleanup: function () {
      if (currentPlayer) { currentPlayer.destroy(); currentPlayer = null; }
      ui.learnRecordId = null;
    },
    render: function (host, page) {
      var fn = pages[page] || pages.home;
      fn(host);
    }
  };

  /* ================= 首页 ================= */
  function home(host) {
    var emp = me();
    if (!emp) { LP.app.logout(); return; }
    var cnt = LP.stats.empCounts(emp.empId);
    var points = LP.stats.empPoints(emp.empId);
    var seconds = LP.stats.empSeconds(emp.empId);
    if (!ui.cal) { var now = new Date(); ui.cal = { y: now.getFullYear(), m: now.getMonth() }; }
    if (!ui.rec.length) ui.rec = pickRecommend(emp.empId);

    var html =
      '<div class="grid-4 mb16">' +
      stat('我的积分', points, '完成课程获得', 'primary') +
      stat('累计学时', LP.fmtHours(seconds) + ' h', '按已完成课程统计') +
      stat('待完成课程', cnt.pending, '必修 + 选修', 'warn') +
      stat('已完成课程', cnt.done, '可查看证书', 'success') +
      '</div>' +

      '<div class="card mb16"><div class="card-h"><h3>公司培训计划日历</h3><span class="spacer"></span>' +
      '<button class="btn sm" data-act="prevMonth">‹ 上月</button>' +
      '<span style="min-width:110px;text-align:center;font-weight:600">' + ui.cal.y + ' 年 ' + (ui.cal.m + 1) + ' 月</span>' +
      '<button class="btn sm" data-act="nextMonth">下月 ›</button>' +
      '<button class="btn sm" data-act="thisMonth">今天</button>' +
      '</div><div class="card-b">' + calendarHtml() + '</div></div>' +

      '<div class="grid-2" style="grid-template-columns:1.15fr 1fr;gap:16px">' +
      '<div class="card"><div class="card-h"><h3>积分排行</h3><span class="spacer"></span><span class="muted">按积分、累计学时排序</span></div>' +
      '<div class="card-b tight">' + rankHtml(emp.empId) + '</div></div>' +
      '<div class="card"><div class="card-h"><h3>为你推荐</h3><span class="spacer"></span>' +
      '<button class="btn sm" data-act="refreshRec">换一批</button></div>' +
      '<div class="card-b">' + recHtml(emp.empId) + '</div></div>' +
      '</div>';

    LP.mountView(host, html, {
      prevMonth: function () { shiftMonth(-1); home(host); },
      nextMonth: function () { shiftMonth(1); home(host); },
      thisMonth: function () { var d = new Date(); ui.cal = { y: d.getFullYear(), m: d.getMonth() }; home(host); },
      day: function (el) { dayPlans(el.getAttribute('data-date')); },
      refreshRec: function () { ui.rec = pickRecommend(emp.empId); home(host); },
      enroll: function (el) {
        var r = LP.selfEnroll(emp.empId, el.getAttribute('data-id'));
        if (r.ok) {
          LP.toast(r.existed ? '该课程已在你的学习列表中' : '已加入「我的学习」（选修）', r.existed ? 'warn' : 'success');
          ui.rec = ui.rec.filter(function (c) { return c.id !== el.getAttribute('data-id'); });
          home(host);
        }
      },
      goLearn: function (el) { LP.app.go('learn', { recordId: el.getAttribute('data-id') }); }
    });
  }

  function stat(k, v, s, cls) {
    return '<div class="stat ' + (cls || '') + '"><div class="k">' + esc(k) + '</div><div class="v">' + v + '</div><div class="s">' + esc(s || '') + '</div></div>';
  }

  function shiftMonth(d) {
    var m = ui.cal.m + d, y = ui.cal.y;
    if (m < 0) { m = 11; y--; }
    if (m > 11) { m = 0; y++; }
    ui.cal = { y: y, m: m };
  }

  function calendarHtml() {
    var y = ui.cal.y, m = ui.cal.m;
    var first = new Date(y, m, 1);
    var startDow = (first.getDay() + 6) % 7; // 周一为首列
    var daysInMonth = new Date(y, m + 1, 0).getDate();
    var prevDays = new Date(y, m, 0).getDate();
    var today = LP.todayStr();
    var byDate = {};
    LP.plan.list().forEach(function (p) { (byDate[p.date] = byDate[p.date] || []).push(p); });

    var cells = [];
    for (var i = startDow - 1; i >= 0; i--) cells.push({ d: prevDays - i, out: true, date: LP.todayStr(new Date(y, m - 1, prevDays - i)) });
    for (var d = 1; d <= daysInMonth; d++) cells.push({ d: d, out: false, date: LP.todayStr(new Date(y, m, d)) });
    while (cells.length % 7 !== 0) cells.push({ d: cells.length - (startDow + daysInMonth) + 1, out: true, date: LP.todayStr(new Date(y, m + 1, cells.length - (startDow + daysInMonth) + 1)) });

    var html = '<table class="cal"><thead><tr><th>周一</th><th>周二</th><th>周三</th><th>周四</th><th>周五</th><th>周六</th><th>周日</th></tr></thead><tbody>';
    for (var r = 0; r < cells.length; r += 7) {
      html += '<tr>';
      for (var c = 0; c < 7; c++) {
        var cell = cells[r + c];
        var evs = byDate[cell.date] || [];
        html += '<td class="' + (cell.out ? 'out' : '') + (cell.date === today ? ' today' : '') + '" data-act="day" data-date="' + cell.date + '">' +
          '<span class="dnum">' + cell.d + '</span>' +
          evs.slice(0, 3).map(function (p) {
            var cls = p.status === '完成' ? 'done' : (p.status === '延迟' ? 'delay' : 'cancel');
            return '<div class="evt ' + cls + '" title="' + esc(p.courseName) + '">' + esc(p.courseName) + '</div>';
          }).join('') +
          (evs.length > 3 ? '<div class="muted" style="font-size:11px">+' + (evs.length - 3) + ' 项</div>' : '') +
          '</td>';
      }
      html += '</tr>';
    }
    html += '</tbody></table>';
    if (!LP.plan.list().length) {
      html += '<div class="muted mt12">公司尚未发布培训计划，日历暂无内容。</div>';
    }
    return html;
  }

  function dayPlans(date) {
    var list = LP.plan.list().filter(function (p) { return p.date === date; });
    var body = list.length
      ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>课程名称</th><th>培训形式</th><th>人次</th><th>时长</th><th>状态</th></tr></thead><tbody>' +
        list.map(function (p) {
          return '<tr><td>' + esc(p.courseName) + '</td><td>' + esc(p.form || '-') + '</td><td class="num">' + p.headcount + '</td>' +
            '<td class="num">' + p.duration + ' 小时</td><td>' + LP.statusTag(p.status) + '</td></tr>';
        }).join('') + '</tbody></table></div>'
      : '<div class="muted">当天没有培训计划。</div>';
    LP.modal({ title: date + ' 培训计划', size: 'wide', body: body, buttons: [{ label: '关闭' }] });
  }

  function rankHtml(myId) {
    var rank = LP.stats.ranking();
    if (!rank.length) return LP.emptyHtml('暂无排行数据', '完成课程获得积分后，这里会显示真实排名');
    var myIdx = -1;
    rank.forEach(function (r, i) { if (r.empId === myId) myIdx = i; });
    var top = rank.slice(0, 10);
    var html = '<table class="tbl"><thead><tr><th style="width:56px">名次</th><th>姓名</th><th>部门</th><th class="num">积分</th><th class="num">学时</th></tr></thead><tbody>';
    top.forEach(function (r, i) {
      var mine = r.empId === myId;
      html += '<tr' + (mine ? ' style="background:var(--primary-weak)"' : '') + '>' +
        '<td>' + (i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : (i + 1)) + '</td>' +
        '<td class="nowrap">' + esc(r.name) + (mine ? ' <span class="tag primary">我</span>' : '') + '</td>' +
        '<td>' + esc(r.dept || '-') + '</td><td class="num"><b>' + r.points + '</b></td><td class="num">' + LP.fmtHours(r.seconds) + ' h</td></tr>';
    });
    html += '</tbody></table>';
    if (myIdx >= 10) {
      var meRow = rank[myIdx];
      html += '<div class="muted" style="padding:10px 14px;font-size:12px">我的排名：第 ' + (myIdx + 1) + ' 名 · ' + meRow.points + ' 积分</div>';
    }
    return html;
  }

  function pickRecommend(empId) {
    var learned = {};
    LP.record.byEmp(empId).forEach(function (r) { learned[r.courseId] = 1; });
    var pool = LP.course.list().filter(function (c) {
      if (learned[c.id]) return false;
      if (c.category === LP.NEWBIE_CATEGORY) return false; // 新员工之旅为自动下发课程，不做随机推荐
      return true;
    });
    for (var i = pool.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = pool[i]; pool[i] = pool[j]; pool[j] = t;
    }
    return pool.slice(0, 3);
  }

  function recHtml(empId) {
    if (!ui.rec.length) {
      var total = LP.course.list().length;
      return '<div class="muted">' + (total ? '你已学习或加入了课程库中的全部课程，暂无新的推荐。' : '课程库暂无课程。') + '</div>';
    }
    return '<div style="display:flex;flex-direction:column;gap:10px">' + ui.rec.map(function (c) {
      return '<div style="border:1px solid var(--border);border-radius:8px;padding:10px 12px;display:flex;gap:10px;align-items:center">' +
        '<div style="flex:1;min-width:0">' +
        '<div style="font-weight:600">' + esc(c.title) + '</div>' +
        '<div class="muted" style="font-size:12px">' + esc(c.category) + ' · ' + c.points + ' 积分 · ' + LP.fmtDuration(c.durationSec) +
        (c.hasExam ? ' · 含考试' : '') + '</div></div>' +
        '<button class="btn sm" data-act="enroll" data-id="' + c.id + '">加入学习</button></div>';
    }).join('') + '</div>';
  }

  /* ================= 课程库（自由选课） ================= */
  function library(host) {
    var emp = me();
    if (!emp) { LP.app.logout(); return; }
    var st = ui.lib;
    var all = LP.course.list();
    var mine = {};
    LP.record.byEmp(emp.empId).forEach(function (r) { mine[r.courseId] = r; });
    var list = all.filter(function (c) {
      if (st.cat !== 'all' && c.category !== st.cat) return false;
      if (st.kw && c.title.toLowerCase().indexOf(st.kw.toLowerCase()) < 0) return false;
      return true;
    });
    var cats = ['all'].concat(LP.ALL_CATEGORIES);

    var html =
      '<div class="card"><div class="card-h"><h3>课程库</h3><span class="spacer"></span>' +
      '<span class="muted">自由选课为「选修」，与必修课程一同进入「我的学习 - 进行中」</span></div>' +
      '<div class="tabs">' + cats.map(function (c) {
        var n = c === 'all' ? all.length : all.filter(function (x) { return x.category === c; }).length;
        return '<div class="tab' + (st.cat === c ? ' active' : '') + '" data-act="cat" data-cat="' + esc(c) + '">' +
          (c === 'all' ? '全部' : esc(c)) + '<span class="cnt">' + n + '</span></div>';
      }).join('') + '</div>' +
      '<div class="filterbar"><input type="text" placeholder="搜索课程名称" data-input="kw" value="' + esc(st.kw) + '">' +
      '<button class="btn sm" data-act="reset">重置</button><span class="grow"></span><span class="muted">共 ' + list.length + ' 门</span></div>' +
      '<div class="card-b">' +
      (list.length ? '<div class="course-grid">' + list.map(function (c) {
        var r = mine[c.id];
        var action = r
          ? (r.status === 'completed'
            ? '<button class="btn sm" data-act="learn" data-id="' + r.id + '">查看</button><span class="tag success">已完成</span>'
            : '<button class="btn sm primary" data-act="learn" data-id="' + r.id + '">继续学习</button>' + LP.kindTag(r.kind))
          : '<button class="btn sm primary" data-act="enroll" data-id="' + c.id + '">加入学习</button>';
        return '<div class="course-card"><div class="thumb">▶<span class="cat">' + LP.catTag(c.category) + '</span>' +
          '<span class="pts">' + c.points + ' 积分</span></div>' +
          '<div class="bd"><div class="tt">' + esc(c.title) + '</div>' +
          '<div class="meta"><span>时长 ' + LP.fmtDuration(c.durationSec) + '</span><span>' + (c.hasExam ? '含考试（合格分 ' + c.passScore + '）' : '无考试') + '</span></div>' +
          (c.desc ? '<div class="muted" style="font-size:12px">' + esc(c.desc) + '</div>' : '') + '</div>' +
          '<div class="ft">' + action + '</div></div>';
      }).join('') + '</div>' : LP.emptyHtml('课程库暂无课程', '管理员上传课程后即可在此自由选课')) +
      '</div></div>';

    LP.mountView(host, html, {
      kw: function (el) { st.kw = el.value.trim(); library(host); },
      cat: function (el) { st.cat = el.getAttribute('data-cat'); library(host); },
      reset: function () { st.kw = ''; st.cat = 'all'; library(host); },
      enroll: function (el) {
        var r = LP.selfEnroll(emp.empId, el.getAttribute('data-id'));
        if (r.ok) LP.toast(r.existed ? '该课程已在你的学习列表中' : '已加入「我的学习」（选修）', r.existed ? 'warn' : 'success');
        library(host);
      },
      learn: function (el) { LP.app.go('learn', { recordId: el.getAttribute('data-id') }); }
    });
  }

  /* ================= 我的学习 ================= */
  function study(host) {
    var emp = me();
    if (!emp) { LP.app.logout(); return; }
    var recs = LP.record.byEmp(emp.empId).filter(function (r) { return !!LP.course.find(r.courseId); });
    var doing = recs.filter(function (r) { return r.status !== 'completed'; });
    var done = recs.filter(function (r) { return r.status === 'completed'; });
    var tab = ui.study.tab;
    var list = tab === 'in_progress' ? doing : done;

    var html =
      '<div class="card"><div class="card-h"><h3>我的学习</h3><span class="spacer"></span>' +
      '<button class="btn" data-act="goLib">去课程库选课</button></div>' +
      '<div class="tabs">' +
      '<div class="tab' + (tab === 'in_progress' ? ' active' : '') + '" data-act="tab" data-tab="in_progress">进行中<span class="cnt">' + doing.length + '</span></div>' +
      '<div class="tab' + (tab === 'completed' ? ' active' : '') + '" data-act="tab" data-tab="completed">已完成<span class="cnt">' + done.length + '</span></div>' +
      '</div>' +
      '<div class="card-b">' +
      (list.length ? '<div class="course-grid">' + list.map(function (r) {
        var c = LP.course.find(r.courseId);
        var pct = c.durationSec ? Math.min(100, Math.round((r.maxWatchedSec / c.durationSec) * 100)) : (r.videoDone ? 100 : 0);
        var examInfo = c.hasExam
          ? (r.passed ? '<span class="tag success">考试 ' + r.score + ' 分 · 合格</span>'
            : (r.needRetake
              ? (r.videoDone ? '<span class="tag warn">上次未通过 · 可重新考试</span>' : '<span class="tag danger">培训未通过 · 需继续培训</span>')
              : '<span class="tag">待考试（合格分 ' + c.passScore + '）</span>'))
          : '<span class="tag">无考试</span>';
        return '<div class="course-card"><div class="thumb">▶<span class="cat">' + LP.catTag(c.category) + '</span>' +
          '<span class="pts">' + c.points + ' 积分</span></div>' +
          '<div class="bd"><div class="tt">' + esc(c.title) + '</div>' +
          '<div class="meta">' + LP.kindTag(r.kind) + examInfo + '</div>' +
          '<div class="progress"><i style="width:' + pct + '%"></i></div>' +
          '<div class="muted" style="font-size:12px">学习进度 ' + pct + '%' + (r.status === 'completed' ? ' · 完成于 ' + LP.fmtDateTime(r.completedAt) : '') + '</div>' +
          '</div><div class="ft">' +
          (r.status === 'completed'
            ? '<button class="btn sm" data-act="learn" data-id="' + r.id + '">回看</button>' +
              (r.certNo ? '<button class="btn sm primary" data-act="cert" data-id="' + r.id + '">培训合格证书</button>' : '')
            : '<button class="btn sm primary" data-act="learn" data-id="' + r.id + '">继续学习</button>') +
          '</div></div>';
      }).join('') + '</div>'
        : (tab === 'in_progress'
          ? LP.emptyHtml('暂无进行中的课程', '管理员下发的必修课程和你在课程库自选的选修课程会出现在这里')
          : LP.emptyHtml('暂无已完成的课程', '完成课程后会在这里单独展示，并可查看培训合格证书'))) +
      '</div></div>';

    LP.mountView(host, html, {
      tab: function (el) { ui.study.tab = el.getAttribute('data-tab'); study(host); },
      goLib: function () { LP.app.go('library'); },
      learn: function (el) { LP.app.go('learn', { recordId: el.getAttribute('data-id') }); },
      cert: function (el) { LP.certUI.open(el.getAttribute('data-id')); }
    });
  }

  /* ================= 学习页 ================= */
  function learn(host) {
    var emp = me();
    if (!emp) { LP.app.logout(); return; }
    var rec = LP.record.find(ui.learnRecordId);
    var course = rec ? LP.course.find(rec.courseId) : null;
    if (!rec || !course || rec.empId !== emp.empId) {
      LP.mountView(host, '<div class="card"><div class="card-b">' + LP.emptyHtml('未找到该学习记录') + '</div></div>', {});
      return;
    }
    var completed = rec.status === 'completed';
    var retakeReady = rec.needRetake && rec.videoDone;   // 已按要求继续培训，可再次考试
    var canExam = course.hasExam && !completed && rec.videoDone;

    var statusBanner = '';
    if (completed) {
      statusBanner = '<div class="banner success mb16">培训合格：课程已完成' +
        (course.hasExam ? '（考试成绩 ' + rec.score + ' / ' + course.totalScore + '）' : '') + '，获得 ' + course.points + ' 积分。' +
        (rec.certNo ? ' <button class="btn sm primary" data-act="cert">查看培训合格证书</button>' : '') + '</div>';
    } else if (rec.needRetake && !rec.videoDone) {
      statusBanner = '<div class="banner danger mb16">培训未通过：上次考试成绩 ' + rec.score + ' / ' + course.totalScore +
        '，未达到合格分 ' + course.passScore + '。请继续培训 —— 重新完整观看课程视频后，可再次参加考试。</div>';
    } else if (retakeReady) {
      statusBanner = '<div class="banner warn mb16">培训未通过（上次 ' + rec.score + ' / ' + course.totalScore + ' 分，合格分 ' +
        course.passScore + '）。你已完成继续培训，现在可以再次参加考试。</div>';
    } else if (course.hasExam && !rec.videoDone) {
      statusBanner = '<div class="banner mb16">本课程含考试：完整观看视频后即可参加考试（总分 ' + course.totalScore + '，合格分 ' + course.passScore + '）。</div>';
    }

    var examHtml = '';
    if (course.hasExam && !completed) {
      examHtml = '<div class="card mt16"><div class="card-h"><h3>课程考试</h3></div><div class="card-b">' +
        '<div class="muted mb12">共 ' + course.questions.length + ' 题，总分 ' + course.totalScore + ' 分，合格分 ' + course.passScore + ' 分；系统自动判分。</div>' +
        (canExam
          ? '<button class="btn primary" data-act="exam">' + (rec.needRetake ? '重新参加考试' : '参加考试') + '</button>'
          : '<button class="btn primary" disabled>' + (rec.needRetake ? '需重新观看视频后解锁' : '观看完视频后解锁') + '</button>') +
        '</div></div>';
    }

    var html =
      '<div class="mb12"><button class="btn sm" data-act="back">← 返回我的学习</button></div>' +
      statusBanner +
      '<div class="card"><div class="card-h"><h3>' + esc(course.title) + '</h3>' + LP.catTag(course.category) + LP.kindTag(rec.kind) +
      '<span class="spacer"></span><span class="muted">' + course.points + ' 积分 · ' + LP.fmtDuration(course.durationSec) + '</span></div>' +
      '<div class="card-b">' +
      '<div id="player-host"></div>' +
      '<div class="mt16">' + (course.desc ? '<div class="kv"><span class="k">课程简介</span><span>' + esc(course.desc) + '</span></div>' : '') +
      '<div class="kv"><span class="k">学习进度</span><span id="learn-pct">' + pctText(rec, course) + '</span></div></div>' +
      '</div></div>' + examHtml;

    var root = LP.mountView(host, html, {
      back: function () { LP.app.go('study'); },
      cert: function () { LP.certUI.open(rec.id); },
      exam: function () {
        LP.examUI.open(rec, course, function () {
          learn(host); // 重新渲染学习页（内部会先销毁旧播放器）
        });
      }
    });

    if (currentPlayer) { currentPlayer.destroy(); currentPlayer = null; }
    currentPlayer = LP.player.create(root.querySelector('#player-host'), {
      fileId: course.videoFileId,
      startAt: completed ? 0 : Math.min(rec.maxWatchedSec || 0, Math.max(0, (course.durationSec || 0) - 1)),
      onProgress: function (cur, max, dur) {
        if (rec.status === 'completed') return;
        LP.record.saveWatch(rec.id, cur, max);
      },
      onTick: function (cur, max, dur) {
        if (rec.status === 'completed') return;
        var el = root.querySelector('#learn-pct');
        if (el && dur > 0) el.textContent = Math.min(100, Math.round((max / dur) * 100)) + '%';
      },
      onEnded: function () {
        if (rec.status === 'completed') return;
        LP.record.markVideoDone(rec.id);
        if (!course.hasExam) {
          LP.record.complete(rec.id);
          LP.toast('课程已完成，获得 ' + course.points + ' 积分，已发放培训合格证书', 'success', 4000);
        } else {
          LP.toast('视频已学习完成，现在可以参加考试', 'success');
        }
        learn(host);
      }
    });
  }

  function pctText(rec, course) {
    if (!rec) return '';
    if (rec.status === 'completed') return '100%（已完成）';
    var pct = course.durationSec ? Math.min(100, Math.round((rec.maxWatchedSec / course.durationSec) * 100)) : (rec.videoDone ? 100 : 0);
    return pct + '%' + (rec.videoDone ? '（视频已看完）' : '');
  }

  /* ================= 知识库（学员只读） ================= */
  function knowledge(host) {
    var list = LP.knowledge.list();
    var html =
      '<div class="card"><div class="card-h"><h3>知识库</h3><span class="spacer"></span><span class="muted">仅支持在线预览，不可下载</span></div>' +
      '<div class="card-b">' +
      (list.length ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>标题</th><th>文件名</th><th>类型</th><th>大小</th><th>上传时间</th><th>操作</th></tr></thead><tbody>' +
        list.map(function (k) {
          return '<tr><td><b>' + esc(k.title) + '</b></td><td>' + esc(k.fileName) + '</td>' +
            '<td><span class="tag">' + esc(k.ext.toUpperCase()) + '</span></td><td class="num">' + LP.fmtSize(k.size) + '</td>' +
            '<td class="nowrap">' + LP.fmtDateTime(k.uploadedAt) + '</td>' +
            '<td><button class="btn sm primary" data-act="preview" data-id="' + k.id + '">在线预览</button></td></tr>';
        }).join('') + '</tbody></table>' : LP.emptyHtml('知识库暂无文件', '管理员上传 PPT / Word / Excel 后，可在此在线预览')) +
      '</div></div>';
    LP.mountView(host, html, {
      preview: function (el) { LP.preview.open(LP.knowledge.find(el.getAttribute('data-id')), false); }
    });
  }

  /* ================= 个人设置 ================= */
  function profile(host) {
    var emp = me();
    if (!emp) { LP.app.logout(); return; }
    var cnt = LP.stats.empCounts(emp.empId);
    var isAdminAcc = emp.empId === LP.state.admin.empId;
    var html =
      '<div class="card mb16"><div class="card-h"><h3>我的信息</h3></div><div class="card-b">' +
      '<div class="grid-2">' +
      kv('工号', emp.empId) + kv('姓名', emp.name) + kv('部门', emp.dept || '-') + kv('岗位', emp.position || '-') +
      kv('员工类型', emp.empType || '-') + kv('职级', emp.level || '-') + kv('入职时间', emp.hireDate || '-') +
      kv('积分 / 累计学时', LP.stats.empPoints(emp.empId) + ' 分 / ' + LP.fmtHours(LP.stats.empSeconds(emp.empId)) + ' 小时') +
      kv('课程', '进行中 ' + cnt.pending + ' 门，已完成 ' + cnt.done + ' 门') +
      '</div>' +
      (emp.isNewbie ? '<div class="banner mt12">你被识别为新员工（入职日期与录入日期间隔 ≤ 7 天），已为你下发「新员工之旅」全部课程。</div>' : '') +
      (isAdminAcc ? '<div class="banner mt12">当前账号为<b>管理员账号</b>，同时拥有管理员端与学员端（双端口）；学员端密码与管理员密码一致。</div>' : '') +
      '</div></div>' +
      (isAdminAcc
        ? '<div class="card"><div class="card-h"><h3>密码</h3></div><div class="card-b">' +
          '<div class="muted">该账号的密码即管理员密码，如需修改请返回管理员端「系统与备份」中操作。</div></div></div>'
        : '<div class="card"><div class="card-h"><h3>修改密码</h3></div><div class="card-b">' +
          '<div class="grid-2" style="max-width:620px">' +
          '<div class="field"><label>原密码（初始密码为工号）</label><input type="password" id="p-old" autocomplete="off"></div>' +
          '<div class="field"><label>新密码（至少 6 位）</label><input type="password" id="p-new" autocomplete="off"></div>' +
          '</div><div id="p-msg"></div>' +
          '<button class="btn primary" data-act="pwd">保存</button></div></div>');

    LP.mountView(host, html, {
      pwd: function (el) {
        var root = el.closest('.card');
        var r = LP.auth.changeLearnerPassword(emp.empId, root.querySelector('#p-old').value, root.querySelector('#p-new').value);
        root.querySelector('#p-msg').innerHTML = r.ok
          ? '<div class="banner success mb12">密码修改成功</div>'
          : '<div class="banner danger mb12">' + esc(r.msg) + '</div>';
        if (r.ok) { root.querySelector('#p-old').value = ''; root.querySelector('#p-new').value = ''; }
      }
    });
  }

  function kv(k, v) {
    return '<div class="kv"><span class="k">' + esc(k) + '</span><span>' + esc(v) + '</span></div>';
  }

  var pages = {
    home: home,
    library: library,
    study: study,
    learn: learn,
    knowledge: knowledge,
    profile: profile
  };
})();
