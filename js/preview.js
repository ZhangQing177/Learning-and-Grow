/* =========================================================
 * preview.js —— 知识库文件在线只读预览（学员/管理员通用，不提供下载入口）
 * ========================================================= */
(function () {
  'use strict';
  var LP = (window.LP = window.LP || {});

  function guardNoSave(el) {
    ['contextmenu', 'dragstart', 'copy'].forEach(function (ev) {
      el.addEventListener(ev, function (e) { e.preventDefault(); });
    });
  }

  function renderExcel(buf, box) {
    var wb = window.XLSX.read(buf, { type: 'array' });
    var names = wb.SheetNames.slice(0, 8);
    var html = '';
    if (wb.SheetNames.length > 8) html += '<div class="muted mb8">仅预览前 8 个工作表</div>';
    html += '<div class="tabs" style="padding:0;border-bottom:1px solid var(--border)">';
    names.forEach(function (n, i) {
      html += '<div class="tab' + (i === 0 ? ' active' : '') + '" data-act="sheet" data-i="' + i + '">' + LP.esc(n) + '</div>';
    });
    html += '</div><div class="preview-sheet mt12" id="pv-sheet"></div>';
    box.innerHTML = html;
    var sheetBox = box.querySelector('#pv-sheet');
    function show(i) {
      var ws = wb.Sheets[names[i]];
      var rows = window.XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });
      var maxR = Math.min(rows.length, 300), maxC = 0;
      rows.slice(0, maxR).forEach(function (r) { if (r.length > maxC) maxC = r.length; });
      maxC = Math.min(maxC, 30);
      var t = '<table><tbody>';
      for (var r = 0; r < maxR; r++) {
        t += '<tr>';
        for (var c = 0; c < maxC; c++) {
          var v = rows[r][c];
          v = (v === null || v === undefined) ? '' : String(v);
          t += r === 0 ? '<th>' + LP.esc(v) + '</th>' : '<td>' + LP.esc(v) + '</td>';
        }
        t += '</tr>';
      }
      t += '</tbody></table>';
      if (rows.length > maxR) t += '<div class="muted mt8">仅预览前 ' + maxR + ' 行，共 ' + rows.length + ' 行</div>';
      sheetBox.innerHTML = t;
    }
    show(0);
    LP.bind(box, {
      sheet: function (el) {
        box.querySelectorAll('.tab').forEach(function (x) { x.classList.remove('active'); });
        el.classList.add('active');
        show(Number(el.getAttribute('data-i')));
      }
    });
  }

  function renderDocx(buf, box) {
    if (!window.mammoth) { box.innerHTML = '<div class="nodata">预览组件不可用</div>'; return; }
    window.mammoth.convertToHtml({ arrayBuffer: buf }).then(function (res) {
      box.innerHTML = '<div class="preview-doc">' + (res.value || '<div class="nodata">文档无可见内容</div>') + '</div>';
    }).catch(function () {
      box.innerHTML = '<div class="banner warn">该 Word 文档无法在线预览（可能为旧版 .doc 格式或已加密），请联系管理员获取内容。</div>';
    });
  }

  function renderPptx(buf, box) {
    if (!window.JSZip) { box.innerHTML = '<div class="nodata">预览组件不可用</div>'; return; }
    window.JSZip.loadAsync(buf).then(function (zip) {
      var names = Object.keys(zip.files).filter(function (n) {
        return /^ppt\/slides\/slide\d+\.xml$/.test(n);
      }).sort(function (a, b) {
        return parseInt(a.match(/(\d+)/)[1], 10) - parseInt(b.match(/(\d+)/)[1], 10);
      });
      if (!names.length) { box.innerHTML = '<div class="banner warn">未在该文件中找到幻灯片内容。</div>'; return; }
      return Promise.all(names.map(function (n) { return zip.files[n].async('text'); })).then(function (xmls) {
        var html = '<div class="muted mb8">共 ' + xmls.length + ' 页，仅展示文字内容</div>';
        xmls.forEach(function (xml, i) {
          var doc = new DOMParser().parseFromString(xml, 'application/xml');
          var paras = Array.prototype.slice.call(doc.getElementsByTagName('a:p'));
          var lines = paras.map(function (p) {
            var ts = Array.prototype.slice.call(p.getElementsByTagName('a:t'));
            return ts.map(function (t) { return t.textContent; }).join('');
          }).filter(function (s) { return s.trim(); });
          html += '<div class="slide"><div class="sn">第 ' + (i + 1) + ' 页</div>' +
            (lines.length ? lines.map(function (l) { return '<p>' + LP.esc(l) + '</p>'; }).join('') : '<p class="muted">（无文字）</p>') +
            '</div>';
        });
        box.innerHTML = html;
      });
    }).catch(function () {
      box.innerHTML = '<div class="banner warn">该 PPT 无法在线预览（可能为旧版 .ppt 格式或已加密），请联系管理员获取内容。</div>';
    });
  }

  LP.preview = {
    /* 打开只读预览；isAdmin 仅影响是否展示「下载」按钮 */
    open: function (item, isAdmin) {
      var m = LP.modal({
        title: '预览：' + item.title,
        size: 'xwide',
        body: '<div class="muted mb12">' + LP.esc(item.fileName) + ' · ' + LP.fmtSize(item.size) + ' · 上传于 ' + LP.fmtDateTime(item.uploadedAt) + '</div><div id="pv-box"><div class="empty">正在解析文件…</div></div>',
        buttons: isAdmin
          ? [{ label: '关闭' }, { label: '下载（管理员）', cls: 'primary', onClick: function () { LP.files.download(item.fileId, item.fileName); } }]
          : [{ label: '关闭' }]
      });
      var box = m.body.querySelector('#pv-box');
      guardNoSave(box);
      LP.files.get(item.fileId).then(function (rec) {
        if (!rec) { box.innerHTML = '<div class="banner danger">文件内容不存在或已被清理。</div>'; return; }
        return rec.blob.arrayBuffer().then(function (buf) {
          var ext = item.ext;
          try {
            if (ext === 'xlsx' || ext === 'xls') renderExcel(buf, box);
            else if (ext === 'docx') renderDocx(buf, box);
            else if (ext === 'pptx') renderPptx(buf, box);
            else box.innerHTML = '<div class="banner warn">.' + LP.esc(ext) + ' 为旧版二进制格式，暂不支持在线预览。可请管理员上传新版格式（.pptx / .docx / .xlsx）。</div>';
          } catch (e) {
            box.innerHTML = '<div class="banner danger">解析失败：' + LP.esc(e.message || e) + '</div>';
          }
        });
      }).catch(function (e) {
        box.innerHTML = '<div class="banner danger">' + LP.esc(e.message || '读取失败') + '</div>';
      });
    }
  };
})();
