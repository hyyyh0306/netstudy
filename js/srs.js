/* =========================================================
 *  srs.js —— 选题、抽卡策略
 *  目标：碎片时间也能高效复习 —— 优先薄弱题、到期题，其次新题。
 * ======================================================= */
(function (global) {
  'use strict';

  function shuffle(a) {
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  var SRS = {
    shuffle: shuffle,

    /* 给题目打分：分数越高越该练 */
    score: function (item) {
      var p = global.Store.qp(item.id);
      if (!p) return 60 + Math.random() * 25;          // 新题：中高优先
      var s = 0;
      if (p.due && p.due <= Date.now()) s += 70;        // 到期
      var acc = p.n ? p.r / p.n : 0;
      s += (1 - acc) * 55;                              // 错得多的优先
      s += Math.max(0, 4 - (p.box || 0)) * 7;           // 熟练度低优先
      if (p.last && Date.now() - p.last < 3600000) s -= 45; // 刚做过，降权
      return s + Math.random() * 12;
    },

    /* 从题目池里挑 n 道，priority: 'smart' | 'new' | 'wrong' | 'all' */
    pickQuestions: function (pool, n, priority) {
      var list = pool.slice();
      if (priority === 'new') {
        list = list.filter(function (q) { return !global.Store.qp(q.id); });
        return shuffle(list).slice(0, n);
      }
      if (priority === 'wrong') {
        list = list.filter(function (q) {
          var p = global.Store.qp(q.id);
          return p && p.w > 0;
        });
        list.sort(function (a, b) { return SRS.score(b) - SRS.score(a); });
        return list.slice(0, n);
      }
      if (priority === 'all') return shuffle(list).slice(0, n);
      list.sort(function (a, b) { return SRS.score(b) - SRS.score(a); });
      return list.slice(0, n);
    },

    /* 抽卡：mode = 'all' | 'unknown' | 'new' */
    pickCards: function (pool, n, mode) {
      var list = pool.slice();
      if (mode === 'unknown') {
        list = list.filter(function (c) {
          var p = global.Store.cp(c.id);
          return p && (p.u || 0) > 0 && (p.u || 0) >= (p.k || 0);
        });
      } else if (mode === 'new') {
        list = list.filter(function (c) { return !global.Store.cp(c.id); });
      }
      return shuffle(list).slice(0, n);
    },

    /* 错题本：错过且还没连续答对 3 次的题，按「错得多、连对少」排序 */
    wrongList: function (bank) {
      var S = global.Store;
      var out = [];
      bank.forEach(function (q) {
        var p = S.qp(q.id);
        if (S.inWrongBook(p)) out.push({ q: q, p: p });
      });
      out.sort(function (a, b) {
        var sa = (a.p.w || 0) * 10 + (3 - (a.p.cs || 0)) * 3;
        var sb = (b.p.w || 0) * 10 + (3 - (b.p.cs || 0)) * 3;
        return sb - sa;
      });
      return out;
    },

    /* 章节掌握度 0-100 */
    chapterMastery: function (bank, ch) {
      var items = bank.filter(function (q) { return q.chapter === ch && q.mode === 'quick'; });
      if (!items.length) return 0;
      var sum = 0;
      items.forEach(function (q) {
        var p = global.Store.qp(q.id);
        if (!p) return;
        var acc = p.n ? p.r / p.n : 0;
        sum += acc * Math.min(1, p.n / 2) * 100 * (0.4 + 0.6 * ((p.box || 0) / 5));
      });
      return Math.round(Math.min(100, sum / items.length * 1.35));
    }
  };

  global.SRS = SRS;
})(window);
