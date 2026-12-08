/* =========================================================
 * exam.js —— 学员在线考试界面（单选 / 多选 / 判断 / 填空，自动判分）
 * ========================================================= */
(function () {
  'use strict';
  var LP = (window.LP = window.LP || {});

  var TYPE_LABEL = { single: '单选题', multi: '多选题', judge: '判断题', blank: '填空题' };

  function questionHtml(q, i, interactive) {
    var h = '<div class="q-item" data-q="' + i + '">';
    h += '<div class="qh"><span class="tag primary">' + TYPE_LABEL[q.type] + '</span>' +
         '<span class="tag">' + q.score + ' 分</span></div>';
    h += '<div class="stem">' + (i + 1) + '. ' + LP.esc(q.stem) + '</div>';
    if (q.type === 'blank') {
      if (interactive) {
        h += '<div class="mt8"><input type="text" data-ans="' + i + '" placeholder="请填写答案"></div>';
      } else {
        h += '<div class="mt8 muted">答案：' + LP.esc(String(q.answer).split('|').join(' 或 ')) + '</div>';
      }
    } else {
      h += '<div class="mt8">';
      (q.options || []).forEach(function (o) {
        var inputType = q.type === 'multi' ? 'checkbox' : 'radio';
        h += '<label class="opt" data-opt><input type="' + inputType + '" name="q' + i + '" value="' + LP.esc(o.key) + '" data-ans="' + i + '">' +
             '<span class="k">' + LP.esc(o.key) + '.</span><span>' + LP.esc(o.text) + '</span></label>';
      });
      h += '</div>';
      if (!interactive) h += '<div class="mt8 muted">答案：' + LP.esc(q.answer) + '</div>';
    }
    h += '</div>';
    return h;
  }

  function collectAnswers(root, questions) {
    var ans = {};
    questions.forEach(function (q, i) {
      if (q.type === 'blank') {
        var inp = root.querySelector('input[type=text][data-ans="' + i + '"]');
        ans[i] = inp ? inp.value.trim() : '';
      } else if (q.type === 'multi') {
        var boxes = root.querySelectorAll('input[type=checkbox][data-ans="' + i + '"]:checked');
        ans[i] = Array.prototype.map.call(boxes, function (b) { return b.value; }).sort().join('');
      } else {
        var r = root.querySelector('input[type=radio][data-ans="' + i + '"]:checked');
        ans[i] = r ? r.value : '';
      }
    });
    return ans;
  }

  LP.examUI = {
    typeLabel: TYPE_LABEL,
    questionHtml: questionHtml,

    /* 只读题目列表（管理员查看） */
    renderList: function (course) {
      if (!course.questions || !course.questions.length) return '<div class="nodata">该课程未设置考试</div>';
      var html = '<div class="muted mb12">共 ' + course.questions.length + ' 题，题目分值合计 ' +
        LP.course.questionScoreSum(course) + ' 分；考试总分 ' + course.totalScore + ' 分，合格分 ' + course.passScore + ' 分</div>';
      course.questions.forEach(function (q, i) { html += questionHtml(q, i, false); });
      return html;
    },

    /* 学员参加考试 */
    open: function (record, course, onDone) {
      var questions = course.questions || [];
      var body = '<div class="banner mb12">共 ' + questions.length + ' 题，总分 ' + course.totalScore +
        ' 分，合格分 ' + course.passScore + ' 分。全部题目作答后提交，系统自动判分。</div>' +
        '<div id="exam-qs">' + questions.map(function (q, i) { return questionHtml(q, i, true); }).join('') + '</div>' +
        '<div id="exam-msg"></div>';

      var m = LP.modal({
        title: '课程考试：' + course.title,
        size: 'xwide',
        lockMask: true,
        body: body,
        buttons: [
          { label: '暂不提交', onClick: function () {} },
          {
            label: '提交试卷', cls: 'primary', keepOpen: true,
            onClick: function (api) {
              var ans = collectAnswers(api.body, questions);
              var blank = questions.filter(function (q, i) { return !String(ans[i] || '').trim(); });
              if (blank.length) {
                api.body.querySelector('#exam-msg').innerHTML =
                  '<div class="banner danger">还有 ' + blank.length + ' 题未作答，请先完成全部题目。</div>';
                api.body.scrollTop = api.body.scrollHeight;
                return;
              }
              var res = LP.record.submitExam(record.id, ans);
              if (!res.ok) {
                api.body.querySelector('#exam-msg').innerHTML = '<div class="banner danger">' + LP.esc(res.msg) + '</div>';
                return;
              }
              api.body.scrollTop = 0;
              LP.examUI.renderResult(api, res, course, onDone);
            }
          }
        ]
      });

      /* 选项高亮 */
      m.body.addEventListener('change', function (e) {
        var t = e.target;
        if (!t || !t.getAttribute || !t.getAttribute('data-ans')) return;
        var q = questions[Number(t.getAttribute('data-ans'))];
        if (!q || q.type === 'blank') return;
        var wrap = t.closest('.q-item');
        if (q.type === 'multi') {
          wrap.querySelectorAll('.opt').forEach(function (o) {
            o.classList.toggle('sel', o.querySelector('input').checked);
          });
        } else {
          wrap.querySelectorAll('.opt').forEach(function (o) {
            o.classList.toggle('sel', o.querySelector('input').checked);
          });
        }
      });
      return m;
    },

    renderResult: function (api, res, course, onDone) {
      var g = res.grade;
      var html = '';
      if (g.pass) {
        html += '<div class="exam-result pass"><div class="sc">' + g.score + ' / ' + course.totalScore + '</div>' +
          '<div style="font-size:17px;font-weight:600;margin-top:6px">培训合格</div>' +
          '<div class="mt8">已通过考试，课程完成，获得 ' + course.points + ' 积分，并已发放培训合格证书。</div>' +
          '<div class="mt12"><button class="btn primary" data-act="cert">查看培训合格证书</button></div></div>';
      } else {
        html += '<div class="exam-result fail"><div class="sc">' + g.score + ' / ' + course.totalScore + '</div>' +
          '<div style="font-size:17px;font-weight:600;margin-top:6px">培训未通过</div>' +
          '<div class="mt8">合格分 ' + course.passScore + ' 分。本次未达到合格标准，请继续培训：' +
          '需重新完整观看课程视频后，方可再次参加考试。</div></div>';
      }
      html += '<div class="section-title">答题明细</div>';
      (course.questions || []).forEach(function (q, i) {
        var d = g.details[i];
        html += '<div class="q-item ' + (d.correct ? 'correct' : 'wrong') + '">' +
          '<div class="qh"><span class="tag primary">' + TYPE_LABEL[q.type] + '</span>' +
          '<span class="tag ' + (d.correct ? 'success' : 'danger') + '">' + (d.correct ? '正确 +' + q.score : '错误 0') + '</span></div>' +
          '<div class="stem">' + (i + 1) + '. ' + LP.esc(q.stem) + '</div>';
        if (q.type !== 'blank') {
          html += '<div class="mt8">';
          (q.options || []).forEach(function (o) {
            html += '<div class="opt" style="cursor:default"><span class="k">' + LP.esc(o.key) + '.</span><span>' + LP.esc(o.text) + '</span></div>';
          });
          html += '</div>';
        }
        html += '<div class="mt8">你的答案：<b>' + LP.esc(displayAnswer(q, d.userAnswer)) + '</b>　正确答案：<b>' +
          LP.esc(displayAnswer(q, q.answer)) + '</b></div></div>';
      });

      api.setBody(html);
      api.setFooter(g.pass
        ? [{ label: '完成', cls: 'primary', onClick: function () { if (onDone) onDone(); } }]
        : [{ label: '我知道了，继续培训', cls: 'primary', onClick: function () { if (onDone) onDone(); } }]);

      LP.bind(api.body, {
        cert: function () { LP.certUI.open(res.record.id); }
      });
    }
  };

  function displayAnswer(q, v) {
    if (v === null || v === undefined || v === '') return '（未作答）';
    if (q.type === 'judge') {
      var s = String(v);
      if (s === 'A') return '正确';
      if (s === 'B') return '错误';
      return s;
    }
    if (q.type === 'blank') return String(v).split('|').join(' 或 ');
    return String(v);
  }
  LP.examUI.displayAnswer = displayAnswer;
})();
