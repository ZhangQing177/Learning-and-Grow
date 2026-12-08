/* =========================================================
 * cert.js —— 培训合格证书展示与打印
 * ========================================================= */
(function () {
  'use strict';
  var LP = (window.LP = window.LP || {});

  function certHtml(info) {
    var d = new Date(info.issuedAt || Date.now());
    var dateStr = d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月 ' + d.getDate() + ' 日';
    return '' +
      '<div class="cert">' +
      '<div class="ct">培训合格证书</div>' +
      '<div class="cn">' + LP.esc(info.empName) + '</div>' +
      '<div class="cb">' +
      '工号：<b>' + LP.esc(info.empId) + '</b>' + (info.dept ? '　部门：<b>' + LP.esc(info.dept) + '</b>' : '') +
      '</div>' +
      '<div class="cb">已完成课程 <b>《' + LP.esc(info.courseTitle) + '》</b> 的全部培训内容</div>' +
      '<div class="cb">课程分类：' + LP.esc(info.category) + '　学时：<b>' + LP.esc(info.hours) + '</b> 小时' +
      (info.hasExam ? '　考试成绩：<b>' + LP.esc(info.score) + ' / ' + LP.esc(info.totalScore) + '</b>' : '') +
      '</div>' +
      '<div class="cb">经考核合格，特发此证。</div>' +
      '<div class="cf"><span>证书编号：' + LP.esc(info.certNo) + '</span><span>颁发日期：' + dateStr + '</span></div>' +
      '<div class="seal">培训<br>合格</div>' +
      '</div>';
  }

  LP.certUI = {
    html: certHtml,
    open: function (recordId) {
      var info = LP.cert.info(recordId);
      if (!info) { LP.toast('未找到该课程的证书', 'error'); return; }
      LP.modal({
        title: '培训合格证书',
        size: 'wide',
        body: '<div id="cert-wrap">' + certHtml(info) + '</div>',
        buttons: [
          { label: '关闭' },
          {
            label: '打印 / 存为 PDF', cls: 'primary', keepOpen: true,
            onClick: function () {
              var old = document.getElementById('print-area');
              if (old) old.parentNode.removeChild(old);
              var pa = document.createElement('div');
              pa.id = 'print-area';
              pa.innerHTML = certHtml(info);
              document.body.appendChild(pa);
              window.print();
              setTimeout(function () { if (pa.parentNode) pa.parentNode.removeChild(pa); }, 800);
            }
          }
        ]
      });
    }
  };
})();
