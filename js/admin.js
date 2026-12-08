/* =========================================================
 * admin.js —— 管理员端
 * ========================================================= */
(function () {
  'use strict';
  var LP = (window.LP = window.LP || {});
  var esc = LP.esc;

  var ui = {
    emp: { kw: '', dept: '', empType: '', level: '', page: 1 },
    plan: { kw: '', status: '', month: '', page: 1 },
    course: { kw: '', cat: 'all', page: 1 },
    record: { kw: '', status: '', kind: '', exam: '', page: 1 },
    assign: { courseIds: [], selected: [], kw: '', depts: [], types: [], levels: [], courseKw: '', courseCat: 'all' }
  };
  var PAGE_SIZE = 15;

  var NAV = [
    { id: 'dashboard', name: '概览', ico: '◈' },
    { id: 'employees', name: '员工管理', ico: '👥' },
    { id: 'plans', name: '培训计划', ico: '📅' },
    { id: 'courses', name: '课程库', ico: '🎬' },
    { id: 'assign', name: '课程下发', ico: '📤' },
    { id: 'records', name: '学习记录', ico: '📊' },
    { id: 'knowledge', name: '知识库', ico: '📚' },
    { id: 'settings', name: '系统与备份', ico: '⚙' }
  ];

  LP.admin = {
    nav: NAV,
    ui: ui,
    render: function (host, page) {
      var fn = pages[page] || pages.dashboard;
      fn(host);
    }
  };

  function refresh() { LP.app.render(); }

  /* ================= 概览 ================= */
  function dashboard(host) {
    var s = LP.state;
    var newbies = s.employees.filter(function (e) { return e.isNewbie; }).length;
    var doneRec = s.records.filter(function (r) { return r.status === 'completed'; }).length;
    var newbieCourses = LP.course.byCategory(LP.NEWBIE_CATEGORY).length;
    var html =
      '<div class="grid-4 mb16">' +
      stat('员工总数', s.employees.length, '其中新员工 ' + newbies + ' 人') +
      stat('课程总数', s.courses.length, '新员工之旅课程 ' + newbieCourses + ' 门', 'primary') +
      stat('培训计划', s.plans.length, '公司培训计划日历数据源') +
      stat('学习记录', s.records.length, '已完成 ' + doneRec + ' 条', 'success') +
      '</div>' +
      '<div class="card mb16"><div class="card-h"><h3>快速开始</h3></div><div class="card-b">' +
      '<div class="btn-row">' +
      '<button class="btn primary" data-act="go" data-page="employees">1. 导入员工</button>' +
      '<button class="btn" data-act="go" data-page="courses">2. 上传课程</button>' +
      '<button class="btn" data-act="go" data-page="assign">3. 下发课程</button>' +
      '<button class="btn" data-act="go" data-page="plans">4. 维护培训计划</button>' +
      '<button class="btn" data-act="go" data-page="knowledge">5. 上传知识库</button>' +
      '</div>' +
      '<div class="banner mt16">平台初始数据为空：除管理员账号 <b>300332</b> 及其自动生成的员工档案（该账号同时拥有管理员端与学员端）外，' +
      '所有员工、课程、培训记录、排行榜均来自真实操作，不会自动生成演示数据。' +
      '数据保存在本机浏览器中，建议在「系统与备份」中定期导出备份。</div>' +
      '</div></div>' +
      '<div class="card"><div class="card-h"><h3>规则说明</h3></div><div class="card-b" style="font-size:13px;line-height:1.9">' +
      '<div>· 导入员工时，若<b>入职日期与导入日期间隔 ≤ 7 天</b>，自动识别为新员工并下发「新员工之旅」分类下的<b>全部课程</b>（必修）。</div>' +
      '<div>· 管理员下发的课程为<b>必修</b>，学员在课程库自行选择的是<b>选修</b>，两者都进入「我的学习 - 进行中」。</div>' +
      '<div>· 课程开启考试后，学员须完整观看视频再参加考试；达到合格分即显示「培训合格」并发放证书，未通过显示「培训未通过」并要求继续培训。</div>' +
      '<div>· 视频禁止拖动进度条，但允许调整倍速；知识库文件与视频学员不可下载，仅管理员可下载。</div>' +
      '</div></div>';

    LP.mountView(host, html, {
      go: function (el) { LP.app.go(el.getAttribute('data-page')); }
    });
  }

  function stat(k, v, s, cls) {
    return '<div class="stat ' + (cls || '') + '"><div class="k">' + esc(k) + '</div><div class="v">' + v + '</div><div class="s">' + esc(s || '') + '</div></div>';
  }

  /* ================= 员工管理 ================= */
  function employees(host) {
    var st = ui.emp;
    var all = LP.emp.list();
    var list = all.filter(function (e) {
      if (st.dept && e.dept !== st.dept) return false;
      if (st.empType && e.empType !== st.empType) return false;
      if (st.level && e.level !== st.level) return false;
      if (st.kw) {
        var k = st.kw.toLowerCase();
        var hay = [e.empId, e.name, e.dept, e.position, e.empType, e.level].join(' ').toLowerCase();
        if (hay.indexOf(k) < 0) return false;
      }
      return true;
    });
    var pg = LP.pageSlice(list, st.page, PAGE_SIZE);
    st.page = pg.page;

    var depts = LP.emp.dict('dept'), types = LP.emp.dict('empType'), levels = LP.emp.dict('level');
    var html =
      '<div class="card">' +
      '<div class="card-h"><h3>员工管理</h3><span class="spacer"></span>' +
      '<div class="btn-row">' +
      '<button class="btn" data-act="tpl">下载 Excel 导入模板</button>' +
      '<button class="btn" data-act="import">批量导入</button>' +
      '<button class="btn" data-act="export">导出员工信息</button>' +
      '<button class="btn primary" data-act="add">+ 添加员工</button>' +
      '</div></div>' +
      '<div class="filterbar">' +
      '<input type="text" placeholder="搜索工号 / 姓名 / 岗位" data-input="kw" value="' + esc(st.kw) + '">' +
      sel('dept', '全部部门', depts, st.dept) + sel('empType', '全部员工类型', types, st.empType) + sel('level', '全部职级', levels, st.level) +
      '<button class="btn sm" data-act="reset">重置</button>' +
      '<span class="grow"></span><span class="muted">共 ' + list.length + ' 人</span>' +
      '</div>' +
      '<div class="card-b tight"><div class="table-wrap">' +
      (list.length ? '<table class="tbl"><thead><tr>' +
        '<th>工号</th><th>姓名</th><th>部门</th><th>岗位</th><th>员工类型</th><th>职级</th><th>入职时间</th>' +
        '<th>积分</th><th>累计学时</th><th>操作</th></tr></thead><tbody>' +
        pg.items.map(function (e) {
          var isAdminAcc = e.empId === LP.state.admin.empId;
          return '<tr' + (isAdminAcc ? ' style="background:#fbfcff"' : '') + '>' +
            '<td class="nowrap">' + esc(e.empId) + '</td>' +
            '<td class="nowrap">' + esc(e.name) + (isAdminAcc ? ' <span class="tag primary">管理员账号 · 双端口</span>' : '') +
            (e.isNewbie ? ' <span class="tag warn">新员工</span>' : '') + '</td>' +
            '<td>' + esc(e.dept || '-') + '</td>' +
            '<td>' + esc(e.position || '-') + '</td>' +
            '<td>' + esc(e.empType || '-') + '</td>' +
            '<td>' + esc(e.level || '-') + '</td>' +
            '<td class="nowrap">' + esc(e.hireDate || '-') + '</td>' +
            '<td class="num">' + LP.stats.empPoints(e.empId) + '</td>' +
            '<td class="num">' + LP.fmtHours(LP.stats.empSeconds(e.empId)) + ' h</td>' +
            '<td><div class="ops">' +
            '<button class="btn sm" data-act="edit" data-id="' + esc(e.empId) + '">编辑</button>' +
            '<button class="btn sm" data-act="records" data-id="' + esc(e.empId) + '">学习情况</button>' +
            '<button class="btn sm" data-act="journey" data-id="' + esc(e.empId) + '">新员工之旅</button>' +
            (isAdminAcc
              ? '<span class="muted" style="font-size:12px;align-self:center">密码同管理员密码</span>'
              : '<button class="btn sm" data-act="pwd" data-id="' + esc(e.empId) + '">重置密码</button>' +
                '<button class="btn sm danger" data-act="del" data-id="' + esc(e.empId) + '">删除</button>') +
            '</div></td></tr>';
        }).join('') + '</tbody></table>' : LP.emptyHtml('暂无员工数据', '点击右上角「添加员工」或「批量导入」开始建立员工档案')) +
      '</div>' + LP.pagerHtml(pg, 'page') + '</div></div>';

    LP.mountView(host, html, {
      kw: function (el) { st.kw = el.value.trim(); st.page = 1; employees(host); },
      dept: function (el) { st.dept = el.value; st.page = 1; employees(host); },
      empType: function (el) { st.empType = el.value; st.page = 1; employees(host); },
      level: function (el) { st.level = el.value; st.page = 1; employees(host); },
      reset: function () { st.kw = ''; st.dept = ''; st.empType = ''; st.level = ''; st.page = 1; employees(host); },
      page: function (el) { st.page = Number(el.getAttribute('data-page')); employees(host); },
      tpl: function () { LP.excel.empTemplate(); LP.toast('模板已开始下载', 'success'); },
      export: function () {
        if (!LP.emp.list().length) { LP.toast('暂无员工可导出', 'warn'); return; }
        LP.excel.exportEmployees();
        LP.toast('导出完成', 'success');
      },
      add: function () { empForm(null, host); },
      edit: function (el) { empForm(el.getAttribute('data-id'), host); },
      import: function () { importDialog(host); },
      records: function (el) { empRecords(el.getAttribute('data-id')); },
      journey: function (el) {
        var id = el.getAttribute('data-id');
        var list2 = LP.assignNewbieJourney(id);
        if (!list2.length) { LP.toast('该员工已拥有「新员工之旅」全部课程，或该分类下暂无课程', 'warn'); return; }
        LP.toast('已下发 ' + list2.length + ' 门新员工之旅课程', 'success');
        employees(host);
      },
      pwd: function (el) {
        var id = el.getAttribute('data-id');
        LP.confirm({ title: '重置密码', text: '将该员工密码重置为工号（' + id + '）？', okText: '重置' }).then(function (ok) {
          if (!ok) return;
          LP.auth.resetLearnerPassword(id);
          LP.toast('密码已重置为工号', 'success');
        });
      },
      del: function (el) {
        var id = el.getAttribute('data-id');
        var e = LP.emp.find(id);
        LP.confirm({
          title: '删除员工', danger: true, okText: '确认删除',
          text: '确定删除员工「' + (e ? e.name : id) + '（' + id + '）」？其学习记录与证书记录将一并删除，且不可恢复。'
        }).then(function (ok) {
          if (!ok) return;
          LP.emp.remove(id);
          LP.toast('已删除', 'success');
          employees(host);
        });
      }
    });
  }

  function sel(name, placeholder, opts, value) {
    return '<select data-change="' + name + '"><option value="">' + esc(placeholder) + '</option>' +
      opts.map(function (o) { return '<option value="' + esc(o) + '"' + (o === value ? ' selected' : '') + '>' + esc(o) + '</option>'; }).join('') +
      '</select>';
  }

  function empForm(empId, host) {
    var e = empId ? LP.emp.find(empId) : null;
    var depts = LP.emp.dict('dept'), types = LP.emp.dict('empType'), levels = LP.emp.dict('level');
    var dl = function (id, arr) {
      return '<datalist id="' + id + '">' + arr.map(function (x) { return '<option value="' + esc(x) + '">'; }).join('') + '</datalist>';
    };
    var body =
      '<div class="grid-2">' +
      '<div class="field"><label>工号 *</label>' +
      (e ? '<input type="text" value="' + esc(e.empId) + '" disabled>' :
        '<input type="text" id="f-empId" placeholder="如 E0001" autocomplete="off">') +
      '<span class="hint">唯一标识，学员登录账号</span></div>' +
      '<div class="field"><label>姓名 *</label><input type="text" id="f-name" value="' + esc(e ? e.name : '') + '"></div>' +
      '<div class="field"><label>部门</label><input type="text" id="f-dept" list="dl-dept" value="' + esc(e ? e.dept : '') + '">' + dl('dl-dept', depts) + '</div>' +
      '<div class="field"><label>岗位</label><input type="text" id="f-position" value="' + esc(e ? e.position : '') + '"></div>' +
      '<div class="field"><label>员工类型</label><input type="text" id="f-empType" list="dl-type" value="' + esc(e ? e.empType : '') + '">' + dl('dl-type', types) + '</div>' +
      '<div class="field"><label>职级</label><input type="text" id="f-level" list="dl-level" value="' + esc(e ? e.level : '') + '">' + dl('dl-level', levels) + '</div>' +
      '<div class="field"><label>入职时间</label><input type="date" id="f-hireDate" value="' + esc(e ? e.hireDate : '') + '">' +
      '<span class="hint">与今天间隔 ≤ 7 天将识别为新员工，并自动下发「新员工之旅」全部课程</span></div>' +
      '</div>' +
      '<div id="f-msg"></div>';

    var m = LP.modal({
      title: e ? '编辑员工' : '添加员工',
      body: body,
      buttons: [
        { label: '取消' },
        {
          label: '保存', cls: 'primary', keepOpen: true,
          onClick: function (api) {
            var data = {
              empId: e ? e.empId : api.body.querySelector('#f-empId').value.trim(),
              name: api.body.querySelector('#f-name').value.trim(),
              dept: api.body.querySelector('#f-dept').value.trim(),
              position: api.body.querySelector('#f-position').value.trim(),
              empType: api.body.querySelector('#f-empType').value.trim(),
              level: api.body.querySelector('#f-level').value.trim(),
              hireDate: api.body.querySelector('#f-hireDate').value
            };
            var msg = api.body.querySelector('#f-msg');
            if (e) {
              var r = LP.emp.update(e.empId, data);
              if (!r.ok) { msg.innerHTML = '<div class="banner danger">' + esc(r.msg) + '</div>'; return; }
              LP.toast('已保存', 'success');
              api.close();
              employees(host);
            } else {
              var r2 = LP.emp.upsert(data);
              if (!r2.ok) { msg.innerHTML = '<div class="banner danger">' + esc(r2.msg) + '</div>'; return; }
              if (r2.newbie) {
                LP.toast('已添加。识别为新员工，自动下发 ' + r2.assigned.length + ' 门「新员工之旅」课程', 'success', 4200);
              } else {
                LP.toast('已添加员工', 'success');
              }
              api.close();
              employees(host);
            }
          }
        }
      ]
    });
    return m;
  }

  function importDialog(host) {
    var pending = null;
    var body =
      '<div class="field"><label>选择 Excel 文件</label>' +
      '<div class="file-drop" id="imp-drop">点击选择员工信息 Excel 文件（.xlsx / .xls）</div>' +
      '<span class="hint">表头需包含：工号、姓名、部门、岗位、员工类型、职级、入职时间。可先「下载 Excel 导入模板」。</span></div>' +
      '<div class="grid-2">' +
      '<div class="field"><label>导入日期</label><input type="date" id="imp-date" value="' + LP.todayStr() + '">' +
      '<span class="hint">用于判断新员工：入职日期与该日期间隔 ≤ 7 天即触发「新员工之旅」</span></div>' +
      '<div class="field"><label>已存在工号处理</label>' +
      '<label class="checkline"><input type="checkbox" id="imp-skip">跳过已存在工号（不勾选则更新原信息）</label></div>' +
      '</div>' +
      '<div id="imp-preview"></div>' +
      '<div id="imp-msg"></div>';

    var m = LP.modal({
      title: '批量导入员工',
      size: 'wide',
      body: body,
      buttons: [
        { label: '取消' },
        { label: '下载模板', onClick: function () { LP.excel.empTemplate(); } },
        {
          label: '开始导入', cls: 'primary', disabled: true, keepOpen: true,
          onClick: function (api) {
            if (!pending) return;
            var refDate = api.body.querySelector('#imp-date').value || LP.todayStr();
            var skip = api.body.querySelector('#imp-skip').checked;
            var res = LP.emp.importRows(pending.rows, { refDate: refDate, skipExisting: skip });
            var html = '<div class="banner ' + (res.failed.length ? 'warn' : 'success') + '">导入完成：新增 ' + res.added +
              ' 人，更新 ' + res.updated + ' 人，跳过 ' + res.skipped + ' 人，失败 ' + res.failed.length + ' 行。</div>';
            if (res.newbies.length) {
              html += '<div class="banner mt8">识别到新员工 ' + res.newbies.length + ' 人，已自动下发「新员工之旅」课程共 ' +
                res.newbieCourses + ' 门次：' + res.newbies.map(function (n) { return esc(n.name) + '(' + esc(n.empId) + ')'; }).join('、') + '</div>';
            } else {
              html += '<div class="muted mt8">本次导入未识别到新员工（入职日期与导入日期间隔均超过 7 天，或未填写入职日期）。</div>';
            }
            if (res.failed.length) {
              html += '<div class="section-title mt16">失败明细</div><div class="table-wrap" style="max-height:220px"><table class="tbl"><thead><tr><th>行号</th><th>工号</th><th>原因</th></tr></thead><tbody>' +
                res.failed.map(function (f) { return '<tr><td>' + f.row + '</td><td>' + esc(f.empId) + '</td><td>' + esc(f.reason) + '</td></tr>'; }).join('') +
                '</tbody></table></div>';
            }
            api.body.querySelector('#imp-preview').innerHTML = '';
            api.body.querySelector('#imp-msg').innerHTML = html;
            api.setFooter([{ label: '完成', cls: 'primary', onClick: function () { employees(host); } }]);
            pending = null;
            LP.toast('导入完成', 'success');
          }
        }
      ]
    });

    var drop = m.body.querySelector('#imp-drop');
    var btnImport = m.el.querySelector('.modal-f .btn.primary');
    function choose() {
      LP.pickFile('.xlsx,.xls').then(function (file) {
        if (!file) return;
        drop.textContent = '已选择：' + file.name + '（' + LP.fmtSize(file.size) + '），正在解析…';
        LP.excel.parseEmployees(file).then(function (res) {
          pending = res;
          drop.classList.add('has');
          drop.textContent = '已解析：' + file.name + ' · 工作表「' + res.sheetName + '」 · 有效数据 ' + res.rows.length + ' 行';
          btnImport.disabled = false;
          var prev = res.rows.slice(0, 5);
          var html = '<div class="section-title mt16">数据预览（前 ' + prev.length + ' 行）</div>' +
            '<div class="table-wrap"><table class="tbl"><thead><tr><th>工号</th><th>姓名</th><th>部门</th><th>岗位</th><th>员工类型</th><th>职级</th><th>入职时间</th></tr></thead><tbody>' +
            prev.map(function (r) {
              return '<tr><td>' + esc(r.empId) + '</td><td>' + esc(r.name) + '</td><td>' + esc(r.dept) + '</td><td>' + esc(r.position) +
                '</td><td>' + esc(r.empType) + '</td><td>' + esc(r.level) + '</td><td>' + esc(LP.fmtDate(r.hireDate) || r.hireDate || '') + '</td></tr>';
            }).join('') + '</tbody></table></div>';
          if (res.unknownRows.length) {
            html += '<div class="banner warn mt8">第 ' + res.unknownRows.join('、') + ' 行未识别到有效表头，已忽略。</div>';
          }
          m.body.querySelector('#imp-preview').innerHTML = html;
          m.body.querySelector('#imp-msg').innerHTML = '';
        }).catch(function (err) {
          pending = null;
          btnImport.disabled = true;
          drop.classList.remove('has');
          drop.textContent = '点击选择员工信息 Excel 文件（.xlsx / .xls）';
          m.body.querySelector('#imp-preview').innerHTML = '';
          m.body.querySelector('#imp-msg').innerHTML = '<div class="banner danger">' + esc(err.message || '解析失败') + '</div>';
        });
      });
    }
    drop.addEventListener('click', choose);
    return m;
  }

  function empRecords(empId) {
    var e = LP.emp.find(empId);
    if (!e) return;
    var recs = LP.record.byEmp(empId);
    var cnt = LP.stats.empCounts(empId);
    var rows = recs.map(function (r) {
      var c = LP.course.find(r.courseId);
      if (!c) return '';
      return '<tr><td>' + esc(c.title) + '</td><td>' + LP.catTag(c.category) + '</td><td>' + LP.kindTag(r.kind) + '</td>' +
        '<td>' + (r.status === 'completed' ? '<span class="tag success">已完成</span>' : '<span class="tag warn">进行中</span>') + '</td>' +
        '<td class="num">' + (c.hasExam ? (r.score == null ? '-' : r.score + ' / ' + c.totalScore) : '无考试') + '</td>' +
        '<td>' + (r.certNo ? '<button class="btn sm" data-act="cert" data-id="' + r.id + '">证书</button>' : '-') + '</td></tr>';
    }).join('');
    var m = LP.modal({
      title: '学习情况：' + e.name + '（' + e.empId + '）',
      size: 'wide',
      body: '<div class="grid-4 mb16" style="grid-template-columns:repeat(4,1fr)">' +
        stat('积分', LP.stats.empPoints(empId), '') + stat('累计学时', LP.fmtHours(LP.stats.empSeconds(empId)) + ' h', '') +
        stat('进行中', cnt.pending, '') + stat('已完成', cnt.done, '') + '</div>' +
        (rows ? '<div class="table-wrap"><table class="tbl"><thead><tr><th>课程</th><th>分类</th><th>性质</th><th>状态</th><th>考试成绩</th><th>证书</th></tr></thead><tbody>' + rows + '</tbody></table></div>'
          : LP.emptyHtml('该员工暂无学习记录')),
      buttons: [{ label: '关闭' }]
    });
    LP.bind(m.body, { cert: function (el) { LP.certUI.open(el.getAttribute('data-id')); } });
  }

  /* ================= 培训计划 ================= */
  function plans(host) {
    var st = ui.plan;
    var list = LP.plan.list().filter(function (p) {
      if (st.status && p.status !== st.status) return false;
      if (st.month && String(p.date).slice(0, 7) !== st.month) return false;
      if (st.kw) {
        var k = st.kw.toLowerCase();
        if ([p.courseName, p.form, p.remark].join(' ').toLowerCase().indexOf(k) < 0) return false;
      }
      return true;
    });
    var pg = LP.pageSlice(list, st.page, PAGE_SIZE);
    st.page = pg.page;
    var months = {};
    LP.plan.list().forEach(function (p) { if (p.date) months[String(p.date).slice(0, 7)] = 1; });

    var html =
      '<div class="card"><div class="card-h"><h3>培训计划</h3><span class="spacer"></span>' +
      '<button class="btn primary" data-act="add">+ 新建培训计划</button></div>' +
      '<div class="filterbar">' +
      '<input type="text" placeholder="搜索课程名称 / 培训形式" data-input="kw" value="' + esc(st.kw) + '">' +
      '<select data-change="status"><option value="">全部状态</option>' +
      LP.PLAN_STATUS.map(function (s) { return '<option value="' + s + '"' + (st.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select>' +
      '<select data-change="month"><option value="">全部月份</option>' +
      Object.keys(months).sort().map(function (mm) { return '<option value="' + mm + '"' + (st.month === mm ? ' selected' : '') + '>' + mm + '</option>'; }).join('') + '</select>' +
      '<button class="btn sm" data-act="reset">重置</button><span class="grow"></span><span class="muted">共 ' + list.length + ' 条</span></div>' +
      '<div class="card-b tight"><div class="table-wrap">' +
      (list.length ? '<table class="tbl"><thead><tr><th>课程名称</th><th>培训形式</th><th>培训人次</th><th>培训时间</th><th>培训时长</th><th>培训状态</th><th>备注</th><th>操作</th></tr></thead><tbody>' +
        pg.items.map(function (p) {
          return '<tr><td>' + esc(p.courseName) + '</td><td>' + esc(p.form || '-') + '</td><td class="num">' + p.headcount + '</td>' +
            '<td class="nowrap">' + esc(p.date) + '</td><td class="num">' + p.duration + ' 小时</td>' +
            '<td>' + LP.statusTag(p.status) + '</td><td>' + esc(p.remark || '') + '</td>' +
            '<td><div class="ops"><button class="btn sm" data-act="edit" data-id="' + p.id + '">编辑</button>' +
            '<button class="btn sm danger" data-act="del" data-id="' + p.id + '">删除</button></div></td></tr>';
        }).join('') + '</tbody></table>' : LP.emptyHtml('暂无培训计划', '新建的培训计划会同步显示在学员首页的「公司培训计划日历」')) +
      '</div>' + LP.pagerHtml(pg, 'page') + '</div></div>';

    LP.mountView(host, html, {
      kw: function (el) { st.kw = el.value.trim(); st.page = 1; plans(host); },
      status: function (el) { st.status = el.value; st.page = 1; plans(host); },
      month: function (el) { st.month = el.value; st.page = 1; plans(host); },
      reset: function () { st.kw = ''; st.status = ''; st.month = ''; st.page = 1; plans(host); },
      page: function (el) { st.page = Number(el.getAttribute('data-page')); plans(host); },
      add: function () { planForm(null, host); },
      edit: function (el) { planForm(el.getAttribute('data-id'), host); },
      del: function (el) {
        var id = el.getAttribute('data-id');
        LP.confirm({ title: '删除培训计划', danger: true, okText: '删除', text: '确定删除该培训计划？' }).then(function (ok) {
          if (!ok) return;
          LP.plan.remove(id); LP.toast('已删除', 'success'); plans(host);
        });
      }
    });
  }

  function planForm(id, host) {
    var p = id ? LP.plan.find(id) : null;
    var body =
      '<div class="grid-2">' +
      '<div class="field"><label>课程名称 *</label><input type="text" id="p-name" value="' + esc(p ? p.courseName : '') + '" placeholder="如：一线班组长管理能力提升"></div>' +
      '<div class="field"><label>培训形式</label><input type="text" id="p-form" value="' + esc(p ? p.form : '') + '" placeholder="如：线下集中培训 / 线上学习 / 现场带教"></div>' +
      '<div class="field"><label>培训人次</label><input type="number" id="p-head" min="0" value="' + (p ? p.headcount : '') + '" placeholder="预计参训人次"></div>' +
      '<div class="field"><label>培训时间 *</label><input type="date" id="p-date" value="' + esc(p ? p.date : '') + '"></div>' +
      '<div class="field"><label>培训时长（小时）</label><input type="number" id="p-dur" min="0" step="0.5" value="' + (p ? p.duration : '') + '"></div>' +
      '<div class="field"><label>培训状态 *</label><select id="p-status">' +
      LP.PLAN_STATUS.map(function (s) { return '<option value="' + s + '"' + (p && p.status === s ? ' selected' : '') + '>' + s + '</option>'; }).join('') + '</select></div>' +
      '</div>' +
      '<div class="field"><label>备注</label><textarea id="p-remark" placeholder="选填">' + esc(p ? p.remark : '') + '</textarea></div>' +
      '<div id="p-msg"></div>';

    LP.modal({
      title: p ? '编辑培训计划' : '新建培训计划',
      body: body,
      buttons: [
        { label: '取消' },
        {
          label: '保存', cls: 'primary', keepOpen: true,
          onClick: function (api) {
            var data = {
              courseName: api.body.querySelector('#p-name').value.trim(),
              form: api.body.querySelector('#p-form').value.trim(),
              headcount: api.body.querySelector('#p-head').value,
              date: api.body.querySelector('#p-date').value,
              duration: api.body.querySelector('#p-dur').value,
              status: api.body.querySelector('#p-status').value,
              remark: api.body.querySelector('#p-remark').value.trim()
            };
            var r = p ? LP.plan.update(p.id, data) : LP.plan.add(data);
            if (!r.ok) { api.body.querySelector('#p-msg').innerHTML = '<div class="banner danger">' + esc(r.msg) + '</div>'; return; }
            LP.toast('已保存', 'success');
            api.close();
            plans(host);
          }
        }
      ]
    });
  }

  /* ================= 课程库 ================= */
  function courses(host) {
    var st = ui.course;
    var all = LP.course.list();
    var list = all.filter(function (c) {
      if (st.cat !== 'all' && c.category !== st.cat) return false;
      if (st.kw && c.title.toLowerCase().indexOf(st.kw.toLowerCase()) < 0) return false;
      return true;
    });
    var pg = LP.pageSlice(list, st.page, PAGE_SIZE);
    st.page = pg.page;
    var cats = ['all'].concat(LP.ALL_CATEGORIES);

    var html =
      '<div class="card"><div class="card-h"><h3>课程库</h3><span class="spacer"></span>' +
      '<button class="btn primary" data-act="add">+ 上传课程</button></div>' +
      '<div class="tabs">' + cats.map(function (c) {
        var n = c === 'all' ? all.length : all.filter(function (x) { return x.category === c; }).length;
        return '<div class="tab' + (st.cat === c ? ' active' : '') + '" data-act="cat" data-cat="' + esc(c) + '">' +
          (c === 'all' ? '全部' : esc(c)) + '<span class="cnt">' + n + '</span></div>';
      }).join('') + '</div>' +
      '<div class="filterbar"><input type="text" placeholder="搜索课程名称" data-input="kw" value="' + esc(st.kw) + '">' +
      '<button class="btn sm" data-act="reset">重置</button><span class="grow"></span><span class="muted">共 ' + list.length + ' 门</span></div>' +
      '<div class="card-b tight"><div class="table-wrap">' +
      (list.length ? '<table class="tbl"><thead><tr><th>课程名称</th><th>分类</th><th>积分</th><th>考试</th><th>视频</th><th>下发 / 完成</th><th>操作</th></tr></thead><tbody>' +
        pg.items.map(function (c) {
          var s = LP.stats.courseStat(c.id);
          return '<tr><td><b>' + esc(c.title) + '</b></td><td>' + LP.catTag(c.category) + '</td>' +
            '<td class="num">' + c.points + '</td>' +
            '<td>' + (c.hasExam ? '<span class="tag success">已开启</span> <span class="muted">' + c.passScore + '/' + c.totalScore + ' 分</span>' : '<span class="tag">无</span>') + '</td>' +
            '<td class="nowrap">' + LP.fmtDuration(c.durationSec) + ' · ' + LP.fmtSize(c.videoSize) + '</td>' +
            '<td class="nowrap">' + s.assigned + ' / ' + s.completed + '</td>' +
            '<td><div class="ops">' +
            '<button class="btn sm" data-act="edit" data-id="' + c.id + '">编辑</button>' +
            (c.hasExam ? '<button class="btn sm" data-act="exam" data-id="' + c.id + '">考试题目</button>' : '') +
            '<button class="btn sm" data-act="video" data-id="' + c.id + '">下载视频</button>' +
            '<button class="btn sm danger" data-act="del" data-id="' + c.id + '">删除</button>' +
            '</div></td></tr>';
        }).join('') + '</tbody></table>' : LP.emptyHtml('课程库暂无课程', '点击「上传课程」添加课程视频；「新员工之旅」分类下的课程会在识别到新员工时自动下发')) +
      '</div>' + LP.pagerHtml(pg, 'page') + '</div></div>';

    LP.mountView(host, html, {
      kw: function (el) { st.kw = el.value.trim(); st.page = 1; courses(host); },
      cat: function (el) { st.cat = el.getAttribute('data-cat'); st.page = 1; courses(host); },
      reset: function () { st.kw = ''; st.cat = 'all'; st.page = 1; courses(host); },
      page: function (el) { st.page = Number(el.getAttribute('data-page')); courses(host); },
      add: function () { courseForm(null, host); },
      edit: function (el) { courseForm(el.getAttribute('data-id'), host); },
      exam: function (el) {
        var c = LP.course.find(el.getAttribute('data-id'));
        LP.modal({ title: '考试题目：' + c.title, size: 'xwide', body: LP.examUI.renderList(c), buttons: [{ label: '关闭' }] });
      },
      video: function (el) {
        var c = LP.course.find(el.getAttribute('data-id'));
        LP.files.download(c.videoFileId, c.videoName || (c.title + '.mp4')).catch(function (e) { LP.toast(e.message || '下载失败', 'error'); });
      },
      del: function (el) {
        var id = el.getAttribute('data-id');
        var c = LP.course.find(id);
        var s = LP.stats.courseStat(id);
        LP.confirm({
          title: '删除课程', danger: true, okText: '确认删除',
          text: '确定删除课程「' + c.title + '」？将同时删除 ' + s.assigned + ' 条相关学习记录及课程视频，且不可恢复。'
        }).then(function (ok) {
          if (!ok) return;
          LP.course.remove(id);
          LP.toast('已删除', 'success');
          courses(host);
        });
      }
    });
  }

  function courseForm(id, host) {
    var c = id ? LP.course.find(id) : null;
    var st = {
      videoFile: null, videoName: c ? c.videoName : '', videoSize: c ? c.videoSize : 0, durationSec: c ? c.durationSec : 0,
      videoFileId: c ? c.videoFileId : null,
      questions: c ? (c.questions || []) : [], qSum: c ? LP.course.questionScoreSum(c) : 0,
      qErrors: [], qWarnings: []
    };

    var body =
      '<div class="grid-2">' +
      '<div class="field"><label>课程名称 *</label><input type="text" id="c-title" value="' + esc(c ? c.title : '') + '"></div>' +
      '<div class="field"><label>课程分类 *</label><select id="c-cat">' +
      LP.ALL_CATEGORIES.map(function (x) { return '<option value="' + esc(x) + '"' + (c && c.category === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') +
      '</select>' +
      (c && c.category === LP.NEWBIE_CATEGORY ? '<span class="hint">该分类课程将自动下发给识别到的新员工</span>' : '') + '</div>' +
      '<div class="field"><label>课程积分</label><input type="number" id="c-points" min="0" value="' + (c ? c.points : 0) + '"><span class="hint">学员完成课程后获得</span></div>' +
      '<div class="field"><label>是否考试</label><label class="checkline"><input type="checkbox" id="c-exam"' + (c && c.hasExam ? ' checked' : '') + '>开启考试（需上传 Excel 考试资料）</label></div>' +
      '</div>' +
      '<div class="field"><label>课程视频 *</label>' +
      '<div class="file-drop' + (c ? ' has' : '') + '" id="c-video">' +
      (c ? '当前视频：' + esc(c.videoName || '（未命名）') + ' · ' + LP.fmtDuration(c.durationSec) + ' · ' + LP.fmtSize(c.videoSize) + '（点击可替换）'
        : '点击选择课程视频文件（mp4 / webm / ogg 等）') + '</div>' +
      '<span class="hint">视频仅支持在线播放，学员无法下载</span></div>' +
      '<div id="c-exam-box" style="display:none">' +
      '<div class="divider"></div>' +
      '<div class="section-title">考试设置</div>' +
      '<div class="field"><label>考试资料（Excel）</label>' +
      '<div class="file-drop' + (st.questions.length ? ' has' : '') + '" id="c-qfile">' +
      (st.questions.length ? '已载入 ' + st.questions.length + ' 题，分值合计 ' + st.qSum + ' 分（点击可重新上传替换）' : '点击选择考试资料 Excel 文件') + '</div>' +
      '<span class="hint">支持单选、多选、判断、填空四类题型；<a href="javascript:void(0)" data-act="qtpl">下载考试资料模板</a></span></div>' +
      '<div id="c-qmsg"></div>' +
      '<div class="grid-2">' +
      '<div class="field"><label>考试总分 *</label><input type="number" id="c-total" min="1" value="' + (c && c.hasExam ? c.totalScore : '') + '"></div>' +
      '<div class="field"><label>合格分 *</label><input type="number" id="c-pass" min="0" value="' + (c && c.hasExam ? c.passScore : '') + '"></div>' +
      '</div>' +
      '<div id="c-qpreview"></div>' +
      '</div>' +
      '<div class="field"><label>课程简介</label><textarea id="c-desc" placeholder="选填">' + esc(c ? c.desc : '') + '</textarea></div>' +
      '<div id="c-msg"></div>';

    var m = LP.modal({
      title: c ? '编辑课程' : '上传课程',
      size: 'wide',
      body: body,
      buttons: [
        { label: '取消' },
        {
          label: '保存', cls: 'primary', keepOpen: true,
          onClick: function (api) {
            var msg = api.body.querySelector('#c-msg');
            var data = {
              title: api.body.querySelector('#c-title').value.trim(),
              category: api.body.querySelector('#c-cat').value,
              points: api.body.querySelector('#c-points').value,
              desc: api.body.querySelector('#c-desc').value.trim(),
              hasExam: api.body.querySelector('#c-exam').checked
            };
            if (!data.title) { msg.innerHTML = '<div class="banner danger">请填写课程名称</div>'; return; }
            if (data.hasExam) {
              data.questions = st.questions;
              data.totalScore = Number(api.body.querySelector('#c-total').value);
              data.passScore = Number(api.body.querySelector('#c-pass').value);
              if (!st.questions.length) { msg.innerHTML = '<div class="banner danger">已开启考试，请先上传 Excel 考试资料</div>'; return; }
              if (!(data.totalScore > 0)) { msg.innerHTML = '<div class="banner danger">请设置考试总分（大于 0）</div>'; return; }
              if (!(data.passScore >= 0) || data.passScore > data.totalScore) {
                msg.innerHTML = '<div class="banner danger">合格分需在 0 与总分之间</div>'; return;
              }
            }
            var saveIt = function (videoFileId) {
              data.videoFileId = videoFileId;
              data.videoName = st.videoName;
              data.videoSize = st.videoSize;
              data.durationSec = st.durationSec;
              var r = c ? LP.course.update(c.id, data) : LP.course.add(data);
              if (!r.ok) { msg.innerHTML = '<div class="banner danger">' + esc(r.msg) + '</div>'; return; }
              LP.toast('课程已保存', 'success');
              api.close();
              courses(host);
            };
            if (st.videoFile) {
              var fid = LP.uid('V');
              msg.innerHTML = '<div class="banner">正在保存视频，请稍候…</div>';
              LP.files.put(fid, st.videoFile, { name: st.videoName, type: st.videoFile.type, size: st.videoFile.size })
                .then(function () { saveIt(fid); })
                .catch(function (e) { msg.innerHTML = '<div class="banner danger">视频保存失败：' + esc(e.message || e) + '</div>'; });
            } else if (st.videoFileId) {
              saveIt(st.videoFileId);
            } else {
              msg.innerHTML = '<div class="banner danger">请上传课程视频</div>';
            }
          }
        }
      ]
    });

    var examBox = m.body.querySelector('#c-exam-box');
    var examChk = m.body.querySelector('#c-exam');
    function syncExam() { examBox.style.display = examChk.checked ? '' : 'none'; }
    examChk.addEventListener('change', syncExam);
    syncExam();

    function renderQPreview() {
      var box = m.body.querySelector('#c-qpreview');
      if (!st.questions.length) { box.innerHTML = ''; return; }
      var html = '<div class="muted mb8">共 ' + st.questions.length + ' 题，分值合计 <b>' + st.qSum + '</b> 分</div>';
      st.questions.slice(0, 5).forEach(function (q, i) { html += LP.examUI.questionHtml(q, i, false); });
      if (st.questions.length > 5) html += '<div class="muted">……其余 ' + (st.questions.length - 5) + ' 题已省略，保存后可在课程列表中查看</div>';
      box.innerHTML = html;
    }
    renderQPreview();

    m.body.querySelector('#c-video').addEventListener('click', function () {
      LP.pickFile('video/*').then(function (file) {
        if (!file) return;
        var el = m.body.querySelector('#c-video');
        el.textContent = '已选择：' + file.name + '（' + LP.fmtSize(file.size) + '），正在读取时长…';
        LP.probeVideoDuration(file).then(function (sec) {
          st.videoFile = file;
          st.videoName = file.name;
          st.videoSize = file.size;
          st.durationSec = sec;
          el.classList.add('has');
          el.textContent = '已选择：' + file.name + ' · ' + LP.fmtDuration(sec) + ' · ' + LP.fmtSize(file.size) +
            (sec ? '' : '（未能读取时长，可正常播放）');
        });
      });
    });

    m.body.querySelector('#c-qfile').addEventListener('click', function () {
      LP.pickFile('.xlsx,.xls').then(function (file) {
        if (!file) return;
        var el = m.body.querySelector('#c-qfile');
        var msgBox = m.body.querySelector('#c-qmsg');
        LP.excel.parseExam(file).then(function (res) {
          st.qErrors = res.errors; st.qWarnings = res.warnings;
          if (res.errors.length) {
            msgBox.innerHTML = '<div class="banner danger">考试资料存在 ' + res.errors.length + ' 处问题，未载入：<br>' +
              res.errors.slice(0, 8).map(esc).join('<br>') + (res.errors.length > 8 ? '<br>……' : '') + '</div>';
            return;
          }
          st.questions = res.questions;
          st.qSum = res.sum;
          el.classList.add('has');
          el.textContent = '已载入 ' + res.questions.length + ' 题，分值合计 ' + res.sum + ' 分（点击可重新上传替换）';
          var html = '';
          if (res.warnings.length) {
            html += '<div class="banner warn">' + res.warnings.slice(0, 5).map(esc).join('<br>') + '</div>';
          }
          msgBox.innerHTML = html;
          var totalEl = m.body.querySelector('#c-total');
          if (!Number(totalEl.value)) totalEl.value = res.sum;
          renderQPreview();
        }).catch(function (err) {
          msgBox.innerHTML = '<div class="banner danger">' + esc(err.message || '解析失败') + '</div>';
        });
      });
    });

    LP.bind(m.body, {
      qtpl: function () { LP.excel.examTemplate(); }
    });
    return m;
  }

  /* ================= 课程下发 ================= */
  function assign(host) {
    var st = ui.assign;
    var coursesAll = LP.course.list();
    var emps = LP.emp.list();
    var depts = LP.emp.dict('dept'), types = LP.emp.dict('empType'), levels = LP.emp.dict('level');

    var courseList = coursesAll.filter(function (c) {
      if (st.courseCat !== 'all' && c.category !== st.courseCat) return false;
      if (st.courseKw && c.title.toLowerCase().indexOf(st.courseKw.toLowerCase()) < 0) return false;
      return true;
    });

    var filtered = emps.filter(function (e) {
      if (st.depts.length && st.depts.indexOf(e.dept) < 0) return false;
      if (st.types.length && st.types.indexOf(e.empType) < 0) return false;
      if (st.levels.length && st.levels.indexOf(e.level) < 0) return false;
      if (st.kw) {
        var k = st.kw.toLowerCase();
        if ([e.empId, e.name, e.dept, e.position, e.empType, e.level].join(' ').toLowerCase().indexOf(k) < 0) return false;
      }
      return true;
    });

    var html =
      '<div class="card mb16"><div class="card-h"><h3>第一步：选择课程</h3><span class="spacer"></span>' +
      '<span class="muted">已选 ' + st.courseIds.length + ' 门</span></div>' +
      '<div class="card-b">' +
      (coursesAll.length ? '' : '<div class="banner warn">课程库暂无课程，请先在「课程库」上传课程。</div>') +
      '<div class="filterbar" style="padding:0 0 12px;border:none;background:transparent">' +
      '<input type="text" placeholder="搜索课程名称" data-input="ckw" value="' + esc(st.courseKw) + '">' +
      '<select data-change="ccat"><option value="all">全部分类</option>' +
      LP.ALL_CATEGORIES.map(function (x) { return '<option value="' + esc(x) + '"' + (st.courseCat === x ? ' selected' : '') + '>' + esc(x) + '</option>'; }).join('') + '</select>' +
      '</div>' +
      '<div class="table-wrap" style="max-height:220px;border:1px solid var(--border);border-radius:8px">' +
      (courseList.length ? '<table class="tbl"><thead><tr><th style="width:44px"></th><th>课程名称</th><th>分类</th><th>积分</th><th>考试</th><th>已下发</th></tr></thead><tbody>' +
        courseList.map(function (c) {
          var s = LP.stats.courseStat(c.id);
          var on = st.courseIds.indexOf(c.id) >= 0;
          return '<tr><td><input type="checkbox" data-change="course" data-id="' + c.id + '"' + (on ? ' checked' : '') + '></td>' +
            '<td>' + esc(c.title) + '</td><td>' + LP.catTag(c.category) + '</td><td class="num">' + c.points + '</td>' +
            '<td>' + (c.hasExam ? '<span class="tag success">有</span>' : '<span class="tag">无</span>') + '</td>' +
            '<td class="num">' + s.assigned + '</td></tr>';
        }).join('') + '</tbody></table>' : LP.emptyHtml('没有匹配的课程')) +
      '</div>' +
      (st.courseIds.length ? '<div class="pill-list mt12">' + st.courseIds.map(function (cid) {
        var c = LP.course.find(cid);
        return c ? '<span class="pill">' + esc(c.title) + '<span class="x" data-act="rmCourse" data-id="' + c.id + '">×</span></span>' : '';
      }).join('') + '</div>' : '') +
      '</div></div>' +

      '<div class="card"><div class="card-h"><h3>第二步：选择员工</h3><span class="spacer"></span>' +
      '<span class="muted">已选 ' + st.selected.length + ' 人</span>' +
      '<button class="btn primary" data-act="submit">下发课程</button></div>' +
      '<div class="card-b">' +
      (emps.length ? '' : '<div class="banner warn">暂无员工数据，请先在「员工管理」中添加或导入员工。</div>') +
      '<div class="picker">' +
      '<div class="left">' +
      '<div class="fl-title">部门（可多选）</div>' + optList('dept', depts, st.depts) +
      '<div class="fl-title">员工类型（可多选）</div>' + optList('type', types, st.types) +
      '<div class="fl-title">职级（可多选）</div>' + optList('level', levels, st.levels) +
      '<button class="btn sm mt12" data-act="clearFilter" style="width:100%">清空筛选条件</button>' +
      '</div>' +
      '<div class="right">' +
      '<div class="top">' +
      '<input type="text" placeholder="搜索工号 / 姓名" data-input="kw" value="' + esc(st.kw) + '" style="max-width:220px">' +
      '<button class="btn sm" data-act="selAll">全选当前列表</button>' +
      '<button class="btn sm" data-act="unselAll">取消当前列表</button>' +
      '<button class="btn sm" data-act="clearSel">清空已选</button>' +
      '<span class="muted">当前列表 ' + filtered.length + ' 人</span>' +
      '</div>' +
      '<div class="list"><table class="tbl"><thead><tr><th style="width:44px"></th><th>工号</th><th>姓名</th><th>部门</th><th>岗位</th><th>员工类型</th><th>职级</th></tr></thead><tbody>' +
      (filtered.length ? filtered.map(function (e) {
        var on = st.selected.indexOf(e.empId) >= 0;
        return '<tr><td><input type="checkbox" data-change="emp" data-id="' + esc(e.empId) + '"' + (on ? ' checked' : '') + '></td>' +
          '<td class="nowrap">' + esc(e.empId) + '</td><td class="nowrap">' + esc(e.name) + '</td><td>' + esc(e.dept || '-') + '</td>' +
          '<td>' + esc(e.position || '-') + '</td><td>' + esc(e.empType || '-') + '</td><td>' + esc(e.level || '-') + '</td></tr>';
      }).join('') : '<tr><td colspan="7">' + LP.emptyHtml('没有匹配的员工') + '</td></tr>') +
      '</tbody></table></div>' +
      '<div class="selbar"><div class="muted mb8">已选员工（跨部门 / 类型 / 职级可自由组合）：</div>' +
      (st.selected.length ? '<div class="pill-list">' + st.selected.map(function (id) {
        var e = LP.emp.find(id);
        return e ? '<span class="pill">' + esc(e.name) + '(' + esc(e.empId) + ')<span class="x" data-act="rmEmp" data-id="' + esc(e.empId) + '">×</span></span>' : '';
      }).join('') + '</div>' : '<div class="muted">尚未选择员工</div>') +
      '</div></div></div></div></div>';

    LP.mountView(host, html, {
      ckw: function (el) { st.courseKw = el.value.trim(); assign(host); },
      ccat: function (el) { st.courseCat = el.value; assign(host); },
      course: function (el) {
        var id = el.getAttribute('data-id');
        if (el.checked) { if (st.courseIds.indexOf(id) < 0) st.courseIds.push(id); }
        else st.courseIds = st.courseIds.filter(function (x) { return x !== id; });
        assign(host);
      },
      rmCourse: function (el) {
        var id = el.getAttribute('data-id');
        st.courseIds = st.courseIds.filter(function (x) { return x !== id; });
        assign(host);
      },
      kw: function (el) { st.kw = el.value.trim(); assign(host); },
      dept: function (el) { toggleArr(st.depts, el.value, el.checked); assign(host); },
      type: function (el) { toggleArr(st.types, el.value, el.checked); assign(host); },
      level: function (el) { toggleArr(st.levels, el.value, el.checked); assign(host); },
      clearFilter: function () { st.depts = []; st.types = []; st.levels = []; st.kw = ''; assign(host); },
      emp: function (el) {
        var id = el.getAttribute('data-id');
        if (el.checked) { if (st.selected.indexOf(id) < 0) st.selected.push(id); }
        else st.selected = st.selected.filter(function (x) { return x !== id; });
        assign(host);
      },
      rmEmp: function (el) {
        var id = el.getAttribute('data-id');
        st.selected = st.selected.filter(function (x) { return x !== id; });
        assign(host);
      },
      selAll: function () {
        filtered.forEach(function (e) { if (st.selected.indexOf(e.empId) < 0) st.selected.push(e.empId); });
        assign(host);
      },
      unselAll: function () {
        var ids = filtered.map(function (e) { return e.empId; });
        st.selected = st.selected.filter(function (x) { return ids.indexOf(x) < 0; });
        assign(host);
      },
      clearSel: function () { st.selected = []; assign(host); },
      submit: function () {
        if (!st.courseIds.length) { LP.toast('请先选择课程', 'warn'); return; }
        if (!st.selected.length) { LP.toast('请至少选择一名员工', 'warn'); return; }
        var names = st.courseIds.map(function (id) { var c = LP.course.find(id); return c ? c.title : ''; }).filter(Boolean);
        LP.confirm({
          title: '确认下发',
          okText: '确认下发',
          html: '将把 <b>' + names.length + '</b> 门课程下发给 <b>' + st.selected.length + '</b> 名员工，作为<b>必修</b>课程进入其「我的学习 - 进行中」。<br>' +
            '课程：' + esc(names.join('、')) + '<br>已拥有该课程的员工将自动跳过。'
        }).then(function (ok) {
          if (!ok) return;
          var res = LP.assign(st.courseIds, st.selected);
          LP.toast('下发完成：新增 ' + res.created.length + ' 条学习记录，跳过 ' + res.skipped.length + ' 条（已存在）', 'success', 4000);
          st.selected = [];
          assign(host);
        });
      }
    });
  }

  function toggleArr(arr, v, on) {
    var i = arr.indexOf(v);
    if (on && i < 0) arr.push(v);
    if (!on && i >= 0) arr.splice(i, 1);
  }

  function optList(kind, opts, selected) {
    if (!opts.length) return '<div class="muted" style="font-size:12px">暂无数据</div>';
    return '<div class="opt-list">' + opts.map(function (o) {
      return '<label><input type="checkbox" data-change="' + kind + '" value="' + esc(o) + '"' + (selected.indexOf(o) >= 0 ? ' checked' : '') + '>' + esc(o) + '</label>';
    }).join('') + '</div>';
  }

  /* ================= 学习记录 ================= */
  function records(host) {
    var st = ui.record;
    var all = LP.record.list();
    var list = all.filter(function (r) {
      var e = LP.emp.find(r.empId), c = LP.course.find(r.courseId);
      if (!e || !c) return false;
      if (st.status && r.status !== st.status) return false;
      if (st.kind && r.kind !== st.kind) return false;
      if (st.exam === 'pass' && !(c.hasExam && r.passed)) return false;
      if (st.exam === 'fail' && !(c.hasExam && r.needRetake)) return false;
      if (st.exam === 'none' && c.hasExam) return false;
      if (st.kw) {
        var k = st.kw.toLowerCase();
        if ([r.empId, e.name, e.dept, c.title].join(' ').toLowerCase().indexOf(k) < 0) return false;
      }
      return true;
    });
    var pg = LP.pageSlice(list, st.page, PAGE_SIZE);
    st.page = pg.page;

    var html =
      '<div class="card"><div class="card-h"><h3>学习记录</h3><span class="spacer"></span>' +
      '<button class="btn" data-act="export">导出学习记录</button></div>' +
      '<div class="filterbar">' +
      '<input type="text" placeholder="搜索工号 / 姓名 / 课程" data-input="kw" value="' + esc(st.kw) + '">' +
      '<select data-change="status"><option value="">全部状态</option><option value="in_progress"' + (st.status === 'in_progress' ? ' selected' : '') + '>进行中</option><option value="completed"' + (st.status === 'completed' ? ' selected' : '') + '>已完成</option></select>' +
      '<select data-change="kind"><option value="">全部性质</option><option value="required"' + (st.kind === 'required' ? ' selected' : '') + '>必修</option><option value="elective"' + (st.kind === 'elective' ? ' selected' : '') + '>选修</option></select>' +
      '<select data-change="exam"><option value="">全部考试情况</option><option value="pass"' + (st.exam === 'pass' ? ' selected' : '') + '>考试合格</option><option value="fail"' + (st.exam === 'fail' ? ' selected' : '') + '>考试未通过</option><option value="none"' + (st.exam === 'none' ? ' selected' : '') + '>无考试课程</option></select>' +
      '<button class="btn sm" data-act="reset">重置</button><span class="grow"></span><span class="muted">共 ' + list.length + ' 条</span></div>' +
      '<div class="card-b tight"><div class="table-wrap">' +
      (list.length ? '<table class="tbl"><thead><tr><th>工号</th><th>姓名</th><th>部门</th><th>课程</th><th>性质</th><th>来源</th><th>状态</th><th>进度</th><th>考试</th><th>完成时间</th><th>证书</th></tr></thead><tbody>' +
        pg.items.map(function (r) {
          var e = LP.emp.find(r.empId), c = LP.course.find(r.courseId);
          var pct = c && c.durationSec ? Math.min(100, Math.round((r.maxWatchedSec / c.durationSec) * 100)) : (r.videoDone ? 100 : 0);
          var src = r.source === 'newbie' ? '新员工之旅' : (r.source === 'self' ? '学员自选' : '管理员下发');
          return '<tr><td class="nowrap">' + esc(r.empId) + '</td><td class="nowrap">' + esc(e.name) + '</td><td>' + esc(e.dept || '-') + '</td>' +
            '<td>' + esc(c.title) + '</td><td>' + LP.kindTag(r.kind) + '</td><td class="muted">' + src + '</td>' +
            '<td>' + (r.status === 'completed' ? '<span class="tag success">已完成</span>' : '<span class="tag warn">进行中</span>') + '</td>' +
            '<td style="min-width:120px"><div class="progress"><i style="width:' + pct + '%"></i></div><span class="muted" style="font-size:12px">' + pct + '%</span></td>' +
            '<td>' + (c.hasExam ? (r.score == null ? '<span class="muted">未参加</span>' : (r.passed ? '<span class="tag success">' + r.score + ' 分 合格</span>' : '<span class="tag danger">' + r.score + ' 分 未通过</span>')) : '<span class="muted">无</span>') + '</td>' +
            '<td class="nowrap">' + (r.completedAt ? LP.fmtDateTime(r.completedAt) : '-') + '</td>' +
            '<td>' + (r.certNo ? '<button class="btn sm" data-act="cert" data-id="' + r.id + '">查看</button>' : '-') + '</td></tr>';
        }).join('') + '</tbody></table>' : LP.emptyHtml('暂无学习记录', '在「课程下发」中把课程下发给员工后，这里会出现对应的学习记录')) +
      '</div>' + LP.pagerHtml(pg, 'page') + '</div></div>';

    LP.mountView(host, html, {
      kw: function (el) { st.kw = el.value.trim(); st.page = 1; records(host); },
      status: function (el) { st.status = el.value; st.page = 1; records(host); },
      kind: function (el) { st.kind = el.value; st.page = 1; records(host); },
      exam: function (el) { st.exam = el.value; st.page = 1; records(host); },
      reset: function () { st.kw = ''; st.status = ''; st.kind = ''; st.exam = ''; st.page = 1; records(host); },
      page: function (el) { st.page = Number(el.getAttribute('data-page')); records(host); },
      cert: function (el) { LP.certUI.open(el.getAttribute('data-id')); },
      export: function () {
        if (!list.length) { LP.toast('暂无记录可导出', 'warn'); return; }
        LP.excel.exportRecords(list);
        LP.toast('导出完成', 'success');
      }
    });
  }

  /* ================= 知识库 ================= */
  function knowledge(host) {
    var list = LP.knowledge.list();
    var html =
      '<div class="card"><div class="card-h"><h3>知识库</h3><span class="spacer"></span>' +
      '<button class="btn primary" data-act="upload">+ 上传文件</button></div>' +
      '<div class="card-b">' +
      '<div class="banner mb16">支持上传 PPT、Word、Excel 文件。学员可在线预览但<b>不可下载</b>；管理员可下载。</div>' +
      '<div class="table-wrap">' +
      (list.length ? '<table class="tbl"><thead><tr><th>标题</th><th>文件名</th><th>类型</th><th>大小</th><th>上传时间</th><th>操作</th></tr></thead><tbody>' +
        list.map(function (k) {
          return '<tr><td><b>' + esc(k.title) + '</b></td><td>' + esc(k.fileName) + '</td>' +
            '<td><span class="tag">' + esc(k.ext.toUpperCase()) + '</span></td><td class="num">' + LP.fmtSize(k.size) + '</td>' +
            '<td class="nowrap">' + LP.fmtDateTime(k.uploadedAt) + '</td>' +
            '<td><div class="ops"><button class="btn sm" data-act="preview" data-id="' + k.id + '">预览</button>' +
            '<button class="btn sm" data-act="download" data-id="' + k.id + '">下载</button>' +
            '<button class="btn sm danger" data-act="del" data-id="' + k.id + '">删除</button></div></td></tr>';
        }).join('') + '</tbody></table>' : LP.emptyHtml('知识库暂无文件', '点击「上传文件」添加 PPT / Word / Excel 资料')) +
      '</div></div></div>';

    LP.mountView(host, html, {
      upload: function () {
        LP.pickFile('.ppt,.pptx,.doc,.docx,.xls,.xlsx', true).then(function (files) {
          if (!files || !files.length) return;
          var okCount = 0, fail = [];
          var chain = Promise.resolve();
          files.forEach(function (file) {
            chain = chain.then(function () {
              var ext = (file.name.split('.').pop() || '').toLowerCase();
              if (LP.EXT_KNOWLEDGE.indexOf(ext) < 0) { fail.push(file.name + '（不支持的类型）'); return; }
              var fid = LP.uid('K');
              return LP.files.put(fid, file, { name: file.name, type: file.type, size: file.size }).then(function () {
                var r = LP.knowledge.add({ title: file.name.replace(/\.[^.]+$/, ''), fileName: file.name, ext: ext, size: file.size, fileId: fid });
                if (r.ok) okCount++; else fail.push(file.name + '（' + r.msg + '）');
              });
            });
          });
          chain.then(function () {
            if (okCount) LP.toast('成功上传 ' + okCount + ' 个文件', 'success');
            if (fail.length) LP.toast('未上传：' + fail.join('；'), 'error', 5000);
            knowledge(host);
          }).catch(function (e) { LP.toast('上传失败：' + (e.message || e), 'error'); });
        });
      },
      preview: function (el) { LP.preview.open(LP.knowledge.find(el.getAttribute('data-id')), true); },
      download: function (el) {
        var k = LP.knowledge.find(el.getAttribute('data-id'));
        LP.files.download(k.fileId, k.fileName).catch(function (e) { LP.toast(e.message || '下载失败', 'error'); });
      },
      del: function (el) {
        var k = LP.knowledge.find(el.getAttribute('data-id'));
        LP.confirm({ title: '删除文件', danger: true, okText: '删除', text: '确定删除「' + k.title + '」？' }).then(function (ok) {
          if (!ok) return;
          LP.knowledge.remove(k.id); LP.toast('已删除', 'success'); knowledge(host);
        });
      }
    });
  }

  /* ================= 系统与备份 ================= */
  function settings(host) {
    var html =
      '<div class="card mb16"><div class="card-h"><h3>数据备份</h3></div><div class="card-b">' +
      '<div class="banner mb16">本平台数据保存在当前浏览器本地（员工、课程、计划、学习记录等存于 localStorage，视频与知识库文件存于 IndexedDB）。' +
      '更换浏览器或清除浏览器数据会导致数据丢失，请定期导出备份。</div>' +
      '<div class="btn-row">' +
      '<button class="btn primary" data-act="backup">导出全量备份（JSON）</button>' +
      '<button class="btn" data-act="restore">从备份文件恢复</button>' +
      '</div>' +
      '<div class="muted mt12">说明：备份包含全部业务数据与账号信息；视频与知识库原始文件体积较大，不包含在 JSON 备份中（恢复后需重新上传）。</div>' +
      '</div></div>' +
      '<div class="card"><div class="card-h"><h3>管理员密码</h3></div><div class="card-b">' +
      '<div class="grid-2" style="max-width:620px">' +
      '<div class="field"><label>原密码</label><input type="password" id="s-old" autocomplete="off"></div>' +
      '<div class="field"><label>新密码（至少 6 位）</label><input type="password" id="s-new" autocomplete="off"></div>' +
      '</div>' +
      '<div id="s-msg"></div>' +
      '<button class="btn primary" data-act="pwd">修改密码</button>' +
      '<div class="muted mt12">管理员账号：300332　初始密码：888888（若已修改请以新密码为准）</div>' +
      '</div></div>';

    LP.mountView(host, html, {
      backup: function () {
        LP.downloadText(LP.backup.exportJSON(), '企业学习平台备份_' + LP.todayStr() + '.json', 'application/json;charset=utf-8');
        LP.toast('备份已导出', 'success');
      },
      restore: function () {
        LP.pickFile('.json').then(function (file) {
          if (!file) return;
          LP.confirm({
            title: '从备份恢复', danger: true, okText: '确认覆盖',
            text: '恢复将覆盖当前浏览器中的全部业务数据，且不可撤销。确定继续？'
          }).then(function (ok) {
            if (!ok) return;
            LP.readFileAsArrayBuffer(file).then(function (buf) {
              var text = new TextDecoder('utf-8').decode(buf);
              var r = LP.backup.importJSON(text);
              if (!r.ok) { LP.toast(r.msg, 'error'); return; }
              LP.toast('恢复成功', 'success');
              refresh();
            });
          });
        });
      },
      pwd: function (el) {
        var root = el.closest('.card');
        var oldP = root.querySelector('#s-old').value;
        var newP = root.querySelector('#s-new').value;
        var r = LP.auth.changeAdminPassword(oldP, newP);
        root.querySelector('#s-msg').innerHTML = r.ok
          ? '<div class="banner success mb12">密码已修改</div>'
          : '<div class="banner danger mb12">' + esc(r.msg) + '</div>';
        if (r.ok) { root.querySelector('#s-old').value = ''; root.querySelector('#s-new').value = ''; }
      }
    });
  }

  var pages = {
    dashboard: dashboard,
    employees: employees,
    plans: plans,
    courses: courses,
    assign: assign,
    records: records,
    knowledge: knowledge,
    settings: settings
  };

  /* 管理员切换为学员账号 */
  LP.admin.pickLearner = function () {
    var emps = LP.emp.list();
    var adminId = LP.state.admin.empId;
    /* 管理员账号自带的学员端排在最前 */
    emps.sort(function (a, b) {
      if (a.empId === adminId) return -1;
      if (b.empId === adminId) return 1;
      return a.empId.localeCompare(b.empId);
    });
    var kw = '';
    var m = LP.modal({
      title: '切换为学员账号',
      size: 'wide',
      body: '<div class="banner mb12">管理员账号 <b>' + esc(adminId) + '</b> 自带学员端：切换到它即可查看「我自己」的学员视角（同一账号，管理员端 + 学员端双端口）。' +
        '其他员工账号切换后，返回管理员端需验证管理员密码。</div>' +
        '<div class="field"><input type="text" id="sw-kw" placeholder="搜索工号 / 姓名 / 部门"></div>' +
        '<div class="table-wrap" style="max-height:420px"><table class="tbl"><thead><tr><th>工号</th><th>姓名</th><th>部门</th><th>岗位</th><th>操作</th></tr></thead><tbody id="sw-body"></tbody></table></div>',
      buttons: [{ label: '取消' }]
    });
    function render() {
      var list = emps.filter(function (e) {
        if (!kw) return true;
        return [e.empId, e.name, e.dept, e.position].join(' ').toLowerCase().indexOf(kw.toLowerCase()) >= 0;
      });
      m.body.querySelector('#sw-body').innerHTML = list.length ? list.map(function (e) {
        var self = e.empId === adminId;
        return '<tr' + (self ? ' style="background:#fbfcff"' : '') + '><td>' + esc(e.empId) + '</td>' +
          '<td>' + esc(e.name) + (self ? ' <span class="tag primary">我的账号 · 双端口</span>' : '') + '</td>' +
          '<td>' + esc(e.dept || '-') + '</td><td>' + esc(e.position || '-') + '</td>' +
          '<td><button class="btn sm primary" data-act="pick" data-id="' + esc(e.empId) + '">' + (self ? '进入我的学员端' : '切换') + '</button></td></tr>';
      }).join('') : '<tr><td colspan="5">' + LP.emptyHtml('没有匹配的员工') + '</td></tr>';
    }
    render();
    m.body.querySelector('#sw-kw').addEventListener('input', function (e) { kw = e.value.trim(); render(); });
    LP.bind(m.body, {
      pick: function (el) {
        m.close();
        LP.app.switchToLearner(el.getAttribute('data-id'));
      }
    });
  };
})();
