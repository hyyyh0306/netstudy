/* =========================================================
 *  cloud.js —— Supabase 同步（可选）
 *  用原生 fetch 直接调 REST，不依赖任何 SDK，断网也不影响使用。
 *  - 未配置 supabaseUrl：isEnabled() 返回 false，App 纯本地运行
 *  - 已配置：学号登录 → 每次打开/答题后上报当日汇总
 * ======================================================= */
(function (global) {
  'use strict';

  var CFG = global.APP_CONFIG || {};
  var url = (CFG.supabaseUrl || '').replace(/\/+$/, '');
  var key = CFG.supabaseAnonKey || '';
  var DOMAIN = CFG.authDomain || 'netstudy.local';

  var SESSION_KEY = 'jsjnet.session.v1';

  function emailOf(sid) { return String(sid).trim().toLowerCase() + '@' + DOMAIN; }

  function loadSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return null; }
  }
  function saveSession(s) {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  }

  function req(path, opt) {
    opt = opt || {};
    var headers = {
      'Content-Type': 'application/json',
      apikey: key,
      Authorization: 'Bearer ' + (opt.token || key)
    };
    if (opt.prefer) headers.Prefer = opt.prefer;
    return fetch(url + path, {
      method: opt.method || 'GET',
      headers: headers,
      body: opt.body ? JSON.stringify(opt.body) : undefined
    }).then(function (r) {
      if (r.status === 204) return null;
      return r.text().then(function (t) {
        var j = null;
        try { j = t ? JSON.parse(t) : null; } catch (e) { j = null; }
        if (!r.ok) {
          var msg = (j && (j.error_description || j.msg || j.message || j.error)) || ('HTTP ' + r.status);
          var err = new Error(msg);
          err.status = r.status;
          throw err;
        }
        return j;
      });
    });
  }

  var Cloud = {
    isEnabled: function () { return !!(url && key); },

    session: function () { return loadSession(); },

    isSignedIn: function () {
      var s = loadSession();
      return !!(s && s.access_token);
    },

    mySid: function () {
      var s = loadSession();
      return s ? s.sid : '';
    },

    /* 学号 + 密码注册。已存在则直接登录。 */
    signUp: function (sid, password, name) {
      var self = this;
      if (!this.isEnabled()) return Promise.reject(new Error('未配置云端'));
      var body = { email: emailOf(sid), password: password };
      return req('/auth/v1/signup', { method: 'POST', body: body })
        .then(function (r) {
          if (r && r.access_token) {
            return self._establish(r, sid, name);
          }
          /* 项目开启了邮箱确认：先尝试直接登录 */
          return self.signIn(sid, password, name);
        })
        .catch(function (e) {
          if (/already|registered|exists/i.test(e.message || '')) {
            return self.signIn(sid, password, name);
          }
          throw e;
        });
    },

    signIn: function (sid, password, name) {
      var self = this;
      if (!this.isEnabled()) return Promise.reject(new Error('未配置云端'));
      return req('/auth/v1/token?grant_type=password', {
        method: 'POST',
        body: { email: emailOf(sid), password: password }
      }).then(function (r) {
        return self._establish(r, sid, name);
      });
    },

    _establish: function (r, sid, name) {
      var self = this;
      var sess = {
        access_token: r.access_token,
        refresh_token: r.refresh_token,
        uid: (r.user && r.user.id) || '',
        sid: String(sid),
        expires: Date.now() + ((r.expires_in || 3600) * 1000)
      };
      saveSession(sess);
      global.Store.data.cloud.signedIn = true;
      global.Store.data.cloud.sid = sess.sid;
      global.Store.save(true);
      return self._ensureProfile(sid, name).then(function () {
        return self.sync();
      }).then(function () { return sess; });
    },

    signOut: function () {
      saveSession(null);
      global.Store.data.cloud.signedIn = false;
      global.Store.data.cloud.sid = '';
      global.Store.save(true);
      return Promise.resolve();
    },

    _refreshIfNeeded: function () {
      var s = loadSession();
      if (!s) return Promise.reject(new Error('未登录'));
      if (Date.now() < s.expires - 60000) return Promise.resolve(s);
      return req('/auth/v1/token?grant_type=refresh_token', {
        method: 'POST',
        body: { refresh_token: s.refresh_token }
      }).then(function (r) {
        s.access_token = r.access_token;
        s.refresh_token = r.refresh_token || s.refresh_token;
        s.expires = Date.now() + ((r.expires_in || 3600) * 1000);
        saveSession(s);
        return s;
      });
    },

    _ensureProfile: function (sid, name) {
      var self = this;
      return this._refreshIfNeeded().then(function (s) {
        return req('/rest/v1/profiles?select=*&id=eq.' + s.uid, { token: s.access_token })
          .then(function (rows) {
            if (rows && rows.length) {
              var cur = rows[0];
              if (name && name !== cur.name) {
                return req('/rest/v1/profiles?id=eq.' + s.uid, {
                  method: 'PATCH', token: s.access_token,
                  body: { name: name }, prefer: 'return=minimal'
                });
              }
              return null;
            }
            return req('/rest/v1/profiles', {
              method: 'POST', token: s.access_token,
              body: { id: s.uid, sid: String(sid), name: name || String(sid) },
              prefer: 'return=minimal'
            });
          });
      });
    },

    /* 上报当日汇总 */
    sync: function () {
      var self = this;
      if (!this.isEnabled() || !this.isSignedIn()) return Promise.resolve(false);
      var sum = global.Store.summary();
      var day = global.Store.todayKey();
      return this._refreshIfNeeded().then(function (s) {
        var row = {
          user_id: s.uid,
          day: day,
          sid: String(s.sid),
          quiz: sum.todayQuiz,
          right: sum.todayRight,
          cards: sum.todayCards,
          mind: sum.mindSeen,
          total_answered: sum.totalAnswered,
          total_right: sum.totalRight,
          accuracy: sum.accuracy,
          streak: sum.streak,
          days: sum.totalDays,
          seen_questions: sum.seenQuestions,
          cards_seen: sum.cardsSeen,
          updated_at: new Date().toISOString()
        };
        return req('/rest/v1/daily_stats?on_conflict=user_id,day', {
          method: 'POST', token: s.access_token, body: [row],
          prefer: 'resolution=merge-duplicates,return=minimal'
        });
      }).then(function () {
        global.Store.data.cloud.lastSync = Date.now();
        global.Store.data.cloud.dirty = false;
        global.Store.save(true);
        return true;
      }).catch(function (e) {
        console.warn('同步失败', e.message);
        return false;
      });
    },

    /* 我是不是管理员 */
    isAdmin: function () {
      return this._refreshIfNeeded()
        .then(function (s) {
          return req('/rest/v1/profiles?select=is_admin&id=eq.' + s.uid, { token: s.access_token });
        })
        .then(function (rows) {
          return !!(rows && rows[0] && rows[0].is_admin);
        })
        .catch(function () { return false; });
    },

    /* 管理端：读取全班数据（依赖数据库中的 admin 读权限规则） */
    fetchClass: function () {
      var self = this;
      return this._refreshIfNeeded().then(function (s) {
        return Promise.all([
          req('/rest/v1/profiles?select=id,sid,name,is_admin&order=sid.asc', { token: s.access_token }),
          req('/rest/v1/daily_stats?select=*&order=day.desc&limit=2000', { token: s.access_token })
        ]).then(function (r) {
          return { profiles: r[0] || [], stats: r[1] || [] };
        });
      });
    }
  };

  global.Cloud = Cloud;
})(window);
