/* =========================================================
 *  store.js —— 本地状态、进度持久化、每日统计
 *  纯 localStorage，离线可用；云端只做汇总上报。
 * ======================================================= */
(function (global) {
  'use strict';

  var KEY = 'jsjnet.v1';

  function todayStr(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }

  function daysBetween(a, b) {
    var t1 = new Date(a + 'T00:00:00').getTime();
    var t2 = new Date(b + 'T00:00:00').getTime();
    return Math.round((t2 - t1) / 86400000);
  }

  var DEFAULT = {
    version: 1,
    profile: { name: '', sid: '', joined: '' },
    examDate: '',
    settings: { sound: false, dailyQuiz: 20, dailyCards: 15 },
    /* 每题进度: { n:次数, r:对, w:错, box:熟练度0-5, due:下次复习日, last:时间戳 } */
    qprog: {},
    /* 每卡进度: { s:seen, k:know次数, u:unknown次数, last:时间戳, u3:最近标记 } */
    cprog: {},
    /* 已看过的导图: { id: 时间戳 } */
    mmseen: {},
    /* 打卡日期数组 */
    checkins: [],
    /* 每日统计: { '2025-01-01': {q:答题数, r:对, c:背卡数, m:分钟, mm:导图数} } */
    daily: {},
    todos: [],
    notes: [],
    cloud: { lastSync: 0, dirty: false, signedIn: false, sid: '', lastBackup: 0, backupSize: 0 }
  };

  function clone(o) { return JSON.parse(JSON.stringify(o)); }

  function merge(base, saved) {
    var out = clone(base);
    if (!saved || typeof saved !== 'object') return out;
    Object.keys(saved).forEach(function (k) {
      if (saved[k] !== null && typeof saved[k] === 'object' && !Array.isArray(saved[k]) &&
          out[k] && typeof out[k] === 'object' && !Array.isArray(out[k])) {
        out[k] = merge(out[k], saved[k]);
      } else if (saved[k] !== undefined) {
        out[k] = saved[k];
      }
    });
    return out;
  }

  var S = {
    data: null,
    _t: 0,

    load: function () {
      var saved = null;
      try { saved = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { saved = null; }
      this.data = merge(DEFAULT, saved);
      return this.data;
    },

    save: function (immediate) {
      var self = this;
      this.data.cloud.dirty = true;
      if (immediate) { this._flush(); return; }
      clearTimeout(this._t);
      this._t = setTimeout(function () { self._flush(); }, 220);
    },

    _flush: function () {
      try {
        localStorage.setItem(KEY, JSON.stringify(this.data));
      } catch (e) {
        console.warn('保存失败', e);
      }
    },

    reset: function () {
      localStorage.removeItem(KEY);
      this.data = clone(DEFAULT);
      this._flush();
    },

    /* ---------------- 每日统计 ---------------- */
    day: function (d) {
      var k = todayStr(d);
      if (!this.data.daily[k]) this.data.daily[k] = { q: 0, r: 0, c: 0, m: 0, mm: 0 };
      return this.data.daily[k];
    },

    bump: function (field, n) {
      var d = this.day();
      d[field] = (d[field] || 0) + (n == null ? 1 : n);
      this.save();
      return d[field];
    },

    todayKey: function () { return todayStr(); },

    /* ---------------- 打卡 ---------------- */
    isCheckedIn: function () {
      return this.data.checkins.indexOf(todayStr()) >= 0;
    },

    checkIn: function () {
      var t = todayStr();
      if (this.data.checkins.indexOf(t) < 0) {
        this.data.checkins.push(t);
        this.data.checkins.sort();
        this.save(true);
        return true;
      }
      return false;
    },

    streak: function () {
      var cs = this.data.checkins;
      if (!cs.length) return 0;
      var t = todayStr();
      var last = cs[cs.length - 1];
      var gap = daysBetween(last, t);
      if (gap > 1) return 0;
      var n = 1;
      for (var i = cs.length - 1; i > 0; i--) {
        if (daysBetween(cs[i - 1], cs[i]) === 1) n++;
        else break;
      }
      return n;
    },

    totalCheckins: function () { return this.data.checkins.length; },

    /* 最近 n 天的打卡/学习强度，返回 [{date, q, c, checked}] */
    recent: function (n) {
      var out = [];
      var now = new Date();
      for (var i = n - 1; i >= 0; i--) {
        var d = new Date(now.getTime() - i * 86400000);
        var k = todayStr(d);
        var st = this.data.daily[k] || { q: 0, r: 0, c: 0, m: 0, mm: 0 };
        out.push({
          date: k,
          q: st.q || 0,
          r: st.r || 0,
          c: st.c || 0,
          mm: st.mm || 0,
          checked: this.data.checkins.indexOf(k) >= 0
        });
      }
      return out;
    },

    /* ---------------- 题目进度 ---------------- */
    qp: function (id) { return this.data.qprog[id] || null; },

    /* 错题本规则：错过就进本子；连续答对 WRONG_CLEAR 次就移出 */
    WRONG_CLEAR: 3,

    recordAnswer: function (id, right) {
      var p = this.data.qprog[id] || { n: 0, r: 0, w: 0, box: 0, due: 0, last: 0, cs: 0 };
      p.n++;
      p.last = Date.now();
      if (right) {
        p.r++;
        p.cs = (p.cs || 0) + 1;                       // 当前连续答对次数
        p.box = Math.min(5, (p.box || 0) + 1);
      } else {
        p.w++;
        p.cs = 0;                                     // 答错 → 连对清零，重新回错题本
        p.box = 0;
        p.firstWrong = p.firstWrong || Date.now();
        p.lastWrong = Date.now();
      }
      p.due = Date.now() + [0, 1, 1, 2, 4, 7, 15][p.box] * 86400000;
      this.data.qprog[id] = p;
      var d = this.day();
      d.q = (d.q || 0) + 1;
      if (right) d.r = (d.r || 0) + 1;
      this.save();
      return p;
    },

    /* 这道题还在错题本里吗 */
    inWrongBook: function (p) {
      if (!p || !p.w) return false;
      return (p.cs || 0) < this.WRONG_CLEAR;
    },

    /* 手动把某题移出错题本（记为已掌握） */
    clearWrong: function (id) {
      var p = this.data.qprog[id];
      if (p) { p.cs = this.WRONG_CLEAR; this.save(true); }
    },

    /* ---------------- 卡片 ---------------- */
    cp: function (id) { return this.data.cprog[id] || null; },

    recordCard: function (id, know) {
      var p = this.data.cprog[id] || { s: 0, k: 0, u: 0, last: 0 };
      p.s++;
      p.last = Date.now();
      if (know) p.k++; else p.u++;
      this.data.cprog[id] = p;
      this.bump('c', 1);
      this.save();
      return p;
    },

    /* ---------------- 导图 ---------------- */
    markMind: function (id) {
      if (!this.data.mmseen[id]) {
        this.data.mmseen[id] = Date.now();
        this.bump('mm', 1);
        this.save();
        return true;
      }
      return false;
    },

    mindSeen: function (id) { return !!this.data.mmseen[id]; },

    /* ---------------- 待办 ---------------- */
    addTodo: function (text, due) {
      var t = { id: 't' + Date.now() + Math.floor(Math.random() * 999), text: text, done: false, due: due || '', created: Date.now() };
      this.data.todos.unshift(t);
      this.save(true);
      return t;
    },

    toggleTodo: function (id) {
      var t = this.data.todos.filter(function (x) { return x.id === id; })[0];
      if (t) { t.done = !t.done; t.doneAt = t.done ? Date.now() : 0; this.save(true); }
      return t;
    },

    delTodo: function (id) {
      this.data.todos = this.data.todos.filter(function (x) { return x.id !== id; });
      this.save(true);
    },

    /* ---------------- 备忘录 ---------------- */
    addNote: function (text) {
      var n = { id: 'n' + Date.now(), text: text, updated: Date.now() };
      this.data.notes.unshift(n);
      this.save(true);
      return n;
    },

    updNote: function (id, text) {
      var n = this.data.notes.filter(function (x) { return x.id === id; })[0];
      if (n) { n.text = text; n.updated = Date.now(); this.save(true); }
    },

    delNote: function (id) {
      this.data.notes = this.data.notes.filter(function (x) { return x.id !== id; });
      this.save(true);
    },

    /* ---------------- 汇总（给云端/大屏用） ---------------- */
    summary: function () {
      var d = this.day();
      var qids = Object.keys(this.data.qprog);
      var totR = 0, totW = 0;
      qids.forEach(function (k) {
        totR += this.data.qprog[k].r || 0;
        totW += this.data.qprog[k].w || 0;
      }, this);
      var cids = Object.keys(this.data.cprog);
      var know = 0, unk = 0;
      cids.forEach(function (k) {
        var p = this.data.cprog[k];
        if ((p.u || 0) > (p.k || 0)) unk++; else know++;
      }, this);
      return {
        todayQuiz: d.q || 0,
        todayRight: d.r || 0,
        todayCards: d.c || 0,
        seenQuestions: qids.length,
        totalAnswered: totR + totW,
        totalRight: totR,
        accuracy: (totR + totW) ? Math.round(totR * 100 / (totR + totW)) : 0,
        cardsSeen: cids.length,
        cardsKnow: know,
        cardsUnknown: unk,
        streak: this.streak(),
        totalDays: this.totalCheckins(),
        mindSeen: Object.keys(this.data.mmseen).length
      };
    },

    /* 导出/导入，便于换机器 */
    exportJSON: function () { return JSON.stringify(this.data); },
    importJSON: function (txt) {
      var o = JSON.parse(txt);
      this.data = merge(DEFAULT, o);
      this.save(true);
    }
  };

  global.Store = S;
  global.todayStr = todayStr;
  global.daysBetween = daysBetween;
})(window);
