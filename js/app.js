/* =========================================================
 *  app.js —— 主逻辑：路由 + 六大模块
 *  今日 / 刷题 / 导图 / 背书 / 待办 / 我的（含管理端）
 * ======================================================= */
(function () {
  'use strict';

  var CFG = window.APP_CONFIG || {};
  var S = window.Store;
  var SRS = window.SRS;

  var CH = {
    1: { name: '概述', short: '概述' },
    2: { name: '物理层', short: '物理层' },
    3: { name: '数据链路层', short: '链路层' },
    4: { name: '网络层', short: '网络层' },
    5: { name: '传输层', short: '传输层' },
    6: { name: '应用层', short: '应用层' },
    7: { name: '网络安全', short: '安全' },
    8: { name: '音视频', short: '音视频' },
    9: { name: '无线网络', short: '无线' }
  };

  var TYPE = {
    single: '单选', multiple: '多选', judge: '判断',
    blank: '填空', term: '名词解释', short: '简答',
    calc: '计算', comp: '综合'
  };

  /* ---------------- 运行时数据 ---------------- */
  var DB = { bank: [], mind: { chapters: [] }, cards: [] };
  var BY_ID = {};

  /* ---------------- DOM 工具 ---------------- */
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var view = $('#view');
  var topTitle = $('#top-title');
  var topSub = $('#top-sub');
  var topbar = $('#topbar');
  var btnBack = $('#btn-back');
  var btnAct = $('#btn-act');
  var tabbar = $('#tabbar');

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('show');
    clearTimeout(t._h);
    t._h = setTimeout(function () { t.classList.remove('show'); }, 1800);
  }

  function openSheet(html) {
    var w = $('#sheet');
    $('#sheet-body').innerHTML = html;
    w.hidden = false;
    requestAnimationFrame(function () { w.classList.add('open'); });
    return w;
  }
  function closeSheet() {
    var w = $('#sheet');
    w.classList.remove('open');
    setTimeout(function () { w.hidden = true; $('#sheet-body').innerHTML = ''; }, 240);
  }

  /* ---------------- 路由 ---------------- */
  var stack = [];

  function setTop(title, sub) {
    topTitle.textContent = title || '';
    topSub.textContent = sub || '';
    document.title = (title ? title + ' · ' : '') + '计网复习';
  }

  function go(tab, name, params, title, sub) {
    stack.push({ tab: tab, name: name, params: params || {}, title: title, sub: sub });
    render();
  }

  function switchTab(tab) {
    stack = [{ tab: tab, name: tab, params: {} }];
    render();
  }

  function back() {
    if (stack.length > 1) { stack.pop(); render(); }
  }

  function cur() { return stack[stack.length - 1]; }

  var TAB_TITLE = {
    home: ['今日', ''],
    quiz: ['刷题', ''],
    mind: ['思维导图', ''],
    recite: ['背书', ''],
    todo: ['待办', ''],
    me: ['我的', '']
  };

  function render() {
    var st = cur();
    if (!st) return;
    var isRoot = stack.length === 1;
    btnBack.hidden = isRoot;
    /* 根页面右上角常驻「搜索」 */
    btnAct.hidden = !isRoot && st.name !== 'search';

    if (isRoot) {
      var tt = TAB_TITLE[st.tab] || [st.tab, ''];
      setTop(tt[0], tt[1]);
    }

    Array.prototype.forEach.call(tabbar.children, function (b) {
      b.classList.toggle('active', b.dataset.tab === st.tab);
    });
    tabbar.style.display = isRoot ? '' : 'none';
    view.classList.toggle('no-tab', !isRoot);

    var fn = VIEWS[st.name] || VIEWS[st.tab];
    if (fn) fn(st.params, st);
    view.scrollTop = 0;
  }

  /* ---------------- 子视图栈解析：返回"根 tab" ---------------- */
  function rootTabOf(name) {
    if (name === 'home' || name === 'quiz' || name === 'mind' ||
        name === 'recite' || name === 'todo' || name === 'me') return name;
    if (name.indexOf('quiz') === 0 || name === 'bigList' || name === 'bigDetail') return 'quiz';
    if (name.indexOf('mind') === 0) return 'mind';
    if (name.indexOf('recite') === 0) return 'recite';
    if (name.indexOf('todo') === 0) return 'todo';
    if (name.indexOf('me') === 0 || name === 'admin' || name === 'settings' ||
        name === 'cloud') return 'me';
    return 'home';
  }

  /* =========================================================
   *  今日
   * ======================================================= */
  var VIEWS = {};

  VIEWS.home = function () {
    var d = S.data;
    var sum = S.summary();
    var gq = d.settings.dailyQuiz || 20;
    var gc = d.settings.dailyCards || 15;
    var checked = S.isCheckedIn();
    var streak = S.streak();
    var hour = new Date().getHours();
    var greet = hour < 6 ? '夜深了' : hour < 11 ? '早上好' : hour < 14 ? '中午好' : hour < 18 ? '下午好' : '晚上好';
    var who = d.profile.name ? '，' + esc(d.profile.name) : '';

    var quizPct = Math.min(100, Math.round((sum.todayQuiz || 0) * 100 / gq));
    var cardPct = Math.min(100, Math.round((sum.todayCards || 0) * 100 / gc));

    var examLine = '';
    var examDate = d.examDate || CFG.examDate || '';
    if (examDate) {
      var left = window.daysBetween(S.todayKey(), examDate);
      examLine = left >= 0 ? '距考试 ' + left + ' 天' : '考试已结束';
    }

    var recent = S.recent(14);
    var hmMax = 1;
    recent.forEach(function (r) { hmMax = Math.max(hmMax, r.q + r.c * 2); });

    var h = '';
    h += installBannerHTML();

    h += '<div class="hero">';
    h += '<div class="row between"><div>';
    h += '<div class="hero-t">' + greet + who + '</div>';
    h += '<div class="hero-s">' + (examLine || '') + '</div>';
    h += '</div>';
    h += '<div class="ring"><svg viewBox="0 0 64 64"><circle class="bgc" cx="32" cy="32" r="27"/>' +
      '<circle class="fgc" cx="32" cy="32" r="27" stroke-dasharray="169.6" stroke-dashoffset="' +
      (169.6 * (1 - (checked ? 1 : 0))) + '"/></svg>' +
      '<div class="txt">' + (checked ? '已打卡' : '未打卡') + '</div></div>';
    h += '</div>';
    h += '<div class="hero-grid">';
    h += '<div class="hero-stat"><b>' + streak + '</b><span>连续打卡</span></div>';
    h += '<div class="hero-stat"><b>' + (sum.todayQuiz || 0) + '</b><span>今日刷题</span></div>';
    h += '<div class="hero-stat"><b>' + (sum.todayCards || 0) + '</b><span>今日背卡</span></div>';
    h += '<div class="hero-stat"><b>' + (sum.accuracy || 0) + '%</b><span>总正确率</span></div>';
    h += '</div>';
    h += '</div>';

    if (!checked) {
      h += '<button class="btn primary block mt12" id="do-checkin">👋 今日打卡</button>';
    }

    // 今日任务
    h += '<div class="sec-title"><span>今日任务</span><span class="dim tiny">目标可改</span></div>';
    h += taskRow('刷碎片题 ' + (sum.todayQuiz || 0) + '/' + gq, quizPct >= 100, quizPct, 'quiz');
    h += taskRow('背卡片 ' + (sum.todayCards || 0) + '/' + gc, cardPct >= 100, cardPct, 'recite');
    var mmToday = (S.day().mm || 0);
    h += taskRow('看 1 个导图' + (mmToday ? '（已完成 ' + mmToday + '）' : ''), mmToday >= 1, mmToday >= 1 ? 100 : 0, 'mind');

    // 快捷
    h += '<div class="sec-title"><span>开始复习</span></div>';
    h += '<div class="quick">';
    h += qi('📝', 'b', '碎片刷题', 'quiz');
    h += qi('🧠', 'p', '思维导图', 'mind');
    h += qi('📖', 'g', '背卡片', 'recite');
    h += qi('✍️', 'o', '大题攻坚', 'bigList');
    h += '</div>';

    // 最近 14 天
    h += '<div class="sec-title"><span>最近 14 天</span><span class="dim tiny">颜色越深学得越多</span></div>';
    h += '<div class="card" style="padding:14px">';
    h += '<div class="hm">';
    recent.forEach(function (r) {
      var v = r.q + r.c * 2;
      var lvl = v === 0 ? '' : v < hmMax * 0.25 ? ' l1' : v < hmMax * 0.5 ? ' l2' : v < hmMax * 0.8 ? ' l3' : ' l4';
      h += '<i class="' + lvl + '" title="' + r.date + '"></i>';
    });
    h += '</div>';
    h += '<div class="row between tiny dim" style="margin-top:8px"><span>' +
      esc(recent[0] ? recent[0].date.slice(5) : '') + '</span><span>今天</span></div>';
    h += '</div>';

    // 各章掌握
    h += '<div class="sec-title"><span>各章掌握度</span><span class="dim tiny">点一下直接练</span></div>';
    h += '<div class="card" style="padding:14px 16px">';
    [1, 2, 3, 4, 5, 6, 7].forEach(function (ch) {
      if (!CH[ch]) return;
      var n = DB.bank.filter(function (q) { return q.chapter === ch; }).length;
      if (!n) return;
      var pct = SRS.chapterMastery(DB.bank, ch);
      h += '<div style="margin-bottom:11px" data-ch="' + ch + '" class="chrow">' +
        '<div class="row between tiny" style="margin-bottom:5px">' +
        '<span class="b">第' + ch + '章 ' + CH[ch].name + '</span>' +
        '<span class="dim">' + pct + '%</span></div>' +
        '<div class="bar ' + (pct >= 70 ? 'ok' : pct >= 35 ? '' : 'warn') + '"><i style="width:' + pct + '%"></i></div></div>';
    });
    h += '</div>';

    view.innerHTML = h;
    bindInstallBanner();

    var ci = $('#do-checkin');
    if (ci) ci.onclick = function () {
      if (S.checkIn()) {
        toast('打卡成功，已连续 ' + S.streak() + ' 天 🎉');
        if (window.Cloud && Cloud.isSignedIn()) Cloud.sync();
        VIEWS.home();
      }
    };

    Array.prototype.forEach.call(view.querySelectorAll('.quick button'), function (b) {
      b.onclick = function () {
        var t = b.dataset.go;
        if (t === 'bigList') go('quiz', 'bigList', {}, '大题攻坚');
        else switchTab(t);
      };
    });

    Array.prototype.forEach.call(view.querySelectorAll('.chrow'), function (r) {
      r.onclick = function () {
        var ch = +r.dataset.ch;
        startQuiz({ chapter: ch, priority: 'smart' });
      };
    });

    Array.prototype.forEach.call(view.querySelectorAll('.task'), function (r) {
      r.onclick = function () {
        var t = r.dataset.go;
        if (t === 'bigList') go('quiz', 'bigList', {}, '大题攻坚'); else switchTab(t);
      };
    });
  };

  function taskRow(label, done, pct, goTab) {
    return '<div class="task' + (done ? ' done' : '') + '" data-go="' + goTab + '">' +
      '<div class="tk">✓</div>' +
      '<div class="grow"><div class="tt">' + esc(label) + '</div>' +
      '<div class="bar mt8" style="height:4px"><i style="width:' + (pct || 0) + '%"></i></div></div>' +
      '<div class="dim">›</div></div>';
  }

  function qi(icon, cls, label, goTab) {
    return '<button data-go="' + goTab + '"><span class="qi ' + cls + '">' + icon + '</span>' + esc(label) + '</button>';
  }

  /* =========================================================
   *  刷题 —— 入口
   * ======================================================= */
  var quizPick = { chapter: 0, priority: 'smart' };

  VIEWS.quiz = function () {
    var sum = S.summary();
    var quick = DB.bank.filter(function (q) { return q.mode === 'quick'; });
    var deep = DB.bank.filter(function (q) { return q.mode === 'deep'; });
    var seen = quick.filter(function (q) { return S.qp(q.id); }).length;

    var h = '';
    h += '<div class="grid2 mb12">';
    h += '<div class="stat b"><b>' + quick.length + '</b><span>碎片题</span></div>';
    h += '<div class="stat g"><b>' + seen + '</b><span>已练</span></div>';
    h += '</div>';

    var wrongN = SRS.wrongList(DB.bank).length;

    h += '<div class="card" style="background:linear-gradient(135deg,var(--brand),var(--brand-2));color:#fff;box-shadow:0 10px 26px -14px var(--brand)">';
    h += '<div class="row between"><div>';
    h += '<div style="font-size:17px;font-weight:700">碎片刷题</div>';
    h += '<div class="tiny" style="opacity:.86;margin-top:3px">选择 · 判断 · 填空</div>';
    h += '</div><div style="font-size:30px">📝</div></div>';
    h += '<button class="btn block mt12" id="go-quick" style="background:#fff;color:var(--brand)">开始刷题</button>';
    h += '</div>';

    h += '<div class="grid2">';
    h += '<button class="card" style="padding:15px;margin:0;text-align:left;box-shadow:var(--shadow)" id="go-big">' +
      '<div style="font-size:24px">✍️</div>' +
      '<div class="b sm mt8">大题攻坚</div>' +
      '<div class="tiny dim">' + deep.length + ' 道</div></button>';
    h += '<button class="card" style="padding:15px;margin:0;text-align:left;box-shadow:var(--shadow)" id="go-wrong">' +
      '<div style="font-size:24px">📕</div>' +
      '<div class="b sm mt8">错题本</div>' +
      '<div class="tiny ' + (wrongN ? '' : 'dim') + '" style="' + (wrongN ? 'color:var(--bad)' : '') + '">' +
      (wrongN ? wrongN + ' 题待攻克' : '暂无错题') + '</div></button>';
    h += '</div>';

    h += '<div class="sec-title"><span>练哪一章</span></div>';
    h += '<div class="chips" id="chips">';
    h += '<button class="chip on" data-ch="0">全部</button>';
    [1, 2, 3, 4, 5, 6, 7, 8, 9].forEach(function (ch) {
      var n = quick.filter(function (q) { return q.chapter === ch; }).length;
      if (n) h += '<button class="chip" data-ch="' + ch + '">' + CH[ch].short + ' ' + n + '</button>';
    });
    h += '</div>';

    h += '<div class="sec-title"><span>出题方式</span></div>';
    h += '<div class="seg" id="prio">' +
      '<button class="on" data-p="smart">智能</button>' +
      '<button data-p="new">新题</button>' +
      '<button data-p="wrong">错题</button>' +
      '<button data-p="all">随机</button></div>';

    view.innerHTML = h;

    $('#go-quick').onclick = function () { startQuiz(quizPick); };
    $('#go-big').onclick = function () { go('quiz', 'bigList', {}, '大题攻坚'); };
    $('#go-wrong').onclick = function () { go('quiz', 'wrongBook', {}, '错题本'); };
    Array.prototype.forEach.call(view.querySelectorAll('#chips .chip'), function (b) {
      b.onclick = function () {
        Array.prototype.forEach.call(view.querySelectorAll('#chips .chip'), function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        quizPick.chapter = +b.dataset.ch;
      };
    });
    Array.prototype.forEach.call(view.querySelectorAll('#prio button'), function (b) {
      b.onclick = function () {
        Array.prototype.forEach.call(view.querySelectorAll('#prio button'), function (x) { x.classList.remove('on'); });
        b.classList.add('on');
        quizPick.priority = b.dataset.p;
      };
    });
  };

  /* ---------------- 刷题会话 ---------------- */

  function startQuiz(opt) {
    var pool = DB.bank.filter(function (q) { return q.mode === 'quick'; });
    if (opt.chapter) pool = pool.filter(function (q) { return q.chapter === opt.chapter; });
    if (!pool.length) { toast('这一章还没有碎片题'); return; }
    var items = SRS.pickQuestions(pool, 15, opt.priority || 'smart');
    if (!items.length) {
      toast(opt.priority === 'wrong' ? '还没有错题，先去刷点题吧' : '没有符合条件的题');
      return;
    }
    go('quiz', 'quizSession', { items: items, i: 0, right: 0, title: opt.chapter ? '第' + opt.chapter + '章 ' + CH[opt.chapter].name : '碎片刷题' }, opt.chapter ? '第' + opt.chapter + '章 · ' + CH[opt.chapter].name : '碎片刷题');
  }

  VIEWS.quizSession = function (p) {
    var q = p.items[p.i];
    if (!q) return;
    setTop(p.title || '刷题', (p.i + 1) + ' / ' + p.items.length + '　已对 ' + p.right);
    renderQuestion(q, p, false);
  };

  var BLANK_RE = /[（(][\s\u3000]*[）)]/g;   // 兼容（　）与（ ）两种写法

  function stemHTML(q) {
    var s = esc(q.stem);
    // 填空题的空位渲染成下划线
    s = s.replace(/[（(][\s\u3000]*[）)]/g, '<span class="blk"></span>');
    return s;
  }

  function countBlanks(q) {
    var m = (q.stem || '').match(/[（(][\s\u3000]*[）)]/g);
    return m ? m.length : 0;
  }

  function renderQuestion(q, p, revealed) {
    var picked = [];
    var answered = false;
    var isMulti = q.type === 'multiple';
    var isBlank = q.type === 'blank';

    var h = '';
    h += '<div class="quizbar">';
    h += '<span>第 ' + (p.i + 1) + ' / ' + p.items.length + ' 题</span>';
    h += '<div class="bar grow" style="height:5px"><i style="width:' + (p.i * 100 / p.items.length) + '%"></i></div>';
    h += '<span class="pill gray">' + CH[q.chapter].short + '</span>';
    h += '</div>';

    h += '<div class="qcard" data-qid="' + esc(q.id) + '" data-qtype="' + esc(q.type) + '">';
    h += '<div class="qmeta">';
    h += '<span class="pill">' + (TYPE[q.type] || q.type) + '</span>';
    if (q.knowledge) h += '<span class="pill gray ellipsis" style="max-width:52%">' + esc(q.knowledge.split('——').pop()) + '</span>';
    if (q.difficulty) h += '<span class="pill gray">' + esc(q.difficulty) + '</span>';
    h += '</div>';
    h += '<div class="qstem">' + stemHTML(q) + '</div>';

    if (q.options && q.options.length >= 2) {
      q.options.forEach(function (o) {
        h += '<button class="opt" data-k="' + o.k + '"><span class="k">' + o.k + '</span><span class="grow">' + esc(o.t) + '</span></button>';
      });
    } else if (isBlank) {
      var nb = Math.max(1, countBlanks(q));
      h += '<div class="mt12">';
      for (var i = 0; i < nb; i++) {
        h += '<input class="field mt8 blankin" data-i="' + i + '" placeholder="第 ' + (i + 1) + ' 空" autocomplete="off">';
      }
      h += '</div>';
    } else if (q.type === 'judge') {
      h += '<button class="opt" data-k="对"><span class="k">✓</span><span class="grow">对</span></button>';
      h += '<button class="opt" data-k="错"><span class="k">✕</span><span class="grow">错</span></button>';
    }
    h += '<div id="feedback"></div>';
    h += '</div>';

    // 底部操作
    h += '<div class="quizfoot" id="qfoot">';
    if (isMulti) {
      h += '<button class="btn primary block" id="btn-submit">确认答案</button>';
    } else if (isBlank) {
      h += '<button class="btn primary block" id="btn-submit">确认答案</button>';
    }
    h += '</div>';

    view.innerHTML = h;

    var foot = $('#qfoot');
    var opts = Array.prototype.slice.call(view.querySelectorAll('.opt'));

    function lockOptions(correctKeys, chosen) {
      opts.forEach(function (b) {
        var k = b.dataset.k;
        b.disabled = true;
        if (correctKeys.indexOf(k) >= 0) b.classList.add('right');
        else if (chosen.indexOf(k) >= 0) b.classList.add('wrong');
        b.classList.remove('sel');
      });
    }

    function judgeBlank() {
      var inputs = Array.prototype.slice.call(view.querySelectorAll('.blankin'));
      var user = inputs.map(function (i) { return norm(i.value); });
      var ans = (q.answer || []).map(norm);
      var nb = inputs.length;
      var okCount = 0;
      for (var i = 0; i < nb; i++) {
        if (matchBlank(user[i], ans[i] !== undefined ? ans[i] : '')) okCount++;
      }
      return { ok: nb > 0 && okCount === nb, user: user, ans: q.answer || [] };
    }

    function finish(right, detail) {
      if (answered) return;
      answered = true;
      S.recordAnswer(q.id, right);
      if (right) p.right++;

      var fb = $('#feedback');
      var cls = right ? 'ok' : 'bad';
      var head = right ? '✓ 答对了' : '✕ 答错了';
      var body = '';

      if (detail && detail.showAns) {
        body += '<div class="mb8"><b>正确答案：</b>' + esc(detail.showAns) + '</div>';
      }
      if (q.explain) body += '<div>' + esc(q.explain) + '</div>';
      else if (!detail.showAns) body += '<div>正确答案：' + esc((q.answer || []).join(' / ')) + '</div>';
      if (q.knowledge) body += '<div class="dim tiny mt8">知识点：' + esc(q.knowledge) + '</div>';

      fb.innerHTML = '<div class="explain ' + cls + '"><div class="eh">' + head + '</div>' + body + '</div>';

      foot.innerHTML = '';
      var nb = document.createElement('button');
      nb.className = 'btn primary block';
      nb.textContent = (p.i + 1 >= p.items.length) ? '完成本轮' : '下一题';
      nb.onclick = function () {
        p.i++;
        if (p.i >= p.items.length) { finishSession(p); return; }
        VIEWS.quizSession(p);
      };
      foot.appendChild(nb);
      if (window.Cloud && Cloud.isSignedIn() && (p.i % 10 === 9)) Cloud.sync();
    }

    opts.forEach(function (b) {
      b.onclick = function () {
        if (answered) return;
        var k = b.dataset.k;
        if (isMulti) {
          var idx = picked.indexOf(k);
          if (idx >= 0) { picked.splice(idx, 1); b.classList.remove('sel'); }
          else { picked.push(k); b.classList.add('sel'); }
          return;
        }
        // 单选 / 判断：点了就判
        picked = [k];
        var ans = q.answer || [];
        var right = ans.length === 1 && ans[0] === k;
        lockOptions(ans, picked);
        finish(right, { showAns: ans.join(' / ') });
      };
    });

    var sub = $('#btn-submit');
    if (sub) sub.onclick = function () {
      if (answered) return;
      if (isMulti) {
        if (!picked.length) { toast('先选一下答案'); return; }
        var ans = (q.answer || []).slice().sort();
        var mine = picked.slice().sort();
        var right = ans.length === mine.length && ans.every(function (x, i) { return x === mine[i]; });
        lockOptions(q.answer || [], picked);
        finish(right, { showAns: (q.answer || []).join('') });
      } else if (isBlank) {
        var r = judgeBlank();
        Array.prototype.forEach.call(view.querySelectorAll('.blankin'), function (i) { i.disabled = true; });
        finish(r.ok, { showAns: (q.answer || []).join(' ｜ ') });
      }
    };
  }

  function norm(s) {
    return String(s == null ? '' : s)
      .toLowerCase()
      .replace(/[\s　，。,.;；、:：!！?？"'"'()（）\[\]【】]/g, '')
      .replace(/[ａ-ｚ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); })
      .replace(/[Ａ-Ｚ]/g, function (c) { return String.fromCharCode(c.charCodeAt(0) - 0xfee0); });
  }

  function matchBlank(user, ans) {
    var u = norm(user), a = norm(ans);
    if (!u) return false;
    if (!a) return true;
    if (u === a) return true;
    // 允许把多个可接受答案用 / 或 或 分隔后比对
    var alts = String(ans).split(/[\/｜|]|或/).map(norm).filter(Boolean);
    for (var i = 0; i < alts.length; i++) if (u === alts[i]) return true;
    // 宽松：包含关系（较短一方长度 >= 2 才算）
    if (u.length >= 2 && a.length >= 2) {
      if (u.indexOf(a) >= 0 || a.indexOf(u) >= 0) return true;
      // 去掉"层""协议""的"等结尾后比对
      var strip = function (x) { return x.replace(/[层协议技术方法来的了]/g, ''); };
      if (strip(u) === strip(a) && strip(u).length >= 1) return true;
    }
    return false;
  }

  function finishSession(p) {
    var n = p.items.length;
    var acc = Math.round(p.right * 100 / n);
    setTop('本轮完成', '');
    var h = '';
    h += '<div class="card" style="text-align:center;padding:26px 18px">';
    h += '<div style="font-size:44px;line-height:1">' + (acc >= 80 ? '🎉' : acc >= 60 ? '👍' : '💪') + '</div>';
    h += '<div style="font-size:22px;font-weight:700;margin-top:10px">' + p.right + ' / ' + n + ' 答对</div>';
    h += '<div class="muted mt8">正确率 ' + acc + '%</div>';
    h += '<div class="mt16">';
    h += '<button class="btn primary block" id="again">再来一轮</button>';
    h += '<button class="btn plain block mt8" id="toback">回到刷题首页</button>';
    h += '</div></div>';

    var wrong = p.items.filter(function (q) {
      var pr = S.qp(q.id);
      return pr && pr.w > 0 && pr.r === 0;
    });
    if (wrong.length) {
      h += '<div class="sec-title"><span>本轮需要重点看的（' + wrong.length + '）</span></div>';
      h += '<div class="list">';
      wrong.forEach(function (q) {
        h += '<div class="li" data-id="' + q.id + '">' +
          '<div class="ic">' + (TYPE[q.type] || '').slice(0, 1) + '</div>' +
          '<div class="grow"><div class="sm ellipsis">' + esc(q.stem) + '</div>' +
          '<div class="tiny dim mt8">正确答案：' + esc((q.answer || []).join(' / ')) + '</div></div>' +
          '<div class="arrow">' + chev() + '</div></div>';
      });
      h += '</div>';
    }
    view.innerHTML = h;
    $('#again').onclick = function () { startQuiz(quizPick); };
    $('#toback').onclick = function () { stack = [{ tab: 'quiz', name: 'quiz', params: {} }]; render(); };
    S.checkIn();
  }

  function chev() {
    return '<svg viewBox="0 0 24 24"><path d="M9 5l7 7-7 7"/></svg>';
  }

  /* ---------------- 大题 ---------------- */
  VIEWS.bigList = function () {
    var deep = DB.bank.filter(function (q) { return q.mode === 'deep'; });
    var byCh = {};
    deep.forEach(function (q) { (byCh[q.chapter] = byCh[q.chapter] || []).push(q); });

    var h = '';
    Object.keys(byCh).sort(function (a, b) { return a - b; }).forEach(function (ch) {
      var list = byCh[ch];
      var done = list.filter(function (q) { var p = S.qp(q.id); return p && p.r > 0; }).length;
      h += '<div class="sec-title"><span>第' + ch + '章 ' + CH[ch].name + '</span><span class="dim tiny">' + done + '/' + list.length + '</span></div>';
      h += '<div class="list">';
      list.forEach(function (q) {
        var p = S.qp(q.id);
        var st = p ? (p.r > 0 ? '<span class="pill ok">已掌握</span>' : '<span class="pill warn">待加强</span>') : '<span class="pill gray">未做</span>';
        h += '<div class="li" data-id="' + q.id + '">' +
          '<div class="ic">' + (TYPE[q.type] || '').slice(0, 1) + '</div>' +
          '<div class="grow"><div class="sm" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">' +
          esc(q.stem) + '</div>' +
          '<div class="row mt8" style="gap:6px">' + st +
          '<span class="pill gray">' + (TYPE[q.type] || '') + '</span></div></div>' +
          '<div class="arrow">' + chev() + '</div></div>';
      });
      h += '</div>';
    });
    view.innerHTML = h;

    Array.prototype.forEach.call(view.querySelectorAll('.li[data-id]'), function (el) {
      el.onclick = function () { go('quiz', 'bigDetail', { id: el.dataset.id }, '大题'); };
    });
  };

  VIEWS.bigDetail = function (p) {
    var q = BY_ID[p.id];
    if (!q) return;
    var ans = (q.answer || []).join('\n');
    var h = '';
    h += '<div class="qmeta mb8">';
    h += '<span class="pill">' + (TYPE[q.type] || '') + '</span>';
    h += '<span class="pill gray">第' + q.chapter + '章 ' + CH[q.chapter].name + '</span>';
    if (q.difficulty) h += '<span class="pill gray">' + esc(q.difficulty) + '</span>';
    h += '</div>';

    h += '<div class="card">';
    h += '<div class="qq">' + esc(q.stem) + '</div>';
    if (q.knowledge) h += '<div class="dim tiny mt12">考点：' + esc(q.knowledge) + '</div>';
    h += '</div>';

    h += '<div class="answerbox hidden" id="ansbox"><div class="eh b tiny" style="color:var(--ok);margin-bottom:6px">参考答案</div>' + esc(ans) + '</div>';

    h += '<div class="markrow" id="markrow">';
    h += '<button class="btn primary" id="show-ans">看答案</button>';
    h += '</div>';


    view.innerHTML = h;

    $('#show-ans').onclick = function () {
      $('#ansbox').classList.remove('hidden');
      $('#markrow').innerHTML =
        '<button class="btn ghost" id="m-ok">✅ 已掌握</button>' +
        '<button class="btn danger" id="m-no">❌ 还要再看</button>';
      $('#m-ok').onclick = function () {
        S.recordAnswer(q.id, true); toast('已记录：掌握'); back();
      };
      $('#m-no').onclick = function () {
        S.recordAnswer(q.id, false); toast('已记录：需加强'); back();
      };
    };
  };

  /* =========================================================
   *  检索：一框搜全站（概念 / 题目 / 导图）
   * ======================================================= */
  var SIDX = null;

  function buildSearchIndex() {
    if (SIDX) return SIDX;
    var list = [];

    // 背诵卡片 = 概念解析
    (DB.cards || []).forEach(function (c) {
      list.push({
        kind: 'card', id: c.id, ref: c,
        title: c.q,
        sub: '第' + c.ch + '章 · ' + (c.topic || '') + ' · ' + (c.tag || ''),
        hay: low(c.q + ' ' + (c.topic || '') + ' ' + (c.a || '') + ' ' + (c.tip || ''))
      });
    });

    // 题目
    DB.bank.forEach(function (q) {
      list.push({
        kind: 'q', id: q.id, ref: q,
        title: q.stem,
        sub: '第' + q.chapter + '章 · ' + (TYPE[q.type] || '') + (q.knowledge ? ' · ' + q.knowledge.split('——').pop() : ''),
        hay: low(q.stem + ' ' + (q.knowledge || '') + ' ' + (q.options || []).map(function (o) { return o.t; }).join(' '))
      });
    });

    // 思维导图：小导图整体 + 大导图整体，记录命中的节点
    (DB.mind.chapters || []).forEach(function (ch) {
      var collect = function (root, label, isBig, smallId) {
        var hits = [], all = [];
        (function walk(n, path) {
          var p = path.concat([n.t]);
          all.push(n.t);
          (n.c || []).forEach(function (k) { walk(k, p); });
        })(root, []);
        list.push({
          kind: 'mind', id: smallId || ch.id, ref: { chId: ch.id, smallId: smallId, isBig: isBig },
          title: label, sub: '第' + ch.no + '章 ' + ch.title + ' · ' + (isBig ? '大导图' : '小导图'),
          nodes: all,
          hay: low(all.join(' '))
        });
      };
      collect(ch.big, (ch.subtitle || ch.title) + '（大导图）', true, null);
      (ch.small || []).forEach(function (s) { collect(s, s.title, false, s.id); });
    });

    SIDX = list;
    return list;
  }

  function low(s) { return String(s || '').toLowerCase(); }

  function searchAll(query) {
    var idx = buildSearchIndex();
    var terms = low(query).trim().split(/[\s,，、]+/).filter(Boolean);
    if (!terms.length) return [];
    var out = [];
    for (var i = 0; i < idx.length; i++) {
      var it = idx[i], hay = it.hay, ok = true;
      for (var j = 0; j < terms.length; j++) {
        if (hay.indexOf(terms[j]) < 0) { ok = false; break; }
      }
      if (!ok) continue;
      // 打分：标题命中 > 正文命中；越短越靠前
      var score = 0;
      var tl = low(it.title);
      for (var k = 0; k < terms.length; k++) {
        if (tl.indexOf(terms[k]) >= 0) score += 40;
        if (tl.indexOf(terms[k]) === 0) score += 25;
      }
      score += Math.max(0, 30 - (it.title.length / 6));
      if (it.kind === 'card') score += 6;
      if (it.kind === 'mind') score += 3;
      var hitNodes = [];
      if (it.kind === 'mind' && it.nodes) {
        for (var m = 0; m < it.nodes.length && hitNodes.length < 4; m++) {
          var nl = low(it.nodes[m]);
          var allHit = terms.every(function (t) { return nl.indexOf(t) >= 0 || hay.indexOf(t) >= 0; });
          if (allHit && terms.some(function (t) { return nl.indexOf(t) >= 0; })) hitNodes.push(it.nodes[m]);
        }
        if (hitNodes.length) score += hitNodes.length * 5;
      }
      it.score = score;
      it.hitNodes = hitNodes;
      out.push(it);
    }
    out.sort(function (a, b) { return b.score - a.score; });
    return out;
  }

  function hl(text, query) {
    var s = esc(text);
    var terms = low(query).trim().split(/[\s,，、]+/).filter(Boolean);
    terms.forEach(function (t) {
      if (!t) return;
      var re = new RegExp('(' + t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + ')', 'gi');
      s = s.replace(re, '<mark>$1</mark>');
    });
    return s;
  }

  VIEWS.search = function (p) {
    setTop('搜索', '');
    var q = p.q || '';
    var back = cur().tab;

    var h = '';
    h += '<div class="searchbar">' +
      '<span class="si"><svg viewBox="0 0 24 24" style="width:18px;height:18px"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.2 4.2"/></svg></span>' +
      '<input id="sq" type="search" placeholder="搜知识点、概念、题目…" value="' + esc(q) + '" autocomplete="off">' +
      (q ? '<button class="sx" id="sx">×</button>' : '') +
      '</div>';

    if (!q) {
      var chips = ['子网掩码', 'CSMA/CD', '三次握手', '拥塞控制', 'CRC', '奈氏准则', 'VLAN', 'DNS', '滑动窗口', 'ARP', 'NAT', 'TCP'];
      h += '<div class="sec-title"><span>试试这些</span></div>';
      h += '<div style="display:flex;flex-wrap:wrap;gap:8px">';
      chips.forEach(function (c) {
        h += '<button class="chip" data-try="' + esc(c) + '">' + esc(c) + '</button>';
      });
      h += '</div>';
      view.innerHTML = h;
      bindSearchInput(back);
      Array.prototype.forEach.call(view.querySelectorAll('[data-try]'), function (b) {
        b.onclick = function () { stack[stack.length - 1].params = { q: b.dataset.try }; render(); };
      });
      return;
    }

    var res = searchAll(q);
    var cards = res.filter(function (r) { return r.kind === 'card'; });
    var qs = res.filter(function (r) { return r.kind === 'q'; });
    var mms = res.filter(function (r) { return r.kind === 'mind'; });

    if (!res.length) {
      h += '<div class="empty"><div class="e1">🔍</div>没找到「' + esc(q) + '」<br>' +
        '<span class="tiny">换个更短的词试试，比如只输「子网」</span></div>';
      view.innerHTML = h;
      bindSearchInput(back);
      return;
    }

    h += '<div class="tiny dim" style="margin:2px 0 12px">找到 ' + res.length + ' 条：' +
      (cards.length ? '概念 ' + cards.length : '') +
      (cards.length && qs.length ? ' · ' : '') + (qs.length ? '题目 ' + qs.length : '') +
      ((cards.length || qs.length) && mms.length ? ' · ' : '') + (mms.length ? '导图 ' + mms.length : '') + '</div>';

    if (cards.length) {
      h += '<div class="sec-title"><span>概念解析</span></div>';
      cards.slice(0, 12).forEach(function (r) {
        h += '<div class="res" data-card="' + r.id + '">' +
          '<div class="rt">' + hl(r.ref.q, q) + '</div>' +
          '<div class="rs">' + esc(r.sub) + '</div></div>';
      });
    }

    if (mms.length) {
      h += '<div class="sec-title"><span>思维导图</span></div>';
      mms.slice(0, 10).forEach(function (r) {
        h += '<div class="res" data-mind="' + esc(r.ref.chId) + '" data-small="' + esc(r.ref.smallId || '') + '">' +
          '<div class="rt">' + hl(r.title, q) + '</div>' +
          '<div class="rs">' + esc(r.sub) +
          (r.hitNodes.length ? '　命中：' + r.hitNodes.map(function (n) { return esc(n); }).join('、') : '') +
          '</div></div>';
      });
    }

    if (qs.length) {
      h += '<div class="sec-title"><span>相关题目</span><span class="dim tiny">' + Math.min(20, qs.length) + '/' + qs.length + '</span></div>';
      qs.slice(0, 20).forEach(function (r) {
        h += '<div class="res" data-q="' + r.id + '">' +
          '<div class="rt">' + hl(r.ref.stem, q) + '</div>' +
          '<div class="rs">' + esc(r.sub) + '</div></div>';
      });
    }

    view.innerHTML = h;
    bindSearchInput(back);

    Array.prototype.forEach.call(view.querySelectorAll('[data-card]'), function (el) {
      el.onclick = function () { showCardSheet(el.dataset.card); };
    });
    Array.prototype.forEach.call(view.querySelectorAll('[data-q]'), function (el) {
      el.onclick = function () { showQSheet(el.dataset.q); };
    });
    Array.prototype.forEach.call(view.querySelectorAll('[data-mind]'), function (el) {
      el.onclick = function () {
        var small = el.dataset.small;
        if (small) go('mind', 'mindTree', { ch: el.dataset.mind, id: small, kind: 'small', expand: 3 }, '导图');
        else go('mind', 'mindTree', { ch: el.dataset.mind, kind: 'big', expand: 2 }, '大导图');
      };
    });
  };

  function bindSearchInput(back) {
    var inp = $('#sq');
    if (!inp) return;
    var timer = null;
    inp.oninput = function () {
      clearTimeout(timer);
      var v = inp.value;
      timer = setTimeout(function () {
        stack[stack.length - 1].params = { q: v };
        render();
        setTimeout(function () {
          var i2 = $('#sq');
          if (i2) { i2.focus(); try { i2.setSelectionRange(i2.value.length, i2.value.length); } catch (e) { } }
        }, 0);
      }, 260);
    };
    var x = $('#sx');
    if (x) x.onclick = function () { stack[stack.length - 1].params = { q: '' }; render(); };
  }

  function showCardSheet(cid) {
    var c = (DB.cards || []).filter(function (x) { return x.id === cid; })[0];
    if (!c) return;
    openSheet(
      '<div class="qmeta mb12"><span class="pill">' + esc(c.tag || '') + '</span>' +
      '<span class="pill gray">第' + c.ch + '章</span>' +
      (c.topic ? '<span class="pill gray">' + esc(c.topic) + '</span>' : '') + '</div>' +
      '<div class="b" style="font-size:16.5px;line-height:1.55">' + esc(c.q) + '</div>' +
      '<div class="answerbox" style="margin-top:14px">' + esc(c.a) + '</div>' +
      (c.tip ? '<div class="tiny dim mt12">💡 ' + esc(c.tip) + '</div>' : '') +
      '<button class="btn primary block mt16" id="sh-ok">知道了</button>'
    );
    var b = document.getElementById('sh-ok');
    if (b) b.onclick = closeSheet;
  }

  function showQSheet(qid) {
    var q = BY_ID[qid];
    if (!q) return;
    var ans = (q.answer || []).join(' / ');
    var opts = (q.options || []).map(function (o) {
      var isAns = (q.answer || []).indexOf(o.k) >= 0;
      return '<div class="opt" style="' + (isAns ? 'border-color:var(--ok);background:var(--ok-soft)' : '') + '">' +
        '<span class="k" style="' + (isAns ? 'background:var(--ok);color:#fff' : '') + '">' + o.k + '</span>' +
        '<span class="grow">' + esc(o.t) + '</span></div>';
    }).join('');
    openSheet(
      '<div class="qmeta mb12"><span class="pill">' + esc(TYPE[q.type] || '') + '</span>' +
      '<span class="pill gray">第' + q.chapter + '章</span>' +
      (q.difficulty ? '<span class="pill gray">' + esc(q.difficulty) + '</span>' : '') + '</div>' +
      '<div style="font-size:15.5px;line-height:1.6">' + esc(q.stem) + '</div>' +
      opts +
      (q.options && q.options.length ? '' : '<div class="answerbox mt12">' + esc(ans) + '</div>') +
      (q.knowledge ? '<div class="tiny dim mt12">' + esc(q.knowledge) + '</div>' : '') +
      '<button class="btn primary block mt16" id="sh-ok">知道了</button>'
    );
    var b = document.getElementById('sh-ok');
    if (b) b.onclick = closeSheet;
  }

  /* =========================================================
   *  错题本
   * ======================================================= */
  VIEWS.wrongBook = function () {
    setTop('错题本', '');
    var list = SRS.wrongList(DB.bank);
    var h = '';

    if (!list.length) {
      h += '<div class="empty"><div class="e1">🎉</div>错题本是空的' +
        '<div class="tiny mt12">做错过的题会进这里，<br>连续答对 3 次后自动移出。</div></div>';
      view.innerHTML = h;
      return;
    }

    var quick = list.filter(function (x) { return x.q.mode === 'quick'; });
    var deep = list.filter(function (x) { return x.q.mode === 'deep'; });

    h += '<div class="row mb12" style="gap:10px">' +
      '<button class="btn primary grow" id="wb-redo">重做错题（' + quick.length + '）</button></div>';
    h += '<div class="tiny dim mb12">连续答对 3 次自动移出　·　错 ' + list.length + ' 题' +
      (deep.length ? '（其中大题 ' + deep.length + '）' : '') + '</div>';

    h += '<div class="list">';
    list.forEach(function (x) {
      var q = x.q, p = x.p;
      var cs = p.cs || 0;
      var dots = '';
      for (var i = 0; i < 3; i++) {
        dots += '<i class="d' + (i < cs ? ' on' : '') + '"></i>';
      }
      var status = cs > 0 ? ('已连对 ' + cs + ' 次') : '还没连对';
      h += '<div class="li" data-wb="' + q.id + '" style="align-items:flex-start">' +
        '<div class="ic" style="background:var(--bad-soft);color:var(--bad)">' +
        (TYPE[q.type] || '').slice(0, 1) + '</div>' +
        '<div class="grow"><div class="sm" style="display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden">' +
        esc(q.stem) + '</div>' +
        '<div class="row mt8" style="gap:8px;flex-wrap:wrap">' +
        '<span class="pill bad">错 ' + (p.w || 0) + ' 次</span>' +
        '<span class="pill gray">对 ' + (p.r || 0) + ' 次</span>' +
        '<span class="pill ' + (cs > 0 ? 'warn' : 'gray') + '">' + status + '</span>' +
        '<span class="wb-dots">' + dots + '</span>' +
        '</div></div></div>';
    });
    h += '</div>';

    view.innerHTML = h;

    $('#wb-redo').onclick = function () {
      if (!quick.length) { toast('错题本里没有碎片题'); return; }
      var items = quick.slice().sort(function () { return Math.random() - 0.5; })
        .slice(0, 20).map(function (x) { return x.q; });
      go('quiz', 'quizSession', { items: items, i: 0, right: 0, title: '错题重做' }, '错题重做');
    };
    Array.prototype.forEach.call(view.querySelectorAll('[data-wb]'), function (el) {
      el.onclick = function () {
        var q = BY_ID[el.dataset.wb];
        if (q.mode === 'deep') { go('quiz', 'bigDetail', { id: q.id }, '大题'); return; }
        go('quiz', 'quizSession', { items: [q], i: 0, right: 0, title: '单题重做' }, '单题重做');
      };
    });
  };

  /* =========================================================
   *  安装到桌面：识别环境 + 引导
   * ======================================================= */
  var INSTALL = { prompt: null, standalone: false, ios: false, inApp: '', weak: false, chrome: false };

  function detectInstall() {
    var ua = navigator.userAgent || '';
    // 每次都从头算，避免上一次的判断残留
    INSTALL.standalone =
      (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      (window.matchMedia && window.matchMedia('(display-mode: fullscreen)').matches) ||
      window.navigator.standalone === true ||
      (document.referrer || '').indexOf('android-app://') === 0;

    INSTALL.ios = /iPad|iPhone|iPod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

    // 这些 App 的内置浏览器不支持安装
    INSTALL.inApp = '';
    if (/MicroMessenger/i.test(ua)) INSTALL.inApp = '微信';
    else if (/\bQQ\//.test(ua)) INSTALL.inApp = 'QQ';
    else if (/Weibo/i.test(ua)) INSTALL.inApp = '微博';
    else if (/AlipayClient/i.test(ua)) INSTALL.inApp = '支付宝';
    else if (/DingTalk/i.test(ua)) INSTALL.inApp = '钉钉';
    else if (/baiduboxapp/i.test(ua)) INSTALL.inApp = '百度';

    // 这些国产浏览器只能建快捷方式，装不成真 App
    var weakRe = /UCBrowser|MQQBrowser|Quark|baidubrowser|MiuiBrowser|HuaweiBrowser|HeytapBrowser|VivoBrowser|SamsungBrowser/i;
    INSTALL.weak = weakRe.test(ua);

    INSTALL.chrome = /Chrome\/\d+/.test(ua) && !/Edg\/|OPR\/|UCBrowser|MQQBrowser|Quark|SamsungBrowser/i.test(ua);
    return INSTALL;
  }

  /* 给同学看的具体步骤 */
  function installGuide() {
    if (INSTALL.standalone) {
      return { ok: true, title: '已经在 App 里了', lines: ['你正在以独立 App 方式使用 👍'] };
    }
    if (INSTALL.inApp) {
      return {
        state: 'inapp',
        title: '请先换到浏览器打开',
        lines: [
          '你正在「' + INSTALL.inApp + '」里打开，它不支持安装 App。',
          '点右上角 ··· → 选择「在浏览器打开」',
          '然后在浏览器里点「添加到主屏幕」'
        ]
      };
    }
    if (INSTALL.ios) {
      return {
        state: 'ios',
        title: 'iPhone 安装方法',
        lines: [
          '必须用 Safari（不要用微信或其它浏览器）',
          '点底部中间的「分享」按钮 ⬆️',
          '往下滑，选「添加到主屏幕」',
          '点右上角「添加」'
        ]
      };
    }
    if (INSTALL.prompt) {
      return { state: 'ready', title: '安装到手机桌面', lines: ['点下面的按钮，系统会弹出安装确认'] };
    }
    if (INSTALL.weak) {
      return {
        state: 'weak',
        title: '当前浏览器装不了真 App',
        lines: [
          '你现在用的浏览器不支持 PWA 标准，',
          '点「添加到桌面」只会建一个网页快捷方式，',
          '点开后上方还是会显示网址栏。',
          '想装成真 App，请用 Chrome 或 Edge 打开本页。'
        ]
      };
    }
    return {
      state: 'unknown',
      title: '安装到手机桌面',
      lines: [
        '安卓：用 Chrome 或 Edge 打开本页，点右上角 ⋮ →「安装应用 / 添加到主屏幕」',
        'iPhone：用 Safari 打开 → 分享 → 添加到主屏幕'
      ]
    };
  }

  function installBannerHTML() {
    if (INSTALL.standalone) return '';
    if (S.data.settings && S.data.settings.hideInstall) return '';
    var g = installGuide();
    var icon = g.state === 'inapp' ? '💬' : g.state === 'weak' ? '⚠️' : INSTALL.ios ? '' : '📲';
    var h = '<div class="ibanner' + (g.state === 'weak' || g.state === 'inapp' ? ' warn' : '') + '" id="ibanner">' +
      '<div class="ib-ic">' + icon + '</div>' +
      '<div class="grow"><div class="ib-t">' + esc(g.title) + '</div>' +
      '<div class="ib-s">' + esc(g.lines[0]) + '</div></div>';
    if (g.state === 'ready') {
      h += '<button class="btn sm primary" id="ib-go" style="flex:0 0 auto">安装</button>';
    } else {
      h += '<button class="btn sm" id="ib-more" style="flex:0 0 auto">怎么做</button>';
    }
    h += '<button class="ib-x" id="ib-x" aria-label="忽略">×</button>';
    h += '</div>';
    return h;
  }

  function bindInstallBanner() {
    var x = $('#ib-x');
    if (x) x.onclick = function () {
      S.data.settings.hideInstall = true; S.save(true);
      var b = $('#ibanner'); if (b) b.remove();
    };
    var more = $('#ib-more');
    if (more) more.onclick = function () { go('home', 'install', {}, '安装到桌面'); };
    var goBtn = $('#ib-go');
    if (goBtn) goBtn.onclick = doInstall;
  }

  function doInstall() {
    if (!INSTALL.prompt) { go('home', 'install', {}, '安装到桌面'); return; }
    INSTALL.prompt.prompt();
    INSTALL.prompt.userChoice.then(function (r) {
      if (r && r.outcome === 'accepted') toast('正在安装…');
      else toast('已取消');
      INSTALL.prompt = null;
      var b = $('#ibanner'); if (b) b.remove();
    });
  }

  VIEWS.install = function () {
    setTop('安装到桌面', '');
    var g = installGuide();
    var h = '';
    if (g.state === 'ready') {
      h += '<button class="btn primary block mb12" id="in-go">立即安装到桌面</button>';
    }
    h += '<div class="card">';
    h += '<div class="b mb12">' + esc(g.title) + '</div>';
    g.lines.forEach(function (l, i) {
      h += '<div class="row" style="gap:9px;align-items:flex-start;margin-bottom:9px">' +
        '<span class="pill">' + (i + 1) + '</span>' +
        '<span class="sm grow" style="line-height:1.55">' + esc(l) + '</span></div>';
    });
    h += '</div>';

    h += '<div class="sec-title"><span>各浏览器支持情况</span></div>';
    h += '<div class="card" style="padding:6px 0">';
    [['Chrome / Edge / 三星浏览器', '✅ 真 App，全屏无地址栏'],
     ['iPhone Safari', '✅ 真 App（分享 → 添加到主屏幕）'],
     ['微信 / QQ / 钉钉内置', '❌ 装不了，需换浏览器打开'],
     ['UC / QQ浏览器 / 夸克 / 百度', '⚠️ 只能建快捷方式，仍显示地址栏'],
     ['小米 / 华为 / vivo / OPPO 自带', '⚠️ 多数同上']].forEach(function (r) {
      h += '<div class="row between" style="padding:10px 16px;border-bottom:1px solid var(--line)">' +
        '<span class="sm">' + esc(r[0]) + '</span>' +
        '<span class="tiny dim" style="text-align:right">' + esc(r[1]) + '</span></div>';
    });
    h += '</div>';
    view.innerHTML = h;
    var b = $('#in-go');
    if (b) b.onclick = doInstall;
  };

  /* =========================================================
   *  思维导图
   * ======================================================= */
  VIEWS.mind = function () {
    var chs = DB.mind.chapters || [];
    if (!chs.length) {
      view.innerHTML = '<div class="empty"><div class="e1">🧠</div>导图数据还没准备好<br><span class="tiny">请确认 data/mindmap.json 已上传</span></div>';
      return;
    }
    var h = '';


    chs.forEach(function (c) {
      var smalls = c.small || [];
      var seen = smalls.filter(function (s) { return S.mindSeen(s.id); }).length;
      h += '<div class="sec-title"><span>第' + c.no + '章 ' + esc(c.title) + '</span><span class="dim tiny">' + seen + '/' + smalls.length + '</span></div>';
      h += '<div class="list">';
      h += '<div class="li" data-big="' + esc(c.id) + '">' +
        '<div class="ic" style="background:linear-gradient(135deg,var(--brand),var(--brand-2));color:#fff">大</div>' +
        '<div class="grow"><div class="b sm">' + esc(c.subtitle || c.title) + ' · 大导图</div>' +
        '<div class="tiny dim mt8">主干自查，共 ' + ((c.big && c.big.c) || []).length + ' 个分支</div></div>' +
        '<div class="arrow">' + chev() + '</div></div>';
      smalls.forEach(function (s, si) {
        var seen = S.mindSeen(s.id);
        h += '<div class="li" data-small="' + esc(s.id) + '" data-ch="' + c.id + '">' +
          '<div class="ic" style="' + (seen ? 'background:var(--ok-soft);color:var(--ok)' : '') + '">' +
          (seen ? '✓' : (si + 1)) + '</div>' +
          '<div class="grow"><div class="sm">' + esc(s.title) + '</div>' +
          '<div class="tiny dim mt8">' + ((s.c || []).length) + ' 个分支' +
          (seen ? ' · 已看过' : '') + '</div></div>' +
          '<div class="arrow">' + chev() + '</div></div>';
      });
      h += '</div>';
    });
    view.innerHTML = h;

    Array.prototype.forEach.call(view.querySelectorAll('[data-big]'), function (el) {
      el.onclick = function () { go('mind', 'mindTree', { ch: el.dataset.big, kind: 'big' }, '大导图'); };
    });
    Array.prototype.forEach.call(view.querySelectorAll('[data-small]'), function (el) {
      el.onclick = function () { go('mind', 'mindTree', { ch: el.dataset.ch, id: el.dataset.small, kind: 'small' }, '导图'); };
    });
  };

  VIEWS.mindTree = function (p) {
    var c = (DB.mind.chapters || []).filter(function (x) { return x.id === p.ch; })[0];
    if (!c) return;
    var node, title;
    if (p.kind === 'big') {
      node = c.big;
      title = (c.subtitle || c.title) + ' · 大导图';
    } else {
      node = (c.small || []).filter(function (s) { return s.id === p.id; })[0];
      if (!node) return;
      title = node.title;
      S.markMind(node.id);
    }
    setTop(title, p.kind === 'big' ? '先回忆，再展开' : '第' + c.no + '章 ' + c.title);

    var h = '';
    h += '<div class="row mb12" style="gap:8px">';
    h += '<button class="btn sm" id="exp-all">全部展开</button>';
    h += '<button class="btn sm" id="col-all">只看主干</button>';
    h += '</div>';
    h += '<div class="mm">';
    h += mmNode(node, 0, p.expand != null ? p.expand : (p.kind === 'big' ? 0 : 1));
    h += '</div>';

    view.innerHTML = h;

    bindMM(view);
    $('#exp-all').onclick = function () {
      Array.prototype.forEach.call(view.querySelectorAll('.mmkids'), function (k) { k.classList.add('open'); });
      Array.prototype.forEach.call(view.querySelectorAll('.mmcaret'), function (k) { k.classList.add('open'); });
    };
    $('#col-all').onclick = function () {
      Array.prototype.forEach.call(view.querySelectorAll('.mmkids'), function (k) {
        var host = k.parentElement;
        k.classList.toggle('open', (+host.dataset.d) < 1);
      });
      Array.prototype.forEach.call(view.querySelectorAll('.mmcaret'), function (k) {
        var host = k.closest('.mmnode');
        k.classList.toggle('open', host && (+host.dataset.d) < 1);
      });
    };
  };

  function mmNode(n, depth, openDepth) {
    var kids = n.c || [];
    var isLeaf = !kids.length;
    var open = depth < openDepth;
    var lvl = 'd' + Math.min(depth, 3);
    var h = '<div class="mmnode ' + lvl + '" data-d="' + depth + '">';
    h += '<div class="mmrow">';
    h += '<span class="mmcaret' + (isLeaf ? ' leaf' : (open ? ' open' : '')) + '">' + chev() + '</span>';
    h += '<span class="mmtxt">' + esc(n.t) + '</span>';
    h += '</div>';
    if (!isLeaf) {
      h += '<div class="mmkids' + (open ? ' open' : '') + '">';
      kids.forEach(function (k) { h += mmNode(k, depth + 1, openDepth); });
      h += '</div>';
    }
    h += '</div>';
    return h;
  }

  function bindMM(root) {
    Array.prototype.forEach.call(root.querySelectorAll('.mmrow'), function (row) {
      row.onclick = function () {
        var node = row.parentElement;
        var kids = node.querySelector(':scope > .mmkids');
        if (!kids) return;
        var caret = row.querySelector('.mmcaret');
        var nowOpen = !kids.classList.contains('open');
        kids.classList.toggle('open', nowOpen);
        caret.classList.toggle('open', nowOpen);
      };
    });
  }

  /* =========================================================
   *  背书
   * ======================================================= */
  var recMode = { chapter: 0, kind: 'all' };

  VIEWS.recite = function () {
    var sum = S.summary();
    var cards = DB.cards || [];
    if (!cards.length) {
      view.innerHTML = '<div class="empty"><div class="e1">📖</div>背诵卡片还没准备好<br><span class="tiny">请确认 data/cards.json 已上传</span></div>';
      return;
    }
    var unknown = cards.filter(function (c) {
      var p = S.cp(c.id);
      return p && (p.u || 0) >= (p.k || 0) && (p.u || 0) > 0;
    }).length;

    var h = '';
    h += '<div class="grid3 mb12">';
    h += '<div class="stat g"><b>' + (sum.todayCards || 0) + '</b><span>今日背卡</span></div>';
    h += '<div class="stat b"><b>' + cards.length + '</b><span>卡片总数</span></div>';
    h += '<div class="stat o"><b>' + unknown + '</b><span>还没记住</span></div>';
    h += '</div>';

    h += '<div class="seg mb12" id="kind">' +
      '<button class="on" data-k="all">全部随机</button>' +
      '<button data-k="unknown">只过没记住</button>' +
      '<button data-k="new">只背新卡</button></div>';

    h += '<div class="sec-title"><span>范围</span></div>';
    h += '<div class="chips" id="rchips">';
    h += '<button class="chip on" data-ch="0">全部</button>';
    [1, 2, 3, 4, 5, 6, 7, 8, 9].forEach(function (ch) {
      var n = cards.filter(function (c) { return c.ch === ch; }).length;
      if (n) h += '<button class="chip" data-ch="' + ch + '">' + CH[ch].short + ' ' + n + '</button>';
    });
    h += '</div>';

    h += '<button class="btn primary block mt12" id="start-recite">开始背（10 张）</button>';

    // 背诵进度
    var seen = cards.filter(function (c) { return S.cp(c.id); }).length;
    var knowN = cards.filter(function (c) {
      var p = S.cp(c.id); return p && (p.k || 0) >= (p.u || 0);
    }).length;
    var pct = Math.round(seen * 100 / cards.length);
    h += '<div class="card mt12">';
    h += '<div class="row between tiny mb8"><span class="b">背诵进度</span>' +
      '<span class="dim">已背 ' + seen + ' / ' + cards.length + '</span></div>';
    h += '<div class="bar"><i style="width:' + pct + '%"></i></div>';
    h += '<div class="row mt12" style="gap:8px">';
    h += '<span class="pill ok">记住了 ' + knowN + '</span>';
    h += '<span class="pill bad">还没记住 ' + (seen - knowN) + '</span>';
    h += '<span class="pill gray">未背 ' + (cards.length - seen) + '</span>';
    h += '</div></div>';



    view.innerHTML = h;
    Array.prototype.forEach.call(view.querySelectorAll('#kind button'), function (b) {
      b.onclick = function () {
        Array.prototype.forEach.call(view.querySelectorAll('#kind button'), function (x) { x.classList.remove('on'); });
        b.classList.add('on'); recMode.kind = b.dataset.k;
      };
    });
    Array.prototype.forEach.call(view.querySelectorAll('#rchips .chip'), function (b) {
      b.onclick = function () {
        Array.prototype.forEach.call(view.querySelectorAll('#rchips .chip'), function (x) { x.classList.remove('on'); });
        b.classList.add('on'); recMode.chapter = +b.dataset.ch;
      };
    });
    $('#start-recite').onclick = function () { startRecite(); };
  };

  function startRecite() {
    var pool = (DB.cards || []).slice();
    if (recMode.chapter) pool = pool.filter(function (c) { return c.ch === recMode.chapter; });
    var items = SRS.pickCards(pool, 10, recMode.kind);
    if (!items.length) {
      toast(recMode.kind === 'unknown' ? '暂时没有「没记住」的卡，很棒！' : '没有符合条件的卡片');
      return;
    }
    go('recite', 'reciteSession', { items: items, i: 0, know: 0, unk: 0 }, '背书');
  }

  VIEWS.reciteSession = function (p) {
    var c = p.items[p.i];
    if (!c) return;
    setTop('背书', (p.i + 1) + ' / ' + p.items.length);
    var flipped = false;

    var h = '';
    h += '<div class="quizbar"><span>第 ' + (p.i + 1) + ' 张</span>' +
      '<div class="bar grow" style="height:5px"><i style="width:' + (p.i * 100 / p.items.length) + '%"></i></div>' +
      '<span class="pill gray">第' + c.ch + '章</span></div>';

    h += '<div class="flip" id="flip" data-cid="' + esc(c.id) + '"><div class="flip-inner">';
    h += '<div class="flip-face flip-front">';
    h += '<div class="flip-tag"><span class="pill">' + esc(c.tag || '必背') + '</span></div>';
    h += '<div class="fq">' + esc(c.q) + '</div>';
    if (c.topic) h += '<div class="flip-hint">' + esc(c.topic) + ' · 点一下看答案</div>';
    else h += '<div class="flip-hint">点一下看答案</div>';
    h += '</div>';
    h += '<div class="flip-face flip-back">';
    h += '<div class="fa">' + esc(c.a) + '</div>';
    if (c.tip) h += '<div class="tiny mt12" style="opacity:.86">💡 ' + esc(c.tip) + '</div>';
    h += '<div class="flip-hint">再点一下翻回去</div>';
    h += '</div>';
    h += '</div></div>';

    h += '<div id="cmark"></div>';
    view.innerHTML = h;

    $('#flip').onclick = function () {
      flipped = !flipped;
      $('#flip').classList.toggle('flipped', flipped);
      if (flipped && !$('#cmark').children.length) showCardMark();
    };

    function showCardMark() {
      $('#cmark').innerHTML =
        '<div class="markrow">' +
        '<button class="btn danger" id="c-no">😵 没记住</button>' +
        '<button class="btn primary" id="c-yes">😎 记住了</button>' +
        '</div>' +
        '<button class="btn plain block mt8" id="c-skip">跳过这张</button>';
      $('#c-yes').onclick = function () { mark(true); };
      $('#c-no').onclick = function () { mark(false); };
      $('#c-skip').onclick = function () { next(); };
    }

    function mark(know) {
      S.recordCard(c.id, know);
      if (know) p.know++; else p.unk++;
      next();
    }

    function next() {
      p.i++;
      if (p.i >= p.items.length) { doneRecite(p); return; }
      VIEWS.reciteSession(p);
    }
  };

  function doneRecite(p) {
    setTop('本轮完成', '');
    var n = p.items.length;
    var h = '';
    h += '<div class="card" style="text-align:center;padding:26px 18px">';
    h += '<div style="font-size:44px">' + (p.unk === 0 ? '🎉' : '📚') + '</div>';
    h += '<div style="font-size:21px;font-weight:700;margin-top:10px">记了 ' + n + ' 张</div>';
    h += '<div class="muted mt8">记住 ' + p.know + ' · 没记住 ' + p.unk + '</div>';
    h += '<div class="mt16">';
    h += '<button class="btn primary block" id="r-again">再背一组</button>';
    if (p.unk > 0) h += '<button class="btn ghost block mt8" id="r-unk">只过刚才没记住的</button>';
    h += '<button class="btn plain block mt8" id="r-back">回到背书首页</button>';
    h += '</div></div>';
    view.innerHTML = h;
    $('#r-again').onclick = function () { startRecite(); };
    $('#r-back').onclick = function () { stack = [{ tab: 'recite', name: 'recite', params: {} }]; render(); };
    var ru = $('#r-unk');
    if (ru) ru.onclick = function () {
      recMode.kind = 'unknown';
      startRecite();
    };
    S.checkIn();
  }

  /* =========================================================
   *  待办 & 备忘录
   * ======================================================= */
  var todoTab = 'todo';

  VIEWS.todo = function () {
    var d = S.data;
    var h = '';
    h += '<div class="seg mb12" id="ttab">' +
      '<button class="' + (todoTab === 'todo' ? 'on' : '') + '" data-t="todo">待办</button>' +
      '<button class="' + (todoTab === 'note' ? 'on' : '') + '" data-t="note">备忘录</button></div>';

    if (todoTab === 'todo') {
      h += '<div class="row mb12" style="gap:8px">';
      h += '<input class="field grow" id="newtodo" placeholder="加一条今天要做的事…" autocomplete="off">';
      h += '<button class="btn primary" id="addtodo" style="flex:0 0 auto">加</button>';
      h += '</div>';

      var open = d.todos.filter(function (t) { return !t.done; });
      var done = d.todos.filter(function (t) { return t.done; });

      h += '<div class="sec-title"><span>未完成 ' + open.length + '</span></div>';
      if (!open.length) {
        h += '<div class="empty" style="padding:30px 20px">还没有待办</div>';
      } else {
        h += '<div class="card" style="padding:0">';
        open.forEach(function (t) { h += todoRow(t); });
        h += '</div>';
      }

      if (done.length) {
        h += '<div class="sec-title"><span>已完成 ' + done.length + '</span><button class="btn sm plain" id="clrdone">清除</button></div>';
        h += '<div class="card" style="padding:0;opacity:.72">';
        done.slice(0, 20).forEach(function (t) { h += todoRow(t); });
        h += '</div>';
      }
  
    } else {
      h += '<div class="row mb12" style="gap:8px">';
      h += '<input class="field grow" id="newnote" placeholder="记点什么…（易错点、疑问）" autocomplete="off">';
      h += '<button class="btn primary" id="addnote" style="flex:0 0 auto">记</button>';
      h += '</div>';
      if (!d.notes.length) {
        h += '<div class="empty" style="padding:30px 20px">还没有记录</div>';
      } else {
        h += '<div class="list">';
        d.notes.forEach(function (n) {
          h += '<div class="li" data-nid="' + n.id + '">' +
            '<div class="ic">📌</div>' +
            '<div class="grow"><div class="sm" style="white-space:pre-wrap;word-break:break-word">' + esc(n.text) + '</div>' +
            '<div class="tiny dim mt8">' + fmtTime(n.updated) + '</div></div>' +
            '<button class="del" data-del-note="' + n.id + '">' + xIcon() + '</button></div>';
        });
        h += '</div>';
      }
    }

    view.innerHTML = h;

    Array.prototype.forEach.call(view.querySelectorAll('#ttab button'), function (b) {
      b.onclick = function () { todoTab = b.dataset.t; VIEWS.todo(); };
    });

    if (todoTab === 'todo') {
      var add = function () {
        var el = $('#newtodo');
        var v = el.value.trim();
        if (!v) return;
        S.addTodo(v);
        el.value = '';
        VIEWS.todo();
      };
      $('#addtodo').onclick = add;
      $('#newtodo').onkeydown = function (e) { if (e.key === 'Enter') add(); };
      var cd = $('#clrdone');
      if (cd) cd.onclick = function () {
        S.data.todos = S.data.todos.filter(function (t) { return !t.done; });
        S.save(true); VIEWS.todo();
      };
    } else {
      var addn = function () {
        var el = $('#newnote');
        var v = el.value.trim();
        if (!v) return;
        S.addNote(v); el.value = ''; VIEWS.todo();
      };
      $('#addnote').onclick = addn;
      $('#newnote').onkeydown = function (e) { if (e.key === 'Enter') addn(); };
      Array.prototype.forEach.call(view.querySelectorAll('[data-del-note]'), function (b) {
        b.onclick = function (e) {
          e.stopPropagation();
          S.delNote(b.dataset.delNote); VIEWS.todo();
        };
      });
    }

    Array.prototype.forEach.call(view.querySelectorAll('.todo[data-tid]'), function (el) {
      el.querySelector('.ck').onclick = function (e) {
        e.stopPropagation();
        S.toggleTodo(el.dataset.tid); VIEWS.todo();
      };
      var del = el.querySelector('[data-del-todo]');
      if (del) del.onclick = function (e) {
        e.stopPropagation();
        S.delTodo(el.dataset.tid); VIEWS.todo();
      };
    });
  };

  function todoRow(t) {
    var overdue = t.due && !t.done && t.due < S.todayKey();
    return '<div class="todo' + (t.done ? ' done' : '') + '" data-tid="' + t.id + '">' +
      '<div class="ck">✓</div>' +
      '<div class="grow"><div class="ttext">' + esc(t.text) + '</div>' +
      (t.due ? '<div class="tmeta"' + (overdue ? ' style="color:var(--bad)"' : '') + '>' + esc(t.due) + (overdue ? ' · 已过期' : '') + '</div>' : '') +
      '</div>' +
      '<button class="del" data-del-todo="' + t.id + '">' + xIcon() + '</button></div>';
  }

  function xIcon() { return '<svg viewBox="0 0 24 24" style="width:17px;height:17px"><path d="M6 6l12 12M18 6L6 18"/></svg>'; }

  function fmtTime(ts) {
    var d = new Date(ts);
    var now = new Date();
    var same = d.toDateString() === now.toDateString();
    if (same) return '今天 ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
    return (d.getMonth() + 1) + '月' + d.getDate() + '日 ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }

  /* =========================================================
   *  我的
   * ======================================================= */
  VIEWS.me = function () {
    var d = S.data;
    var sum = S.summary();
    var cloudOn = window.Cloud && Cloud.isEnabled();
    var signed = cloudOn && Cloud.isSignedIn();
    var isAdmin = d.cloud && d.cloud.isAdmin === true;

    /* 已登录但还不知道是不是管理员 → 后台查一次，查完重渲染 */
    if (signed && (d.cloud.isAdmin === undefined || d.cloud.isAdmin === null) && !VIEWS.me._probing) {
      VIEWS.me._probing = true;
      Cloud.refreshAdminFlag().then(function (v) {
        VIEWS.me._probing = false;
        if ((v === true) !== isAdmin && cur() && cur().tab === 'me' && stack.length === 1) VIEWS.me();
      }).catch(function () { VIEWS.me._probing = false; });
    }

    var h = '';
    h += '<div class="card" style="display:flex;align-items:center;gap:14px">';
    h += '<div style="width:54px;height:54px;border-radius:17px;background:linear-gradient(135deg,var(--brand),var(--brand-2));color:#fff;display:grid;place-items:center;font-size:21px;font-weight:700;flex:0 0 auto">' +
      esc((d.profile.name || '同').slice(0, 1)) + '</div>';
    h += '<div class="grow"><div class="b" style="font-size:17px">' + (d.profile.name ? esc(d.profile.name) : '还没设置昵称');
    if (isAdmin) h += ' <span class="pill ok" style="font-size:10.5px;vertical-align:2px">管理员</span>';
    h += '</div>';
    h += '<div class="tiny dim">' + (d.profile.sid ? '学号 ' + esc(d.profile.sid) : '点「设置」填上名字和学号') + '</div></div>';
    h += '<button class="btn sm" id="edit-profile">编辑资料</button>';
    h += '</div>';

    h += '<div class="sec-title"><span>学习数据</span></div>';
    h += '<div class="grid3" style="gap:9px">';
    h += '<div class="stat b"><b>' + sum.totalDays + '</b><span>打卡天数</span></div>';
    h += '<div class="stat g"><b>' + sum.totalAnswered + '</b><span>累计答题</span></div>';
    h += '<div class="stat o"><b>' + sum.accuracy + '%</b><span>正确率</span></div>';
    h += '</div>';
    h += '<div class="grid3 mt8" style="gap:9px">';
    h += '<div class="stat"><b style="font-size:19px">' + sum.seenQuestions + '</b><span>练过的题</span></div>';
    h += '<div class="stat"><b style="font-size:19px">' + sum.cardsKnow + '</b><span>记住的卡</span></div>';
    h += '<div class="stat"><b style="font-size:19px">' + sum.mindSeen + '</b><span>看过的导图</span></div>';
    h += '</div>';

    h += '<div class="sec-title"><span>各章掌握度</span></div>';
    h += '<div class="card" style="padding:14px 16px">';
    [1, 2, 3, 4, 5, 6, 7].forEach(function (ch) {
      if (!CH[ch]) return;
      var n = DB.bank.filter(function (q) { return q.chapter === ch && q.mode === 'quick'; }).length;
      if (!n) return;
      var pct = SRS.chapterMastery(DB.bank, ch);
      h += '<div style="margin-bottom:11px">' +
        '<div class="row between tiny" style="margin-bottom:5px"><span class="b">第' + ch + '章 ' + CH[ch].name + '</span>' +
        '<span class="dim">' + pct + '%</span></div>' +
        '<div class="bar ' + (pct >= 70 ? 'ok' : pct >= 35 ? '' : 'warn') + '"><i style="width:' + pct + '%"></i></div></div>';
    });
    h += '</div>';

    h += '<div class="sec-title"><span>设置</span></div>';
    h += '<div class="list">';
    if (cloudOn) {
      h += li('☁️', signed ? '已登录：' + esc(Cloud.mySid()) : '云端同步（未登录）',
        signed ? '进度会上报给课代表' : '填上学号即可同步', 'cloud');
    } else {
      h += li('☁️', '云端同步', '未配置（当前纯本地保存）', 'cloud');
    }
    h += li('🎯', '设置', '考试日期 / 每日目标 / 版本号', 'settings');
    h += li('📲', '安装到手机桌面', '装成 App，全屏无地址栏', 'installEntry');
    if (signed && isAdmin) h += li('🛡️', '管理后台', '看全班 40 人的进度', 'admin');
    h += li('💾', '数据备份', '导出 / 恢复学习进度', 'databak');
    h += '</div>';


    h += '<div class="tiny dim" style="text-align:center;padding:14px 0 4px">v' + esc(CFG.version || '未知') +
      '　·　' + DB.bank.length + ' 题　·　' + DB.cards.length + ' 张卡　·　' +
      (DB.mind.chapters || []).length + ' 章导图</div>';

    view.innerHTML = h;

    $('#edit-profile').onclick = editProfile;
    Array.prototype.forEach.call(view.querySelectorAll('.li[data-go]'), function (el) {
      el.onclick = function () {
        var g = el.dataset.go;
        if (g === 'cloud') go('me', 'cloud', {}, '云端同步');
        else if (g === 'settings') go('me', 'settings', {}, '设置');
        else if (g === 'installEntry') go('me', 'install', {}, '安装到桌面');
        else if (g === 'admin') go('me', 'admin', {}, '管理后台');
        else if (g === 'databak') dataBackup();
      };
    });
  };

  function li(icon, title, sub, goName) {
    return '<div class="li" data-go="' + goName + '">' +
      '<div class="ic">' + icon + '</div>' +
      '<div class="grow"><div class="sm b">' + title + '</div>' +
      '<div class="tiny dim mt8">' + sub + '</div></div>' +
      '<div class="arrow">' + chev() + '</div></div>';
  }

  function editProfile() {
    var d = S.data;
    openSheet(
      '<div class="label">昵称</div>' +
      '<input class="field mb12" id="pf-name" value="' + esc(d.profile.name) + '" placeholder="你的名字">' +
      '<div class="label">学号</div>' +
      '<input class="field mb12" id="pf-sid" value="' + esc(d.profile.sid) + '" placeholder="例如 50220214001">' +
      '<button class="btn primary block" id="pf-save">保存</button>'
    );
    $('#pf-save').onclick = function () {
      d.profile.name = $('#pf-name').value.trim();
      d.profile.sid = $('#pf-sid').value.trim();
      if (!d.profile.joined) d.profile.joined = S.todayKey();
      S.save(true);
      closeSheet();
      toast('已保存');
      VIEWS.me();
    };
  }

  VIEWS.settings = function () {
    var d = S.data;
    var h = '';
    h += '<div class="card">';
    h += '<div class="label">考试日期（首页倒计时）</div>';
    h += '<input class="field mb12" type="date" id="st-exam" value="' + esc(d.examDate || CFG.examDate || '') + '">';
    h += '<div class="label">每天刷题目标（道）</div>';
    h += '<input class="field mb12" type="number" min="5" max="200" id="st-gq" value="' + (d.settings.dailyQuiz || 20) + '">';
    h += '<div class="label">每天背卡目标（张）</div>';
    h += '<input class="field mb12" type="number" min="5" max="200" id="st-gc" value="' + (d.settings.dailyCards || 15) + '">';
    h += '<button class="btn primary block" id="st-save">保存</button>';
    h += '</div>';

    h += '<div class="card"><div class="b sm mb8">版本</div>' +
      '<div class="row between tiny"><span class="dim">当前版本</span><span class="b">v' + esc(CFG.version || '未知') + '</span></div>' +
      '<div class="row between tiny mt8"><span class="dim">题库 / 卡片 / 导图</span><span>' +
      DB.bank.length + ' / ' + DB.cards.length + ' / ' + (DB.mind.chapters || []).length + ' 章</span></div>' +
      '<button class="btn ghost block mt12" id="st-update">检查更新</button>' +
      '<div class="tiny dim mt8">如果同学说「还是旧版」，让 ta 在这里点一下「检查更新」。</div></div>';

    h += '<div class="card"><div class="b sm mb8">危险操作</div>' +
      '<button class="btn danger block" id="st-reset">清空全部学习数据</button>' +
      '<div class="tiny dim mt8">会删除打卡、刷题记录、待办。请谨慎。</div></div>';
    view.innerHTML = h;
    $('#st-save').onclick = function () {
      d.examDate = $('#st-exam').value;
      d.settings.dailyQuiz = +$('#st-gq').value || 20;
      d.settings.dailyCards = +$('#st-gc').value || 15;
      S.save(true); toast('已保存'); back();
    };
    $('#st-update').onclick = function () {
      if (!('serviceWorker' in navigator)) { toast('此浏览器不支持，请直接刷新页面'); return; }
      toast('正在检查…');
      navigator.serviceWorker.getRegistration().then(function (reg) {
        if (!reg) { location.reload(); return; }
        return reg.update().catch(function () { }).then(function () {
          return new Promise(function (res) { setTimeout(res, 1500); }).then(function () {
            if (reg.waiting || reg.installing) {
              toast('发现新版本，正在更新…');
              if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
              setTimeout(function () { location.reload(); }, 900);
            } else {
              openSheet('<div class="b mb12">已是最新版</div>' +
                '<div class="tiny dim">当前版本 v' + esc(CFG.version || '未知') + '</div>' +
                '<div class="tiny dim mt8">如果页面内容仍像旧的，说明是浏览器缓存。' +
                '试试：关闭这个页面，从桌面图标重新打开；或在浏览器里清除本站点数据后重新添加。</div>' +
                '<button class="btn primary block mt16" id="up-ok">知道了</button>');
              var b = document.getElementById('up-ok');
              if (b) b.onclick = closeSheet;
            }
          });
        });
      }).catch(function () { location.reload(); });
    };
    $('#st-reset').onclick = function () {
      openSheet('<div class="b mb12">确定清空所有学习数据？</div>' +
        '<div class="tiny dim mb12">打卡、刷题记录、背书进度、待办都会删除，且无法恢复。</div>' +
        '<button class="btn danger block" id="rs-yes">确定清空</button>' +
        '<button class="btn plain block mt8" id="rs-no">取消</button>');
      $('#rs-yes').onclick = function () { S.reset(); closeSheet(); toast('已清空'); switchTab('home'); };
      $('#rs-no').onclick = closeSheet;
    };
  };

  function dataBackup() {
    openSheet(
      '<div class="b mb12">数据备份</div>' +
      '<div class="tiny dim mb12">换手机或想留个备份时用。复制下面这段文本保存好，之后粘贴回来即可恢复。</div>' +
      '<textarea class="field" id="bk-txt" style="height:120px">' + esc(S.exportJSON()) + '</textarea>' +
      '<button class="btn block mt12" id="bk-copy">复制</button>' +
      '<div class="label mt16">恢复：把备份粘贴到这里</div>' +
      '<textarea class="field" id="bk-in" style="height:80px" placeholder="粘贴备份文本"></textarea>' +
      '<button class="btn primary block mt12" id="bk-restore">恢复数据</button>'
    );
    $('#bk-copy').onclick = function () {
      var el = $('#bk-txt');
      el.select();
      try { document.execCommand('copy'); toast('已复制'); }
      catch (e) {
        if (navigator.clipboard) navigator.clipboard.writeText(el.value).then(function () { toast('已复制'); });
      }
    };
    $('#bk-restore').onclick = function () {
      var v = $('#bk-in').value.trim();
      if (!v) { toast('先粘贴备份内容'); return; }
      try {
        S.importJSON(v);
        closeSheet(); toast('已恢复'); switchTab('home');
      } catch (e) { toast('备份内容格式不对'); }
    };
  }

  /* ---------------- 云端登录 ---------------- */
  VIEWS.cloud = function () {
    var on = window.Cloud && Cloud.isEnabled();
    var signed = on && Cloud.isSignedIn();
    var h = '';

    if (!on) {
      h += '<div class="card"><div class="b mb8">云端还没配置</div>';
      h += '<div class="tiny muted">当前 App 只是「纯本地」模式：进度存在你自己手机里，课代表看不到。</div>';
      h += '<div class="tiny muted mt12">要让全班进度汇总起来，需要建一个免费的 Supabase 项目，然后把网址和密钥填进 <span class="mono">js/config.js</span>。具体步骤见群里的《上线部署教程》。</div>';
      h += '</div>';
      h += '<div class="card flat"><div class="tiny muted">现在也可以用「我的 → 数据导出」把进度发给课代表。</div></div>';
      view.innerHTML = h;
      return;
    }

    if (signed) {
      h += '<div class="card">';
      h += '<div class="b mb8">已登录</div>';
      h += '<div class="row between tiny"><span class="dim">学号</span><span class="b">' + esc(Cloud.mySid()) + '</span></div>';
      h += '<div class="row between tiny mt8"><span class="dim">上次同步</span><span>' +
        (S.data.cloud.lastSync ? fmtTime(S.data.cloud.lastSync) : '从未') + '</span></div>';
      h += '<button class="btn primary block mt16" id="cl-sync">立即同步</button>';
      h += '<button class="btn ghost block mt8" id="cl-test">连接自检（推荐先点这个）</button>';
      h += '<button class="btn plain block mt8" id="cl-out">退出登录</button>';
      h += '</div>';

      view.innerHTML = h;
      $('#cl-sync').onclick = function () {
        toast('同步中…');
        Cloud.sync().then(function (ok) { toast(ok ? '同步成功' : '同步失败，检查网络'); VIEWS.cloud(); });
      };
      $('#cl-test').onclick = function () {
        openSheet('<div class="b mb12">连接自检中…</div><div class="tiny dim">正在逐项检查</div>');
        Cloud.selfTest().then(function (list) {
          var bad = list.filter(function (x) { return !x.ok; }).length;
          var s = '<div class="b mb12">' + (bad ? '⚠️ ' + bad + ' 项有问题' : '✅ 全部通过') + '</div>';
          list.forEach(function (x) {
            s += '<div class="row" style="gap:9px;padding:9px 0;border-bottom:1px solid var(--line);align-items:flex-start">' +
              '<span style="flex:0 0 auto">' + (x.ok ? '✅' : '❌') + '</span>' +
              '<div class="grow"><div class="sm b">' + esc(x.name) + '</div>' +
              (x.msg ? '<div class="tiny ' + (x.ok ? 'dim' : '') + '" style="margin-top:2px;color:' +
                (x.ok ? 'var(--text-3)' : 'var(--bad)') + ';line-height:1.5">' + esc(x.msg) + '</div>' : '') +
              '</div></div>';
          });
          s += '<button class="btn primary block mt16" id="st-ok">知道了</button>';
          $('#sheet-body').innerHTML = s;
          $('#st-ok').onclick = closeSheet;
        });
      };
      $('#cl-out').onclick = function () {
        Cloud.signOut().then(function () { toast('已退出'); VIEWS.cloud(); });
      };
      return;
    }

    h += '<div class="card">';
    h += '<div class="b mb8">用学号登录</div>';
    h += '<div class="tiny dim mb12">第一次登录会自动注册。请牢记密码，忘记的话找课代表重置。</div>';
    h += '<div class="label">学号</div>';
    h += '<input class="field mb12" id="cl-sid" inputmode="numeric" placeholder="例如 50220214001" value="' + esc(S.data.profile.sid) + '">';
    h += '<div class="label">密码（至少 6 位）</div>';
    h += '<input class="field mb12" id="cl-pw" type="password" placeholder="自己定一个">';
    h += '<button class="btn primary block" id="cl-in">登录 / 注册</button>';
    h += '</div>';
    view.innerHTML = h;
    $('#cl-in').onclick = function () {
      var sid = $('#cl-sid').value.trim();
      var pw = $('#cl-pw').value;
      if (!/^\d{6,20}$/.test(sid)) { toast('学号格式不对'); return; }
      if (pw.length < 6) { toast('密码至少 6 位'); return; }
      if (!S.data.profile.sid) { S.data.profile.sid = sid; S.save(true); }
      toast('登录中…');
      var nm = S.data.profile.name || sid;
      Cloud.signIn(sid, pw, nm).catch(function (e) {
        var msg = (e.message || '').toLowerCase();
        if (/email not confirmed/.test(msg)) {
          throw new Error('云端还没关掉邮箱验证。去 Supabase → Authentication → Sign In / Providers → Email，把 Confirm email 关掉。');
        }
        if (/invalid login credentials|user not found|invalid_grant/.test(msg)) {
          // 没注册过 → 自动注册；否则就是密码错了
          return Cloud.signUp(sid, pw, nm).catch(function (e2) {
            var m2 = (e2.message || '').toLowerCase();
            if (/already registered|already exists|duplicate/.test(m2)) {
              throw new Error('这个学号已经注册过了，密码不对。想想上次设的密码；实在想不起来让课代表在 Supabase 后台帮你重置。');
            }
            throw e2;
          });
        }
        throw e;
      }).then(function () {
        toast('登录成功');
        VIEWS.cloud();
      }).catch(function (e) {
        var m = e.message || '未知错误';
        if (/failed to fetch|networkerror|load failed/i.test(m)) {
          m = '连不上云端。检查一下手机网络，以及 config.js 里的 supabaseUrl 是否填对。';
        } else if (/row-level security|permission denied|42501/i.test(m)) {
          m = '数据库权限没配好。确认 supabase-schema.sql 已经完整执行过一次。';
        }
        openSheet('<div class="b mb12">登录失败</div>' +
          '<div class="sm muted" style="line-height:1.6">' + esc(m) + '</div>' +
          '<button class="btn primary block mt16" id="er-ok">知道了</button>');
        var b = document.getElementById('er-ok');
        if (b) b.onclick = closeSheet;
      });
    };
  };

  /* =========================================================
   *  管理端
   * ======================================================= */
  VIEWS.admin = function () {
    if (!(window.Cloud && Cloud.isEnabled() && Cloud.isSignedIn())) {
      view.innerHTML = '<div class="empty"><div class="e1">🛡️</div>需要先登录云端才能看班级数据</div>';
      return;
    }
    if (S.data.cloud.isAdmin !== true) {
      view.innerHTML = '<div class="empty"><div class="e1">🔒</div>你的账号不是管理员' +
        '<div class="tiny mt12" style="max-width:280px;margin:12px auto 0;line-height:1.6">' +
        '只有被加进 admins 名单的账号才能看全班数据。<br>' +
        '如果你是课代表，请按部署说明 2.7 用 SQL 把自己加进去。</div>' +
        '<button class="btn ghost mt16" id="ad-recheck">重新检查身份</button></div>';
      var b = $('#ad-recheck');
      if (b) b.onclick = function () {
        toast('检查中…');
        Cloud.refreshAdminFlag().then(function (v) {
          if (v) VIEWS.admin(); else toast('仍然不是管理员');
        });
      };
      return;
    }
    view.innerHTML = '<div class="empty"><div class="boot-spin" style="border-color:var(--line);border-top-color:var(--brand);margin:0 auto"></div><div class="mt12">正在读取班级数据…</div></div>';

    Cloud.fetchClass().then(function (r) {
      renderAdmin(r.profiles, r.stats, r.admins);
    }).catch(function (e) {
      view.innerHTML = '<div class="empty"><div class="e1">⚠️</div>读取失败：' + esc(e.message) +
        '<br><span class="tiny">如果提示权限不足，说明当前账号不是管理员。请在建库时把自己设为管理员。</span></div>';
    });
  };

  function renderAdmin(profiles, stats, admins) {
    var today = S.todayKey();
    var adminIds = {};
    (admins || []).forEach(function (a) { adminIds[a.user_id] = 1; });
    var byUser = {};
    stats.forEach(function (s) {
      var u = s.user_id;
      if (!byUser[u]) byUser[u] = { days: [], latest: null, totalQ: 0, totalR: 0 };
      byUser[u].days.push(s.day);
      if (!byUser[u].latest || s.day > byUser[u].latest.day) byUser[u].latest = s;
      byUser[u].totalQ += s.quiz || 0;
      byUser[u].totalR += s.correct || 0;
    });

    var rows = profiles.map(function (p) {
      var b = byUser[p.id] || { days: [], latest: null, totalQ: 0, totalR: 0 };
      var l = b.latest || {};
      return {
        sid: p.sid,
        name: p.name || p.sid,
        isAdmin: !!adminIds[p.id],
        todayQuiz: (l.day === today ? l.quiz : 0) || 0,
        totalQuiz: b.totalQ,
        accuracy: b.totalQ ? Math.round(b.totalR * 100 / b.totalQ) : 0,
        streak: l.streak || 0,
        days: (b.latest && b.latest.days) || 0,
        lastDay: l.day || '',
        activeToday: l.day === today
      };
    }).sort(function (a, b) { return b.totalQuiz - a.totalQuiz; });

    var activeToday = rows.filter(function (r) { return r.activeToday; }).length;
    var checkedIn = rows.filter(function (r) { return r.activeToday && r.todayQuiz > 0; }).length;
    var avgAcc = rows.filter(function (r) { return r.totalQuiz > 0; });
    avgAcc = avgAcc.length ? Math.round(avgAcc.reduce(function (s, r) { return s + r.accuracy; }, 0) / avgAcc.length) : 0;

    var h = '';
    h += '<div class="grid3 mb12">';
    h += '<div class="stat b"><b>' + rows.length + '</b><span>班级人数</span></div>';
    h += '<div class="stat g"><b>' + activeToday + '</b><span>今日活跃</span></div>';
    h += '<div class="stat o"><b>' + avgAcc + '%</b><span>平均正确率</span></div>';
    h += '</div>';

    h += '<div class="card flat mb12"><div class="row between tiny"><span class="dim">今日有刷题人数</span><b>' + checkedIn + ' / ' + rows.length + '</b></div>' +
      '<div class="bar mt8"><i style="width:' + (rows.length ? checkedIn * 100 / rows.length : 0) + '%"></i></div></div>';

    h += '<div class="sec-title"><span>同学名单</span><span class="dim tiny">按累计刷题排序</span></div>';
    h += '<div class="list">';
    h += '<div class="minirow" style="font-size:11.5px;color:var(--text-3);font-weight:600;background:var(--bg)">' +
      '<span class="nm">同学</span><span class="vv" style="width:38px">今日</span>' +
      '<span class="vv" style="width:44px">累计</span><span class="vv" style="width:40px">正确</span>' +
      '<span class="vv" style="width:34px">连续</span></div>';
    rows.forEach(function (r) {
      h += '<div class="minirow">' +
        '<span class="nm" title="' + esc(r.sid) + '">' + esc(r.name) + (r.isAdmin ? ' 🛡' : '') + '</span>' +
        '<span class="vv">' + (r.activeToday ? r.todayQuiz : '—') + '</span>' +
        '<span class="vv">' + r.totalQuiz + '</span>' +
        '<span class="vv">' + (r.totalQuiz ? r.accuracy + '%' : '—') + '</span>' +
        '<span class="vv">' + (r.streak || 0) + '</span>' +
        '</div>';
    });
    h += '</div>';

    h += '<div class="card flat mt12"><div class="tiny muted">' +
      '数据由同学们的手机上报，仅在打开 App 时同步，因此会有延迟。没人上报的同学显示「—」。' +
      '</div></div>';

    view.innerHTML = h;
  }

  /* =========================================================
   *  启动
   * ======================================================= */
  function loadJSON(url, fallback) {
    return fetch(url).then(function (r) {
      if (!r.ok) throw new Error(r.status);
      return r.json();
    }).catch(function () { return fallback; });
  }

  function boot() {
    S.load();

    Promise.all([
      loadJSON('data/bank.json', []),
      loadJSON('data/mindmap.json', { chapters: [] }),
      loadJSON('data/cards.json', { cards: [] })
    ]).then(function (r) {
      DB.bank = Array.isArray(r[0]) ? r[0] : [];
      DB.mind = r[1] || { chapters: [] };
      DB.cards = (r[2] && r[2].cards) || [];
      DB.bank.forEach(function (q) { BY_ID[q.id] = q; });

      if (S.data.profile.name === '' && !S.data.profile.joined) {
        S.data.profile.joined = S.todayKey();
        S.save(true);
      }

      $('#boot').hidden = true;
      $('#app').hidden = false;

      /* 支持 index.html#quiz 这类直达链接（桌面快捷方式用） */
      var qs = location.search || '';
      var hash = (location.hash || '').replace('#', '');
      var TABS = { home: 1, quiz: 1, mind: 1, recite: 1, todo: 1, me: 1 };
      switchTab(TABS[hash] ? hash : 'home');

      /* 事件绑定 */
      btnBack.onclick = back;
      btnAct.onclick = function () {
        var st = cur();
        if (!st) return;
        if (st.name === 'search') { /* 已在搜索页：聚焦输入框 */
          var i = $('#sq'); if (i) i.focus();
          return;
        }
        go(st.tab, 'search', { q: '' }, '搜索');
      };
      Array.prototype.forEach.call(tabbar.children, function (b) {
        b.onclick = function () { switchTab(b.dataset.tab); };
      });
      view.addEventListener('scroll', function () {
        topbar.classList.toggle('scrolled', view.scrollTop > 6);
      }, { passive: true });
      $('#sheet').addEventListener('click', function (e) {
        if (e.target.classList.contains('sheet-mask')) closeSheet();
      });

      /* 首次使用引导 */
      if (!S.data.profile.name && qs.indexOf('setup=0') < 0) setTimeout(editProfile, 420);

      /* 静默同步 + 刷新管理员身份 */
      if (window.Cloud && Cloud.isEnabled() && Cloud.isSignedIn()) {
        setTimeout(function () {
          Cloud.sync();
          Cloud.refreshAdminFlag().then(function () {
            /* 身份变化后，如果正停在「我的」页面就重画一次 */
            var c = cur();
            if (c && c.tab === 'me' && stack.length === 1) VIEWS.me();
          }).catch(function () { });
        }, 1200);
      }

      /* 安装环境检测 */
      detectInstall();
      window.addEventListener('beforeinstallprompt', function (e) {
        e.preventDefault();
        INSTALL.prompt = e;
        var c = cur();
        if (c && c.tab === 'home' && stack.length === 1) VIEWS.home();
      });
      window.addEventListener('appinstalled', function () {
        INSTALL.prompt = null;
        INSTALL.standalone = true;
        toast('已安装到桌面 🎉');
        var c = cur();
        if (c && c.tab === 'home' && stack.length === 1) VIEWS.home();
      });
      if (window.matchMedia) {
        try {
          window.matchMedia('(display-mode: standalone)').addEventListener('change', function () {
            detectInstall();
          });
        } catch (err) { }
      }

      if ('serviceWorker' in navigator) setupSW();
    });
  }

  /* ---------------- Service Worker：自动更新 ---------------- */
  function setupSW() {
    var hadController = !!navigator.serviceWorker.controller;
    var reloading = false;

    navigator.serviceWorker.addEventListener('message', function (e) {
      if (e.data && e.data.type === 'UPDATED') {
        toast('App 已更新到最新版');
      }
    });

    navigator.serviceWorker.addEventListener('controllerchange', function () {
      // 首次安装时不算「更新」，避免刚打开就刷新
      if (!hadController || reloading) return;
      reloading = true;
      location.reload();
    });

    navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' })
      .then(function (reg) {
        try { reg.update(); } catch (e) { }
        setInterval(function () { try { reg.update(); } catch (e) { } }, 60 * 60 * 1000);

        reg.addEventListener('updatefound', function () {
          var nw = reg.installing;
          if (!nw) return;
          nw.addEventListener('statechange', function () {
            if (nw.state === 'installed' && navigator.serviceWorker.controller) {
              nw.postMessage({ type: 'SKIP_WAITING' });
            }
          });
        });
      })
      .catch(function () { });
  }

  /* 暴露给子视图使用 */
  window.App = {
    go: go, back: back, switchTab: switchTab, setTop: setTop,
    rootTabOf: rootTabOf, openSheet: openSheet, closeSheet: closeSheet,
    toast: toast, esc: esc, CH: CH, TYPE: TYPE, DB: DB, BY_ID: BY_ID,
    INSTALL: INSTALL, installGuide: installGuide, detectInstall: detectInstall
  };

  boot();
})();
