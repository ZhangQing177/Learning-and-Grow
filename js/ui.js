/* =========================================================
 * ui.js —— 通用界面能力：提示、弹窗、事件委托
 * ========================================================= */
(function () {
  'use strict';
  var LP = (window.LP = window.LP || {});

  /* ---------- Toast ---------- */
  LP.toast = function (msg, type, ms) {
    var root = document.getElementById('toast-root');
    if (!root) return;
    var d = document.createElement('div');
    d.className = 'toast ' + (type || '');
    d.textContent = msg;
    root.appendChild(d);
    setTimeout(function () {
      d.style.transition = 'opacity .2s';
      d.style.opacity = '0';
      setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 220);
    }, ms || 2600);
  };

  /* ---------- Modal 栈 ---------- */
  var stack = [];

  LP.modal = function (opt) {
    opt = opt || {};
    var mask = document.createElement('div');
    mask.className = 'mask';
    var modal = document.createElement('div');
    modal.className = 'modal ' + (opt.size || '');
    modal.innerHTML =
      '<div class="modal-h"><h3>' + LP.esc(opt.title || '') + '</h3><span class="x" title="关闭">×</span></div>' +
      '<div class="modal-b"></div>' +
      (opt.footer === false ? '' : '<div class="modal-f"></div>');
    var body = modal.querySelector('.modal-b');
    if (opt.body instanceof Node) body.appendChild(opt.body);
    else body.innerHTML = opt.body || '';

    var api = {
      el: modal,
      body: body,
      close: function () {
        var i = stack.indexOf(api);
        if (i >= 0) stack.splice(i, 1);
        if (mask.parentNode) mask.parentNode.removeChild(mask);
        if (typeof opt.onClose === 'function') { try { opt.onClose(); } catch (e) {} }
      },
      setBody: function (html) {
        if (html instanceof Node) { body.innerHTML = ''; body.appendChild(html); }
        else body.innerHTML = html;
      },
      setFooter: function (buttons) { renderFooter(buttons); }
    };

    function renderFooter(buttons) {
      var f = modal.querySelector('.modal-f');
      if (!f) return;
      f.innerHTML = '';
      (buttons || []).forEach(function (b) {
        var btn = document.createElement('button');
        btn.className = 'btn ' + (b.cls || '');
        btn.textContent = b.label;
        if (b.disabled) btn.disabled = true;
        btn.addEventListener('click', function () {
          if (typeof b.onClick === 'function') {
            var r = b.onClick(api);
            if (r === false) return;
          }
          if (b.keepOpen) return;
          api.close();
        });
        f.appendChild(btn);
      });
      if (!buttons || !buttons.length) f.style.display = 'none';
      else f.style.display = '';
    }

    modal.querySelector('.x').addEventListener('click', function () {
      if (typeof opt.onBeforeClose === 'function' && opt.onBeforeClose(api) === false) return;
      api.close();
    });
    mask.addEventListener('mousedown', function (e) {
      if (e.target !== mask || opt.lockMask) return;
      if (typeof opt.onBeforeClose === 'function' && opt.onBeforeClose(api) === false) return;
      api.close();
    });

    if (opt.footer !== false) renderFooter(opt.buttons || [{ label: '关闭' }]);
    mask.appendChild(modal);
    document.getElementById('modal-root').appendChild(mask);
    stack.push(api);
    if (typeof opt.onMount === 'function') opt.onMount(api);
    return api;
  };

  LP.closeTopModal = function () {
    if (stack.length) stack[stack.length - 1].close();
  };
  LP.closeAllModals = function () {
    while (stack.length) stack[stack.length - 1].close();
  };

  LP.confirm = function (opt) {
    if (typeof opt === 'string') opt = { text: opt };
    opt = opt || {};
    return new Promise(function (resolve) {
      var settled = false;
      var m = LP.modal({
        title: opt.title || '请确认',
        body: '<div style="font-size:14px;line-height:1.8">' + (opt.html || LP.esc(opt.text || '')) + '</div>',
        buttons: [
          { label: opt.cancelText || '取消', onClick: function () { settled = true; resolve(false); } },
          {
            label: opt.okText || '确定',
            cls: opt.danger ? 'danger' : 'primary',
            onClick: function () { settled = true; resolve(true); }
          }
        ],
        onClose: function () { if (!settled) resolve(false); }
      });
      return m;
    });
  };

  /* ---------- 事件委托 ---------- */
  LP.bind = function (root, handlers) {
    handlers = handlers || {};
    root.addEventListener('click', function (e) {
      var t = e.target.closest ? e.target.closest('[data-act]') : null;
      if (!t || !root.contains(t)) return;
      var fn = handlers[t.getAttribute('data-act')];
      if (fn) { fn(t, e); }
    });
    root.addEventListener('change', function (e) {
      var t = e.target.closest ? e.target.closest('[data-change]') : null;
      if (!t || !root.contains(t)) return;
      var fn = handlers[t.getAttribute('data-change')];
      if (fn) { fn(t, e); }
    });
    root.addEventListener('input', function (e) {
      var t = e.target.closest ? e.target.closest('[data-input]') : null;
      if (!t || !root.contains(t)) return;
      var fn = handlers[t.getAttribute('data-input')];
      if (fn) { fn(t, e); }
    });
  };

  /* ---------- 视图容器：每次渲染新建节点，避免重复绑定 ---------- */
  LP.mountView = function (host, html, handlers) {
    host.innerHTML = '';
    var root = document.createElement('div');
    host.appendChild(root);
    root.innerHTML = html;
    if (handlers) LP.bind(root, handlers);
    return root;
  };

  LP.emptyHtml = function (text, sub) {
    return '<div class="empty"><span class="big">◍</span>' + LP.esc(text || '暂无数据') +
      (sub ? '<div class="mt8">' + sub + '</div>' : '') + '</div>';
  };

  /* 选择本地文件 */
  LP.pickFile = function (accept, multiple) {
    return new Promise(function (resolve) {
      var i = document.createElement('input');
      i.type = 'file';
      if (accept) i.accept = accept;
      i.multiple = !!multiple;
      i.style.display = 'none';
      document.body.appendChild(i);
      i.addEventListener('change', function () {
        var files = i.files ? Array.prototype.slice.call(i.files) : [];
        if (i.parentNode) i.parentNode.removeChild(i);
        if (!files.length) { resolve(null); return; }
        resolve(multiple ? files : files[0]);
      });
      i.click();
    });
  };

  /* 分页 */
  LP.pageSlice = function (list, page, size) {
    var total = list.length;
    var pages = Math.max(1, Math.ceil(total / size));
    page = Math.min(Math.max(1, page || 1), pages);
    return { items: list.slice((page - 1) * size, page * size), page: page, pages: pages, total: total, size: size };
  };

  LP.pagerHtml = function (p, act) {
    if (p.total <= p.size) return '<div class="muted" style="padding:10px 14px;font-size:12px">共 ' + p.total + ' 条</div>';
    var h = '<div class="gap12" style="padding:10px 14px;font-size:12px">';
    h += '<span class="muted">共 ' + p.total + ' 条，第 ' + p.page + ' / ' + p.pages + ' 页</span><span class="flex1"></span>';
    h += '<button class="btn sm" data-act="' + act + '" data-page="' + (p.page - 1) + '"' + (p.page <= 1 ? ' disabled' : '') + '>上一页</button>';
    h += '<button class="btn sm" data-act="' + act + '" data-page="' + (p.page + 1) + '"' + (p.page >= p.pages ? ' disabled' : '') + '>下一页</button>';
    h += '</div>';
    return h;
  };

  LP.statusTag = function (status) {
    if (status === '完成') return '<span class="tag success">完成</span>';
    if (status === '延迟') return '<span class="tag warn">延迟</span>';
    if (status === '取消') return '<span class="tag danger">取消</span>';
    return '<span class="tag">' + LP.esc(status || '') + '</span>';
  };

  LP.kindTag = function (kind) {
    return kind === 'required'
      ? '<span class="tag req">必修</span>'
      : '<span class="tag primary">选修</span>';
  };

  LP.catTag = function (cat) {
    return cat === LP.NEWBIE_CATEGORY
      ? '<span class="tag warn">' + LP.esc(cat) + '</span>'
      : '<span class="tag">' + LP.esc(cat) + '</span>';
  };
})();
