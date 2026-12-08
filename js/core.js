/* =========================================================
 * core.js  —— 基础能力：状态持久化、文件仓库、通用工具
 * ========================================================= */
(function () {
  'use strict';
  var LP = (window.LP = window.LP || {});

  var STATE_KEY = 'lp_state_v1';
  var SESSION_KEY = 'lp_session_v1';
  var DB_NAME = 'lp_files_db';
  var DB_STORE = 'files';

  /* ---------- 默认状态：仅管理员账号及其自动生成的员工档案，其余全部为空 ---------- */
  function adminEmployee(empId) {
    var now = Date.now();
    return {
      empId: empId || '300332',
      name: '管理员',
      dept: '',
      position: '',
      empType: '',
      level: '',
      hireDate: '',
      isNewbie: false,
      isAdminAccount: true, // 该员工档案与管理员账号是同一个账号，兼具管理员端与学员端
      password: null,       // 学员端登录密码与管理员密码保持一致
      createdAt: now,
      updatedAt: now
    };
  }

  function emptyState() {
    return {
      version: 1,
      admin: { empId: '300332', password: '888888' },
      employees: [adminEmployee('300332')],
      courses: [],
      records: [],
      plans: [],
      knowledge: [],
      seq: { course: 0, record: 0, plan: 0, know: 0, cert: 0 }
    };
  }

  LP.adminEmployee = adminEmployee;

  /* 确保管理员账号始终拥有一份员工档案（用于学员端） */
  LP.ensureAdminEmployee = function (state) {
    var st = state || LP.state;
    var id = st.admin.empId;
    for (var i = 0; i < st.employees.length; i++) {
      if (st.employees[i].empId === id) {
        st.employees[i].isAdminAccount = true;
        return false;
      }
    }
    st.employees.unshift(adminEmployee(id));
    return true;
  };

  LP.emptyState = emptyState;

  LP.loadState = function () {
    var raw = null;
    try { raw = localStorage.getItem(STATE_KEY); } catch (e) { raw = null; }
    if (!raw) return emptyState();
    try {
      var s = JSON.parse(raw);
      var base = emptyState();
      for (var k in base) { if (!(k in s)) s[k] = base[k]; }
      for (var k2 in base.seq) { if (!(k2 in s.seq)) s.seq[k2] = 0; }
      if (!s.admin || s.admin.empId !== '300332') s.admin = base.admin;
      if (!Array.isArray(s.employees)) s.employees = [];
      LP.ensureAdminEmployee(s);
      return s;
    } catch (e) {
      return emptyState();
    }
  };

  LP.saveState = function () {
    try {
      localStorage.setItem(STATE_KEY, JSON.stringify(LP.state));
      return true;
    } catch (e) {
      LP.toast && LP.toast('保存失败：浏览器本地存储空间不足或被禁用', 'error');
      return false;
    }
  };

  LP.state = LP.loadState();

  /* ---------- 会话 ---------- */
  LP.getSession = function () {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return null; }
  };
  LP.setSession = function (s) {
    try { localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) {}
  };
  LP.clearSession = function () {
    try { localStorage.removeItem(SESSION_KEY); } catch (e) {}
  };

  /* ---------- IndexedDB 文件仓库 ---------- */
  var dbPromise = null;
  function openDB() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('当前浏览器不支持 IndexedDB')); return; }
      var req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = function (e) {
        var db = e.target.result;
        if (!db.objectStoreNames.contains(DB_STORE)) {
          db.createObjectStore(DB_STORE, { keyPath: 'id' });
        }
      };
      req.onsuccess = function () { resolve(req.result); };
      req.onerror = function () { reject(req.error || new Error('打开本地文件库失败')); };
    });
    return dbPromise;
  }

  LP.files = {
    put: function (id, blob, meta) {
      return openDB().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(DB_STORE, 'readwrite');
          var rec = { id: id, blob: blob, name: (meta && meta.name) || '', type: (meta && meta.type) || '', size: (meta && meta.size) || blob.size };
          tx.objectStore(DB_STORE).put(rec);
          tx.oncomplete = function () { resolve(rec); };
          tx.onerror = function () { reject(tx.error); };
        });
      });
    },
    get: function (id) {
      return openDB().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(DB_STORE, 'readonly');
          var req = tx.objectStore(DB_STORE).get(id);
          req.onsuccess = function () { resolve(req.result || null); };
          req.onerror = function () { reject(req.error); };
        });
      });
    },
    del: function (id) {
      return openDB().then(function (db) {
        return new Promise(function (resolve, reject) {
          var tx = db.transaction(DB_STORE, 'readwrite');
          tx.objectStore(DB_STORE).delete(id);
          tx.oncomplete = function () { resolve(true); };
          tx.onerror = function () { reject(tx.error); };
        });
      });
    },
    /* 仅管理员调用：触发浏览器下载 */
    download: function (id, fileName) {
      return LP.files.get(id).then(function (rec) {
        if (!rec) throw new Error('文件不存在或已被清理');
        LP.downloadBlob(rec.blob, fileName || rec.name || 'download');
      });
    },
    url: function (id) {
      return LP.files.get(id).then(function (rec) {
        if (!rec) throw new Error('文件不存在或已被清理');
        return URL.createObjectURL(rec.blob);
      });
    }
  };

  /* ---------- 工具函数 ---------- */
  LP.uid = function (prefix) { return prefix + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); };

  LP.esc = function (s) {
    if (s === null || s === undefined) return '';
    return String(s).replace(/[&<>"']/g, function (c) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
    });
  };

  LP.pad2 = function (n) { return (n < 10 ? '0' : '') + n; };

  LP.todayStr = function (d) {
    d = d || new Date();
    return d.getFullYear() + '-' + LP.pad2(d.getMonth() + 1) + '-' + LP.pad2(d.getDate());
  };

  LP.parseDate = function (v) {
    if (!v && v !== 0) return null;
    if (v instanceof Date && !isNaN(v.getTime())) return new Date(v.getFullYear(), v.getMonth(), v.getDate());
    if (typeof v === 'number') { // Excel 序列号
      var d0 = new Date(Math.round((v - 25569) * 86400 * 1000));
      if (isNaN(d0.getTime())) return null;
      return new Date(d0.getUTCFullYear(), d0.getUTCMonth(), d0.getUTCDate());
    }
    var s = String(v).trim().replace(/[年月.]/g, '-').replace(/日/g, '').replace(/\//g, '-');
    var m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (!m) return null;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    if (isNaN(d.getTime())) return null;
    if (d.getFullYear() !== +m[1] || d.getMonth() !== +m[2] - 1 || d.getDate() !== +m[3]) return null;
    return d;
  };

  LP.fmtDate = function (v) {
    var d = LP.parseDate(v);
    return d ? LP.todayStr(d) : (v ? String(v) : '');
  };

  LP.fmtDateTime = function (ts) {
    if (!ts) return '';
    var d = new Date(ts);
    if (isNaN(d.getTime())) return '';
    return LP.todayStr(d) + ' ' + LP.pad2(d.getHours()) + ':' + LP.pad2(d.getMinutes());
  };

  LP.daysBetween = function (a, b) {
    var ms = new Date(a.getFullYear(), a.getMonth(), a.getDate()) - new Date(b.getFullYear(), b.getMonth(), b.getDate());
    return Math.round(ms / 86400000);
  };

  LP.fmtSize = function (bytes) {
    bytes = Number(bytes) || 0;
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    if (bytes < 1024 * 1024 * 1024) return (bytes / 1024 / 1024).toFixed(1) + ' MB';
    return (bytes / 1024 / 1024 / 1024).toFixed(2) + ' GB';
  };

  LP.fmtDuration = function (sec) {
    sec = Math.max(0, Math.floor(Number(sec) || 0));
    var h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60), s = sec % 60;
    if (h > 0) return h + ':' + LP.pad2(m) + ':' + LP.pad2(s);
    return LP.pad2(m) + ':' + LP.pad2(s);
  };

  LP.fmtHours = function (sec) {
    return (Math.round(((Number(sec) || 0) / 3600) * 10) / 10).toFixed(1);
  };

  LP.downloadBlob = function (blob, fileName) {
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = fileName;
    document.body.appendChild(a); a.click();
    setTimeout(function () { document.body.removeChild(a); URL.revokeObjectURL(url); }, 400);
  };

  LP.downloadText = function (text, fileName, mime) {
    LP.downloadBlob(new Blob(['\ufeff' + text], { type: mime || 'text/plain;charset=utf-8' }), fileName);
  };

  LP.readFileAsArrayBuffer = function (file) {
    return new Promise(function (resolve, reject) {
      var r = new FileReader();
      r.onload = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error || new Error('读取文件失败')); };
      r.readAsArrayBuffer(file);
    });
  };

  /* 视频时长探测（兼容无时长元数据的 WebM：duration 为 Infinity） */
  LP.probeVideoDuration = function (file) {
    return new Promise(function (resolve) {
      var url = URL.createObjectURL(file);
      var v = document.createElement('video');
      var done = false;
      function finish(sec) {
        if (done) return; done = true;
        try { URL.revokeObjectURL(url); } catch (e) {}
        resolve(Math.max(0, Math.round(sec || 0)));
      }
      v.preload = 'metadata';
      v.muted = true;
      v.onloadedmetadata = function () {
        if (isFinite(v.duration) && v.duration > 0) { finish(v.duration); return; }
        // 触发浏览器扫描完整文件以获得真实时长
        var timer = setTimeout(function () { finish(isFinite(v.duration) ? v.duration : 0); }, 4000);
        v.addEventListener('timeupdate', function onT() {
          v.removeEventListener('timeupdate', onT);
          clearTimeout(timer);
          finish(isFinite(v.duration) ? v.duration : 0);
        });
        try { v.currentTime = 1e101; } catch (e) { clearTimeout(timer); finish(0); }
      };
      v.onerror = function () { finish(0); };
      setTimeout(function () { finish(0); }, 9000);
      v.src = url;
    });
  };

  LP.CATEGORIES = ['General and Basic', 'Personal Excellence', 'Leadership Excellence', 'Functional Excellence'];
  LP.NEWBIE_CATEGORY = '新员工之旅';
  LP.ALL_CATEGORIES = LP.CATEGORIES.concat([LP.NEWBIE_CATEGORY]);

  LP.PLAN_STATUS = ['完成', '延迟', '取消'];

  LP.EXT_KNOWLEDGE = ['ppt', 'pptx', 'doc', 'docx', 'xls', 'xlsx'];
})();
