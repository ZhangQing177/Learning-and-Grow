/* =========================================================
 * app.js —— 登录、路由、管理员/学员双端外壳
 * ========================================================= */
(function () {
  'use strict';
  var LP = (window.LP = window.LP || {});
  var esc = LP.esc;

  var route = { page: null, params: null };
  var loginRole = 'admin';

  LP.app = {
    currentEmp: function () {
      var s = LP.getSession();
      if (!s || s.role !== 'learner') return null;
      return LP.emp.find(s.empId);
    },

    go: function (page, params) {
      route.page = page;
      route.params = params || null;
      LP.app.render();
      window.scrollTo(0, 0);
    },

    login: function (role, empId, password) {
      if (role === 'admin') {
        if (!LP.auth.adminLogin(empId, password)) return { ok: false, msg: '管理员账号或密码不正确' };
        LP.setSession({ role: 'admin' });
        route.page = 'dashboard';
      } else {
        var r = LP.auth.learnerLogin(empId, password);
        if (!r.ok) return r;
        LP.setSession({ role: 'learner', empId: r.emp.empId, fromAdmin: false });
        route.page = 'home';
      }
      LP.app.render();
      return { ok: true };
    },

    logout: function () {
      LP.learner.cleanup();
      LP.clearSession();
      route.page = null;
      LP.app.render();
    },

    /* 管理员一键切换为学员账号 */
    switchToLearner: function (empId) {
      var e = LP.emp.find(empId);
      if (!e) { LP.toast('员工不存在', 'error'); return; }
      var same = e.empId === LP.state.admin.empId; // 管理员自己的账号：双端口
      LP.setSession({ role: 'learner', empId: e.empId, fromAdmin: true, sameAccount: same });
      route.page = 'home';
      LP.app.render();
      LP.toast(same ? '已进入你的学员端（同一账号，返回管理员端无需密码）' : '已切换为学员：' + e.name + '（' + e.empId + '）', 'success', 3200);
    },

    /* 学员端返回管理员（管理员自己的账号一键返回；其他学员需验证管理员密码） */
    backToAdmin: function () {
      var s = LP.getSession() || {};
      if (s.sameAccount) {
        LP.learner.cleanup();
        LP.setSession({ role: 'admin' });
        route.page = 'dashboard';
        LP.app.render();
        LP.toast('已返回管理员端', 'success');
        return;
      }
      var m = LP.modal({
        title: '返回管理员端',
        body: '<div class="field"><label>管理员密码</label><input type="password" id="ba-pwd" autocomplete="off" placeholder="请输入管理员密码"></div>' +
          '<div id="ba-msg"></div>',
        buttons: [
          { label: '取消' },
          {
            label: '进入管理员端', cls: 'primary', keepOpen: true,
            onClick: function (api) {
              var pwd = api.body.querySelector('#ba-pwd').value;
              if (!LP.auth.adminLogin(LP.state.admin.empId, pwd)) {
                api.body.querySelector('#ba-msg').innerHTML = '<div class="banner danger">管理员密码不正确</div>';
                return;
              }
              api.close();
              LP.learner.cleanup();
              LP.setSession({ role: 'admin' });
              route.page = 'dashboard';
              LP.app.render();
            }
          }
        ]
      });
      var inp = m.body.querySelector('#ba-pwd');
      inp.addEventListener('keydown', function (e) { if (e.key === 'Enter') m.el.querySelector('.modal-f .btn.primary').click(); });
      setTimeout(function () { inp.focus(); }, 50);
    },

    render: function () {
      var app = document.getElementById('app');
      var s = LP.getSession();
      LP.learner.cleanup();
      LP.closeAllModals();

      if (!s) { renderLogin(app); return; }
      if (s.role === 'admin') { renderShell(app, 'admin'); return; }
      var emp = LP.emp.find(s.empId);
      if (!emp) { LP.clearSession(); renderLogin(app); LP.toast('当前学员账号已不存在，请重新登录', 'warn'); return; }
      renderShell(app, 'learner');
    }
  };

  /* ---------- 登录页 ---------- */
  function renderLogin(app) {
    app.innerHTML =
      '<div class="login-wrap"><div class="login-card">' +
      '<div class="logo">学</div>' +
      '<h2>企业学习平台</h2>' +
      '<p class="sub">管理员端与学员端一体化，在线课程学习、考试与证书管理</p>' +
      '<div class="seg"><div data-act="role" data-role="admin" class="' + (loginRole === 'admin' ? 'on' : '') + '">管理员登录</div>' +
      '<div data-act="role" data-role="learner" class="' + (loginRole === 'learner' ? 'on' : '') + '">学员登录</div></div>' +
      '<div class="field"><label>工号</label><input type="text" id="lg-id" autocomplete="off" placeholder="' + (loginRole === 'admin' ? '管理员工号' : '本人工号') + '"></div>' +
      '<div class="field"><label>密码</label><input type="password" id="lg-pwd" autocomplete="off" placeholder="' + (loginRole === 'admin' ? '管理员密码' : '初始密码为本人工号') + '"></div>' +
      '<div id="lg-msg"></div>' +
      '<button class="btn primary lg" style="width:100%" data-act="submit">登录</button>' +
      (loginRole === 'admin'
        ? ''
        : '<div class="login-tip">学员使用本人<b>工号</b>登录，初始密码为工号；如忘记密码请联系管理员重置。</div>') +
      '</div></div>';

    var root = app.firstElementChild;
    function submit() {
      var id = root.querySelector('#lg-id').value.trim();
      var pwd = root.querySelector('#lg-pwd').value;
      if (!id || !pwd) {
        root.querySelector('#lg-msg').innerHTML = '<div class="banner danger mb12">请输入工号和密码</div>';
        return;
      }
      var r = LP.app.login(loginRole, id, pwd);
      if (!r.ok) root.querySelector('#lg-msg').innerHTML = '<div class="banner danger mb12">' + esc(r.msg) + '</div>';
    }
    LP.bind(root, {
      role: function (el) { loginRole = el.getAttribute('data-role'); renderLogin(app); },
      submit: submit
    });
    root.querySelector('#lg-pwd').addEventListener('keydown', function (e) { if (e.key === 'Enter') submit(); });
    root.querySelector('#lg-id').addEventListener('keydown', function (e) { if (e.key === 'Enter') root.querySelector('#lg-pwd').focus(); });
  }

  /* ---------- 端外壳 ---------- */
  function renderShell(app, role) {
    var isAdmin = role === 'admin';
    var nav = isAdmin ? LP.admin.nav : LP.learner.nav;
    var emp = isAdmin ? null : LP.app.currentEmp();
    var session = LP.getSession();

    if (!route.page) route.page = isAdmin ? 'dashboard' : 'home';
    var valid = nav.some(function (n) { return n.id === route.page; });
    if (!valid && !(route.page === 'learn' && !isAdmin)) route.page = isAdmin ? 'dashboard' : 'home';

    var pendingCount = 0;
    if (!isAdmin) pendingCount = LP.stats.empCounts(emp.empId).pending;

    var navHtml = nav.map(function (n) {
      var active = route.page === n.id || (!isAdmin && route.page === 'learn' && n.id === 'study');
      var badge = (!isAdmin && n.id === 'study' && pendingCount) ? '<span class="badge">' + pendingCount + '</span>' : '';
      return '<div class="nav-item' + (active ? ' active' : '') + '" data-act="nav" data-page="' + n.id + '">' +
        '<span class="ico">' + n.ico + '</span><span class="lbl">' + esc(n.name) + '</span>' + badge + '</div>';
    }).join('');

    var title = '';
    nav.forEach(function (n) { if (n.id === route.page) title = n.name; });
    if (route.page === 'learn') title = '课程学习';

    var userName = isAdmin ? '管理员' : emp.name;
    var userSub = isAdmin ? LP.state.admin.empId : emp.empId;

    var topRight =
      '<div class="userchip"><div class="avatar">' + esc(userName.slice(0, 1)) + '</div>' +
      '<div><div style="line-height:1.25">' + esc(userName) + '</div><div class="muted" style="font-size:11px">' + esc(userSub) + '</div></div></div>' +
      (isAdmin
        ? '<button class="btn" data-act="myPortal">我的学员端</button>' +
          '<button class="btn primary" data-act="switch">切换为学员账号</button>'
        : (session && session.fromAdmin
          ? '<button class="btn primary" data-act="backAdmin">' + (session.sameAccount ? '返回管理员端' : '返回管理员端（需密码）') + '</button>'
          : '')) +
      '<button class="btn" data-act="logout">退出登录</button>';

    app.innerHTML =
      '<div class="shell">' +
      '<aside class="sidebar">' +
      '<div class="brand"><div class="logo">学</div><div><div class="t1">企业学习平台</div><div class="t2">' + (isAdmin ? '管理员端' : '学员端') + '</div></div></div>' +
      '<div class="nav">' + navHtml + '</div>' +
      '<div class="side-foot">' + (isAdmin ? '管理员：' + esc(LP.state.admin.empId) : '学员：' + esc(emp.name)) + '</div>' +
      '</aside>' +
      '<div class="main">' +
      '<header class="topbar"><div class="page-title">' + esc(title) + '</div><span class="spacer"></span>' + topRight + '</header>' +
      '<div class="content" id="view"></div>' +
      '</div></div>';

    var shell = app.firstElementChild;
    LP.bind(shell, {
      nav: function (el) { LP.app.go(el.getAttribute('data-page')); },
      logout: function () { LP.app.logout(); },
      switch: function () { LP.admin.pickLearner(); },
      myPortal: function () { LP.app.switchToLearner(LP.state.admin.empId); },
      backAdmin: function () { LP.app.backToAdmin(); }
    });

    var view = shell.querySelector('#view');
    if (isAdmin) LP.admin.render(view, route.page);
    else {
      if (route.page === 'learn' && route.params && route.params.recordId) {
        LP.learner.ui.learnRecordId = route.params.recordId;
      }
      LP.learner.render(view, route.page);
    }
  }

  /* 启动 */
  document.addEventListener('DOMContentLoaded', function () { LP.app.render(); });
  if (document.readyState === 'interactive' || document.readyState === 'complete') {
    setTimeout(function () { if (!document.getElementById('app').innerHTML) LP.app.render(); }, 0);
  }
})();
