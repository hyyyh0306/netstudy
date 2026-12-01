/* =========================================================
 *  配置区 —— 只需要改这个文件
 * =========================================================
 *  1) 想立刻给同学用：什么都不用改，直接上传部署即可。
 *     此时 App 完全离线可用，进度存在每个人自己的手机里。
 *
 *  2) 想让「管理员看到 40 个人的进度」：按《上线部署教程》建好
 *     Supabase 项目后，把下面两项填进来（再重新上传一次即可）。
 *     supabaseUrl 形如  https://abcdefghijk.supabase.co
 *     supabaseAnonKey 是一长串 eyJ 开头的字符串
 *
 *  注意：这个 key 是公开密钥，可以放在前端，它是靠数据库规则
 *  （RLS）保护的。新版 Supabase 叫 publishable key（sb_publishable_ 开头），
 *  旧版叫 anon public（eyJ 开头）——两种都支持。
 *  千万不要填 secret key / service_role 那个密钥。
 * ======================================================= */
window.APP_CONFIG = {
  supabaseUrl: 'https://hvpttvfwqbwcozetjudr.supabase.co',            // 形如 https://abcdefghijk.supabase.co
  supabaseAnonKey: 'sb_publishable_4pLUdqi1aEn2KjSBflTsSA_X5Oya8Te',        // sb_publishable_... 或 eyJhbGciOiJIUzI1NiIs...
  authDomain: 'netstudy.app', // 学号映射成邮箱用的后缀，建好后别改

  // ---- 班级信息（可自行修改）----
  className: '计算机网络',
  adminSid: '',               // 管理员学号（可选，建库时也会设一次）

  // ---- 版本号：每次发布新版改一次；设置页会显示，方便确认同学用的是不是新版 ----
  version: '2026.06.05-1',

  // ---- 考试倒计时（填考试日期，留空则隐藏）----
  examDate: '',               // 格式 2026-01-10

  // ---- 每日目标 ----
  dailyGoalQuiz: 20,          // 每天刷多少道碎片题
  dailyGoalCards: 15          // 每天背多少张卡
};
