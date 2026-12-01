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
  var DOMAIN = CFG.authDomain || 'netstudy.app';

  var SESSION_KEY = 'jsjnet.session.v1';

  function emailOf(sid) { return String(sid).trim().toLowerCase() + '@' + DOMAIN; }

  function loadSession() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return null; }
  }
  function saveSession(s) {
    if (s) localStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else localStorage.removeItem(SESSION_KEY);
  }

  /* 把后端的英文报错翻译成「该怎么办」 */
  function hintFor(msg) {
    var m = String(msg || '');
    if (/42501|permission denied/i.test(m)) {
      return '数据库没授权（42501）：在 Supabase SQL Editor 里重新执行一遍最新的 supabase-schema.sql（里面有 GRANT 语句）';
    }
    if (/row-level security|new row violates/i.test(m)) {
      return 'RLS 策略拦截了：确认 SQL 脚本完整执行过，且登录的是你自己的账号';
    }
    if (/does not exist|42P01/i.test(m)) {
      return '表不存在：supabase-schema.sql 还没执行，或执行时出错了';
    }
    if (/failed to fetch|networkerror|load failed/i.test(m)) {
      return '连不上：检查网络，以及 config.js 里的 supabaseUrl 是否正确';
    }
    if (/jwt|apikey|invalid api key/i.test(m)) {
      return '密钥不对：检查 config.js 里的 supabaseAnonKey（要用 publishable / anon，不能用 secret）';
    }
    return m;
  }

  function req(path, opt) {
    opt = opt || {};
    var headers = {
      'Content-Type': 'application/json',
      apikey: key
    };
    /* Supabase 有两种密钥：
     *   旧版 anon  = eyJ...        （JWT，可以直接当 Bearer 用）
     *   新版 publishable = sb_publishable_...（不能当 Bearer，只在 apikey 头里用）
     * 所以只有拿到真正的用户 access_token，或者密钥本身是 JWT 时，才加 Authorization。
     */
    var bearer = opt.token;
    if (!bearer && /^eyJ/.test(key)) bearer = key;
    if (bearer) headers.Authorization = 'Bearer ' + bearer;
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
      /* 建档案 / 首次同步失败不应该让登录失败——本地照样能用 */
      return self._ensureProfile(sid, name).catch(function (e) {
        console.warn('建立档案失败（不影响本地使用）：', e.message);
      }).then(function () {
        return self.refreshAdminFlag().catch(function () { return false; });
      }).then(function () {
        /* 换手机/重装后登录：本地是空的就自动从云端恢复 */
        return self.autoSyncProgress().catch(function () { return {}; });
      }).then(function (r) {
        self._lastAutoSync = r || {};
        return self.sync().catch(function () { return false; });
      }).then(function () { return sess; });
    },

    /* 登录时是否刚从云端恢复了数据（界面提示用） */
    lastAutoRestore: function () { return this._lastAutoSync || null; },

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
          correct: sum.todayRight,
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

    /* 我是不是管理员（查 admins 名单表） */
    isAdmin: function () {
      return this._refreshIfNeeded()
        .then(function (s) {
          return req('/rest/v1/admins?select=user_id&user_id=eq.' + s.uid, { token: s.access_token });
        })
        .then(function (rows) {
          return !!(rows && rows.length);
        })
        .catch(function () { return false; });
    },

    /* 查一次管理员身份并缓存到本地，供界面决定是否显示「管理后台」入口 */
    refreshAdminFlag: function () {
      var self = this;
      if (!this.isEnabled() || !this.isSignedIn()) {
        global.Store.data.cloud.isAdmin = false;
        global.Store.save(true);
        return Promise.resolve(false);
      }
      return this.isAdmin().then(function (v) {
        global.Store.data.cloud.isAdmin = v;
        global.Store.save(true);
        return v;
      });
    },

    /* ================= 进度云端备份 ================= */

    /* 打包要备份的内容（不含登录会话信息） */
    backupPayload: function () {
      var d = global.Store.data;
      return {
        v: 1,
        profile: d.profile,
        examDate: d.examDate,
        settings: d.settings,
        qprog: d.qprog,
        cprog: d.cprog,
        mmseen: d.mmseen,
        checkins: d.checkins,
        daily: d.daily,
        todos: d.todos,
        notes: d.notes
      };
    },

    /* 本地是否已有学习痕迹 */
    hasLocalProgress: function () {
      var d = global.Store.data;
      return !!(Object.keys(d.qprog || {}).length ||
                Object.keys(d.cprog || {}).length ||
                (d.checkins || []).length);
    },

    /* 上传进度到云端。force=false 时 5 分钟内不重复上传 */
    backupProgress: function (force) {
      var self = this;
      if (!this.isEnabled() || !this.isSignedIn()) return Promise.resolve(false);
      var c = global.Store.data.cloud;
      if (!force && c.lastBackup && Date.now() - c.lastBackup < 5 * 60 * 1000) {
        return Promise.resolve(true);
      }
      var payload = this.backupPayload();
      var json;
      try { json = JSON.stringify(payload); } catch (e) { return Promise.resolve(false); }
      if (json.length > 700000) {
        console.warn('进度过大（' + json.length + ' 字节），跳过云端备份');
        return Promise.resolve(false);
      }
      return this._refreshIfNeeded().then(function (s) {
        return req('/rest/v1/progress_backups?on_conflict=user_id', {
          method: 'POST', token: s.access_token,
          body: [{
            user_id: s.uid, payload: payload, size: json.length,
            updated_at: new Date().toISOString()
          }],
          prefer: 'resolution=merge-duplicates,return=minimal'
        });
      }).then(function () {
        c.lastBackup = Date.now();
        c.backupSize = json.length;
        global.Store.save(true);
        return true;
      }).catch(function (e) {
        console.warn('云端备份失败：' + e.message);
        return false;
      });
    },

    /* 读取云端备份（不改本地） */
    fetchBackup: function () {
      var self = this;
      if (!this.isEnabled() || !this.isSignedIn()) return Promise.resolve(null);
      return this._refreshIfNeeded().then(function (s) {
        return req('/rest/v1/progress_backups?select=payload,size,updated_at&user_id=eq.' + s.uid,
          { token: s.access_token });
      }).then(function (rows) {
        return (rows && rows.length) ? rows[0] : null;
      }).catch(function (e) {
        console.warn('读取云端备份失败：' + e.message);
        return null;
      });
    },

    /* 用云端覆盖本地 */
    restoreProgress: function () {
      return this.fetchBackup().then(function (row) {
        if (!row || !row.payload) return { ok: false, why: 'cloud-empty' };
        var p = row.payload;
        var d = global.Store.data;
        ['qprog', 'cprog', 'mmseen', 'checkins', 'daily', 'todos', 'notes'].forEach(function (k) {
          if (p[k] !== undefined && p[k] !== null) d[k] = p[k];
        });
        if (p.settings) {
          for (var sk in p.settings) {
            if (Object.prototype.hasOwnProperty.call(p.settings, sk)) d.settings[sk] = p.settings[sk];
          }
        }
        if (p.examDate) d.examDate = p.examDate;
        if (p.profile && p.profile.name && !d.profile.name) d.profile.name = p.profile.name;
        d.cloud.lastBackup = Date.parse(row.updated_at) || Date.now();
        d.cloud.backupSize = row.size || 0;
        global.Store.save(true);
        return {
          ok: true, at: row.updated_at, size: row.size || 0,
          questions: Object.keys(d.qprog || {}).length
        };
      });
    },

    /* 登录 / 启动时调用：
     *  - 本地空（新手机、重装）→ 先从云端恢复，再回传一次
     *  - 本地有数据 → 只上传，绝不覆盖本地
     */
    autoSyncProgress: function () {
      var self = this;
      if (!this.isEnabled() || !this.isSignedIn()) return Promise.resolve({ restored: false });
      if (!this.hasLocalProgress()) {
        return this.restoreProgress().then(function (r) {
          return self.backupProgress(true).then(function () {
            return { restored: !!(r && r.ok), info: r };
          });
        });
      }
      return this.backupProgress().then(function (ok) {
        return { restored: false, backedUp: ok };
      });
    },

    /* 管理端：读取全班数据（依赖数据库中的 admin 读权限规则） */
    fetchClass: function () {
      var self = this;
      return this._refreshIfNeeded().then(function (s) {
        return Promise.all([
          req('/rest/v1/profiles?select=id,sid,name&order=sid.asc', { token: s.access_token }),
          req('/rest/v1/daily_stats?select=*&order=day.desc&limit=2000', { token: s.access_token }),
          req('/rest/v1/admins?select=user_id', { token: s.access_token })
        ]).then(function (r) {
          return { profiles: r[0] || [], stats: r[1] || [], admins: r[2] || [] };
        });
      });
    },

    /* 连接自检：逐项验证云端是否真的能用，返回 [{name, ok, msg}] */
    selfTest: function () {
      var self = this;
      var out = [];
      if (!this.isEnabled()) {
        return Promise.resolve([{ name: '云端配置', ok: false, msg: '还没填 supabaseUrl / supabaseAnonKey' }]);
      }
      out.push({ name: '云端配置已填写', ok: true, msg: url.replace(/^https:\/\//, '') });
      if (!this.isSignedIn()) {
        out.push({ name: '登录状态', ok: false, msg: '还没登录，先在上面登录' });
        return Promise.resolve(out);
      }

      return this._refreshIfNeeded().then(function (s) {
        var tok = s.access_token, uid = s.uid;
        out.push({ name: '登录状态', ok: true, msg: '学号 ' + s.sid });

        var probe = function (name, p) {
          return req(p, { token: tok })
            .then(function (rows) { return { name: name, ok: true, rows: rows }; })
            .catch(function (e) { return { name: name, ok: false, msg: e.message }; });
        };

        return probe('读取自己的档案（profiles）',
          '/rest/v1/profiles?select=id,sid,name&id=eq.' + uid)
          .then(function (r) {
            if (r.ok) {
              var has = r.rows && r.rows.length;
              out.push({
                name: r.name, ok: !!has,
                msg: has ? ('学号 ' + r.rows[0].sid + ' / ' + (r.rows[0].name || '未填名字'))
                         : 'profiles 表里没有你的记录（写权限可能没配好）'
              });
            } else {
              out.push({ name: r.name, ok: false, msg: hintFor(r.msg) });
            }
            return probe('读取管理员名单（admins）', '/rest/v1/admins?select=user_id');
          })
          .then(function (r) {
            if (r.ok) {
              var me = (r.rows || []).some(function (a) { return a.user_id === uid; });
              out.push({
                name: r.name, ok: true,
                msg: me ? '你是管理员，可以使用管理后台' : '不是管理员（想当管理员看部署说明 2.7）'
              });
            } else {
              out.push({ name: r.name, ok: false, msg: hintFor(r.msg) });
            }
            // 写一次自己的当日汇总
            return self.sync().then(function (ok) {
              out.push({
                name: '上报今日学习数据（daily_stats）', ok: !!ok,
                msg: ok ? '写入成功' : '写入失败，检查 daily_stats 的 GRANT 与策略'
              });
            });
          })
          .then(function () { return out; });
      }).catch(function (e) {
        out.push({ name: '连接云端', ok: false, msg: hintFor(e.message) });
        return out;
      });
    }
  };

  global.Cloud = Cloud;
})(window);
