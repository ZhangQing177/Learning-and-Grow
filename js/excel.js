/* =========================================================
 * excel.js —— Excel 模板下载、导入解析、导出
 * 依赖全局 XLSX (SheetJS)
 * ========================================================= */
(function () {
  'use strict';
  var LP = (window.LP = window.LP || {});

  function X() { return window.XLSX; }

  /* ---------- 表头别名 ---------- */
  var EMP_HEADER_MAP = {
    '工号': 'empId', '员工工号': 'empId', '工号/ID': 'empId', 'empid': 'empId', '员工编号': 'empId',
    '姓名': 'name', '员工姓名': 'name', 'name': 'name',
    '部门': 'dept', '所属部门': 'dept', 'dept': 'dept',
    '岗位': 'position', '职位': 'position', 'position': 'position',
    '员工类型': 'empType', '类型': 'empType', '用工类型': 'empType', 'emptype': 'empType',
    '职级': 'level', '级别': 'level', 'level': 'level',
    '入职时间': 'hireDate', '入职日期': 'hireDate', 'hiredate': 'hireDate'
  };

  var EMP_HEADERS = ['工号', '姓名', '部门', '岗位', '员工类型', '职级', '入职时间'];

  function setCols(ws, widths) {
    ws['!cols'] = widths.map(function (w) { return { wch: w }; });
  }

  /* ---------- 员工导入模板 ---------- */
  LP.excel = {
    empTemplate: function () {
      var ws = X().utils.aoa_to_sheet([EMP_HEADERS]);
      setCols(ws, [14, 14, 18, 18, 14, 12, 16]);
      var guide = [
        ['字段', '是否必填', '填写说明'],
        ['工号', '必填', '唯一标识，不可重复；不可使用管理员工号 300332'],
        ['姓名', '必填', '员工真实姓名'],
        ['部门', '选填', '如：生产部、质量部、IE 部'],
        ['岗位', '选填', '如：操作工、班长、IE Technician'],
        ['员工类型', '选填', '如：正式工、试用期、实习生、劳务派遣'],
        ['职级', '选填', '如：P3、M1'],
        ['入职时间', '建议填写', '格式 2026-12-01；与导入日期间隔 ≤7 天将自动识别为新员工，并触发「新员工之旅」全部课程'],
        ['', '', ''],
        ['填写示例（仅供参照，请勿写入「员工信息」页）', '', ''],
        ['工号', '姓名', '部门 / 岗位 / 员工类型 / 职级 / 入职时间'],
        ['E0001', '张三', '生产部 / 操作工 / 正式工 / P3 / 2026-12-01']
      ];
      var ws2 = X().utils.aoa_to_sheet(guide);
      setCols(ws2, [34, 12, 78]);
      var wb = X().utils.book_new();
      X().utils.book_append_sheet(wb, ws, '员工信息');
      X().utils.book_append_sheet(wb, ws2, '填写说明');
      X().writeFile(wb, '员工信息导入模板.xlsx');
    },

    /* ---------- 员工导出 ---------- */
    exportEmployees: function () {
      var rows = [EMP_HEADERS.concat(['是否新员工', '积分', '累计学时(小时)', '已完成课程数', '进行中课程数'])];
      LP.emp.list().forEach(function (e) {
        var cnt = LP.stats.empCounts(e.empId);
        rows.push([
          e.empId, e.name, e.dept || '', e.position || '', e.empType || '', e.level || '', e.hireDate || '',
          e.isNewbie ? '是' : '否',
          LP.stats.empPoints(e.empId),
          LP.fmtHours(LP.stats.empSeconds(e.empId)),
          cnt.done, cnt.pending
        ]);
      });
      var ws = X().utils.aoa_to_sheet(rows);
      setCols(ws, [14, 14, 18, 18, 14, 12, 16, 12, 10, 16, 14, 14]);
      var wb = X().utils.book_new();
      X().utils.book_append_sheet(wb, ws, '员工信息');
      X().writeFile(wb, '员工信息_' + LP.todayStr() + '.xlsx');
    },

    /* ---------- 员工导入解析 ---------- */
    parseEmployees: function (file) {
      return LP.readFileAsArrayBuffer(file).then(function (buf) {
        var wb = X().read(buf, { type: 'array', cellDates: true });
        var sheetName = wb.SheetNames[0];
        var ws = wb.Sheets[sheetName];
        var raw = X().utils.sheet_to_json(ws, { defval: '' });
        var rows = [], unknown = [];
        raw.forEach(function (r, i) {
          var obj = { __row: i + 2 };
          var hit = 0;
          Object.keys(r).forEach(function (h) {
            var key = EMP_HEADER_MAP[String(h).trim().replace(/\s+/g, '').toLowerCase()] ||
                      EMP_HEADER_MAP[String(h).trim()];
            if (key) { obj[key] = r[h]; hit++; }
          });
          var empty = !String(obj.empId || '').trim() && !String(obj.name || '').trim();
          if (empty && hit === 0) return; // 全空行跳过
          if (!hit) { unknown.push(i + 2); return; }
          rows.push(obj);
        });
        if (!rows.length) {
          throw new Error('未识别到有效数据行，请确认表头包含：' + EMP_HEADERS.join('、'));
        }
        return { rows: rows, sheetName: sheetName, unknownRows: unknown };
      });
    },

    /* ---------- 考试资料模板 ---------- */
    examTemplate: function () {
      var headers = ['题型', '题干', '选项A', '选项B', '选项C', '选项D', '选项E', '选项F', '答案', '分值'];
      var ws = X().utils.aoa_to_sheet([headers]);
      setCols(ws, [10, 46, 20, 20, 20, 20, 20, 20, 18, 8]);
      var guide = [
        ['项目', '说明'],
        ['题型', '填写：单选 / 多选 / 判断 / 填空'],
        ['题干', '必填，题目内容'],
        ['选项A~选项F', '单选、多选需填写选项内容；判断题可留空；填空题留空'],
        ['答案', '单选：填写字母，如 A；多选：填写多个字母，如 ABC；判断：填写 正确 或 错误；填空：填写标准答案，多个可接受答案用竖线 | 分隔'],
        ['分值', '该题得分，数字；留空默认 1 分'],
        ['', ''],
        ['注意', '各题分值之和应等于管理员设置的考试总分；系统会在保存时提示是否一致'],
        ['', ''],
        ['填写示例（仅供参照，请勿写入「考试题目」页）', ''],
        ['题型', '题干 / 选项 / 答案 / 分值'],
        ['单选', '下列哪项属于安全操作规范？ / A. 佩戴防护用品  B. 违规操作  C. 跳过检查  D. 以上都不是 / A / 10'],
        ['多选', '新员工入职培训包含哪些内容？ / A. 公司制度  B. 安全培训  C. 岗位技能  D. 财务报表 / ABC / 20'],
        ['判断', '培训期间可以随意离开培训现场。 / （选项留空） / 错误 / 10'],
        ['填空', '公司名称的英文缩写是____。 / （选项留空） / WZ|wz / 10']
      ];
      var ws2 = X().utils.aoa_to_sheet(guide);
      setCols(ws2, [40, 96]);
      var wb = X().utils.book_new();
      X().utils.book_append_sheet(wb, ws, '考试题目');
      X().utils.book_append_sheet(wb, ws2, '填写说明');
      X().writeFile(wb, '考试资料导入模板.xlsx');
    },

    /* ---------- 考试资料解析 ---------- */
    parseExam: function (file) {
      return LP.readFileAsArrayBuffer(file).then(function (buf) {
        var wb = X().read(buf, { type: 'array', cellDates: true });
        var ws = wb.Sheets[wb.SheetNames[0]];
        var raw = X().utils.sheet_to_json(ws, { defval: '' });
        var questions = [], errors = [], warnings = [];
        var letters = ['A', 'B', 'C', 'D', 'E', 'F'];
        var TYPE_MAP = {
          '单选': 'single', '单选题': 'single', 'single': 'single',
          '多选': 'multi', '多选题': 'multi', 'multiple': 'multi', 'multi': 'multi',
          '判断': 'judge', '判断题': 'judge', '是非': 'judge', 'judge': 'judge',
          '填空': 'blank', '填空题': 'blank', 'blank': 'blank'
        };

        raw.forEach(function (r, i) {
          var rowNo = i + 2;
          var get = function (names) {
            for (var k = 0; k < names.length; k++) {
              for (var h in r) {
                if (String(h).trim().replace(/\s+/g, '') === names[k]) return r[h];
              }
            }
            return '';
          };
          var typeRaw = String(get(['题型', '类型', 'type']) || '').trim();
          var stem = String(get(['题干', '题目', '题目内容', 'stem']) || '').trim();
          if (!typeRaw && !stem) return; // 空行
          var type = TYPE_MAP[typeRaw.toLowerCase()] || TYPE_MAP[typeRaw];
          if (!type) { errors.push('第 ' + rowNo + ' 行：题型「' + typeRaw + '」无法识别（应为 单选/多选/判断/填空）'); return; }
          if (!stem) { errors.push('第 ' + rowNo + ' 行：题干为空'); return; }

          var options = [];
          letters.forEach(function (L) {
            var v = String(get(['选项' + L, '选项' + L.toLowerCase(), 'option' + L]) || '').trim();
            if (v) options.push({ key: L, text: v });
          });

          var ansRaw = String(get(['答案', '正确答案', 'answer']) || '').trim();
          if (!ansRaw) { errors.push('第 ' + rowNo + ' 行：答案为空'); return; }

          var answer = ansRaw;
          if (type === 'single' || type === 'multi') {
            if (!options.length) { errors.push('第 ' + rowNo + ' 行：' + (type === 'single' ? '单选' : '多选') + '题缺少选项'); return; }
            var lettersFound = ansRaw.toUpperCase().replace(/[^A-F]/g, '').split('').filter(function (x, idx, arr) { return arr.indexOf(x) === idx; });
            var validKeys = options.map(function (o) { return o.key; });
            var bad = lettersFound.filter(function (L) { return validKeys.indexOf(L) < 0; });
            if (!lettersFound.length) {
              // 答案写的是选项文本，尝试匹配
              var parts = ansRaw.split(/[,，、;；\s]+/).filter(Boolean);
              var mapped = [];
              parts.forEach(function (p) {
                var hit = options.filter(function (o) { return o.text === p.trim(); })[0];
                if (hit) mapped.push(hit.key);
              });
              if (!mapped.length) { errors.push('第 ' + rowNo + ' 行：答案「' + ansRaw + '」无法匹配到选项字母'); return; }
              lettersFound = mapped;
            } else if (bad.length) {
              errors.push('第 ' + rowNo + ' 行：答案包含不存在的选项 ' + bad.join('、'));
              return;
            }
            if (type === 'single' && lettersFound.length > 1) {
              errors.push('第 ' + rowNo + ' 行：单选题答案只能有一个选项');
              return;
            }
            answer = lettersFound.sort().join('');
          } else if (type === 'judge') {
            var j = LP.exam.normJudge(ansRaw);
            if (j !== '正确' && j !== '错误') {
              errors.push('第 ' + rowNo + ' 行：判断题答案「' + ansRaw + '」无法识别（应填 正确 或 错误）');
              return;
            }
            answer = j;
            options = [{ key: 'A', text: '正确' }, { key: 'B', text: '错误' }];
          } else if (type === 'blank') {
            answer = ansRaw.split(/[|｜]/).map(function (s) { return s.trim(); }).filter(Boolean).join('|');
          }

          var scoreRaw = get(['分值', '分数', 'score']);
          var score = Number(String(scoreRaw).trim());
          if (scoreRaw === '' || scoreRaw === null || isNaN(score)) {
            score = 1;
            warnings.push('第 ' + rowNo + ' 行：分值为空，默认按 1 分计');
          } else if (score <= 0) {
            errors.push('第 ' + rowNo + ' 行：分值需大于 0');
            return;
          }

          questions.push({ type: type, stem: stem, options: options, answer: answer, score: score, __row: rowNo });
        });

        if (!questions.length && !errors.length) {
          throw new Error('未识别到题目，请确认表头包含：题型、题干、答案、分值');
        }
        var sum = questions.reduce(function (a, q) { return a + q.score; }, 0);
        return { questions: questions, errors: errors, warnings: warnings, sum: sum };
      });
    },

    /* ---------- 学习记录导出（管理员） ---------- */
    exportRecords: function (records) {
      var rows = [['工号', '姓名', '部门', '课程名称', '课程分类', '课程性质', '学习状态', '考试得分', '是否合格', '完成时间', '证书编号', '积分']];
      records.forEach(function (r) {
        var e = LP.emp.find(r.empId), c = LP.course.find(r.courseId);
        rows.push([
          r.empId, e ? e.name : '', e ? e.dept : '',
          c ? c.title : '', c ? c.category : '',
          r.kind === 'required' ? '必修' : '选修',
          r.status === 'completed' ? '已完成' : '进行中',
          c && c.hasExam ? (r.score == null ? '' : r.score) : '',
          c && c.hasExam ? (r.passed ? '合格' : (r.needRetake ? '未通过' : '')) : '',
          r.completedAt ? LP.fmtDateTime(r.completedAt) : '',
          r.certNo || '',
          r.status === 'completed' && c ? c.points : ''
        ]);
      });
      var ws = X().utils.aoa_to_sheet(rows);
      setCols(ws, [14, 14, 16, 28, 22, 10, 10, 10, 10, 20, 20, 8]);
      var wb = X().utils.book_new();
      X().utils.book_append_sheet(wb, ws, '学习记录');
      X().writeFile(wb, '学习记录_' + LP.todayStr() + '.xlsx');
    }
  };
})();
