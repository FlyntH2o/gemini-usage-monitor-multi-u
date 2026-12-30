// ==UserScript==
// @name           Gemini Usage Monitor (Multi-Account)
// @name:zh-CN     Gemini Usage Monitor (Multi-Account)
// @name:zh-TW     Gemini Usage Monitor (Multi-Account)
// @name:en        Gemini Usage Monitor (Multi-Account)
// @name:es        Gemini Usage Monitor (Multi-Account)
// @name:ja        Gemini Usage Monitor (Multi-Account)
// @name:ko        Gemini Usage Monitor (Multi-Account)
// @name:fr        Gemini Usage Monitor (Multi-Account)
// @name:de        Gemini Usage Monitor (Multi-Account)
// @name:pt        Gemini Usage Monitor (Multi-Account)
// @name:ru        Gemini Usage Monitor (Multi-Account)
// @namespace      custom-multi-account-fork
// @version        1.1.1-alpha.2
// @description    Show independent 5-hour and weekly usage limits and reset countdowns for each account below the Gemini input in native flat style.
// @description:zh-CN 在 Gemini 输入框下方以原生扁平极简风格显示各账号独立的 5 小时与每周用量限额及重置倒计时。
// @description:zh-TW 在 Gemini 輸入框下方以原生扁平極簡風格顯示各帳號獨立的 5 小時與每週用量限額及重設倒數。
// @description:en Show independent 5-hour and weekly usage limits and reset countdowns for each account below the Gemini input in native flat style.
// @description:es Muestra los límites de uso de 5 horas y semanales y sus cuentas regresivas por cuenta bajo el cuadro de Gemini en estilo plano nativo.
// @description:ja Gemini の入力欄の下に、アカウントごとの 5 時間・週間の使用量上限とリセットまでの時間をフラットなデザインで表示します。
// @description:ko Gemini 입력창 아래에 계정별 5시간 및 주간 사용량 한도와 초기화 남은 시간을 깔끔한 기본 스타일로 표시합니다.
// @description:fr Affiche sous le champ Gemini les limites de 5 heures et hebdomadaires et les comptes à rebours propres à chaque compte dans un style plat natif.
// @description:de Zeigt unter dem Gemini-Eingabefeld die separaten 5-Stunden- und Wochenlimits samt Countdown je Konto im schlichten nativen Stil an.
// @description:pt Mostra abaixo do campo do Gemini os limites de 5 horas e semanais e as contagens regressivas de cada conta no estilo plano nativo.
// @description:ru Показывает под полем Gemini лимиты за 5 часов и неделю и отсчёт до сброса для каждого аккаунта в лаконичном стандартном стиле.
// @author         FlyntH2o
// @homepageURL    https://github.com/FlyntH2o/gemini-usage-monitor-multi-u
// @supportURL     https://github.com/FlyntH2o/gemini-usage-monitor-multi-u/issues
// @downloadURL    https://raw.githubusercontent.com/FlyntH2o/gemini-usage-monitor-multi-u/main/gemini_usage_monitor_multi_u.user.js
// @updateURL      https://raw.githubusercontent.com/FlyntH2o/gemini-usage-monitor-multi-u/main/gemini_usage_monitor_multi_u.user.js
// @match          https://gemini.google.com/*
// @run-at         document-end
// @grant          GM_setValue
// @grant          GM_getValue
// @grant          GM_addValueChangeListener
// @grant          GM_removeValueChangeListener
// @grant          GM_notification
// @grant          window.focus
// @grant          window.close
// @license        MIT
// ==/UserScript==

/*
 * Based on Gemini-HUD-Limit-Monitor by ZeroCool22 (MIT License)
 * Fork: Gemini Usage Monitor by Zaazu (MIT)
 * Original: Gemini-HUD-Limit-Monitor by ZeroCool22 (MIT)
 *
 * 1.1.1-alpha.2 模块目录（零构建依赖、纯原生 DOM/SVG + 开放式 Shadow DOM）：
 *   1. 常量配置与脚本元数据
 *   2. 通用工具、时间解析、SVG 图标与十语种文案
 *   3. 用量数据抓取、防回退校验与跨标签同步
 *   4. 真实头像提取与纯净昵称清洗
 *   5. 唯一统一 Shadow DOM 样式表（原生跟随/Pro 辉光双质感、单层渐变与两档残影动效）
 *   6. 底部整颗胶囊水位条、数字滚动、剩余扣血/已用推进两套动效与悬停耗额估算
 *   7. 统一账号与额度浮层（纯 SVG 顶栏、胶囊/圆环进度、双层模型/思考锁定与设置）
 *   8. 页面容器观察、录音 Pro 流体光效、标题打钩抗覆盖与后台通知降级、SPA 监听与生命周期
 */

(function () {
  'use strict';

  // 模块一：常量配置与脚本元数据

  const LOG_TAG = '[GMH]';
  const FALLBACK_VERSION = '1.1.1-alpha.2';
  const VERSION =
    (typeof GM_info !== 'undefined' && GM_info.script && GM_info.script.version) ||
    FALLBACK_VERSION;

  const DEFAULT_SLOTS = ['u0', 'u1', 'u2', 'u3'];
  const SLOT_PATTERN = /^u(?:0|[1-9]\d{0,5})$/;
  const accountMatch = location.pathname.match(/^\/u\/(\d+)(?:\/|$)/);
  const currentSlot = accountMatch ? 'u' + accountMatch[1] : 'default';
  const canonicalSlot = (slot) => (slot === 'default' || !slot ? 'u0' : slot);
  const usagePath = accountMatch ? '/u/' + accountMatch[1] + '/usage' : '/usage';

  // 存储键沿用旧版键名，确保无缝继承各槽位历史用量、头像昵称与账号池偏好
  const LOCAL_STORAGE_KEY = currentSlot + ':gmh-state-v2';
  const BURN_STORAGE_KEY = currentSlot + ':gmh-burn-v1';
  const GM_STORAGE_KEY = currentSlot + ':gmh-latest-v1';
  const PROFILE_KEY_SUFFIX = ':gmh-profile-v32';
  const PREFERENCES_KEY = 'gmh:workspace:2';
  const BG_TAB_PARAM = 'gmh_bg';

  // 刷新与防抖时间常量（毫秒/分钟）
  const REFRESH_INTERVAL_MIN = 5;
  const FRESH_CACHE_MARGIN_MS = 10000;
  const FETCH_TIMEOUT_MS = 8000;
  const USAGE_PAGE_SCRAPE_MS = 3000;
  const INITIAL_FETCH_DELAY_MS = 2500;
  const POST_SEND_SETTLE_MS = 4000;
  const AUTO_COOLDOWN_MS = 15000;
  const COUNTDOWN_TICK_MS = 30000;
  const RESET_REFRESH_COOLDOWN_MS = 60000;
  const AUTO_POOL_FETCH_COOLDOWN_MS = 45000;
  const SAME_WINDOW_TOLERANCE_MS = 10 * 60 * 1000;

  const DONE_NOTIFY_COOLDOWN_MS = 3000;
  const TITLE_DONE_PREFIX = '✓ ';

  // 同重置窗口悬停单轮耗额与剩余轮数估算采样参数
  const MIN_BURN_SAMPLES = 2;
  const MAX_BURN_SAMPLES = 8;
  const MAX_SINGLE_TURN_DELTA_PCT = 35;

  // 界面主题、列表样式与两套窄羽化动效时间参数（提速版：扣血快切 + 残影停留 + 干脆收拢）
  const VALID_CAPSULE_THEMES = ['native', 'proglow'];
  const VALID_LIST_STYLES = ['capsule', 'ring'];
  const VALID_DELTA_STYLES = ['soft', 'damage'];
  const VALID_GLOW_COLORS = ['blue', 'red', 'yellow', 'green'];
  const VALID_SETTINGS_TABS = ['appearance', 'glow', 'features', 'accounts'];
  const INPUT_BLUR_MIN = 0;
  const INPUT_BLUR_MAX = 48;
  const INPUT_BLUR_STEP = 4;
  const INPUT_BLUR_DEFAULT = 28;
  const INPUT_FEATHER_MIN = 0;
  const INPUT_FEATHER_MAX = 100;
  const INPUT_FEATHER_STEP = 10;
  const INPUT_FEATHER_DEFAULT = 70;
  const GLOW_COLOR_PRESETS = {
    blue: {
      rgb: '66, 133, 244',
      rimRgb: '114, 173, 255',
      borderRgb: '170, 206, 255',
      switchBg: 'rgba(66, 133, 244, 0.72)',
      switchBorder: 'rgba(170, 206, 255, 0.32)',
      dotHex: '#4285F4',
      textLight: '#0B57D0',
      alpha: 0.25,
    },
    red: {
      rgb: '234, 67, 53',
      rimRgb: '244, 138, 128',
      borderRgb: '255, 178, 170',
      switchBg: 'rgba(218, 72, 60, 0.72)',
      switchBorder: 'rgba(255, 178, 170, 0.32)',
      dotHex: '#EA4335',
      textLight: '#C5221F',
      alpha: 0.22,
    },
    yellow: {
      rgb: '251, 188, 4',
      rimRgb: '253, 214, 114',
      borderRgb: '255, 224, 146',
      switchBg: 'rgba(220, 164, 18, 0.74)',
      switchBorder: 'rgba(255, 224, 146, 0.34)',
      dotHex: '#FBBC04',
      textLight: '#9A6700',
      alpha: 0.2,
    },
    green: {
      rgb: '52, 168, 83',
      rimRgb: '118, 212, 144',
      borderRgb: '156, 232, 178',
      switchBg: 'rgba(52, 168, 83, 0.72)',
      switchBorder: 'rgba(156, 232, 178, 0.32)',
      dotHex: '#34A853',
      textLight: '#137333',
      alpha: 0.22,
    },
  };

  // Millisecond units keep all five steppers exact at both ends.
  const timings = [
    ['barMs', ("uiBarSpeed"), 100, 2000, 50, 200],
    ['pauseMs', ("uiTrailDelay"), 100, 1000, 100, 300],
    ['collapseMs', ("uiTrailFade"), 100, 1000, 100, 400],
    ['digitMs', ("uiDigitSpeed"), 100, 500, 50, 150],
    ['badgeMs', ("uiHintDuration"), 500, 15000, 500, 1500],
  ];
  function normalizedTimings(saved) {
    const values = {};
    for (const [key, , min, max, step, fallback] of timings) {
      const ms = Number(saved[key]);
      values[key] = ms > 0 ? clamp(Math.round(ms / step) * step, min, max) : fallback;
    }
    return values;
  }
  const REFRESH_RIPPLE_HOLD_MS = 620;

  // 语义色标分层阈值（按实际剩余额度百分比划分：<=40% 中度消耗，<=20% 低余量预警，0% 已满）
  const MODERATE_REMAINING_THRESHOLD = 40;
  const LOW_REMAINING_THRESHOLD = 20;

  const isBgTab = new URLSearchParams(location.search).has(BG_TAB_PARAM);
  let isTopWindow = true;
  try {
    isTopWindow = window.top === window;
  } catch (_) {
    isTopWindow = false;
  }

  // 仅在 Gemini 顶层页面运行，避免在嵌入 iframe 或其他域名下执行
  if (!isTopWindow || location.hostname !== 'gemini.google.com') return;

  /** 运行时控制台日志（失败静默）。 */
  function logInfo(...args) {
    try {
      console.log(LOG_TAG, ...args);
    } catch (_) {
      // 忽略控制台不可用情况
    }
  }

  logInfo('started (' + VERSION + ') on ' + location.pathname);

  /** 当前槽位用量状态 */
  const usageState = {
    cur: null,
    curReset: null,
    curResetAt: null,
    week: null,
    weekReset: null,
    weekResetAt: null,
    updated: null,
    at: null,
    source: null,
    lang: null,
  };

  // 图表偏好以整数百分比或像素存储；多号的初值 28% 独立于步长，读回不取整到 30%。
  const chartControls = [
    ['chartFillTopAlpha', ("uiSingleFillOpacity"), 0, 85, 5, 50, '%'],
    ['chartMultiFillAlpha', ("uiGroupFillOpacity"), 0, 65, 5, 28, '%'],
    ['chartFillFadeStop', ("uiFillDepth"), 30, 100, 5, 85, '%'],
    ['chartFillVivid', ("uiSaturation"), 60, 180, 10, 130, '%'],
    ['chartBtnInsetPx', ("uiLineButtonInset"), 0, 32, 2, 14, 'px'],
  ];
  function chartPreferences(source = {}) {
    const values = {};
    for (const [key, , min, max, , initial] of chartControls) {
      const value = source?.[key];
      values[key] = Number.isFinite(value) ? clamp(Math.round(value), min, max) : initial;
    }
    return values;
  }

  const CHART_HOUR_STEPS = [0.5, 1, 2, 3, 4, 5, 6, 8, 12, 24];
  const VALID_CHART_RANGE_MODES = ['cycle5h', 'hours', 'today', 'all'];
  function normalizeChartHours(raw) {
    const n = Number(raw);
    if (!Number.isFinite(n) || n <= 0) return 4;
    let best = CHART_HOUR_STEPS[0];
    let diff = Math.abs(n - best);
    for (const s of CHART_HOUR_STEPS) {
      const d = Math.abs(n - s);
      if (d < diff) { best = s; diff = d; }
    }
    return best;
  }
  function normalizeChartRangeMode(raw) {
    return VALID_CHART_RANGE_MODES.includes(raw) ? raw : 'hours';
  }
  function formatChartHoursLabel(h) {
    return h < 1 ? Math.round(h * 60) + 'm' : h + 'h';
  }

  /** 全局偏好：口径、排序、界面主题、列表样式、周重置常驻（默认关防截断）与悬停详情、动效样式与停留秒数、提醒与账号池 */
  const DEFAULT_PREFERENCES = {
    language: 'auto',
    ...chartPreferences(),
    displayMode: 'used',
    sortMode: 'smart',
    capsuleTheme: 'native', avatarFrame:'blue',
    listStyle: 'capsule',
    showWeeklyReset: false,
    hideWeekly: false,
    hoverExpandDetails: true,
    chartType: 'line',
    chartHours: 4,
    chartRangeMode: 'hours',
    syncInputPro: true,
    glowColor: 'blue',
    inputBlurPx: INPUT_BLUR_DEFAULT,
    inputFeather: INPUT_FEATHER_DEFAULT,
    cleanExternalLinks: true,
    settingsTab: 'accounts',
    ctrlEnterSend: false,
    lockNewChat: false, lockShortcut:'Alt+1', highShortcut:'Alt+2',
    chatTarget:{model:"",thinking:"",tools:[]},
    highTarget:{model:"",thinking:"",tools:[]},
    highGlowEnabled: true,
    voiceFluidGlow: true,

    deltaStyle: 'soft',
    notifyOnDone: true,
    accountPool: [...DEFAULT_SLOTS],
    slotColors: {},
  };

  // 模块二：通用工具、时间解析与十语种文案

  const I18N = {
    "zh": {
      "session": "会话",
      "weekly": "每周",
      "usedSuffix": "已用",
      "usedWord": "已用",
      "remainingWord": "剩余",
      "usedBasis": "已用额度",
      "remainingBasis": "剩余额度",
      "seen": "查看于",
      "refreshTitle": "立即刷新",
      "loading": "正在加载使用限额…",
      "updatedNow": "刚刚更新",
      "resetsAt": "重置时间：{time}",
      "resetsOn": "重置日期：{day} {time}",
      "glowColor": "光效颜色",
      "glowBlue": "蓝",
      "glowRed": "红",
      "glowYellow": "黄",
      "glowGreen": "绿",
      "inputBlur": "输入框模糊度",
      "inputFeather": "光效羽化",
      "tabAppearance": "外观样式",
      "tabGlowInput": "光效与输入框",
      "tabFeatures": "功能与交互",
      "tabAccounts": "账号池",
      "displayModeTitle": "用量显示口径",
      "cleanLinksTitle": "外链直达",
      "cleanLinksDesc": "去除跳转中转壳，直接打开与复制真实链接",
      "uiBarSpeed": "进度条速度",
      "uiTrailDelay": "残影停留",
      "uiTrailFade": "残影收拢",
      "uiDigitSpeed": "数字滚动速度",
      "uiHintDuration": "提示停留",
      "uiSingleFillOpacity": "单号幕布透明度",
      "uiGroupFillOpacity": "多号幕布透明度",
      "uiFillDepth": "幕布垂落深度",
      "uiSaturation": "幕布色彩鲜艳度",
      "uiLineButtonInset": "折线按钮内缩距离",
      "uiHigh": "高",
      "uiMedium": "中",
      "uiLow": "低",
      "uiPurple": "紫",
      "uiCyan": "青",
      "uiOrange": "橙",
      "uiGray": "灰",
      "uiRecordedUsage": "保留期内累计消耗",
      "uiUpTo500RecordsPer": "最近 30 天内每号最多 500 条。每次观测到额度上涨计一轮，两池同步上涨只计一次。",
      "uiAccount": "账号",
      "ui5H": "5 小时",
      "uiTurns": "轮次",
      "uiThisAccount": "本号",
      "uiTotal": "合计",
      "ui5HSession": "5 小时会话",
      "uiWeeklyQuota": "每周额度",
      "uiHistory": "使用历史",
      "uiHistoryStartsWithTheNext": "暂无记录。下次成功读取额度时开始记录。",
      "uiLast": "近",
      "uiTimeRange": "历史时间范围",
      "ui5HCycle": "5h 轮次",
      "uiToday": "今日",
      "uiAll": "全部",
      "uiChartType": "图表类型",
      "uiLine": "折线",
      "uiBars": "柱状",
      "uiPrevious5HCycle": "上一 5h 轮次",
      "uiNext5HCycle": "下一 5h 轮次",
      "uiRestore": "还原",
      "uiEnlarge": "放大视图",
      "uiTurn0": "第 {0} 轮",
      "uiScrollToAdjust": "滚轮调节",
      "uiShowMore": "展开更多",
      "uiCollapse": "收起",
      "uiNoDataZoomOrChange": "当前时间段暂无记录，可滚轮放大或切换周期。",
      "uiExport": "导出",
      "uiClearAll": "清空全部",
      "uiClearAccount": "清空本号",
      "uiPermanentlyDeleteHistoryFor0": "确定清空 {0} 的历史额度记录？此操作无法撤销。",
      "uiMultiple": "多号",
      "uiSingle": "单号",
      "uiViewHistory": "查看额度历史",
      "uiShowAccountDetails": "点击展开多号详情",
      "uiCheckGeminiRetryIn0": "验证或限流保护中 · 约 {0} 分钟后可刷新，请在官网核验",
      "uiRequestFailed": "请求失败",
      "uiWrongAccountPathCheckSignin": "账号路径不符，请检查登录状态",
      "uiNoValidQuota": "未读到有效额度",
      "uiNoChangeInTwoChecks": "回复完成后连续两次额度未变化",
      "uiQuotaRequestTimedOut": "读取额度超时",
      "uiNetworkOrParsingError": "网络或额度解析失败",
      "uiQuotaRequestIncomplete": "额度请求未完成",
      "ui0TurnsLeft": "约剩 {0} 轮",
      "uiTooFewSamplesUsingWindow": "样本不足，暂按窗口均值",
      "ui0turn12Samples": "近期约 {0}%/轮 · {1}（基于 {2} 次增量）",
      "uiRefresh": "刷新",
      "uiRefreshVisibleAccounts": "刷新全部已显示账号",
      "uiRefreshed": "已刷新",
      "uiSettings": "管理与设置",
      "uiAccountsLimits": "账号与额度",
      "uiRemainingShowUsed": "当前口径：剩余额度（点击切换为已用额度）",
      "uiUsedShowRemaining": "当前口径：已用额度（点击切换为剩余额度）",
      "uiBackToAccounts": "返回账号与额度列表",
      "uiAwaitingQuota": "待读取额度",
      "uiUntilReset": "重置",
      "uiLimitReached": "额度已满",
      "uiundefinedRefreshDue": "↻ 已到点待刷新",
      "uiUntilAvailable": "后恢复",
      "uiLowQuota": "余量不足",
      "uiNoReading": "暂无读数",
      "uiReset": "重置",
      "uiCurrent": "当前",
      "uiInUse": "当前使用中",
      "ui5HLimit": "5h满",
      "uiWeeklyLimit": "周满",
      "uiTimeUnknown": "暂无时间点",
      "uiNotSynced": "尚未同步",
      "uiNeed2Increases": "待累积 ≥2 次对话增量",
      "uiSessionReset": "会话重置",
      "uiWeeklyReset": "每周重置",
      "uiLastSync": "上次同步",
      "uiPerTurn": "单轮估算",
      "uiAllAccountsHiddenEnableThem": "当前已隐藏全部账号，请点击右上角设置按钮开启显示。",
      "uiSortAccounts": "账号排序",
      "uiSmart": "智能",
      "uiEarliestResetFirstWith10": "优先推荐余量 ≥10% 且最快重置的账号；已用 >90% 的低余量与已满账号沉底",
      "uiManual": "顺序",
      "uiUseDragOrderFromAccounts": "按账号管理中的手动拖动顺序排列",
      "uiPriority": "优先级",
      "uiAccounts": "账号管理",
      "uiSettingsSections": "设置板块",
      "uiDecrease": "减少",
      "uiIncrease": "增加",
      "uiAppearance": "样式与显示",
      "uiTheme": "界面主题",
      "uiNative": "原生跟随",
      "uiMatchGeminiTheme": "跟随 Gemini 明暗主题",
      "uiProGlow": "Pro 辉光",
      "uiFrostedGlassInLightAnd": "跟随页面明暗的毛玻璃",
      "uiAvatarFrame": "头像框样式",
      "uiFourColors": "四色框",
      "uiListStyle": "列表样式",
      "uiPills": "胶囊",
      "uiRings": "圆环",
      "uiAlwaysShowWeeklyReset": "常驻显示周重置时间",
      "uiShowBothCountdownsInEach": "在账号行内同时并列展示会话与每周倒计时",
      "uiHideWeeklyQuota": "精简隐藏每周额度",
      "uiHideWeeklyBarAndColumn": "隐藏底栏每周胶囊与账号面板每周列，后台统计与导出照常记录",
      "uiDetailsOnHover": "悬停展开详细信息",
      "uiShowResetTimesAndPerturn": "悬停账号行平滑展开具体重置时间点与单轮估算",
      "uiChartAndLayout": "图表与布局微调",
      "uiRestoreDefaults": "恢复默认",
      "uiResetChartAndLayout": "恢复图表与布局默认值",
      "uiBarAnimation": "进度条动效",
      "uiAnimationStyle": "动效样式",
      "uiNormal": "正常",
      "uiGrayTrailPausesThenShrinks": "灰色变化段停留后柔和收拢",
      "uiHealthBar": "血条",
      "uiRedTrailPausesThenShrinks": "淡红变化段停留后柔和收拢",
      "uiPreviewDecreasingBalance": "试播当前动效（剩余扣血）",
      "uiPreviewRisingUsage": "试播当前动效（已用涨额）",
      "uiPreview": "试播",
      "uiInputAndProEffects": "输入框与 Pro 光效",
      "uiSwitchToProGlowTo": "当前为原生跟随主题，切至「Pro 辉光」后立即生效。",
      "uiProInputStyle": "输入框同步 Pro 样式",
      "uiMatchGlassAndLowerGlow": "Pro 辉光模式下同步明暗玻璃与底部光效",
      "uiVoiceEffects": "语音输入光效",
      "uiProRecordingWaves": "录音 Pro 流体光效",
      "uiReplaceTheWaveformWithBlue": "语音输入时，用冷蓝靛紫光波替换原生波形",
      "uiPreviewWavesFor35S": "在输入区试播 3.5 秒横向光波",
      "uiPreviewGlow": "试播光效",
      "uiDisplayAndInteraction": "显示与交互",
      "uiSendWithCtrlEnter": "Ctrl+Enter 发送",
      "uiEnterAddsALineCtrlEnter": "开启后普通回车换行，Ctrl+Enter 发送",
      "uiNotifications": "提醒与通知",
      "uiBackgroundReplyAlert": "后台回复完成提醒",
      "uiWhenAwayClickTheAlert": "切到其他标签或软件时推送通知，点击直接跳回",
      "uiTestNotification": "测试通知",
      "uiTestSystemNotificationsNow": "立即测试系统通知通道",
      "uiTestingNotifications": "正在测试通知通道…",
      "uiClickToReturnToThis": "点击可跳回当前标签页",
      "uiModelAndReasoningLock": "模型与思考等级锁定",
      "uiDragAccountsToReorderPriority": "直接上下拖动账号卡片即可调整优先级顺序。",
      "uiAccountIndexEg4": "账号序号（如 4）",
      "uiNewAccountIndex": "新增账号序号",
      "uiAdd": "添加",
      "uiEnterAValidIndexEg": "请输入合法的浏览器账号序号（如 4）。",
      "uiAccountAlreadyListed": "该账号已在列表中。",
      "uiCurrentAccount": "当前所在账号",
      "uiPath": "路径",
      "uiChartColor": "图表颜色",
      "uiSetChartAndHistoryMarker": "自定义图表与历史圆点颜色",
      "uiChooseColor": "颜色选择",
      "uiViewQuota": "查看额度",
      "uiRemove": "移除",
      "uiRefreshingAccounts": "正在刷新已启用账号…",
      "uiSomeAccountsAreOutOf": "部分账号未更新",
      "uiSomeUpdatesFailedTryLater": "部分账号刷新失败，请稍后再试",
      "uiClose": "关闭",
      "uiCustomModel": "自定义模型",
      "uiNoListTypeManually": "暂无列表，可手动填写",
      "uiLevelsFound": "已检测档位",
      "uiPageModels": "页面模型",
      "uiScanStopped": "已停止扫描",
      "uiNoMenuTypeManually": "未发现模型菜单，仍可手动填写",
      "uiNoAvailableModels": "未识别到可用模型",
      "uiModelsFound": "检测到模型数",
      "uiScanIncompleteTypeManually": "扫描未完成，仍可手动填写",
      "uiEitherPresetIsValid": "匹配任一预设视为正常",
      "uiRecordShortcut": "点击录制",
      "uiShortcutAlreadyUsedPickAnother": "与另一预设冲突，请更换",
      "uiCancelRecording": "取消录制",
      "uiPressKeysEscCancels": "请按组合键 · Esc 取消",
      "uiKey": "键",
      "uiCheckAndSwitchTwoPresets": "双预设核对与快捷切换",
      "uiStarsForHighReasoning": "高思考模型星光外观",
      "uiTurningOffKeepsPurpleAnd": "关闭后去掉星点，仅保留紫色思考语义；不影响底栏进度条",
      "uiShortcut": "快捷键",
      "uiLeaveBlankForOneModel": "可留空只锁 1 个模型",
      "uiModelName": "模型名称",
      "uiRescan": "重新扫描",
      "uiModel": "模型",
      "uiReasoningLevel": "思考等级",
      "uiUnlocked": "不锁",
      "uiUseCurrent": "捕获当前",
      "uiTestNow": "立即试跑",
      "uiClear": "清除",
      "uiCannotLock": "禁止锁定",
      "uiSet": "已设",
      "uiNotSet": "尚未设置",
      "uiChooseASpecificModelAuto": "禁止锁定「自动 / Auto」，请选择具体模型",
      "uiReadingModelMenu": "正在读取模型菜单…",
      "uiCaptured": "已捕获",
      "uiSetAModelFirst": "请先设置模型再试跑",
      "uiTestingSwitch": "正在试跑对齐…",
      "uiTestPassed": "试跑成功",
      "uiTestIncomplete": "试跑未完成",
      "uiUnknownCause": "未知原因",
      "uiCleared": "已清除",
      "uiModelButtonMissing": "未找到模型切换按钮",
      "uiModelButtonUnavailable": "模型切换按钮当前不可用",
      "uiCancelledOrUserTookOver": "对齐被取消或用户已接管",
      "uiModelMenuDidNotOpen": "点击模型切换按钮后未弹出菜单",
      "uiModelMissing": "一级菜单未找到模型",
      "uiModelNotAppliedYet": "模型尚未生效",
      "uiModelSwitchPending": "模型切换尚未稳定",
      "uiCannotReopenModelMenu": "切换模型后重开一级菜单失败",
      "uiReasoningMenuMissing": "菜单中未找到「思考等级」子菜单入口",
      "uiCannotOpenReasoningSubmenu": "未能展开「思考等级」二级菜单",
      "uiLevelMissing": "二级菜单未找到思考等级",
      "uiLevelNotAppliedYet": "思考等级尚未生效",
      "uiSwitchStopped": "对齐已停止",
      "uiToolUnavailable": "未找到或未能启用工具",
      "uiWrongAccountCheckTheCurrent": "账号未切到目标槽位，请核对当前账号",
      "uiSwitchIncomplete": "切换未完成",
      "uiScanningTestLater": "模型扫描中，请稍后试跑",
      "uiHighReasoning": "高思考模型",
      "uiMainModel": "常用模型",
      "uiPreset": "预设",
      "uiChatInputMissing": "当前页面未找到对话输入区",
      "uiSwitchManuallyOrWait": "请手动切换或等待当前操作完成",
      "uiChatUnavailableOrUserTook": "当前对话不可用或用户已接管",
      "uiPageChangedSwitchInterrupted": "页面结构变动导致对齐中断",
      "uiModelOutsidePresets": "当前模型不在预设内",
      "uiSwitchWith": "切换快捷键",
      "uiExtensionAlertFailed": "扩展通知失败",
      "uiSentViaExtension": "已通过扩展通道发出通知",
      "uiUnknownError": "未知错误",
      "uiExtensionAlertsUnavailable": "扩展通知不可用",
      "uiNotificationFailed": "通知失败",
      "uiBrowserNotificationsUnsupported": "浏览器不支持原生通知",
      "uiSentViaBrowser": "已降级通过浏览器原生通知发出通知",
      "uiBrowserError": "原生通知异常",
      "uiBlockedByBrowser": "站点通知权限已被浏览器拒绝",
      "uiClickTestNotificationToGrant": "点击「测试通知」授权",
      "uiGeminiReplyReady": "Gemini 回复已完成",
      "uiClickToView": "点击返回查看",
      "uiFinishRecordingBeforePreviewing": "正在录音，结束后再试播",
      "uiNoVisibleWaveformOrEditor": "未找到可见的语音波形或文字编辑区",
      "uiLanguage": "界面语言",
      "uiAutoPageOrSystem": "自动（页面或系统）",
      "sampleAction": "预览示例",
      "sampleTitle": "示例预览",
      "sampleExit": "返回实测",
      "sampleBase": "基线",
      "sampleReset": "重置"
    },
    "zh-TW": {
      "session": "工作階段",
      "weekly": "每週",
      "usedSuffix": "已用",
      "usedWord": "已用",
      "remainingWord": "剩餘",
      "usedBasis": "已用額度",
      "remainingBasis": "剩餘額度",
      "seen": "查看於",
      "refreshTitle": "立即重新整理",
      "loading": "正在載入用量限制…",
      "updatedNow": "剛剛更新",
      "resetsAt": "重設時間：{time}",
      "resetsOn": "重設日期：{day} {time}",
      "glowColor": "光效顏色",
      "glowBlue": "藍",
      "glowRed": "紅",
      "glowYellow": "黃",
      "glowGreen": "綠",
      "inputBlur": "輸入框模糊度",
      "inputFeather": "光效羽化",
      "tabAppearance": "外觀樣式",
      "tabGlowInput": "光效與輸入框",
      "tabFeatures": "功能與互動",
      "tabAccounts": "帳號池",
      "displayModeTitle": "用量顯示口徑",
      "cleanLinksTitle": "外連直達",
      "cleanLinksDesc": "移除跳轉中繼，直接開啟與複製真實連結",
      "uiBarSpeed": "進度條速度",
      "uiTrailDelay": "殘影停留",
      "uiTrailFade": "殘影收攏",
      "uiDigitSpeed": "數字滾動速度",
      "uiHintDuration": "提示停留",
      "uiSingleFillOpacity": "單號幕布透明度",
      "uiGroupFillOpacity": "多號幕布透明度",
      "uiFillDepth": "幕布垂落深度",
      "uiSaturation": "幕布色彩鮮艷度",
      "uiLineButtonInset": "折線按鈕內縮距離",
      "uiHigh": "高",
      "uiMedium": "中",
      "uiLow": "低",
      "uiPurple": "紫",
      "uiCyan": "青",
      "uiOrange": "橙",
      "uiGray": "灰",
      "uiRecordedUsage": "保留期內累計消耗",
      "uiUpTo500RecordsPer": "最近 30 天內每號最多 500 條。每次觀測到額度上漲計一輪，兩池同步上漲只計一次。",
      "uiAccount": "帳號",
      "ui5H": "5 小時",
      "uiTurns": "輪次",
      "uiThisAccount": "本號",
      "uiTotal": "合計",
      "ui5HSession": "5 小時工作階段",
      "uiWeeklyQuota": "每週額度",
      "uiHistory": "使用歷史",
      "uiHistoryStartsWithTheNext": "暫無記錄。下次成功讀取額度時開始記錄。",
      "uiLast": "近",
      "uiTimeRange": "歷史時間範圍",
      "ui5HCycle": "5h 輪次",
      "uiToday": "今日",
      "uiAll": "全部",
      "uiChartType": "圖表類型",
      "uiLine": "折線",
      "uiBars": "柱狀",
      "uiPrevious5HCycle": "上一 5h 輪次",
      "uiNext5HCycle": "下一 5h 輪次",
      "uiRestore": "還原",
      "uiEnlarge": "放大視圖",
      "uiTurn0": "第 {0} 輪",
      "uiScrollToAdjust": "滾輪調節",
      "uiShowMore": "展開更多",
      "uiCollapse": "收起",
      "uiNoDataZoomOrChange": "目前時間段暫無記錄，可滾輪放大或切換週期。",
      "uiExport": "匯出",
      "uiClearAll": "清空全部",
      "uiClearAccount": "清空本號",
      "uiPermanentlyDeleteHistoryFor0": "確定清空 {0} 的歷史額度記錄？此操作無法撤銷。",
      "uiMultiple": "多號",
      "uiSingle": "單號",
      "uiViewHistory": "查看額度歷史",
      "uiShowAccountDetails": "點選展開多號詳情",
      "uiCheckGeminiRetryIn0": "驗證或限流保護中 · 約 {0} 分鐘後可重新整理，請在官網核驗",
      "uiRequestFailed": "請求失敗",
      "uiWrongAccountPathCheckSignin": "帳號路徑不符，請檢查登入狀態",
      "uiNoValidQuota": "未讀到有效額度",
      "uiNoChangeInTwoChecks": "回覆完成後連續兩次額度未變化",
      "uiQuotaRequestTimedOut": "讀取額度超時",
      "uiNetworkOrParsingError": "網路或額度解析失敗",
      "uiQuotaRequestIncomplete": "額度請求未完成",
      "ui0TurnsLeft": "約剩 {0} 輪",
      "uiTooFewSamplesUsingWindow": "樣本不足，暫按視窗均值",
      "ui0turn12Samples": "近期約 {0}%/輪 · {1}（基於 {2} 次增量）",
      "uiRefresh": "重新整理",
      "uiRefreshVisibleAccounts": "重新整理全部已顯示帳號",
      "uiRefreshed": "已重新整理",
      "uiSettings": "管理與設定",
      "uiAccountsLimits": "帳號與額度",
      "uiRemainingShowUsed": "目前口徑：剩餘額度（點選切換為已用額度）",
      "uiUsedShowRemaining": "目前口徑：已用額度（點選切換為剩餘額度）",
      "uiBackToAccounts": "返回帳號與額度清單",
      "uiAwaitingQuota": "待讀取額度",
      "uiUntilReset": "重設",
      "uiLimitReached": "額度已滿",
      "uiundefinedRefreshDue": "↻ 已到點待重新整理",
      "uiUntilAvailable": "後恢復",
      "uiLowQuota": "餘量不足",
      "uiNoReading": "暫無讀數",
      "uiReset": "重設",
      "uiCurrent": "目前",
      "uiInUse": "目前使用中",
      "ui5HLimit": "5h滿",
      "uiWeeklyLimit": "週滿",
      "uiTimeUnknown": "暫無時間點",
      "uiNotSynced": "尚未同步",
      "uiNeed2Increases": "待累積 ≥2 次對話增量",
      "uiSessionReset": "工作階段重設",
      "uiWeeklyReset": "每週重設",
      "uiLastSync": "上次同步",
      "uiPerTurn": "單輪估算",
      "uiAllAccountsHiddenEnableThem": "目前已隱藏全部帳號，請點選右上角設定按鈕開啟顯示。",
      "uiSortAccounts": "帳號排序",
      "uiSmart": "智慧",
      "uiEarliestResetFirstWith10": "優先推薦餘量 ≥10% 且最快重設的帳號；已用 >90% 的低餘量與已滿帳號沉底",
      "uiManual": "順序",
      "uiUseDragOrderFromAccounts": "按帳號管理中的手動拖曳順序排列",
      "uiPriority": "優先順序",
      "uiAccounts": "帳號管理",
      "uiSettingsSections": "設定板塊",
      "uiDecrease": "減少",
      "uiIncrease": "增加",
      "uiAppearance": "樣式與顯示",
      "uiTheme": "介面主題",
      "uiNative": "原生跟隨",
      "uiMatchGeminiTheme": "跟隨 Gemini 明暗主題",
      "uiProGlow": "Pro 輝光",
      "uiFrostedGlassInLightAnd": "跟隨頁面明暗的毛玻璃",
      "uiAvatarFrame": "頭像框樣式",
      "uiFourColors": "四色框",
      "uiListStyle": "清單樣式",
      "uiPills": "膠囊",
      "uiRings": "圓環",
      "uiAlwaysShowWeeklyReset": "常駐顯示週重設時間",
      "uiShowBothCountdownsInEach": "在帳號行內同時並列展示工作階段與每週倒數計時",
      "uiHideWeeklyQuota": "精簡隱藏每週額度",
      "uiHideWeeklyBarAndColumn": "隱藏底欄每週膠囊與帳號面板每週列，背景統計與匯出照常記錄",
      "uiDetailsOnHover": "懸停展開詳細資訊",
      "uiShowResetTimesAndPerturn": "懸停帳號行平滑展開具體重設時間點與單輪估算",
      "uiChartAndLayout": "圖表與版面微調",
      "uiRestoreDefaults": "還原預設值",
      "uiResetChartAndLayout": "恢復圖表與版面預設值",
      "uiBarAnimation": "進度條動效",
      "uiAnimationStyle": "動效樣式",
      "uiNormal": "正常",
      "uiGrayTrailPausesThenShrinks": "灰色變化段停留後柔和收攏",
      "uiHealthBar": "血條",
      "uiRedTrailPausesThenShrinks": "淡紅變化段停留後柔和收攏",
      "uiPreviewDecreasingBalance": "試播目前動效（剩餘扣血）",
      "uiPreviewRisingUsage": "試播目前動效（已用漲額）",
      "uiPreview": "試播",
      "uiInputAndProEffects": "輸入框與 Pro 光效",
      "uiSwitchToProGlowTo": "目前為原生跟隨主題，切至「Pro 輝光」後立即生效。",
      "uiProInputStyle": "輸入框同步 Pro 樣式",
      "uiMatchGlassAndLowerGlow": "Pro 輝光模式下同步明暗玻璃與底部光效",
      "uiVoiceEffects": "語音輸入光效",
      "uiProRecordingWaves": "錄音 Pro 流體光效",
      "uiReplaceTheWaveformWithBlue": "語音輸入時，用冷藍靛紫光波替換原生波形",
      "uiPreviewWavesFor35S": "在輸入區試播 3.5 秒橫向光波",
      "uiPreviewGlow": "試播光效",
      "uiDisplayAndInteraction": "顯示與互動",
      "uiSendWithCtrlEnter": "Ctrl+Enter 傳送",
      "uiEnterAddsALineCtrlEnter": "開啟後普通Enter換行，Ctrl+Enter 傳送",
      "uiNotifications": "提醒與通知",
      "uiBackgroundReplyAlert": "背景回覆完成提醒",
      "uiWhenAwayClickTheAlert": "切到其他分頁或軟體時推送通知，點選直接跳回",
      "uiTestNotification": "測試通知",
      "uiTestSystemNotificationsNow": "立即測試系統通知通道",
      "uiTestingNotifications": "正在測試通知通道…",
      "uiClickToReturnToThis": "點選可跳回目前分頁",
      "uiModelAndReasoningLock": "模型與思考等級鎖定",
      "uiDragAccountsToReorderPriority": "直接上下拖曳帳號卡片即可調整優先順序順序。",
      "uiAccountIndexEg4": "帳號序號（如 4）",
      "uiNewAccountIndex": "新增帳號序號",
      "uiAdd": "新增",
      "uiEnterAValidIndexEg": "請輸入合法的瀏覽器帳號序號（如 4）。",
      "uiAccountAlreadyListed": "該帳號已在清單中。",
      "uiCurrentAccount": "目前所在帳號",
      "uiPath": "路徑",
      "uiChartColor": "圖表顏色",
      "uiSetChartAndHistoryMarker": "自訂圖表與歷史圓點顏色",
      "uiChooseColor": "顏色選擇",
      "uiViewQuota": "查看額度",
      "uiRemove": "移除",
      "uiRefreshingAccounts": "正在重新整理已啟用帳號…",
      "uiSomeAccountsAreOutOf": "部分帳號未更新",
      "uiSomeUpdatesFailedTryLater": "部分帳號重新整理失敗，請稍後再試",
      "uiClose": "關閉",
      "uiCustomModel": "自訂模型",
      "uiNoListTypeManually": "暫無清單，可手動填寫",
      "uiLevelsFound": "已偵測檔位",
      "uiPageModels": "頁面模型",
      "uiScanStopped": "已停止掃描",
      "uiNoMenuTypeManually": "未發現模型選單，仍可手動填寫",
      "uiNoAvailableModels": "未識別到可用模型",
      "uiModelsFound": "偵測到模型數",
      "uiScanIncompleteTypeManually": "掃描未完成，仍可手動填寫",
      "uiEitherPresetIsValid": "匹配任一預設視為正常",
      "uiRecordShortcut": "點選錄製",
      "uiShortcutAlreadyUsedPickAnother": "與另一預設衝突，請更換",
      "uiCancelRecording": "取消錄製",
      "uiPressKeysEscCancels": "請按組合鍵 · Esc 取消",
      "uiKey": "鍵",
      "uiCheckAndSwitchTwoPresets": "雙預設核對與快捷切換",
      "uiStarsForHighReasoning": "高思考模型星光外觀",
      "uiTurningOffKeepsPurpleAnd": "關閉後去掉星點，僅保留紫色思考語義；不影響底欄進度條",
      "uiShortcut": "快捷鍵",
      "uiLeaveBlankForOneModel": "可留空只鎖 1 個模型",
      "uiModelName": "模型名稱",
      "uiRescan": "重新掃描",
      "uiModel": "模型",
      "uiReasoningLevel": "思考等級",
      "uiUnlocked": "不鎖",
      "uiUseCurrent": "捕獲目前",
      "uiTestNow": "立即試跑",
      "uiClear": "清除",
      "uiCannotLock": "禁止鎖定",
      "uiSet": "已設",
      "uiNotSet": "尚未設定",
      "uiChooseASpecificModelAuto": "禁止鎖定「自動 / Auto」，請選擇具體模型",
      "uiReadingModelMenu": "正在讀取模型選單…",
      "uiCaptured": "已捕獲",
      "uiSetAModelFirst": "請先設定模型再試跑",
      "uiTestingSwitch": "正在試跑對齊…",
      "uiTestPassed": "試跑成功",
      "uiTestIncomplete": "試跑未完成",
      "uiUnknownCause": "未知原因",
      "uiCleared": "已清除",
      "uiModelButtonMissing": "未找到模型切換按鈕",
      "uiModelButtonUnavailable": "模型切換按鈕目前不可用",
      "uiCancelledOrUserTookOver": "對齊被取消或使用者已接管",
      "uiModelMenuDidNotOpen": "點選模型切換按鈕後未彈出選單",
      "uiModelMissing": "一級選單未找到模型",
      "uiModelNotAppliedYet": "模型尚未生效",
      "uiModelSwitchPending": "模型切換尚未穩定",
      "uiCannotReopenModelMenu": "切換模型後重開一級選單失敗",
      "uiReasoningMenuMissing": "選單中未找到「思考等級」子選單入口",
      "uiCannotOpenReasoningSubmenu": "未能展開「思考等級」二級選單",
      "uiLevelMissing": "二級選單未找到思考等級",
      "uiLevelNotAppliedYet": "思考等級尚未生效",
      "uiSwitchStopped": "對齊已停止",
      "uiToolUnavailable": "未找到或未能啟用工具",
      "uiWrongAccountCheckTheCurrent": "帳號未切到目標槽位，請核對目前帳號",
      "uiSwitchIncomplete": "切換未完成",
      "uiScanningTestLater": "模型掃描中，請稍後試跑",
      "uiHighReasoning": "高思考模型",
      "uiMainModel": "常用模型",
      "uiPreset": "預設",
      "uiChatInputMissing": "目前頁面未找到對話輸入區",
      "uiSwitchManuallyOrWait": "請手動切換或等待目前操作完成",
      "uiChatUnavailableOrUserTook": "目前對話不可用或使用者已接管",
      "uiPageChangedSwitchInterrupted": "頁面結構變動導致對齊中斷",
      "uiModelOutsidePresets": "目前模型不在預設內",
      "uiSwitchWith": "切換快捷鍵",
      "uiExtensionAlertFailed": "擴充功能通知失敗",
      "uiSentViaExtension": "已通過擴充功能通道發出通知",
      "uiUnknownError": "未知錯誤",
      "uiExtensionAlertsUnavailable": "擴充功能通知不可用",
      "uiNotificationFailed": "通知失敗",
      "uiBrowserNotificationsUnsupported": "瀏覽器不支持原生通知",
      "uiSentViaBrowser": "已降級通過瀏覽器原生通知發出通知",
      "uiBrowserError": "原生通知異常",
      "uiBlockedByBrowser": "站點通知權限已被瀏覽器拒絕",
      "uiClickTestNotificationToGrant": "點選「測試通知」授權",
      "uiGeminiReplyReady": "Gemini 回覆已完成",
      "uiClickToView": "點選返回查看",
      "uiFinishRecordingBeforePreviewing": "正在錄音，結束後再試播",
      "uiNoVisibleWaveformOrEditor": "未找到可見的語音波形或文字編輯區",
      "uiLanguage": "介面語言",
      "uiAutoPageOrSystem": "自動（頁面或系統）",
      "sampleAction": "預覽範例",
      "sampleTitle": "範例預覽",
      "sampleExit": "返回實測",
      "sampleBase": "基準",
      "sampleReset": "重設"
    },
    "en": {
      "session": "Session",
      "weekly": "Weekly",
      "usedSuffix": "used",
      "usedWord": "Used",
      "remainingWord": "Left",
      "usedBasis": "Used quota",
      "remainingBasis": "Remaining quota",
      "seen": "seen",
      "refreshTitle": "Refresh now",
      "loading": "Loading usage limits…",
      "updatedNow": "Updated just now",
      "resetsAt": "Resets at {time}",
      "resetsOn": "Resets on {day} at {time}",
      "glowColor": "Glow color",
      "glowBlue": "Blue",
      "glowRed": "Red",
      "glowYellow": "Yellow",
      "glowGreen": "Green",
      "inputBlur": "Input blur",
      "inputFeather": "Glow feather",
      "tabAppearance": "Appearance",
      "tabGlowInput": "Glow & Input",
      "tabFeatures": "Features",
      "tabAccounts": "Accounts",
      "displayModeTitle": "Quota mode",
      "cleanLinksTitle": "Direct links",
      "cleanLinksDesc": "Strip redirect wrappers from external links",
      "uiBarSpeed": "Bar speed",
      "uiTrailDelay": "Trail delay",
      "uiTrailFade": "Trail fade",
      "uiDigitSpeed": "Digit speed",
      "uiHintDuration": "Hint duration",
      "uiSingleFillOpacity": "Single fill opacity",
      "uiGroupFillOpacity": "Group fill opacity",
      "uiFillDepth": "Fill depth",
      "uiSaturation": "Saturation",
      "uiLineButtonInset": "Line button inset",
      "uiHigh": "High",
      "uiMedium": "Medium",
      "uiLow": "Low",
      "uiPurple": "Purple",
      "uiCyan": "Cyan",
      "uiOrange": "Orange",
      "uiGray": "Gray",
      "uiRecordedUsage": "Recorded usage",
      "uiUpTo500RecordsPer": "Up to 500 records per account in 30 days. A rise in either or both meters counts as one turn.",
      "uiAccount": "Account",
      "ui5H": "5 h",
      "uiTurns": "Turns",
      "uiThisAccount": "This account",
      "uiTotal": "Total",
      "ui5HSession": "5 h session",
      "uiWeeklyQuota": "Weekly quota",
      "uiHistory": "History",
      "uiHistoryStartsWithTheNext": "History starts with the next successful reading.",
      "uiLast": "Last",
      "uiTimeRange": "Time range",
      "ui5HCycle": "5 h cycle",
      "uiToday": "Today",
      "uiAll": "All",
      "uiChartType": "Chart type",
      "uiLine": "Line",
      "uiBars": "Bars",
      "uiPrevious5HCycle": "Previous 5 h cycle",
      "uiNext5HCycle": "Next 5 h cycle",
      "uiRestore": "Restore",
      "uiEnlarge": "Enlarge",
      "uiTurn0": "Turn {0}",
      "uiScrollToAdjust": "Scroll to adjust",
      "uiShowMore": "Show more",
      "uiCollapse": "Collapse",
      "uiNoDataZoomOrChange": "No data. Zoom or change the range.",
      "uiExport": "Export",
      "uiClearAll": "Clear all",
      "uiClearAccount": "Clear account",
      "uiPermanentlyDeleteHistoryFor0": "Permanently delete history for {0}?",
      "uiMultiple": "Multiple",
      "uiSingle": "Single",
      "uiViewHistory": "View history",
      "uiShowAccountDetails": "Show account details",
      "uiCheckGeminiRetryIn0": "Check Gemini. Retry in ~{0} min after verification or rate limiting.",
      "uiRequestFailed": "Request failed",
      "uiWrongAccountPathCheckSignin": "Wrong account path. Check sign-in.",
      "uiNoValidQuota": "No valid quota",
      "uiNoChangeInTwoChecks": "No change in two checks after reply",
      "uiQuotaRequestTimedOut": "Quota request timed out",
      "uiNetworkOrParsingError": "Network or parsing error",
      "uiQuotaRequestIncomplete": "Quota request incomplete",
      "ui0TurnsLeft": "~{0} turns left",
      "uiTooFewSamplesUsingWindow": "Too few samples, using window mean",
      "ui0turn12Samples": "~{0}%/turn · {1} ({2} samples)",
      "uiRefresh": "Refresh",
      "uiRefreshVisibleAccounts": "Refresh visible accounts",
      "uiRefreshed": "Refreshed",
      "uiSettings": "Settings",
      "uiAccountsLimits": "Accounts & limits",
      "uiRemainingShowUsed": "Remaining · show used",
      "uiUsedShowRemaining": "Used · show remaining",
      "uiBackToAccounts": "Back to accounts",
      "uiAwaitingQuota": "Awaiting quota",
      "uiUntilReset": "until reset",
      "uiLimitReached": "Limit reached",
      "uiundefinedRefreshDue": "↻ Refresh due",
      "uiUntilAvailable": "until available",
      "uiLowQuota": "Low quota",
      "uiNoReading": "No reading",
      "uiReset": "Reset",
      "uiCurrent": "Current",
      "uiInUse": "In use",
      "ui5HLimit": "5 h limit",
      "uiWeeklyLimit": "Weekly limit",
      "uiTimeUnknown": "Time unknown",
      "uiNotSynced": "Not synced",
      "uiNeed2Increases": "Need ≥2 increases",
      "uiSessionReset": "Session reset",
      "uiWeeklyReset": "Weekly reset",
      "uiLastSync": "Last sync",
      "uiPerTurn": "Per turn",
      "uiAllAccountsHiddenEnableThem": "All accounts hidden. Enable them in Settings.",
      "uiSortAccounts": "Sort accounts",
      "uiSmart": "Smart",
      "uiEarliestResetFirstWith10": "Earliest reset first with ≥10% left, others last",
      "uiManual": "Manual",
      "uiUseDragOrderFromAccounts": "Use drag order from Accounts",
      "uiPriority": "Priority",
      "uiAccounts": "Accounts",
      "uiSettingsSections": "Settings sections",
      "uiDecrease": "Decrease",
      "uiIncrease": "Increase",
      "uiAppearance": "Appearance",
      "uiTheme": "Theme",
      "uiNative": "Native",
      "uiMatchGeminiTheme": "Match Gemini theme",
      "uiProGlow": "Pro glow",
      "uiFrostedGlassInLightAnd": "Frosted glass in light and dark",
      "uiAvatarFrame": "Avatar frame",
      "uiFourColors": "Four colors",
      "uiListStyle": "List style",
      "uiPills": "Pills",
      "uiRings": "Rings",
      "uiAlwaysShowWeeklyReset": "Always show weekly reset",
      "uiShowBothCountdownsInEach": "Show both countdowns in each row",
      "uiHideWeeklyQuota": "Hide weekly quota",
      "uiHideWeeklyBarAndColumn": "Hide weekly bar and column. Keep tracking and exports.",
      "uiDetailsOnHover": "Details on hover",
      "uiShowResetTimesAndPerturn": "Show reset times and per-turn estimates",
      "uiChartAndLayout": "Chart and layout",
      "uiRestoreDefaults": "Restore defaults",
      "uiResetChartAndLayout": "Reset chart and layout",
      "uiBarAnimation": "Bar animation",
      "uiAnimationStyle": "Animation style",
      "uiNormal": "Normal",
      "uiGrayTrailPausesThenShrinks": "Gray trail pauses then shrinks",
      "uiHealthBar": "Health bar",
      "uiRedTrailPausesThenShrinks": "Red trail pauses then shrinks",
      "uiPreviewDecreasingBalance": "Preview decreasing balance",
      "uiPreviewRisingUsage": "Preview rising usage",
      "uiPreview": "Preview",
      "uiInputAndProEffects": "Input and Pro effects",
      "uiSwitchToProGlowTo": "Switch to Pro glow to apply.",
      "uiProInputStyle": "Pro input style",
      "uiMatchGlassAndLowerGlow": "Match glass and lower glow to the theme",
      "uiVoiceEffects": "Voice effects",
      "uiProRecordingWaves": "Pro recording waves",
      "uiReplaceTheWaveformWithBlue": "Replace the waveform with blue and violet waves",
      "uiPreviewWavesFor35S": "Preview waves for 3.5 s in the input",
      "uiPreviewGlow": "Preview glow",
      "uiDisplayAndInteraction": "Display and interaction",
      "uiSendWithCtrlEnter": "Send with Ctrl+Enter",
      "uiEnterAddsALineCtrlEnter": "Enter adds a line, Ctrl+Enter sends",
      "uiNotifications": "Notifications",
      "uiBackgroundReplyAlert": "Background reply alert",
      "uiWhenAwayClickTheAlert": "When away, click the alert to return",
      "uiTestNotification": "Test notification",
      "uiTestSystemNotificationsNow": "Test system notifications now",
      "uiTestingNotifications": "Testing notifications…",
      "uiClickToReturnToThis": "Click to return to this tab",
      "uiModelAndReasoningLock": "Model and reasoning lock",
      "uiDragAccountsToReorderPriority": "Drag accounts to reorder priority.",
      "uiAccountIndexEg4": "Account index (e.g. 4)",
      "uiNewAccountIndex": "New account index",
      "uiAdd": "Add",
      "uiEnterAValidIndexEg": "Enter a valid index (e.g. 4).",
      "uiAccountAlreadyListed": "Account already listed.",
      "uiCurrentAccount": "Current account",
      "uiPath": "Path",
      "uiChartColor": "Chart color",
      "uiSetChartAndHistoryMarker": "Set chart and history marker colors",
      "uiChooseColor": "Choose color",
      "uiViewQuota": "View quota",
      "uiRemove": "Remove",
      "uiRefreshingAccounts": "Refreshing accounts…",
      "uiSomeAccountsAreOutOf": "Some accounts are out of date",
      "uiSomeUpdatesFailedTryLater": "Some updates failed. Try later.",
      "uiClose": "Close",
      "uiCustomModel": "Custom model",
      "uiNoListTypeManually": "No list. Type manually.",
      "uiLevelsFound": "Levels found",
      "uiPageModels": "Page models",
      "uiScanStopped": "Scan stopped",
      "uiNoMenuTypeManually": "No menu. Type manually.",
      "uiNoAvailableModels": "No available models",
      "uiModelsFound": "Models found",
      "uiScanIncompleteTypeManually": "Scan incomplete. Type manually.",
      "uiEitherPresetIsValid": "Either preset is valid",
      "uiRecordShortcut": "Record shortcut",
      "uiShortcutAlreadyUsedPickAnother": "Shortcut already used. Pick another.",
      "uiCancelRecording": "Cancel recording",
      "uiPressKeysEscCancels": "Press keys · Esc cancels",
      "uiKey": "Key",
      "uiCheckAndSwitchTwoPresets": "Check and switch two presets",
      "uiStarsForHighReasoning": "Stars for high reasoning",
      "uiTurningOffKeepsPurpleAnd": "Turning off keeps purple and leaves bars unchanged",
      "uiShortcut": "Shortcut",
      "uiLeaveBlankForOneModel": "Leave blank for one model",
      "uiModelName": "Model name",
      "uiRescan": "Rescan",
      "uiModel": "Model",
      "uiReasoningLevel": "Reasoning level",
      "uiUnlocked": "Unlocked",
      "uiUseCurrent": "Use current",
      "uiTestNow": "Test now",
      "uiClear": "Clear",
      "uiCannotLock": "Cannot lock",
      "uiSet": "Set",
      "uiNotSet": "Not set",
      "uiChooseASpecificModelAuto": "Choose a specific model. Auto cannot be locked.",
      "uiReadingModelMenu": "Reading model menu…",
      "uiCaptured": "Captured",
      "uiSetAModelFirst": "Set a model first",
      "uiTestingSwitch": "Testing switch…",
      "uiTestPassed": "Test passed",
      "uiTestIncomplete": "Test incomplete",
      "uiUnknownCause": "Unknown cause",
      "uiCleared": "Cleared",
      "uiModelButtonMissing": "Model button missing",
      "uiModelButtonUnavailable": "Model button unavailable",
      "uiCancelledOrUserTookOver": "Cancelled or user took over",
      "uiModelMenuDidNotOpen": "Model menu did not open",
      "uiModelMissing": "Model missing",
      "uiModelNotAppliedYet": "Model not applied yet",
      "uiModelSwitchPending": "Model switch pending",
      "uiCannotReopenModelMenu": "Cannot reopen model menu",
      "uiReasoningMenuMissing": "Reasoning menu missing",
      "uiCannotOpenReasoningSubmenu": "Cannot open reasoning submenu",
      "uiLevelMissing": "Level missing",
      "uiLevelNotAppliedYet": "Level not applied yet",
      "uiSwitchStopped": "Switch stopped",
      "uiToolUnavailable": "Tool unavailable",
      "uiWrongAccountCheckTheCurrent": "Wrong account. Check the current account.",
      "uiSwitchIncomplete": "Switch incomplete",
      "uiScanningTestLater": "Scanning. Test later.",
      "uiHighReasoning": "High reasoning",
      "uiMainModel": "Main model",
      "uiPreset": "Preset",
      "uiChatInputMissing": "Chat input missing",
      "uiSwitchManuallyOrWait": "Switch manually or wait",
      "uiChatUnavailableOrUserTook": "Chat unavailable or user took over",
      "uiPageChangedSwitchInterrupted": "Page changed. Switch interrupted.",
      "uiModelOutsidePresets": "Model outside presets",
      "uiSwitchWith": "Switch with",
      "uiExtensionAlertFailed": "Extension alert failed",
      "uiSentViaExtension": "Sent via extension",
      "uiUnknownError": "Unknown error",
      "uiExtensionAlertsUnavailable": "Extension alerts unavailable",
      "uiNotificationFailed": "Notification failed",
      "uiBrowserNotificationsUnsupported": "Browser notifications unsupported",
      "uiSentViaBrowser": "Sent via browser",
      "uiBrowserError": "Browser error",
      "uiBlockedByBrowser": "Blocked by browser",
      "uiClickTestNotificationToGrant": "Click Test notification to grant permission",
      "uiGeminiReplyReady": "Gemini reply ready",
      "uiClickToView": "Click to view",
      "uiFinishRecordingBeforePreviewing": "Finish recording before previewing",
      "uiNoVisibleWaveformOrEditor": "No visible waveform or editor",
      "uiLanguage": "Language",
      "uiAutoPageOrSystem": "Auto (page or system)",
      "sampleAction": "Preview",
      "sampleTitle": "Sample",
      "sampleExit": "Exit preview",
      "sampleBase": "Base",
      "sampleReset": "Reset"
    },
    "es": {
      "session": "Sesión",
      "weekly": "Semanal",
      "usedSuffix": "usado",
      "usedWord": "Usado",
      "remainingWord": "Restante",
      "usedBasis": "Usado",
      "remainingBasis": "Restante",
      "seen": "visto",
      "refreshTitle": "Actualizar ahora",
      "loading": "Cargando límites de uso…",
      "updatedNow": "Actualizado justo ahora",
      "resetsAt": "Se restablece a las {time}",
      "resetsOn": "Se restablece el {day} a las {time}",
      "glowColor": "Color de brillo",
      "glowBlue": "Azul",
      "glowRed": "Rojo",
      "glowYellow": "Amarillo",
      "glowGreen": "Verde",
      "inputBlur": "Desenfoque",
      "inputFeather": "Difuminado",
      "tabAppearance": "Apariencia",
      "tabGlowInput": "Brillo y campo",
      "tabFeatures": "Funciones",
      "tabAccounts": "Cuentas",
      "displayModeTitle": "Modo de cuota",
      "cleanLinksTitle": "Enlaces directos",
      "cleanLinksDesc": "Quitar redirecciones de enlaces externos",
      "uiBarSpeed": "Velocidad de barra",
      "uiTrailDelay": "Pausa del rastro",
      "uiTrailFade": "Duración del fundido",
      "uiDigitSpeed": "Velocidad de cifras",
      "uiHintDuration": "Duración del aviso",
      "uiSingleFillOpacity": "Opacidad individual",
      "uiGroupFillOpacity": "Opacidad conjunta",
      "uiFillDepth": "Profundidad",
      "uiSaturation": "Saturación",
      "uiLineButtonInset": "Margen del botón de línea",
      "uiHigh": "Alto",
      "uiMedium": "Medio",
      "uiLow": "Bajo",
      "uiPurple": "Morado",
      "uiCyan": "Cian",
      "uiOrange": "Naranja",
      "uiGray": "Gris",
      "uiRecordedUsage": "Consumo acumulado",
      "uiUpTo500RecordsPer": "500 registros por cuenta en 30 días. Si sube una o ambas barras, cuenta un turno.",
      "uiAccount": "Cuenta",
      "ui5H": "5 h",
      "uiTurns": "Turnos",
      "uiThisAccount": "Esta cuenta",
      "uiTotal": "Total",
      "ui5HSession": "Sesión de 5 h",
      "uiWeeklyQuota": "Cuota semanal",
      "uiHistory": "Historial",
      "uiHistoryStartsWithTheNext": "El historial comienza con la próxima lectura válida.",
      "uiLast": "Últimas",
      "uiTimeRange": "Intervalo",
      "ui5HCycle": "Ciclo de 5 h",
      "uiToday": "Hoy",
      "uiAll": "Todo",
      "uiChartType": "Tipo de gráfico",
      "uiLine": "Línea",
      "uiBars": "Barras",
      "uiPrevious5HCycle": "Ciclo anterior de 5 h",
      "uiNext5HCycle": "Ciclo siguiente de 5 h",
      "uiRestore": "Restaurar",
      "uiEnlarge": "Ampliar",
      "uiTurn0": "Turno {0}",
      "uiScrollToAdjust": "Ajusta con la rueda",
      "uiShowMore": "Ver más",
      "uiCollapse": "Contraer",
      "uiNoDataZoomOrChange": "Sin datos. Amplía o cambia el intervalo.",
      "uiExport": "Exportar",
      "uiClearAll": "Borrar todo",
      "uiClearAccount": "Borrar cuenta actual",
      "uiPermanentlyDeleteHistoryFor0": "¿Eliminar para siempre el historial de {0}?",
      "uiMultiple": "Varias",
      "uiSingle": "Una",
      "uiViewHistory": "Ver historial",
      "uiShowAccountDetails": "Ver detalles de cuentas",
      "uiCheckGeminiRetryIn0": "Verifica Gemini. Reintenta en ~{0} min por el límite o verificación.",
      "uiRequestFailed": "Error de solicitud",
      "uiWrongAccountPathCheckSignin": "Ruta incorrecta. Revisa la sesión.",
      "uiNoValidQuota": "Cuota no válida",
      "uiNoChangeInTwoChecks": "Sin cambios en dos lecturas tras la respuesta",
      "uiQuotaRequestTimedOut": "Tiempo agotado",
      "uiNetworkOrParsingError": "Error de red o lectura",
      "uiQuotaRequestIncomplete": "Solicitud incompleta",
      "ui0TurnsLeft": "Quedan ~{0} turnos",
      "uiTooFewSamplesUsingWindow": "Pocas muestras, media del período",
      "ui0turn12Samples": "~{0}%/turno · {1} ({2} muestras)",
      "uiRefresh": "Actualizar",
      "uiRefreshVisibleAccounts": "Actualizar cuentas visibles",
      "uiRefreshed": "Actualizado",
      "uiSettings": "Ajustes",
      "uiAccountsLimits": "Cuentas y límites",
      "uiRemainingShowUsed": "Restante · ver uso",
      "uiUsedShowRemaining": "Uso · ver restante",
      "uiBackToAccounts": "Volver a cuentas",
      "uiAwaitingQuota": "Esperando cuota",
      "uiUntilReset": "para reinicio",
      "uiLimitReached": "Límite alcanzado",
      "uiundefinedRefreshDue": "↻ Actualizar",
      "uiUntilAvailable": "para recuperar",
      "uiLowQuota": "Cuota baja",
      "uiNoReading": "Sin lectura",
      "uiReset": "Reinicio",
      "uiCurrent": "Actual",
      "uiInUse": "En uso",
      "ui5HLimit": "Límite 5 h",
      "uiWeeklyLimit": "Límite semanal",
      "uiTimeUnknown": "Hora desconocida",
      "uiNotSynced": "Sin sincronizar",
      "uiNeed2Increases": "Faltan ≥2 aumentos",
      "uiSessionReset": "Reinicio de sesión",
      "uiWeeklyReset": "Reinicio semanal",
      "uiLastSync": "Última sincronización",
      "uiPerTurn": "Por turno",
      "uiAllAccountsHiddenEnableThem": "Cuentas ocultas. Actívalas en Ajustes.",
      "uiSortAccounts": "Ordenar cuentas",
      "uiSmart": "Auto",
      "uiEarliestResetFirstWith10": "Primero el reinicio más próximo con ≥10% restante",
      "uiManual": "Manual",
      "uiUseDragOrderFromAccounts": "Usar el orden de Cuentas",
      "uiPriority": "Prioridad",
      "uiAccounts": "Cuentas",
      "uiSettingsSections": "Secciones",
      "uiDecrease": "Reducir",
      "uiIncrease": "Aumentar",
      "uiAppearance": "Apariencia",
      "uiTheme": "Tema",
      "uiNative": "Nativo",
      "uiMatchGeminiTheme": "Seguir el tema de Gemini",
      "uiProGlow": "Brillo Pro",
      "uiFrostedGlassInLightAnd": "Vidrio esmerilado claro y oscuro",
      "uiAvatarFrame": "Marco de avatar",
      "uiFourColors": "Cuatro colores",
      "uiListStyle": "Estilo de lista",
      "uiPills": "Cápsulas",
      "uiRings": "Anillos",
      "uiAlwaysShowWeeklyReset": "Mostrar siempre el reinicio semanal",
      "uiShowBothCountdownsInEach": "Ambas cuentas atrás en cada fila",
      "uiHideWeeklyQuota": "Ocultar cuota semanal",
      "uiHideWeeklyBarAndColumn": "Oculta barra y columna. Conserva registro y exportación.",
      "uiDetailsOnHover": "Detalles al pasar el cursor",
      "uiShowResetTimesAndPerturn": "Ver reinicios y estimaciones por turno",
      "uiChartAndLayout": "Gráfico y diseño",
      "uiRestoreDefaults": "Restablecer",
      "uiResetChartAndLayout": "Restablecer gráfico y diseño",
      "uiBarAnimation": "Animación de barra",
      "uiAnimationStyle": "Estilo de animación",
      "uiNormal": "Normal",
      "uiGrayTrailPausesThenShrinks": "Rastro gris con pausa y reducción",
      "uiHealthBar": "Barra de vida",
      "uiRedTrailPausesThenShrinks": "Rastro rojo con pausa y reducción",
      "uiPreviewDecreasingBalance": "Probar descenso del saldo",
      "uiPreviewRisingUsage": "Probar aumento del uso",
      "uiPreview": "Probar",
      "uiInputAndProEffects": "Entrada y efectos Pro",
      "uiSwitchToProGlowTo": "Activa Brillo Pro para aplicar.",
      "uiProInputStyle": "Entrada Pro",
      "uiMatchGlassAndLowerGlow": "Ajustar vidrio y brillo inferior al tema",
      "uiVoiceEffects": "Efectos de voz",
      "uiProRecordingWaves": "Ondas de grabación Pro",
      "uiReplaceTheWaveformWithBlue": "Sustituir la onda por ondas azules y violetas",
      "uiPreviewWavesFor35S": "Probar ondas 3,5 s en la entrada",
      "uiPreviewGlow": "Probar brillo",
      "uiDisplayAndInteraction": "Vista e interacción",
      "uiSendWithCtrlEnter": "Enviar con Ctrl+Enter",
      "uiEnterAddsALineCtrlEnter": "Enter crea una línea, Ctrl+Enter envía",
      "uiNotifications": "Notificaciones",
      "uiBackgroundReplyAlert": "Aviso de respuesta en segundo plano",
      "uiWhenAwayClickTheAlert": "Si sales, pulsa el aviso para volver",
      "uiTestNotification": "Probar aviso",
      "uiTestSystemNotificationsNow": "Probar avisos del sistema",
      "uiTestingNotifications": "Probando avisos…",
      "uiClickToReturnToThis": "Pulsa para volver a la pestaña",
      "uiModelAndReasoningLock": "Fijar modelo y razonamiento",
      "uiDragAccountsToReorderPriority": "Arrastra cuentas para ordenar la prioridad.",
      "uiAccountIndexEg4": "Índice de cuenta (ej. 4)",
      "uiNewAccountIndex": "Nuevo índice",
      "uiAdd": "Añadir",
      "uiEnterAValidIndexEg": "Índice válido requerido (ej. 4).",
      "uiAccountAlreadyListed": "Cuenta ya incluida.",
      "uiCurrentAccount": "Cuenta actual",
      "uiPath": "Ruta",
      "uiChartColor": "Color del gráfico",
      "uiSetChartAndHistoryMarker": "Color de gráfico y puntos del historial",
      "uiChooseColor": "Elegir color",
      "uiViewQuota": "Ver cuota",
      "uiRemove": "Quitar",
      "uiRefreshingAccounts": "Actualizando cuentas…",
      "uiSomeAccountsAreOutOf": "Algunas cuentas sin actualizar",
      "uiSomeUpdatesFailedTryLater": "Fallaron algunas. Reintenta más tarde.",
      "uiClose": "Cerrar",
      "uiCustomModel": "Modelo personalizado",
      "uiNoListTypeManually": "Sin lista. Escribe el nombre.",
      "uiLevelsFound": "Niveles detectados",
      "uiPageModels": "Modelos de la página",
      "uiScanStopped": "Búsqueda detenida",
      "uiNoMenuTypeManually": "Sin menú. Escribe el nombre.",
      "uiNoAvailableModels": "Sin modelos disponibles",
      "uiModelsFound": "Modelos detectados",
      "uiScanIncompleteTypeManually": "Búsqueda incompleta. Entrada manual.",
      "uiEitherPresetIsValid": "Ambos ajustes son válidos",
      "uiRecordShortcut": "Grabar atajo",
      "uiShortcutAlreadyUsedPickAnother": "Atajo en uso. Elige otro.",
      "uiCancelRecording": "Cancelar grabación",
      "uiPressKeysEscCancels": "Pulsa teclas · Esc cancela",
      "uiKey": "Tecla",
      "uiCheckAndSwitchTwoPresets": "Verificar y alternar dos ajustes",
      "uiStarsForHighReasoning": "Estrellas para razonamiento alto",
      "uiTurningOffKeepsPurpleAnd": "Al desactivar se conserva el violeta y las barras no cambian",
      "uiShortcut": "Atajo",
      "uiLeaveBlankForOneModel": "Deja vacío para un modelo",
      "uiModelName": "Nombre del modelo",
      "uiRescan": "Volver a buscar",
      "uiModel": "Modelo",
      "uiReasoningLevel": "Nivel de razonamiento",
      "uiUnlocked": "Libre",
      "uiUseCurrent": "Usar actual",
      "uiTestNow": "Probar",
      "uiClear": "Borrar",
      "uiCannotLock": "No se puede fijar",
      "uiSet": "Definido",
      "uiNotSet": "Sin configurar",
      "uiChooseASpecificModelAuto": "Elige un modelo concreto. Auto no se puede fijar.",
      "uiReadingModelMenu": "Leyendo menú…",
      "uiCaptured": "Capturado",
      "uiSetAModelFirst": "Configura un modelo primero",
      "uiTestingSwitch": "Probando cambio…",
      "uiTestPassed": "Prueba correcta",
      "uiTestIncomplete": "Prueba incompleta",
      "uiUnknownCause": "Causa desconocida",
      "uiCleared": "Borrado",
      "uiModelButtonMissing": "Falta el botón de modelo",
      "uiModelButtonUnavailable": "Botón de modelo no disponible",
      "uiCancelledOrUserTookOver": "Cancelado o intervención del usuario",
      "uiModelMenuDidNotOpen": "No se abrió el menú de modelos",
      "uiModelMissing": "Falta el modelo",
      "uiModelNotAppliedYet": "Modelo aún sin aplicar",
      "uiModelSwitchPending": "Cambio en curso",
      "uiCannotReopenModelMenu": "No se puede reabrir el menú",
      "uiReasoningMenuMissing": "Falta el menú de razonamiento",
      "uiCannotOpenReasoningSubmenu": "No se abre el submenú de razonamiento",
      "uiLevelMissing": "Falta nivel",
      "uiLevelNotAppliedYet": "Nivel aún sin aplicar",
      "uiSwitchStopped": "Cambio detenido",
      "uiToolUnavailable": "Herramienta no disponible",
      "uiWrongAccountCheckTheCurrent": "Cuenta incorrecta. Verifica la activa.",
      "uiSwitchIncomplete": "Cambio incompleto",
      "uiScanningTestLater": "Buscando. Prueba después.",
      "uiHighReasoning": "Razonamiento alto",
      "uiMainModel": "Modelo principal",
      "uiPreset": "Ajuste",
      "uiChatInputMissing": "Falta la entrada del chat",
      "uiSwitchManuallyOrWait": "Cambia manualmente o espera",
      "uiChatUnavailableOrUserTook": "Chat no disponible o intervención manual",
      "uiPageChangedSwitchInterrupted": "La página cambió. Cambio interrumpido.",
      "uiModelOutsidePresets": "Modelo fuera de ajustes",
      "uiSwitchWith": "Cambiar con",
      "uiExtensionAlertFailed": "Falló el aviso de extensión",
      "uiSentViaExtension": "Enviado por extensión",
      "uiUnknownError": "Error desconocido",
      "uiExtensionAlertsUnavailable": "Avisos de extensión no disponibles",
      "uiNotificationFailed": "Error de notificación",
      "uiBrowserNotificationsUnsupported": "Navegador sin notificaciones",
      "uiSentViaBrowser": "Enviado por el navegador",
      "uiBrowserError": "Error del navegador",
      "uiBlockedByBrowser": "Bloqueado por el navegador",
      "uiClickTestNotificationToGrant": "Pulsa Probar aviso para autorizar",
      "uiGeminiReplyReady": "Respuesta de Gemini lista",
      "uiClickToView": "Pulsa para ver",
      "uiFinishRecordingBeforePreviewing": "Finaliza la grabación primero",
      "uiNoVisibleWaveformOrEditor": "No se ve la onda ni el editor",
      "uiLanguage": "Idioma",
      "uiAutoPageOrSystem": "Auto (página o sistema)",
      "sampleAction": "Ejemplo",
      "sampleTitle": "Ejemplo",
      "sampleExit": "Volver",
      "sampleBase": "Inicio",
      "sampleReset": "Reinicio"
    },
    "ja": {
      "session": "セッション",
      "weekly": "週間",
      "usedSuffix": "使用済み",
      "usedWord": "使用済み",
      "remainingWord": "残り",
      "usedBasis": "使用済み",
      "remainingBasis": "残り",
      "seen": "確認",
      "refreshTitle": "今すぐ更新",
      "loading": "使用量の上限を読み込み中…",
      "updatedNow": "たった今更新",
      "resetsAt": "リセット時刻：{time}",
      "resetsOn": "リセット：{day} {time}",
      "glowColor": "光彩カラー",
      "glowBlue": "青",
      "glowRed": "赤",
      "glowYellow": "黄",
      "glowGreen": "緑",
      "inputBlur": "入力欄ぼかし",
      "inputFeather": "光彩フェザー",
      "tabAppearance": "外観",
      "tabGlowInput": "光彩と入力欄",
      "tabFeatures": "機能",
      "tabAccounts": "アカウント",
      "displayModeTitle": "表示基準",
      "cleanLinksTitle": "直接リンク",
      "cleanLinksDesc": "外部リンクの中継URLを解除して直接開く",
      "uiBarSpeed": "バー速度",
      "uiTrailDelay": "残像の保持",
      "uiTrailFade": "残像の減衰",
      "uiDigitSpeed": "数字の速度",
      "uiHintDuration": "ヒント表示時間",
      "uiSingleFillOpacity": "単独の不透明度",
      "uiGroupFillOpacity": "複数の不透明度",
      "uiFillDepth": "塗りの深さ",
      "uiSaturation": "彩度",
      "uiLineButtonInset": "折れ線ボタンの余白",
      "uiHigh": "高",
      "uiMedium": "中",
      "uiLow": "低",
      "uiPurple": "紫",
      "uiCyan": "シアン",
      "uiOrange": "オレンジ",
      "uiGray": "グレー",
      "uiRecordedUsage": "記録期間の合計",
      "uiUpTo500RecordsPer": "30日間に各アカウント最大500件。両方同時に増えても1回と数えます。",
      "uiAccount": "アカウント",
      "ui5H": "5時間",
      "uiTurns": "回数",
      "uiThisAccount": "このアカウント",
      "uiTotal": "合計",
      "ui5HSession": "5時間枠",
      "uiWeeklyQuota": "週間上限",
      "uiHistory": "履歴",
      "uiHistoryStartsWithTheNext": "次の取得から記録します。",
      "uiLast": "直近",
      "uiTimeRange": "表示期間",
      "ui5HCycle": "5時間周期",
      "uiToday": "今日",
      "uiAll": "すべて",
      "uiChartType": "グラフの種類",
      "uiLine": "折れ線",
      "uiBars": "棒",
      "uiPrevious5HCycle": "前の5時間枠",
      "uiNext5HCycle": "次の5時間枠",
      "uiRestore": "元に戻す",
      "uiEnlarge": "拡大",
      "uiTurn0": "第{0}回",
      "uiScrollToAdjust": "ホイールで調整",
      "uiShowMore": "もっと見る",
      "uiCollapse": "折りたたむ",
      "uiNoDataZoomOrChange": "記録なし。拡大または期間を変更してください。",
      "uiExport": "エクスポート",
      "uiClearAll": "すべて削除",
      "uiClearAccount": "この履歴を削除",
      "uiPermanentlyDeleteHistoryFor0": "{0} の履歴を完全に削除しますか？",
      "uiMultiple": "複数",
      "uiSingle": "単独",
      "uiViewHistory": "履歴を表示",
      "uiShowAccountDetails": "アカウント詳細を表示",
      "uiCheckGeminiRetryIn0": "認証または制限中。Gemini を確認し約{0}分後に再試行。",
      "uiRequestFailed": "要求失敗",
      "uiWrongAccountPathCheckSignin": "アカウントのパスが違います。ログインを確認。",
      "uiNoValidQuota": "有効な上限なし",
      "uiNoChangeInTwoChecks": "応答後2回変化なし",
      "uiQuotaRequestTimedOut": "取得タイムアウト",
      "uiNetworkOrParsingError": "通信または解析エラー",
      "uiQuotaRequestIncomplete": "取得未完了",
      "ui0TurnsLeft": "残り約{0}回",
      "uiTooFewSamplesUsingWindow": "標本不足のため期間平均",
      "ui0turn12Samples": "約{0}%/回 · {1}（{2}件）",
      "uiRefresh": "更新",
      "uiRefreshVisibleAccounts": "表示中の全アカウントを更新",
      "uiRefreshed": "更新済み",
      "uiSettings": "管理と設定",
      "uiAccountsLimits": "アカウントと上限",
      "uiRemainingShowUsed": "残量表示・使用量に切替",
      "uiUsedShowRemaining": "使用量表示・残量に切替",
      "uiBackToAccounts": "一覧に戻る",
      "uiAwaitingQuota": "取得待ち",
      "uiUntilReset": "でリセット",
      "uiLimitReached": "上限到達",
      "uiundefinedRefreshDue": "↻ 更新可能",
      "uiUntilAvailable": "で回復",
      "uiLowQuota": "残量わずか",
      "uiNoReading": "未取得",
      "uiReset": "リセット",
      "uiCurrent": "現在",
      "uiInUse": "使用中",
      "ui5HLimit": "5時間上限",
      "uiWeeklyLimit": "週間上限到達",
      "uiTimeUnknown": "時刻不明",
      "uiNotSynced": "未同期",
      "uiNeed2Increases": "増加2回以上が必要",
      "uiSessionReset": "セッション更新",
      "uiWeeklyReset": "週間リセット",
      "uiLastSync": "前回の同期",
      "uiPerTurn": "1回あたり",
      "uiAllAccountsHiddenEnableThem": "全件非表示です。設定で有効にしてください。",
      "uiSortAccounts": "並べ替え",
      "uiSmart": "自動",
      "uiEarliestResetFirstWith10": "残量10%以上でリセットが早い順、他は末尾",
      "uiManual": "手動",
      "uiUseDragOrderFromAccounts": "管理画面の並び順",
      "uiPriority": "優先度",
      "uiAccounts": "アカウント管理",
      "uiSettingsSections": "設定項目",
      "uiDecrease": "減らす",
      "uiIncrease": "増やす",
      "uiAppearance": "外観と表示",
      "uiTheme": "テーマ",
      "uiNative": "標準",
      "uiMatchGeminiTheme": "Gemini の配色に従う",
      "uiProGlow": "Pro 発光",
      "uiFrostedGlassInLightAnd": "明暗連動のすりガラス",
      "uiAvatarFrame": "アイコン枠",
      "uiFourColors": "4色",
      "uiListStyle": "リスト表示",
      "uiPills": "カプセル",
      "uiRings": "リング",
      "uiAlwaysShowWeeklyReset": "週間リセットを常時表示",
      "uiShowBothCountdownsInEach": "各行に両方の残り時間を表示",
      "uiHideWeeklyQuota": "週間枠を隠す",
      "uiHideWeeklyBarAndColumn": "バーと列を非表示。集計と出力は継続。",
      "uiDetailsOnHover": "ホバーで詳細表示",
      "uiShowResetTimesAndPerturn": "リセット時刻と1回の推定値を表示",
      "uiChartAndLayout": "グラフと配置",
      "uiRestoreDefaults": "初期値に戻す",
      "uiResetChartAndLayout": "グラフと配置を初期化",
      "uiBarAnimation": "バーの動き",
      "uiAnimationStyle": "アニメーション",
      "uiNormal": "標準",
      "uiGrayTrailPausesThenShrinks": "灰色の残像が止まり縮む",
      "uiHealthBar": "HPバー",
      "uiRedTrailPausesThenShrinks": "薄赤の残像が止まり縮む",
      "uiPreviewDecreasingBalance": "残量減少を試す",
      "uiPreviewRisingUsage": "使用量増加を試す",
      "uiPreview": "プレビュー",
      "uiInputAndProEffects": "入力とPro効果",
      "uiSwitchToProGlowTo": "Pro 発光に切り替えると有効です。",
      "uiProInputStyle": "入力欄にProを適用",
      "uiMatchGlassAndLowerGlow": "ガラスと下部の光をテーマに合わせる",
      "uiVoiceEffects": "音声入力の光",
      "uiProRecordingWaves": "録音時のPro波形",
      "uiReplaceTheWaveformWithBlue": "青紫の光波で標準波形を置換",
      "uiPreviewWavesFor35S": "入力欄で3.5秒試す",
      "uiPreviewGlow": "光を試す",
      "uiDisplayAndInteraction": "表示と操作",
      "uiSendWithCtrlEnter": "Ctrl+Enter で送信",
      "uiEnterAddsALineCtrlEnter": "Enter で改行、Ctrl+Enter で送信",
      "uiNotifications": "通知",
      "uiBackgroundReplyAlert": "バックグラウンド応答通知",
      "uiWhenAwayClickTheAlert": "別の画面でも通知を押して戻る",
      "uiTestNotification": "通知テスト",
      "uiTestSystemNotificationsNow": "システム通知を試す",
      "uiTestingNotifications": "通知テスト中…",
      "uiClickToReturnToThis": "クリックでこのタブに戻る",
      "uiModelAndReasoningLock": "モデルと思考レベルの固定",
      "uiDragAccountsToReorderPriority": "ドラッグして優先順を変更。",
      "uiAccountIndexEg4": "アカウント番号（例 4）",
      "uiNewAccountIndex": "新しい番号",
      "uiAdd": "追加",
      "uiEnterAValidIndexEg": "有効な番号を入力（例 4）。",
      "uiAccountAlreadyListed": "追加済みです。",
      "uiCurrentAccount": "現在のアカウント",
      "uiPath": "パス",
      "uiChartColor": "グラフの色",
      "uiSetChartAndHistoryMarker": "グラフと履歴の点の色を設定",
      "uiChooseColor": "色を選択",
      "uiViewQuota": "上限を表示",
      "uiRemove": "削除",
      "uiRefreshingAccounts": "更新中…",
      "uiSomeAccountsAreOutOf": "一部は未更新",
      "uiSomeUpdatesFailedTryLater": "一部失敗。後で再試行。",
      "uiClose": "閉じる",
      "uiCustomModel": "カスタムモデル",
      "uiNoListTypeManually": "候補なし。手入力できます。",
      "uiLevelsFound": "検出レベル",
      "uiPageModels": "ページのモデル",
      "uiScanStopped": "スキャン停止",
      "uiNoMenuTypeManually": "メニューなし。手入力できます。",
      "uiNoAvailableModels": "モデルなし",
      "uiModelsFound": "検出モデル数",
      "uiScanIncompleteTypeManually": "検出未完了。手入力可。",
      "uiEitherPresetIsValid": "どちらの設定でも可",
      "uiRecordShortcut": "キーを記録",
      "uiShortcutAlreadyUsedPickAnother": "使用中です。別のキーを選択。",
      "uiCancelRecording": "記録を中止",
      "uiPressKeysEscCancels": "キーを押す · Esc で中止",
      "uiKey": "キー",
      "uiCheckAndSwitchTwoPresets": "2つの設定を確認・切替",
      "uiStarsForHighReasoning": "高思考時の星",
      "uiTurningOffKeepsPurpleAnd": "オフでも紫とバーは維持",
      "uiShortcut": "ショートカット",
      "uiLeaveBlankForOneModel": "1モデルのみなら空欄",
      "uiModelName": "モデル名",
      "uiRescan": "再検出",
      "uiModel": "モデル",
      "uiReasoningLevel": "思考レベル",
      "uiUnlocked": "固定なし",
      "uiUseCurrent": "現在値を取得",
      "uiTestNow": "テスト",
      "uiClear": "クリア",
      "uiCannotLock": "固定不可",
      "uiSet": "設定済み",
      "uiNotSet": "未設定",
      "uiChooseASpecificModelAuto": "自動は固定不可。モデルを選択してください。",
      "uiReadingModelMenu": "メニュー取得中…",
      "uiCaptured": "取得済み",
      "uiSetAModelFirst": "先にモデルを設定",
      "uiTestingSwitch": "切替テスト中…",
      "uiTestPassed": "テスト成功",
      "uiTestIncomplete": "テスト未完了",
      "uiUnknownCause": "原因不明",
      "uiCleared": "クリア済み",
      "uiModelButtonMissing": "モデルボタンなし",
      "uiModelButtonUnavailable": "モデルボタン無効",
      "uiCancelledOrUserTookOver": "中止または手動操作",
      "uiModelMenuDidNotOpen": "モデルメニューを開けません",
      "uiModelMissing": "モデルがありません",
      "uiModelNotAppliedYet": "モデル未反映",
      "uiModelSwitchPending": "モデル切替中",
      "uiCannotReopenModelMenu": "メニュー再表示失敗",
      "uiReasoningMenuMissing": "思考メニューなし",
      "uiCannotOpenReasoningSubmenu": "思考サブメニュー表示失敗",
      "uiLevelMissing": "レベルなし",
      "uiLevelNotAppliedYet": "レベル未反映",
      "uiSwitchStopped": "切替停止",
      "uiToolUnavailable": "ツール無効",
      "uiWrongAccountCheckTheCurrent": "アカウントが異なります。確認してください。",
      "uiSwitchIncomplete": "切替未完了",
      "uiScanningTestLater": "検出中。後でテスト。",
      "uiHighReasoning": "高思考",
      "uiMainModel": "通常モデル",
      "uiPreset": "プリセット",
      "uiChatInputMissing": "入力欄なし",
      "uiSwitchManuallyOrWait": "手動で切替または待機",
      "uiChatUnavailableOrUserTook": "チャット不可または手動操作",
      "uiPageChangedSwitchInterrupted": "ページ変更で切替中断",
      "uiModelOutsidePresets": "設定外のモデル",
      "uiSwitchWith": "切替キー",
      "uiExtensionAlertFailed": "拡張機能の通知失敗",
      "uiSentViaExtension": "拡張機能で送信済み",
      "uiUnknownError": "不明なエラー",
      "uiExtensionAlertsUnavailable": "拡張通知非対応",
      "uiNotificationFailed": "通知失敗",
      "uiBrowserNotificationsUnsupported": "ブラウザ通知非対応",
      "uiSentViaBrowser": "ブラウザで送信済み",
      "uiBrowserError": "ブラウザエラー",
      "uiBlockedByBrowser": "ブラウザが拒否",
      "uiClickTestNotificationToGrant": "通知テストで許可してください",
      "uiGeminiReplyReady": "Gemini の応答完了",
      "uiClickToView": "クリックで表示",
      "uiFinishRecordingBeforePreviewing": "録音終了後にお試しください",
      "uiNoVisibleWaveformOrEditor": "波形または入力欄が見つかりません",
      "uiLanguage": "言語",
      "uiAutoPageOrSystem": "自動（ページ・システム）",
      "sampleAction": "プレビュー",
      "sampleTitle": "サンプル",
      "sampleExit": "戻る",
      "sampleBase": "初期",
      "sampleReset": "リセット"
    },
    "ko": {
      "session": "세션",
      "weekly": "주간",
      "usedSuffix": "사용",
      "usedWord": "사용",
      "remainingWord": "남음",
      "usedBasis": "사용량",
      "remainingBasis": "남은 양",
      "seen": "확인",
      "refreshTitle": "지금 새로고침",
      "loading": "사용량 한도 불러오는 중…",
      "updatedNow": "방금 업데이트됨",
      "resetsAt": "초기화 시간: {time}",
      "resetsOn": "초기화: {day} {time}",
      "glowColor": "글로우 색상",
      "glowBlue": "파랑",
      "glowRed": "빨강",
      "glowYellow": "노랑",
      "glowGreen": "초록",
      "inputBlur": "입력창 블러",
      "inputFeather": "광채 페더",
      "tabAppearance": "외관",
      "tabGlowInput": "광채·입력창",
      "tabFeatures": "기능",
      "tabAccounts": "계정",
      "displayModeTitle": "표시 기준",
      "cleanLinksTitle": "직접 링크",
      "cleanLinksDesc": "외부 링크의 리디렉션 제거",
      "uiBarSpeed": "막대 속도",
      "uiTrailDelay": "잔상 유지",
      "uiTrailFade": "잔상 소멸",
      "uiDigitSpeed": "숫자 속도",
      "uiHintDuration": "도움말 표시 시간",
      "uiSingleFillOpacity": "단일 불투명도",
      "uiGroupFillOpacity": "그룹 불투명도",
      "uiFillDepth": "채우기 깊이",
      "uiSaturation": "채도",
      "uiLineButtonInset": "선 버튼 여백",
      "uiHigh": "높음",
      "uiMedium": "보통",
      "uiLow": "낮음",
      "uiPurple": "보라",
      "uiCyan": "청록",
      "uiOrange": "주황",
      "uiGray": "회색",
      "uiRecordedUsage": "누적 사용량",
      "uiUpTo500RecordsPer": "30일간 계정당 최대 500건. 두 수치가 동시에 늘어도 1회로 셉니다.",
      "uiAccount": "계정",
      "ui5H": "5시간",
      "uiTurns": "횟수",
      "uiThisAccount": "이 계정",
      "uiTotal": "합계",
      "ui5HSession": "5시간 세션",
      "uiWeeklyQuota": "주간 한도",
      "uiHistory": "기록",
      "uiHistoryStartsWithTheNext": "다음 조회부터 기록합니다.",
      "uiLast": "최근",
      "uiTimeRange": "기간",
      "ui5HCycle": "5시간 주기",
      "uiToday": "오늘",
      "uiAll": "전체",
      "uiChartType": "차트 유형",
      "uiLine": "선",
      "uiBars": "막대",
      "uiPrevious5HCycle": "이전 5시간 주기",
      "uiNext5HCycle": "다음 5시간 주기",
      "uiRestore": "복원",
      "uiEnlarge": "확대",
      "uiTurn0": "{0}회",
      "uiScrollToAdjust": "휠로 조절",
      "uiShowMore": "더 보기",
      "uiCollapse": "접기",
      "uiNoDataZoomOrChange": "기록 없음. 확대하거나 기간을 바꾸세요.",
      "uiExport": "내보내기",
      "uiClearAll": "모두 삭제",
      "uiClearAccount": "이 기록 삭제",
      "uiPermanentlyDeleteHistoryFor0": "{0} 기록을 영구 삭제할까요?",
      "uiMultiple": "여러 계정",
      "uiSingle": "단일",
      "uiViewHistory": "기록 보기",
      "uiShowAccountDetails": "계정 세부정보 표시",
      "uiCheckGeminiRetryIn0": "인증 또는 요청 제한 중. Gemini 확인 후 약 {0}분 뒤 재시도하세요.",
      "uiRequestFailed": "요청 실패",
      "uiWrongAccountPathCheckSignin": "계정 경로 오류. 로그인을 확인하세요.",
      "uiNoValidQuota": "유효한 한도 없음",
      "uiNoChangeInTwoChecks": "응답 후 두 번 모두 변화 없음",
      "uiQuotaRequestTimedOut": "조회 시간 초과",
      "uiNetworkOrParsingError": "네트워크 또는 분석 오류",
      "uiQuotaRequestIncomplete": "조회 미완료",
      "ui0TurnsLeft": "약 {0}회 남음",
      "uiTooFewSamplesUsingWindow": "표본 부족으로 구간 평균 사용",
      "ui0turn12Samples": "회당 약 {0}% · {1} (표본 {2}개)",
      "uiRefresh": "새로고침",
      "uiRefreshVisibleAccounts": "표시된 계정 새로고침",
      "uiRefreshed": "새로고침 완료",
      "uiSettings": "관리 및 설정",
      "uiAccountsLimits": "계정 및 한도",
      "uiRemainingShowUsed": "남은 양 · 사용량 보기",
      "uiUsedShowRemaining": "사용량 · 남은 양 보기",
      "uiBackToAccounts": "목록으로",
      "uiAwaitingQuota": "한도 대기 중",
      "uiUntilReset": "후 초기화",
      "uiLimitReached": "한도 도달",
      "uiundefinedRefreshDue": "↻ 새로고침 필요",
      "uiUntilAvailable": "후 복구",
      "uiLowQuota": "잔여량 부족",
      "uiNoReading": "측정값 없음",
      "uiReset": "초기화",
      "uiCurrent": "현재",
      "uiInUse": "사용 중",
      "ui5HLimit": "5시간 한도 도달",
      "uiWeeklyLimit": "주간 한도 도달",
      "uiTimeUnknown": "시간 미상",
      "uiNotSynced": "동기화 전",
      "uiNeed2Increases": "증가 기록 2회 이상 필요",
      "uiSessionReset": "세션 초기화",
      "uiWeeklyReset": "주간 초기화",
      "uiLastSync": "마지막 동기화",
      "uiPerTurn": "회당 추정",
      "uiAllAccountsHiddenEnableThem": "모든 계정이 숨겨졌습니다. 설정에서 켜세요.",
      "uiSortAccounts": "계정 정렬",
      "uiSmart": "자동",
      "uiEarliestResetFirstWith10": "10% 이상 남으면 초기화가 빠른 순, 나머지는 뒤로",
      "uiManual": "수동",
      "uiUseDragOrderFromAccounts": "계정에서 끌어 정한 순서",
      "uiPriority": "우선순위",
      "uiAccounts": "계정 관리",
      "uiSettingsSections": "설정 섹션",
      "uiDecrease": "줄이기",
      "uiIncrease": "늘리기",
      "uiAppearance": "모양 및 표시",
      "uiTheme": "테마",
      "uiNative": "기본",
      "uiMatchGeminiTheme": "Gemini 테마 따르기",
      "uiProGlow": "Pro 광원",
      "uiFrostedGlassInLightAnd": "밝고 어두운 반투명 유리",
      "uiAvatarFrame": "프로필 테두리",
      "uiFourColors": "4색",
      "uiListStyle": "목록 스타일",
      "uiPills": "캡슐",
      "uiRings": "고리",
      "uiAlwaysShowWeeklyReset": "주간 초기화 항상 표시",
      "uiShowBothCountdownsInEach": "각 행에 두 타이머 표시",
      "uiHideWeeklyQuota": "주간 한도 숨기기",
      "uiHideWeeklyBarAndColumn": "막대와 열만 숨기고 기록과 내보내기는 유지합니다.",
      "uiDetailsOnHover": "마우스를 올리면 상세 표시",
      "uiShowResetTimesAndPerturn": "초기화 시간과 회당 추정치 표시",
      "uiChartAndLayout": "차트 및 레이아웃",
      "uiRestoreDefaults": "기본값 복원",
      "uiResetChartAndLayout": "차트 및 레이아웃 초기화",
      "uiBarAnimation": "막대 애니메이션",
      "uiAnimationStyle": "동작 스타일",
      "uiNormal": "일반",
      "uiGrayTrailPausesThenShrinks": "회색 잔상이 멈췄다 축소됨",
      "uiHealthBar": "체력 막대",
      "uiRedTrailPausesThenShrinks": "연한 빨간 잔상이 멈췄다 축소됨",
      "uiPreviewDecreasingBalance": "잔여량 감소 미리보기",
      "uiPreviewRisingUsage": "사용량 증가 미리보기",
      "uiPreview": "미리보기",
      "uiInputAndProEffects": "입력 및 Pro 효과",
      "uiSwitchToProGlowTo": "Pro 광원으로 전환하면 적용됩니다.",
      "uiProInputStyle": "Pro 입력 스타일",
      "uiMatchGlassAndLowerGlow": "테마에 맞춰 유리와 하단 광원 동기화",
      "uiVoiceEffects": "음성 효과",
      "uiProRecordingWaves": "Pro 녹음 파형",
      "uiReplaceTheWaveformWithBlue": "기본 파형을 청보라 빛 물결로 대체",
      "uiPreviewWavesFor35S": "입력창에서 3.5초 미리보기",
      "uiPreviewGlow": "광원 미리보기",
      "uiDisplayAndInteraction": "표시 및 조작",
      "uiSendWithCtrlEnter": "Ctrl+Enter로 전송",
      "uiEnterAddsALineCtrlEnter": "Enter 줄바꿈, Ctrl+Enter 전송",
      "uiNotifications": "알림",
      "uiBackgroundReplyAlert": "백그라운드 응답 알림",
      "uiWhenAwayClickTheAlert": "다른 화면에서 알림을 눌러 돌아오기",
      "uiTestNotification": "알림 테스트",
      "uiTestSystemNotificationsNow": "시스템 알림 테스트",
      "uiTestingNotifications": "알림 테스트 중…",
      "uiClickToReturnToThis": "클릭하여 이 탭으로 돌아오기",
      "uiModelAndReasoningLock": "모델 및 추론 수준 고정",
      "uiDragAccountsToReorderPriority": "계정을 끌어 우선순위를 바꾸세요.",
      "uiAccountIndexEg4": "계정 번호 (예 4)",
      "uiNewAccountIndex": "새 계정 번호",
      "uiAdd": "추가",
      "uiEnterAValidIndexEg": "올바른 번호를 입력하세요 (예 4).",
      "uiAccountAlreadyListed": "이미 추가된 계정입니다.",
      "uiCurrentAccount": "현재 계정",
      "uiPath": "경로",
      "uiChartColor": "차트 색상",
      "uiSetChartAndHistoryMarker": "차트와 기록 점 색상 설정",
      "uiChooseColor": "색상 선택",
      "uiViewQuota": "한도 보기",
      "uiRemove": "삭제",
      "uiRefreshingAccounts": "계정 새로고침 중…",
      "uiSomeAccountsAreOutOf": "일부 계정 미갱신",
      "uiSomeUpdatesFailedTryLater": "일부 실패. 나중에 다시 시도하세요.",
      "uiClose": "닫기",
      "uiCustomModel": "사용자 모델",
      "uiNoListTypeManually": "목록 없음. 직접 입력하세요.",
      "uiLevelsFound": "감지된 수준",
      "uiPageModels": "페이지 모델",
      "uiScanStopped": "검색 중지",
      "uiNoMenuTypeManually": "메뉴 없음. 직접 입력하세요.",
      "uiNoAvailableModels": "사용 가능한 모델 없음",
      "uiModelsFound": "감지된 모델 수",
      "uiScanIncompleteTypeManually": "검색 미완료. 직접 입력하세요.",
      "uiEitherPresetIsValid": "두 프리셋 모두 허용",
      "uiRecordShortcut": "단축키 기록",
      "uiShortcutAlreadyUsedPickAnother": "이미 사용 중입니다. 다른 키를 고르세요.",
      "uiCancelRecording": "기록 취소",
      "uiPressKeysEscCancels": "키 입력 · Esc 취소",
      "uiKey": "키",
      "uiCheckAndSwitchTwoPresets": "두 프리셋 확인 및 전환",
      "uiStarsForHighReasoning": "높은 추론에 별 표시",
      "uiTurningOffKeepsPurpleAnd": "꺼도 보라색과 막대는 유지",
      "uiShortcut": "단축키",
      "uiLeaveBlankForOneModel": "모델 하나만 쓰면 비워두세요",
      "uiModelName": "모델 이름",
      "uiRescan": "다시 검색",
      "uiModel": "모델",
      "uiReasoningLevel": "추론 수준",
      "uiUnlocked": "고정 안 함",
      "uiUseCurrent": "현재 값 사용",
      "uiTestNow": "테스트",
      "uiClear": "지우기",
      "uiCannotLock": "고정 불가",
      "uiSet": "설정됨",
      "uiNotSet": "미설정",
      "uiChooseASpecificModelAuto": "자동은 고정할 수 없습니다. 모델을 선택하세요.",
      "uiReadingModelMenu": "메뉴 읽는 중…",
      "uiCaptured": "가져옴",
      "uiSetAModelFirst": "먼저 모델 설정",
      "uiTestingSwitch": "전환 테스트 중…",
      "uiTestPassed": "테스트 성공",
      "uiTestIncomplete": "테스트 미완료",
      "uiUnknownCause": "원인 불명",
      "uiCleared": "지움",
      "uiModelButtonMissing": "모델 버튼 없음",
      "uiModelButtonUnavailable": "모델 버튼 비활성",
      "uiCancelledOrUserTookOver": "취소 또는 사용자 개입",
      "uiModelMenuDidNotOpen": "모델 메뉴 열기 실패",
      "uiModelMissing": "모델 없음",
      "uiModelNotAppliedYet": "모델 미적용",
      "uiModelSwitchPending": "모델 전환 중",
      "uiCannotReopenModelMenu": "메뉴 다시 열기 실패",
      "uiReasoningMenuMissing": "추론 메뉴 없음",
      "uiCannotOpenReasoningSubmenu": "추론 하위 메뉴 열기 실패",
      "uiLevelMissing": "수준 없음",
      "uiLevelNotAppliedYet": "수준 미적용",
      "uiSwitchStopped": "전환 중지",
      "uiToolUnavailable": "도구 사용 불가",
      "uiWrongAccountCheckTheCurrent": "계정이 다릅니다. 현재 계정을 확인하세요.",
      "uiSwitchIncomplete": "전환 미완료",
      "uiScanningTestLater": "검색 중. 나중에 테스트하세요.",
      "uiHighReasoning": "높은 추론",
      "uiMainModel": "기본 모델",
      "uiPreset": "프리셋",
      "uiChatInputMissing": "채팅 입력창 없음",
      "uiSwitchManuallyOrWait": "직접 전환하거나 기다리세요",
      "uiChatUnavailableOrUserTook": "채팅 불가 또는 사용자 개입",
      "uiPageChangedSwitchInterrupted": "페이지 변경으로 전환 중단",
      "uiModelOutsidePresets": "프리셋 외 모델",
      "uiSwitchWith": "전환 키",
      "uiExtensionAlertFailed": "확장 알림 실패",
      "uiSentViaExtension": "확장 프로그램으로 전송됨",
      "uiUnknownError": "알 수 없는 오류",
      "uiExtensionAlertsUnavailable": "확장 알림 사용 불가",
      "uiNotificationFailed": "알림 실패",
      "uiBrowserNotificationsUnsupported": "브라우저 알림 미지원",
      "uiSentViaBrowser": "브라우저로 전송됨",
      "uiBrowserError": "브라우저 오류",
      "uiBlockedByBrowser": "브라우저에서 차단",
      "uiClickTestNotificationToGrant": "알림 테스트를 눌러 권한 부여",
      "uiGeminiReplyReady": "Gemini 응답 완료",
      "uiClickToView": "클릭하여 보기",
      "uiFinishRecordingBeforePreviewing": "녹음을 마친 후 미리 보세요",
      "uiNoVisibleWaveformOrEditor": "파형 또는 편집창 없음",
      "uiLanguage": "언어",
      "uiAutoPageOrSystem": "자동 (페이지 또는 시스템)",
      "sampleAction": "예시 보기",
      "sampleTitle": "예시",
      "sampleExit": "돌아가기",
      "sampleBase": "초기",
      "sampleReset": "초기화"
    },
    "fr": {
      "session": "Session",
      "weekly": "Hebdomadaire",
      "usedSuffix": "utilisé",
      "usedWord": "Utilisé",
      "remainingWord": "Restant",
      "usedBasis": "Utilisé",
      "remainingBasis": "Restant",
      "seen": "vu",
      "refreshTitle": "Actualiser",
      "loading": "Chargement des limites…",
      "updatedNow": "Mis à jour à l’instant",
      "resetsAt": "Réinitialisation à {time}",
      "resetsOn": "Réinitialisation le {day} à {time}",
      "glowColor": "Couleur de lueur",
      "glowBlue": "Bleu",
      "glowRed": "Rouge",
      "glowYellow": "Jaune",
      "glowGreen": "Vert",
      "inputBlur": "Flou saisie",
      "inputFeather": "Adoucissement",
      "tabAppearance": "Apparence",
      "tabGlowInput": "Lueur & saisie",
      "tabFeatures": "Fonctions",
      "tabAccounts": "Comptes",
      "displayModeTitle": "Mode quota",
      "cleanLinksTitle": "Liens directs",
      "cleanLinksDesc": "Retirer les redirections des liens externes",
      "uiBarSpeed": "Vitesse de barre",
      "uiTrailDelay": "Durée de la trace",
      "uiTrailFade": "Fondu de la trace",
      "uiDigitSpeed": "Vitesse des chiffres",
      "uiHintDuration": "Durée de l’aide",
      "uiSingleFillOpacity": "Opacité individuelle",
      "uiGroupFillOpacity": "Opacité du groupe",
      "uiFillDepth": "Profondeur",
      "uiSaturation": "Saturation",
      "uiLineButtonInset": "Marge du bouton courbe",
      "uiHigh": "Élevé",
      "uiMedium": "Moyen",
      "uiLow": "Faible",
      "uiPurple": "Violet",
      "uiCyan": "Cyan",
      "uiOrange": "Orange",
      "uiGray": "Gris",
      "uiRecordedUsage": "Consommation cumulée",
      "uiUpTo500RecordsPer": "500 relevés par compte sur 30 jours. Une hausse simple ou simultanée vaut un tour.",
      "uiAccount": "Compte",
      "ui5H": "5 h",
      "uiTurns": "Tours",
      "uiThisAccount": "Ce compte",
      "uiTotal": "Total",
      "ui5HSession": "Session de 5 h",
      "uiWeeklyQuota": "Quota hebdo",
      "uiHistory": "Historique",
      "uiHistoryStartsWithTheNext": "Historique dès le prochain relevé valide.",
      "uiLast": "Sur",
      "uiTimeRange": "Période",
      "ui5HCycle": "Cycle de 5 h",
      "uiToday": "Aujourd’hui",
      "uiAll": "Tout",
      "uiChartType": "Type de graphique",
      "uiLine": "Courbe",
      "uiBars": "Barres",
      "uiPrevious5HCycle": "Cycle précédent de 5 h",
      "uiNext5HCycle": "Cycle suivant de 5 h",
      "uiRestore": "Rétablir",
      "uiEnlarge": "Agrandir",
      "uiTurn0": "Tour {0}",
      "uiScrollToAdjust": "Régler à la molette",
      "uiShowMore": "Voir plus",
      "uiCollapse": "Réduire",
      "uiNoDataZoomOrChange": "Aucun relevé. Zoomez ou changez de période.",
      "uiExport": "Exporter",
      "uiClearAll": "Tout effacer",
      "uiClearAccount": "Effacer cet historique",
      "uiPermanentlyDeleteHistoryFor0": "Effacer définitivement l’historique de {0} ?",
      "uiMultiple": "Plusieurs",
      "uiSingle": "Unique",
      "uiViewHistory": "Voir l’historique",
      "uiShowAccountDetails": "Détails des comptes",
      "uiCheckGeminiRetryIn0": "Vérifiez Gemini. Réessayez dans ~{0} min après vérification ou limitation.",
      "uiRequestFailed": "Échec de la requête",
      "uiWrongAccountPathCheckSignin": "Chemin incorrect. Vérifiez la connexion.",
      "uiNoValidQuota": "Quota invalide",
      "uiNoChangeInTwoChecks": "Deux relevés inchangés après réponse",
      "uiQuotaRequestTimedOut": "Délai dépassé",
      "uiNetworkOrParsingError": "Erreur réseau ou de lecture",
      "uiQuotaRequestIncomplete": "Requête incomplète",
      "ui0TurnsLeft": "~{0} tours restants",
      "uiTooFewSamplesUsingWindow": "Peu de données, moyenne de période",
      "ui0turn12Samples": "~{0}%/tour · {1} ({2} relevés)",
      "uiRefresh": "Actualiser",
      "uiRefreshVisibleAccounts": "Actualiser les comptes visibles",
      "uiRefreshed": "Actualisé",
      "uiSettings": "Paramètres",
      "uiAccountsLimits": "Comptes et limites",
      "uiRemainingShowUsed": "Restant · voir l’utilisation",
      "uiUsedShowRemaining": "Utilisé · voir le reste",
      "uiBackToAccounts": "Retour aux comptes",
      "uiAwaitingQuota": "Quota en attente",
      "uiUntilReset": "avant réinitialisation",
      "uiLimitReached": "Limite atteinte",
      "uiundefinedRefreshDue": "↻ À actualiser",
      "uiUntilAvailable": "avant reprise",
      "uiLowQuota": "Quota faible",
      "uiNoReading": "Aucun relevé",
      "uiReset": "Réinitialisation",
      "uiCurrent": "Actuel",
      "uiInUse": "En cours",
      "ui5HLimit": "Limite 5 h",
      "uiWeeklyLimit": "Limite hebdo",
      "uiTimeUnknown": "Heure inconnue",
      "uiNotSynced": "Non synchronisé",
      "uiNeed2Increases": "≥2 hausses requises",
      "uiSessionReset": "Réinitialisation de session",
      "uiWeeklyReset": "Réinitialisation hebdo",
      "uiLastSync": "Dernière synchro",
      "uiPerTurn": "Par tour",
      "uiAllAccountsHiddenEnableThem": "Comptes masqués. Activez-les dans les paramètres.",
      "uiSortAccounts": "Trier les comptes",
      "uiSmart": "Auto",
      "uiEarliestResetFirstWith10": "Priorité au prochain reset avec ≥10% restants",
      "uiManual": "Manuel",
      "uiUseDragOrderFromAccounts": "Ordre défini dans Comptes",
      "uiPriority": "Priorité",
      "uiAccounts": "Comptes",
      "uiSettingsSections": "Rubriques",
      "uiDecrease": "Diminuer",
      "uiIncrease": "Augmenter",
      "uiAppearance": "Apparence",
      "uiTheme": "Thème",
      "uiNative": "Natif",
      "uiMatchGeminiTheme": "Suivre le thème Gemini",
      "uiProGlow": "Halo Pro",
      "uiFrostedGlassInLightAnd": "Verre dépoli clair ou sombre",
      "uiAvatarFrame": "Cadre d’avatar",
      "uiFourColors": "Quatre couleurs",
      "uiListStyle": "Style de liste",
      "uiPills": "Capsules",
      "uiRings": "Anneaux",
      "uiAlwaysShowWeeklyReset": "Toujours afficher le reset hebdo",
      "uiShowBothCountdownsInEach": "Deux comptes à rebours par ligne",
      "uiHideWeeklyQuota": "Masquer le quota hebdo",
      "uiHideWeeklyBarAndColumn": "Masquer barre et colonne. Suivi et export maintenus.",
      "uiDetailsOnHover": "Détails au survol",
      "uiShowResetTimesAndPerturn": "Voir heures de reset et estimation par tour",
      "uiChartAndLayout": "Graphique et disposition",
      "uiRestoreDefaults": "Réinitialiser",
      "uiResetChartAndLayout": "Réinitialiser graphique et disposition",
      "uiBarAnimation": "Animation de barre",
      "uiAnimationStyle": "Style d’animation",
      "uiNormal": "Normal",
      "uiGrayTrailPausesThenShrinks": "Trace grise puis retrait",
      "uiHealthBar": "Vie",
      "uiRedTrailPausesThenShrinks": "Trace rouge puis retrait",
      "uiPreviewDecreasingBalance": "Aperçu de la baisse",
      "uiPreviewRisingUsage": "Aperçu de la hausse",
      "uiPreview": "Aperçu",
      "uiInputAndProEffects": "Saisie et effets Pro",
      "uiSwitchToProGlowTo": "Activez Halo Pro pour appliquer.",
      "uiProInputStyle": "Saisie Pro",
      "uiMatchGlassAndLowerGlow": "Adapter verre et halo inférieur au thème",
      "uiVoiceEffects": "Effets vocaux",
      "uiProRecordingWaves": "Ondes Pro à l’enregistrement",
      "uiReplaceTheWaveformWithBlue": "Remplacer le signal par des ondes bleu-violet",
      "uiPreviewWavesFor35S": "Aperçu de 3,5 s dans la saisie",
      "uiPreviewGlow": "Tester le halo",
      "uiDisplayAndInteraction": "Affichage et interaction",
      "uiSendWithCtrlEnter": "Envoyer avec Ctrl+Enter",
      "uiEnterAddsALineCtrlEnter": "Entrée pour la ligne, Ctrl+Enter pour envoyer",
      "uiNotifications": "Notifications",
      "uiBackgroundReplyAlert": "Réponse en arrière-plan",
      "uiWhenAwayClickTheAlert": "Ailleurs, cliquez sur l’alerte pour revenir",
      "uiTestNotification": "Tester la notification",
      "uiTestSystemNotificationsNow": "Tester les notifications système",
      "uiTestingNotifications": "Test en cours…",
      "uiClickToReturnToThis": "Cliquer pour revenir à cet onglet",
      "uiModelAndReasoningLock": "Verrouillage du modèle et du raisonnement",
      "uiDragAccountsToReorderPriority": "Glissez les comptes pour les classer.",
      "uiAccountIndexEg4": "N° de compte (ex. 4)",
      "uiNewAccountIndex": "Nouveau numéro",
      "uiAdd": "Ajouter",
      "uiEnterAValidIndexEg": "Numéro valide requis (ex. 4).",
      "uiAccountAlreadyListed": "Compte déjà présent.",
      "uiCurrentAccount": "Compte actif",
      "uiPath": "Chemin",
      "uiChartColor": "Couleur du graphique",
      "uiSetChartAndHistoryMarker": "Couleur du graphique et des points",
      "uiChooseColor": "Choisir la couleur",
      "uiViewQuota": "Voir le quota",
      "uiRemove": "Retirer",
      "uiRefreshingAccounts": "Actualisation des comptes…",
      "uiSomeAccountsAreOutOf": "Certains comptes non actualisés",
      "uiSomeUpdatesFailedTryLater": "Échec partiel. Réessayez plus tard.",
      "uiClose": "Fermer",
      "uiCustomModel": "Modèle personnalisé",
      "uiNoListTypeManually": "Saisie manuelle sans liste.",
      "uiLevelsFound": "Niveaux détectés",
      "uiPageModels": "Modèles de la page",
      "uiScanStopped": "Analyse arrêtée",
      "uiNoMenuTypeManually": "Pas de menu. Saisie manuelle.",
      "uiNoAvailableModels": "Aucun modèle disponible",
      "uiModelsFound": "Modèles détectés",
      "uiScanIncompleteTypeManually": "Analyse incomplète. Saisie manuelle.",
      "uiEitherPresetIsValid": "Les deux profils sont valides",
      "uiRecordShortcut": "Enregistrer le raccourci",
      "uiShortcutAlreadyUsedPickAnother": "Raccourci utilisé. Changez-le.",
      "uiCancelRecording": "Annuler la saisie",
      "uiPressKeysEscCancels": "Tapez une combinaison · Esc annule",
      "uiKey": "Touche",
      "uiCheckAndSwitchTwoPresets": "Vérifier et changer de profil",
      "uiStarsForHighReasoning": "Étoiles en raisonnement élevé",
      "uiTurningOffKeepsPurpleAnd": "Désactiver conserve le violet et les barres",
      "uiShortcut": "Raccourci",
      "uiLeaveBlankForOneModel": "Laisser vide pour un modèle",
      "uiModelName": "Nom du modèle",
      "uiRescan": "Relancer",
      "uiModel": "Modèle",
      "uiReasoningLevel": "Niveau de raisonnement",
      "uiUnlocked": "Libre",
      "uiUseCurrent": "Capturer",
      "uiTestNow": "Tester",
      "uiClear": "Effacer",
      "uiCannotLock": "Verrouillage impossible",
      "uiSet": "Défini",
      "uiNotSet": "Non défini",
      "uiChooseASpecificModelAuto": "Choisissez un modèle précis. Auto ne peut être verrouillé.",
      "uiReadingModelMenu": "Lecture du menu…",
      "uiCaptured": "Capturé",
      "uiSetAModelFirst": "Définir un modèle d’abord",
      "uiTestingSwitch": "Test en cours…",
      "uiTestPassed": "Test réussi",
      "uiTestIncomplete": "Test incomplet",
      "uiUnknownCause": "Cause inconnue",
      "uiCleared": "Effacé",
      "uiModelButtonMissing": "Bouton de modèle absent",
      "uiModelButtonUnavailable": "Bouton indisponible",
      "uiCancelledOrUserTookOver": "Annulation ou intervention",
      "uiModelMenuDidNotOpen": "Menu des modèles inaccessible",
      "uiModelMissing": "Modèle absent",
      "uiModelNotAppliedYet": "Modèle en attente",
      "uiModelSwitchPending": "Changement en cours",
      "uiCannotReopenModelMenu": "Réouverture impossible",
      "uiReasoningMenuMissing": "Menu de raisonnement absent",
      "uiCannotOpenReasoningSubmenu": "Sous-menu inaccessible",
      "uiLevelMissing": "Niveau absent",
      "uiLevelNotAppliedYet": "Niveau en attente",
      "uiSwitchStopped": "Changement arrêté",
      "uiToolUnavailable": "Outil indisponible",
      "uiWrongAccountCheckTheCurrent": "Compte incorrect. Vérifiez le compte actif.",
      "uiSwitchIncomplete": "Changement incomplet",
      "uiScanningTestLater": "Analyse en cours. Réessayez plus tard.",
      "uiHighReasoning": "Raisonnement élevé",
      "uiMainModel": "Modèle principal",
      "uiPreset": "Profil",
      "uiChatInputMissing": "Champ de saisie absent",
      "uiSwitchManuallyOrWait": "Changer manuellement ou patienter",
      "uiChatUnavailableOrUserTook": "Chat indisponible ou intervention",
      "uiPageChangedSwitchInterrupted": "Page modifiée. Changement interrompu.",
      "uiModelOutsidePresets": "Modèle hors profils",
      "uiSwitchWith": "Changer avec",
      "uiExtensionAlertFailed": "Échec de l’alerte d’extension",
      "uiSentViaExtension": "Envoyé par l’extension",
      "uiUnknownError": "Erreur inconnue",
      "uiExtensionAlertsUnavailable": "Alertes d’extension indisponibles",
      "uiNotificationFailed": "Échec de notification",
      "uiBrowserNotificationsUnsupported": "Notifications du navigateur non prises en charge",
      "uiSentViaBrowser": "Envoyé par le navigateur",
      "uiBrowserError": "Erreur du navigateur",
      "uiBlockedByBrowser": "Bloqué par le navigateur",
      "uiClickTestNotificationToGrant": "Cliquer sur Tester la notification pour autoriser",
      "uiGeminiReplyReady": "Réponse Gemini prête",
      "uiClickToView": "Cliquer pour voir",
      "uiFinishRecordingBeforePreviewing": "Finir l’enregistrement avant l’aperçu",
      "uiNoVisibleWaveformOrEditor": "Aucune onde ni zone de saisie visible",
      "uiLanguage": "Langue",
      "uiAutoPageOrSystem": "Auto (page ou système)",
      "sampleAction": "Aperçu",
      "sampleTitle": "Exemple",
      "sampleExit": "Retour",
      "sampleBase": "Début",
      "sampleReset": "Remise à zéro"
    },
    "de": {
      "session": "Sitzung",
      "weekly": "Wöchentlich",
      "usedSuffix": "verbraucht",
      "usedWord": "Genutzt",
      "remainingWord": "Übrig",
      "usedBasis": "Genutzt",
      "remainingBasis": "Übrig",
      "seen": "gesehen",
      "refreshTitle": "Jetzt aktualisieren",
      "loading": "Nutzungslimits werden geladen…",
      "updatedNow": "Gerade aktualisiert",
      "resetsAt": "Zurücksetzung um {time}",
      "resetsOn": "Zurücksetzung am {day} um {time}",
      "glowColor": "Leuchtfarbe",
      "glowBlue": "Blau",
      "glowRed": "Rot",
      "glowYellow": "Gelb",
      "glowGreen": "Grün",
      "inputBlur": "Eingabe-Unschärfe",
      "inputFeather": "Übergang",
      "tabAppearance": "Darstellung",
      "tabGlowInput": "Licht & Feld",
      "tabFeatures": "Funktionen",
      "tabAccounts": "Konten",
      "displayModeTitle": "Anzeigemodus",
      "cleanLinksTitle": "Direktlinks",
      "cleanLinksDesc": "Weiterleitungen externer Links entfernen",
      "uiBarSpeed": "Balkentempo",
      "uiTrailDelay": "Nachleuchtdauer",
      "uiTrailFade": "Ausblenddauer",
      "uiDigitSpeed": "Zifferntempo",
      "uiHintDuration": "Hinweisdauer",
      "uiSingleFillOpacity": "Deckkraft einzeln",
      "uiGroupFillOpacity": "Deckkraft Gruppe",
      "uiFillDepth": "Fülltiefe",
      "uiSaturation": "Sättigung",
      "uiLineButtonInset": "Abstand der Linientaste",
      "uiHigh": "Hoch",
      "uiMedium": "Mittel",
      "uiLow": "Niedrig",
      "uiPurple": "Violett",
      "uiCyan": "Cyan",
      "uiOrange": "Orange",
      "uiGray": "Grau",
      "uiRecordedUsage": "Gesamtverbrauch",
      "uiUpTo500RecordsPer": "Max. 500 Einträge je Konto in 30 Tagen. Auch ein gleichzeitiger Anstieg zählt nur einmal.",
      "uiAccount": "Konto",
      "ui5H": "5 Std.",
      "uiTurns": "Runden",
      "uiThisAccount": "Dieses Konto",
      "uiTotal": "Summe",
      "ui5HSession": "5-Std.-Sitzung",
      "uiWeeklyQuota": "Wochenlimit",
      "uiHistory": "Verlauf",
      "uiHistoryStartsWithTheNext": "Verlauf ab der nächsten gültigen Messung.",
      "uiLast": "Letzte",
      "uiTimeRange": "Zeitraum",
      "ui5HCycle": "5-Std.-Zyklus",
      "uiToday": "Heute",
      "uiAll": "Alle",
      "uiChartType": "Diagrammtyp",
      "uiLine": "Linie",
      "uiBars": "Balken",
      "uiPrevious5HCycle": "Voriger 5-Std.-Zyklus",
      "uiNext5HCycle": "Nächster 5-Std.-Zyklus",
      "uiRestore": "Zurücksetzen",
      "uiEnlarge": "Vergrößern",
      "uiTurn0": "Runde {0}",
      "uiScrollToAdjust": "Mit Mausrad anpassen",
      "uiShowMore": "Mehr anzeigen",
      "uiCollapse": "Einklappen",
      "uiNoDataZoomOrChange": "Keine Daten. Zoomen oder Zeitraum ändern.",
      "uiExport": "Exportieren",
      "uiClearAll": "Alle löschen",
      "uiClearAccount": "Verlauf löschen",
      "uiPermanentlyDeleteHistoryFor0": "Verlauf von {0} unwiderruflich löschen?",
      "uiMultiple": "Mehrere",
      "uiSingle": "Einzeln",
      "uiViewHistory": "Verlauf anzeigen",
      "uiShowAccountDetails": "Kontodetails anzeigen",
      "uiCheckGeminiRetryIn0": "Prüfung oder Anfragelimit. Gemini prüfen, in ca. {0} Min. erneut versuchen.",
      "uiRequestFailed": "Anfrage fehlgeschlagen",
      "uiWrongAccountPathCheckSignin": "Falscher Kontopfad. Anmeldung prüfen.",
      "uiNoValidQuota": "Ungültiges Limit",
      "uiNoChangeInTwoChecks": "Zwei unveränderte Messungen nach Antwort",
      "uiQuotaRequestTimedOut": "Zeitüberschreitung",
      "uiNetworkOrParsingError": "Netzwerk- oder Lesefehler",
      "uiQuotaRequestIncomplete": "Anfrage unvollständig",
      "ui0TurnsLeft": "Noch ca. {0} Runden",
      "uiTooFewSamplesUsingWindow": "Zu wenig Daten, Zeitraumsmittel",
      "ui0turn12Samples": "~{0}%/Runde · {1} ({2} Werte)",
      "uiRefresh": "Aktualisieren",
      "uiRefreshVisibleAccounts": "Sichtbare Konten aktualisieren",
      "uiRefreshed": "Aktualisiert",
      "uiSettings": "Einstellungen",
      "uiAccountsLimits": "Konten und Limits",
      "uiRemainingShowUsed": "Verbleibend · Verbrauch zeigen",
      "uiUsedShowRemaining": "Verbraucht · Rest zeigen",
      "uiBackToAccounts": "Zurück zu Konten",
      "uiAwaitingQuota": "Limit ausstehend",
      "uiUntilReset": "bis Reset",
      "uiLimitReached": "Limit erreicht",
      "uiundefinedRefreshDue": "↻ Aktualisierung fällig",
      "uiUntilAvailable": "bis verfügbar",
      "uiLowQuota": "Wenig übrig",
      "uiNoReading": "Kein Messwert",
      "uiReset": "Reset",
      "uiCurrent": "Aktuell",
      "uiInUse": "In Benutzung",
      "ui5HLimit": "5-Std.-Limit",
      "uiWeeklyLimit": "Wochenlimit",
      "uiTimeUnknown": "Zeit unbekannt",
      "uiNotSynced": "Nicht synchronisiert",
      "uiNeed2Increases": "≥2 Anstiege nötig",
      "uiSessionReset": "Sitzungsreset",
      "uiWeeklyReset": "Wochenreset",
      "uiLastSync": "Letzte Synchronisierung",
      "uiPerTurn": "Pro Runde",
      "uiAllAccountsHiddenEnableThem": "Alle Konten ausgeblendet. In Einstellungen aktivieren.",
      "uiSortAccounts": "Konten sortieren",
      "uiSmart": "Auto",
      "uiEarliestResetFirstWith10": "Ab 10% Rest frühester Reset zuerst, andere zuletzt",
      "uiManual": "Manuell",
      "uiUseDragOrderFromAccounts": "Reihenfolge aus Konten",
      "uiPriority": "Priorität",
      "uiAccounts": "Konten",
      "uiSettingsSections": "Bereiche",
      "uiDecrease": "Verringern",
      "uiIncrease": "Erhöhen",
      "uiAppearance": "Darstellung",
      "uiTheme": "Design",
      "uiNative": "Nativ",
      "uiMatchGeminiTheme": "Gemini-Design übernehmen",
      "uiProGlow": "Pro-Leuchten",
      "uiFrostedGlassInLightAnd": "Helles und dunkles Milchglas",
      "uiAvatarFrame": "Profilrahmen",
      "uiFourColors": "Vier Farben",
      "uiListStyle": "Listenstil",
      "uiPills": "Kapseln",
      "uiRings": "Ringe",
      "uiAlwaysShowWeeklyReset": "Wochenreset immer zeigen",
      "uiShowBothCountdownsInEach": "Beide Timer je Zeile anzeigen",
      "uiHideWeeklyQuota": "Wochenlimit ausblenden",
      "uiHideWeeklyBarAndColumn": "Balken und Spalte ausblenden. Erfassung und Export bleiben aktiv.",
      "uiDetailsOnHover": "Details bei Mauszeigerkontakt",
      "uiShowResetTimesAndPerturn": "Reset-Zeiten und Schätzung pro Runde",
      "uiChartAndLayout": "Diagramm und Layout",
      "uiRestoreDefaults": "Standardwerte",
      "uiResetChartAndLayout": "Diagramm und Layout zurücksetzen",
      "uiBarAnimation": "Balkenanimation",
      "uiAnimationStyle": "Animationsstil",
      "uiNormal": "Normal",
      "uiGrayTrailPausesThenShrinks": "Graue Spur pausiert und schrumpft",
      "uiHealthBar": "Lebensbalken",
      "uiRedTrailPausesThenShrinks": "Rote Spur pausiert und schrumpft",
      "uiPreviewDecreasingBalance": "Abnahme testen",
      "uiPreviewRisingUsage": "Zunahme testen",
      "uiPreview": "Vorschau",
      "uiInputAndProEffects": "Eingabe und Pro-Effekte",
      "uiSwitchToProGlowTo": "Zum Anwenden Pro-Leuchten aktivieren.",
      "uiProInputStyle": "Pro-Eingabestil",
      "uiMatchGlassAndLowerGlow": "Glas und unteren Schein ans Design anpassen",
      "uiVoiceEffects": "Spracheffekte",
      "uiProRecordingWaves": "Pro-Aufnahmewellen",
      "uiReplaceTheWaveformWithBlue": "Blaue und violette Wellen statt Standardkurve",
      "uiPreviewWavesFor35S": "3,5 s Vorschau im Eingabefeld",
      "uiPreviewGlow": "Leuchten testen",
      "uiDisplayAndInteraction": "Anzeige und Bedienung",
      "uiSendWithCtrlEnter": "Mit Ctrl+Enter senden",
      "uiEnterAddsALineCtrlEnter": "Enter für Umbruch, Ctrl+Enter zum Senden",
      "uiNotifications": "Benachrichtigungen",
      "uiBackgroundReplyAlert": "Antwort im Hintergrund melden",
      "uiWhenAwayClickTheAlert": "Bei Abwesenheit per Hinweis zurückkehren",
      "uiTestNotification": "Testmeldung",
      "uiTestSystemNotificationsNow": "Systemmeldungen testen",
      "uiTestingNotifications": "Test läuft…",
      "uiClickToReturnToThis": "Klicken, um zum Tab zurückzukehren",
      "uiModelAndReasoningLock": "Modell und Denkstufe fixieren",
      "uiDragAccountsToReorderPriority": "Konten zum Sortieren ziehen.",
      "uiAccountIndexEg4": "Kontonummer (z. B. 4)",
      "uiNewAccountIndex": "Neue Kontonummer",
      "uiAdd": "Hinzufügen",
      "uiEnterAValidIndexEg": "Gültige Nummer eingeben (z. B. 4).",
      "uiAccountAlreadyListed": "Konto bereits vorhanden.",
      "uiCurrentAccount": "Aktuelles Konto",
      "uiPath": "Pfad",
      "uiChartColor": "Diagrammfarbe",
      "uiSetChartAndHistoryMarker": "Diagramm- und Punktfarbe anpassen",
      "uiChooseColor": "Farbe wählen",
      "uiViewQuota": "Limit anzeigen",
      "uiRemove": "Entfernen",
      "uiRefreshingAccounts": "Konten werden aktualisiert…",
      "uiSomeAccountsAreOutOf": "Einige Konten nicht aktualisiert",
      "uiSomeUpdatesFailedTryLater": "Teilfehler. Später erneut versuchen.",
      "uiClose": "Schließen",
      "uiCustomModel": "Eigenes Modell",
      "uiNoListTypeManually": "Keine Liste. Manuell eingeben.",
      "uiLevelsFound": "Erkannte Stufen",
      "uiPageModels": "Modelle der Seite",
      "uiScanStopped": "Suche beendet",
      "uiNoMenuTypeManually": "Kein Menü. Manuell eingeben.",
      "uiNoAvailableModels": "Keine Modelle verfügbar",
      "uiModelsFound": "Gefundene Modelle",
      "uiScanIncompleteTypeManually": "Suche unvollständig. Manuell eingeben.",
      "uiEitherPresetIsValid": "Beide Profile gültig",
      "uiRecordShortcut": "Tasten erfassen",
      "uiShortcutAlreadyUsedPickAnother": "Bereits belegt. Andere Tasten wählen.",
      "uiCancelRecording": "Aufnahme abbrechen",
      "uiPressKeysEscCancels": "Tasten drücken · Esc zum Abbruch",
      "uiKey": "Taste",
      "uiCheckAndSwitchTwoPresets": "Zwei Profile prüfen und wechseln",
      "uiStarsForHighReasoning": "Sterne bei hoher Denkstufe",
      "uiTurningOffKeepsPurpleAnd": "Aus behält Violett und Balken bei",
      "uiShortcut": "Tastenkürzel",
      "uiLeaveBlankForOneModel": "Für ein Modell leer lassen",
      "uiModelName": "Modellname",
      "uiRescan": "Neu suchen",
      "uiModel": "Modell",
      "uiReasoningLevel": "Denkstufe",
      "uiUnlocked": "Offen",
      "uiUseCurrent": "Übernehmen",
      "uiTestNow": "Testen",
      "uiClear": "Löschen",
      "uiCannotLock": "Nicht fixierbar",
      "uiSet": "Festgelegt",
      "uiNotSet": "Nicht festgelegt",
      "uiChooseASpecificModelAuto": "Konkretes Modell wählen. Auto ist nicht fixierbar.",
      "uiReadingModelMenu": "Menü wird gelesen…",
      "uiCaptured": "Übernommen",
      "uiSetAModelFirst": "Erst Modell festlegen",
      "uiTestingSwitch": "Wechsel wird getestet…",
      "uiTestPassed": "Test bestanden",
      "uiTestIncomplete": "Test unvollständig",
      "uiUnknownCause": "Ursache unbekannt",
      "uiCleared": "Gelöscht",
      "uiModelButtonMissing": "Modellschalter fehlt",
      "uiModelButtonUnavailable": "Modellschalter inaktiv",
      "uiCancelledOrUserTookOver": "Abbruch oder Benutzereingriff",
      "uiModelMenuDidNotOpen": "Modellmenü öffnet nicht",
      "uiModelMissing": "Modell fehlt",
      "uiModelNotAppliedYet": "Modell noch nicht aktiv",
      "uiModelSwitchPending": "Wechsel läuft",
      "uiCannotReopenModelMenu": "Menü öffnet nicht erneut",
      "uiReasoningMenuMissing": "Denkmenü fehlt",
      "uiCannotOpenReasoningSubmenu": "Untermenü öffnet nicht",
      "uiLevelMissing": "Stufe fehlt",
      "uiLevelNotAppliedYet": "Stufe noch nicht aktiv",
      "uiSwitchStopped": "Wechsel gestoppt",
      "uiToolUnavailable": "Werkzeug nicht verfügbar",
      "uiWrongAccountCheckTheCurrent": "Falsches Konto. Aktives Konto prüfen.",
      "uiSwitchIncomplete": "Wechsel unvollständig",
      "uiScanningTestLater": "Suche läuft. Später testen.",
      "uiHighReasoning": "Hohe Denkstufe",
      "uiMainModel": "Standardmodell",
      "uiPreset": "Profil",
      "uiChatInputMissing": "Eingabefeld fehlt",
      "uiSwitchManuallyOrWait": "Manuell wechseln oder warten",
      "uiChatUnavailableOrUserTook": "Chat nicht verfügbar oder Eingriff",
      "uiPageChangedSwitchInterrupted": "Seite geändert. Wechsel abgebrochen.",
      "uiModelOutsidePresets": "Modell außerhalb der Profile",
      "uiSwitchWith": "Wechsel mit",
      "uiExtensionAlertFailed": "Erweiterungsmeldung fehlgeschlagen",
      "uiSentViaExtension": "Über Erweiterung gesendet",
      "uiUnknownError": "Unbekannter Fehler",
      "uiExtensionAlertsUnavailable": "Erweiterungsmeldungen nicht verfügbar",
      "uiNotificationFailed": "Benachrichtigung fehlgeschlagen",
      "uiBrowserNotificationsUnsupported": "Browsermeldungen nicht unterstützt",
      "uiSentViaBrowser": "Über Browser gesendet",
      "uiBrowserError": "Browserfehler",
      "uiBlockedByBrowser": "Vom Browser blockiert",
      "uiClickTestNotificationToGrant": "Zum Erlauben Testmeldung anklicken",
      "uiGeminiReplyReady": "Gemini-Antwort fertig",
      "uiClickToView": "Zum Anzeigen klicken",
      "uiFinishRecordingBeforePreviewing": "Erst Aufnahme beenden",
      "uiNoVisibleWaveformOrEditor": "Keine Welle oder Eingabe sichtbar",
      "uiLanguage": "Sprache",
      "uiAutoPageOrSystem": "Auto (Seite oder System)",
      "sampleAction": "Vorschau",
      "sampleTitle": "Beispiel",
      "sampleExit": "Zurück",
      "sampleBase": "Start",
      "sampleReset": "Reset"
    },
    "pt": {
      "session": "Sessão",
      "weekly": "Semanal",
      "usedSuffix": "usado",
      "usedWord": "Usado",
      "remainingWord": "Restante",
      "usedBasis": "Usado",
      "remainingBasis": "Restante",
      "seen": "visto",
      "refreshTitle": "Atualizar agora",
      "loading": "Carregando limites de uso…",
      "updatedNow": "Atualizado agora",
      "resetsAt": "Reinicia às {time}",
      "resetsOn": "Reinicia em {day} às {time}",
      "glowColor": "Cor do brilho",
      "glowBlue": "Azul",
      "glowRed": "Vermelho",
      "glowYellow": "Amarelo",
      "glowGreen": "Verde",
      "inputBlur": "Desfoque",
      "inputFeather": "Suavização",
      "tabAppearance": "Aparência",
      "tabGlowInput": "Brilho e campo",
      "tabFeatures": "Recursos",
      "tabAccounts": "Contas",
      "displayModeTitle": "Modo da cota",
      "cleanLinksTitle": "Links diretos",
      "cleanLinksDesc": "Remover redirecionamentos de links externos",
      "uiBarSpeed": "Velocidade da barra",
      "uiTrailDelay": "Pausa do rastro",
      "uiTrailFade": "Duração do efeito",
      "uiDigitSpeed": "Velocidade dos dígitos",
      "uiHintDuration": "Duração do aviso",
      "uiSingleFillOpacity": "Opacidade individual",
      "uiGroupFillOpacity": "Opacidade do grupo",
      "uiFillDepth": "Profundidade",
      "uiSaturation": "Saturação",
      "uiLineButtonInset": "Margem do botão de linha",
      "uiHigh": "Alto",
      "uiMedium": "Médio",
      "uiLow": "Baixo",
      "uiPurple": "Roxo",
      "uiCyan": "Ciano",
      "uiOrange": "Laranja",
      "uiGray": "Cinza",
      "uiRecordedUsage": "Uso acumulado",
      "uiUpTo500RecordsPer": "Até 500 registros por conta em 30 dias. Um aumento em uma ou nas duas barras conta uma rodada.",
      "uiAccount": "Conta",
      "ui5H": "5 h",
      "uiTurns": "Rodadas",
      "uiThisAccount": "Esta conta",
      "uiTotal": "Total",
      "ui5HSession": "Sessão de 5 h",
      "uiWeeklyQuota": "Cota semanal",
      "uiHistory": "Histórico",
      "uiHistoryStartsWithTheNext": "Histórico a partir da próxima leitura válida.",
      "uiLast": "Últimas",
      "uiTimeRange": "Período",
      "ui5HCycle": "Ciclo de 5 h",
      "uiToday": "Hoje",
      "uiAll": "Tudo",
      "uiChartType": "Tipo de gráfico",
      "uiLine": "Linha",
      "uiBars": "Barras",
      "uiPrevious5HCycle": "Ciclo anterior de 5 h",
      "uiNext5HCycle": "Próximo ciclo de 5 h",
      "uiRestore": "Restaurar",
      "uiEnlarge": "Ampliar",
      "uiTurn0": "Rodada {0}",
      "uiScrollToAdjust": "Ajuste com a roda",
      "uiShowMore": "Ver mais",
      "uiCollapse": "Recolher",
      "uiNoDataZoomOrChange": "Sem dados. Amplie ou mude o período.",
      "uiExport": "Exportar",
      "uiClearAll": "Limpar tudo",
      "uiClearAccount": "Limpar histórico",
      "uiPermanentlyDeleteHistoryFor0": "Apagar permanentemente o histórico de {0}?",
      "uiMultiple": "Várias",
      "uiSingle": "Uma",
      "uiViewHistory": "Ver histórico",
      "uiShowAccountDetails": "Ver detalhes das contas",
      "uiCheckGeminiRetryIn0": "Verifique o Gemini. Tente em ~{0} min após verificação ou limite.",
      "uiRequestFailed": "Falha na solicitação",
      "uiWrongAccountPathCheckSignin": "Caminho incorreto. Confira o login.",
      "uiNoValidQuota": "Cota inválida",
      "uiNoChangeInTwoChecks": "Duas leituras iguais após a resposta",
      "uiQuotaRequestTimedOut": "Tempo esgotado",
      "uiNetworkOrParsingError": "Erro de rede ou leitura",
      "uiQuotaRequestIncomplete": "Solicitação incompleta",
      "ui0TurnsLeft": "Restam ~{0} rodadas",
      "uiTooFewSamplesUsingWindow": "Poucos dados, média do período",
      "ui0turn12Samples": "~{0}%/rodada · {1} ({2} amostras)",
      "uiRefresh": "Atualizar",
      "uiRefreshVisibleAccounts": "Atualizar contas visíveis",
      "uiRefreshed": "Atualizado",
      "uiSettings": "Configurações",
      "uiAccountsLimits": "Contas e limites",
      "uiRemainingShowUsed": "Restante · ver uso",
      "uiUsedShowRemaining": "Usado · ver restante",
      "uiBackToAccounts": "Voltar às contas",
      "uiAwaitingQuota": "Aguardando cota",
      "uiUntilReset": "até reiniciar",
      "uiLimitReached": "Limite atingido",
      "uiundefinedRefreshDue": "↻ Atualize",
      "uiUntilAvailable": "até recuperar",
      "uiLowQuota": "Cota baixa",
      "uiNoReading": "Sem leitura",
      "uiReset": "Reinício",
      "uiCurrent": "Atual",
      "uiInUse": "Em uso",
      "ui5HLimit": "Limite 5 h",
      "uiWeeklyLimit": "Limite semanal",
      "uiTimeUnknown": "Horário desconhecido",
      "uiNotSynced": "Sem sincronização",
      "uiNeed2Increases": "Requer ≥2 aumentos",
      "uiSessionReset": "Reinício da sessão",
      "uiWeeklyReset": "Reinício semanal",
      "uiLastSync": "Última sincronização",
      "uiPerTurn": "Por rodada",
      "uiAllAccountsHiddenEnableThem": "Contas ocultas. Ative nas configurações.",
      "uiSortAccounts": "Ordenar contas",
      "uiSmart": "Auto",
      "uiEarliestResetFirstWith10": "Primeiro o reinício mais próximo com ≥10% restante",
      "uiManual": "Manual",
      "uiUseDragOrderFromAccounts": "Ordem definida em Contas",
      "uiPriority": "Prioridade",
      "uiAccounts": "Contas",
      "uiSettingsSections": "Seções",
      "uiDecrease": "Diminuir",
      "uiIncrease": "Aumentar",
      "uiAppearance": "Aparência",
      "uiTheme": "Tema",
      "uiNative": "Nativo",
      "uiMatchGeminiTheme": "Seguir o tema Gemini",
      "uiProGlow": "Brilho Pro",
      "uiFrostedGlassInLightAnd": "Vidro fosco claro e escuro",
      "uiAvatarFrame": "Moldura do avatar",
      "uiFourColors": "Quatro cores",
      "uiListStyle": "Estilo da lista",
      "uiPills": "Cápsulas",
      "uiRings": "Anéis",
      "uiAlwaysShowWeeklyReset": "Sempre mostrar reinício semanal",
      "uiShowBothCountdownsInEach": "Dois temporizadores por linha",
      "uiHideWeeklyQuota": "Ocultar cota semanal",
      "uiHideWeeklyBarAndColumn": "Oculta barra e coluna. Mantém registro e exportação.",
      "uiDetailsOnHover": "Detalhes ao passar o mouse",
      "uiShowResetTimesAndPerturn": "Ver reinícios e estimativa por rodada",
      "uiChartAndLayout": "Gráfico e layout",
      "uiRestoreDefaults": "Restaurar padrões",
      "uiResetChartAndLayout": "Redefinir gráfico e layout",
      "uiBarAnimation": "Animação da barra",
      "uiAnimationStyle": "Estilo da animação",
      "uiNormal": "Normal",
      "uiGrayTrailPausesThenShrinks": "Rastro cinza pausa e encolhe",
      "uiHealthBar": "Barra de vida",
      "uiRedTrailPausesThenShrinks": "Rastro vermelho pausa e encolhe",
      "uiPreviewDecreasingBalance": "Prévia da redução",
      "uiPreviewRisingUsage": "Prévia do aumento",
      "uiPreview": "Prévia",
      "uiInputAndProEffects": "Entrada e efeitos Pro",
      "uiSwitchToProGlowTo": "Ative Brilho Pro para aplicar.",
      "uiProInputStyle": "Estilo Pro na entrada",
      "uiMatchGlassAndLowerGlow": "Ajustar vidro e brilho inferior ao tema",
      "uiVoiceEffects": "Efeitos de voz",
      "uiProRecordingWaves": "Ondas de gravação Pro",
      "uiReplaceTheWaveformWithBlue": "Usar ondas azuis e violetas no lugar da forma padrão",
      "uiPreviewWavesFor35S": "Prévia de 3,5 s na entrada",
      "uiPreviewGlow": "Testar brilho",
      "uiDisplayAndInteraction": "Exibição e interação",
      "uiSendWithCtrlEnter": "Enviar com Ctrl+Enter",
      "uiEnterAddsALineCtrlEnter": "Enter quebra a linha, Ctrl+Enter envia",
      "uiNotifications": "Notificações",
      "uiBackgroundReplyAlert": "Aviso de resposta em segundo plano",
      "uiWhenAwayClickTheAlert": "Fora da aba, clique no aviso para voltar",
      "uiTestNotification": "Testar aviso",
      "uiTestSystemNotificationsNow": "Testar avisos do sistema",
      "uiTestingNotifications": "Testando avisos…",
      "uiClickToReturnToThis": "Clique para voltar à aba",
      "uiModelAndReasoningLock": "Fixar modelo e raciocínio",
      "uiDragAccountsToReorderPriority": "Arraste para mudar a prioridade.",
      "uiAccountIndexEg4": "Índice da conta (ex. 4)",
      "uiNewAccountIndex": "Novo índice",
      "uiAdd": "Adicionar",
      "uiEnterAValidIndexEg": "Informe um índice válido (ex. 4).",
      "uiAccountAlreadyListed": "Conta já listada.",
      "uiCurrentAccount": "Conta atual",
      "uiPath": "Caminho",
      "uiChartColor": "Cor do gráfico",
      "uiSetChartAndHistoryMarker": "Cor do gráfico e dos pontos",
      "uiChooseColor": "Escolher cor",
      "uiViewQuota": "Ver cota",
      "uiRemove": "Remover",
      "uiRefreshingAccounts": "Atualizando contas…",
      "uiSomeAccountsAreOutOf": "Algumas contas desatualizadas",
      "uiSomeUpdatesFailedTryLater": "Falha parcial. Tente mais tarde.",
      "uiClose": "Fechar",
      "uiCustomModel": "Modelo personalizado",
      "uiNoListTypeManually": "Sem lista. Digite o nome.",
      "uiLevelsFound": "Níveis detectados",
      "uiPageModels": "Modelos da página",
      "uiScanStopped": "Busca interrompida",
      "uiNoMenuTypeManually": "Sem menu. Digite o nome.",
      "uiNoAvailableModels": "Sem modelos disponíveis",
      "uiModelsFound": "Modelos detectados",
      "uiScanIncompleteTypeManually": "Busca incompleta. Digite o nome.",
      "uiEitherPresetIsValid": "Ambos os perfis são válidos",
      "uiRecordShortcut": "Gravar atalho",
      "uiShortcutAlreadyUsedPickAnother": "Atalho em uso. Escolha outro.",
      "uiCancelRecording": "Cancelar gravação",
      "uiPressKeysEscCancels": "Pressione as teclas · Esc cancela",
      "uiKey": "Tecla",
      "uiCheckAndSwitchTwoPresets": "Verificar e alternar dois perfis",
      "uiStarsForHighReasoning": "Estrelas no nível alto",
      "uiTurningOffKeepsPurpleAnd": "Desativar mantém roxo e barras",
      "uiShortcut": "Atalho",
      "uiLeaveBlankForOneModel": "Deixe vazio para um modelo",
      "uiModelName": "Nome do modelo",
      "uiRescan": "Buscar de novo",
      "uiModel": "Modelo",
      "uiReasoningLevel": "Nível de raciocínio",
      "uiUnlocked": "Livre",
      "uiUseCurrent": "Usar atual",
      "uiTestNow": "Testar",
      "uiClear": "Limpar",
      "uiCannotLock": "Não pode fixar",
      "uiSet": "Definido",
      "uiNotSet": "Não definido",
      "uiChooseASpecificModelAuto": "Escolha um modelo específico. Auto não pode ser fixado.",
      "uiReadingModelMenu": "Lendo menu…",
      "uiCaptured": "Capturado",
      "uiSetAModelFirst": "Defina um modelo primeiro",
      "uiTestingSwitch": "Testando troca…",
      "uiTestPassed": "Teste concluído",
      "uiTestIncomplete": "Teste incompleto",
      "uiUnknownCause": "Causa desconhecida",
      "uiCleared": "Limpo",
      "uiModelButtonMissing": "Botão de modelo ausente",
      "uiModelButtonUnavailable": "Botão indisponível",
      "uiCancelledOrUserTookOver": "Cancelado ou intervenção manual",
      "uiModelMenuDidNotOpen": "Menu de modelos não abriu",
      "uiModelMissing": "Modelo ausente",
      "uiModelNotAppliedYet": "Modelo ainda não aplicado",
      "uiModelSwitchPending": "Troca em andamento",
      "uiCannotReopenModelMenu": "Falha ao reabrir o menu",
      "uiReasoningMenuMissing": "Menu de raciocínio ausente",
      "uiCannotOpenReasoningSubmenu": "Falha ao abrir submenu",
      "uiLevelMissing": "Nível ausente",
      "uiLevelNotAppliedYet": "Nível ainda não aplicado",
      "uiSwitchStopped": "Troca interrompida",
      "uiToolUnavailable": "Ferramenta indisponível",
      "uiWrongAccountCheckTheCurrent": "Conta incorreta. Confira a atual.",
      "uiSwitchIncomplete": "Troca incompleta",
      "uiScanningTestLater": "Buscando. Teste depois.",
      "uiHighReasoning": "Raciocínio alto",
      "uiMainModel": "Modelo principal",
      "uiPreset": "Perfil",
      "uiChatInputMissing": "Entrada do chat ausente",
      "uiSwitchManuallyOrWait": "Troque manualmente ou aguarde",
      "uiChatUnavailableOrUserTook": "Chat indisponível ou intervenção",
      "uiPageChangedSwitchInterrupted": "Página alterada. Troca interrompida.",
      "uiModelOutsidePresets": "Modelo fora dos perfis",
      "uiSwitchWith": "Trocar com",
      "uiExtensionAlertFailed": "Falha no aviso da extensão",
      "uiSentViaExtension": "Enviado pela extensão",
      "uiUnknownError": "Erro desconhecido",
      "uiExtensionAlertsUnavailable": "Avisos da extensão indisponíveis",
      "uiNotificationFailed": "Falha na notificação",
      "uiBrowserNotificationsUnsupported": "Navegador sem suporte a notificações",
      "uiSentViaBrowser": "Enviado pelo navegador",
      "uiBrowserError": "Erro do navegador",
      "uiBlockedByBrowser": "Bloqueado pelo navegador",
      "uiClickTestNotificationToGrant": "Clique em Testar aviso para permitir",
      "uiGeminiReplyReady": "Resposta do Gemini pronta",
      "uiClickToView": "Clique para ver",
      "uiFinishRecordingBeforePreviewing": "Termine a gravação primeiro",
      "uiNoVisibleWaveformOrEditor": "Sem onda ou editor visível",
      "uiLanguage": "Idioma",
      "uiAutoPageOrSystem": "Auto (página ou sistema)",
      "sampleAction": "Prévia",
      "sampleTitle": "Exemplo",
      "sampleExit": "Voltar",
      "sampleBase": "Início",
      "sampleReset": "Reinício"
    },
    "ru": {
      "session": "Сеанс",
      "weekly": "Неделя",
      "usedSuffix": "использовано",
      "usedWord": "Использовано",
      "remainingWord": "Осталось",
      "usedBasis": "Использовано",
      "remainingBasis": "Осталось",
      "seen": "просмотрено",
      "refreshTitle": "Обновить сейчас",
      "loading": "Загрузка лимитов…",
      "updatedNow": "Только что обновлено",
      "resetsAt": "Сброс в {time}",
      "resetsOn": "Сброс {day} в {time}",
      "glowColor": "Цвет свечения",
      "glowBlue": "Синий",
      "glowRed": "Красный",
      "glowYellow": "Жёлтый",
      "glowGreen": "Зелёный",
      "inputBlur": "Размытие поля",
      "inputFeather": "Растушёвка",
      "tabAppearance": "Внешний вид",
      "tabGlowInput": "Свет и поле",
      "tabFeatures": "Функции",
      "tabAccounts": "Аккаунты",
      "displayModeTitle": "Режим квоты",
      "cleanLinksTitle": "Прямые ссылки",
      "cleanLinksDesc": "Убирать обёртки редиректов у внешних ссылок",
      "uiBarSpeed": "Скорость шкалы",
      "uiTrailDelay": "Задержка следа",
      "uiTrailFade": "Затухание следа",
      "uiDigitSpeed": "Скорость цифр",
      "uiHintDuration": "Время подсказки",
      "uiSingleFillOpacity": "Непрозрачность одного",
      "uiGroupFillOpacity": "Непрозрачность группы",
      "uiFillDepth": "Глубина",
      "uiSaturation": "Насыщенность",
      "uiLineButtonInset": "Отступ кнопки линии",
      "uiHigh": "Высокий",
      "uiMedium": "Средний",
      "uiLow": "Низкий",
      "uiPurple": "Фиолетовый",
      "uiCyan": "Голубой",
      "uiOrange": "Оранжевый",
      "uiGray": "Серый",
      "uiRecordedUsage": "Суммарный расход",
      "uiUpTo500RecordsPer": "До 500 записей на аккаунт за 30 дней. Рост одного или обоих показателей считается одним ходом.",
      "uiAccount": "Аккаунт",
      "ui5H": "5 ч",
      "uiTurns": "Ходы",
      "uiThisAccount": "Этот аккаунт",
      "uiTotal": "Итого",
      "ui5HSession": "Сеанс 5 ч",
      "uiWeeklyQuota": "Лимит недели",
      "uiHistory": "История",
      "uiHistoryStartsWithTheNext": "История появится после успешного чтения.",
      "uiLast": "За",
      "uiTimeRange": "Период",
      "ui5HCycle": "Цикл 5 ч",
      "uiToday": "Сегодня",
      "uiAll": "Все",
      "uiChartType": "Тип графика",
      "uiLine": "Линия",
      "uiBars": "Столбцы",
      "uiPrevious5HCycle": "Предыдущий цикл 5 ч",
      "uiNext5HCycle": "Следующий цикл 5 ч",
      "uiRestore": "Восстановить",
      "uiEnlarge": "Увеличить",
      "uiTurn0": "Ход {0}",
      "uiScrollToAdjust": "Настройка колёсиком",
      "uiShowMore": "Ещё",
      "uiCollapse": "Свернуть",
      "uiNoDataZoomOrChange": "Нет данных. Смените масштаб или период.",
      "uiExport": "Экспорт",
      "uiClearAll": "Очистить всё",
      "uiClearAccount": "Очистить историю",
      "uiPermanentlyDeleteHistoryFor0": "Навсегда удалить историю {0}?",
      "uiMultiple": "Несколько",
      "uiSingle": "Один",
      "uiViewHistory": "Открыть историю",
      "uiShowAccountDetails": "Сведения об аккаунтах",
      "uiCheckGeminiRetryIn0": "Проверка или ограничение. Проверьте Gemini и повторите через ~{0} мин.",
      "uiRequestFailed": "Ошибка запроса",
      "uiWrongAccountPathCheckSignin": "Неверный путь. Проверьте вход.",
      "uiNoValidQuota": "Лимит не найден",
      "uiNoChangeInTwoChecks": "Два замера без изменений после ответа",
      "uiQuotaRequestTimedOut": "Время ожидания истекло",
      "uiNetworkOrParsingError": "Ошибка сети или разбора",
      "uiQuotaRequestIncomplete": "Запрос не завершён",
      "ui0TurnsLeft": "Осталось ~{0} ходов",
      "uiTooFewSamplesUsingWindow": "Мало данных, среднее за период",
      "ui0turn12Samples": "~{0}%/ход · {1} (замеров {2})",
      "uiRefresh": "Обновить",
      "uiRefreshVisibleAccounts": "Обновить видимые аккаунты",
      "uiRefreshed": "Обновлено",
      "uiSettings": "Настройки",
      "uiAccountsLimits": "Аккаунты и лимиты",
      "uiRemainingShowUsed": "Остаток · показать расход",
      "uiUsedShowRemaining": "Расход · показать остаток",
      "uiBackToAccounts": "К аккаунтам",
      "uiAwaitingQuota": "Ожидание лимита",
      "uiUntilReset": "до сброса",
      "uiLimitReached": "Лимит исчерпан",
      "uiundefinedRefreshDue": "↻ Пора обновить",
      "uiUntilAvailable": "до восстановления",
      "uiLowQuota": "Мало осталось",
      "uiNoReading": "Нет данных",
      "uiReset": "Сброс",
      "uiCurrent": "Текущий",
      "uiInUse": "Используется",
      "ui5HLimit": "Лимит 5 ч",
      "uiWeeklyLimit": "Лимит недели",
      "uiTimeUnknown": "Время неизвестно",
      "uiNotSynced": "Нет синхронизации",
      "uiNeed2Increases": "Нужно ≥2 приростов",
      "uiSessionReset": "Сброс сеанса",
      "uiWeeklyReset": "Сброс недели",
      "uiLastSync": "Синхронизация",
      "uiPerTurn": "За ход",
      "uiAllAccountsHiddenEnableThem": "Все аккаунты скрыты. Включите их в настройках.",
      "uiSortAccounts": "Сортировка",
      "uiSmart": "Авто",
      "uiEarliestResetFirstWith10": "Сначала ближайший сброс при остатке ≥10%, затем остальные",
      "uiManual": "Вручную",
      "uiUseDragOrderFromAccounts": "Порядок из списка аккаунтов",
      "uiPriority": "Приоритет",
      "uiAccounts": "Аккаунты",
      "uiSettingsSections": "Разделы настроек",
      "uiDecrease": "Уменьшить",
      "uiIncrease": "Увеличить",
      "uiAppearance": "Внешний вид",
      "uiTheme": "Тема",
      "uiNative": "Системная",
      "uiMatchGeminiTheme": "Как в Gemini",
      "uiProGlow": "Сияние Pro",
      "uiFrostedGlassInLightAnd": "Матовое стекло в обеих темах",
      "uiAvatarFrame": "Рамка аватара",
      "uiFourColors": "Четыре цвета",
      "uiListStyle": "Вид списка",
      "uiPills": "Капсулы",
      "uiRings": "Кольца",
      "uiAlwaysShowWeeklyReset": "Всегда показывать сброс недели",
      "uiShowBothCountdownsInEach": "Оба таймера в каждой строке",
      "uiHideWeeklyQuota": "Скрыть лимит недели",
      "uiHideWeeklyBarAndColumn": "Скрывает шкалу и столбец. Учёт и экспорт сохраняются.",
      "uiDetailsOnHover": "Подробности при наведении",
      "uiShowResetTimesAndPerturn": "Время сброса и оценка за ход",
      "uiChartAndLayout": "График и макет",
      "uiRestoreDefaults": "По умолчанию",
      "uiResetChartAndLayout": "Сбросить график и макет",
      "uiBarAnimation": "Анимация шкалы",
      "uiAnimationStyle": "Вид анимации",
      "uiNormal": "Обычный",
      "uiGrayTrailPausesThenShrinks": "Серый след с паузой и сжатием",
      "uiHealthBar": "Здоровье",
      "uiRedTrailPausesThenShrinks": "Красный след с паузой и сжатием",
      "uiPreviewDecreasingBalance": "Просмотр убывания",
      "uiPreviewRisingUsage": "Просмотр роста",
      "uiPreview": "Просмотр",
      "uiInputAndProEffects": "Ввод и эффекты Pro",
      "uiSwitchToProGlowTo": "Включите «Сияние Pro» для применения.",
      "uiProInputStyle": "Стиль ввода Pro",
      "uiMatchGlassAndLowerGlow": "Стекло и нижняя подсветка в тон теме",
      "uiVoiceEffects": "Эффекты голоса",
      "uiProRecordingWaves": "Волны записи Pro",
      "uiReplaceTheWaveformWithBlue": "Заменить сигнал сине-фиолетовыми волнами",
      "uiPreviewWavesFor35S": "Просмотр волн в поле ввода 3,5 с",
      "uiPreviewGlow": "Проверить свечение",
      "uiDisplayAndInteraction": "Экран и управление",
      "uiSendWithCtrlEnter": "Отправка по Ctrl+Enter",
      "uiEnterAddsALineCtrlEnter": "Enter для новой строки, Ctrl+Enter для отправки",
      "uiNotifications": "Уведомления",
      "uiBackgroundReplyAlert": "Ответ в фоне",
      "uiWhenAwayClickTheAlert": "Нажмите уведомление, чтобы вернуться из другого окна",
      "uiTestNotification": "Тест уведомления",
      "uiTestSystemNotificationsNow": "Проверить системные уведомления",
      "uiTestingNotifications": "Проверка уведомлений…",
      "uiClickToReturnToThis": "Нажмите для возврата на вкладку",
      "uiModelAndReasoningLock": "Фиксация модели и глубины анализа",
      "uiDragAccountsToReorderPriority": "Перетащите для смены приоритета.",
      "uiAccountIndexEg4": "Номер аккаунта (напр. 4)",
      "uiNewAccountIndex": "Новый номер",
      "uiAdd": "Добавить",
      "uiEnterAValidIndexEg": "Введите верный номер (напр. 4).",
      "uiAccountAlreadyListed": "Аккаунт уже в списке.",
      "uiCurrentAccount": "Текущий аккаунт",
      "uiPath": "Путь",
      "uiChartColor": "Цвет графика",
      "uiSetChartAndHistoryMarker": "Цвет графика и точек истории",
      "uiChooseColor": "Выбор цвета",
      "uiViewQuota": "Смотреть лимит",
      "uiRemove": "Удалить",
      "uiRefreshingAccounts": "Обновление аккаунтов…",
      "uiSomeAccountsAreOutOf": "Не все аккаунты обновлены",
      "uiSomeUpdatesFailedTryLater": "Частичный сбой. Повторите позже.",
      "uiClose": "Закрыть",
      "uiCustomModel": "Своя модель",
      "uiNoListTypeManually": "Нет списка. Введите вручную.",
      "uiLevelsFound": "Найденные уровни",
      "uiPageModels": "Модели страницы",
      "uiScanStopped": "Поиск остановлен",
      "uiNoMenuTypeManually": "Нет меню. Введите вручную.",
      "uiNoAvailableModels": "Нет доступных моделей",
      "uiModelsFound": "Найдено моделей",
      "uiScanIncompleteTypeManually": "Поиск не завершён. Введите вручную.",
      "uiEitherPresetIsValid": "Подходит любой профиль",
      "uiRecordShortcut": "Записать сочетание",
      "uiShortcutAlreadyUsedPickAnother": "Сочетание занято. Выберите другое.",
      "uiCancelRecording": "Отменить запись",
      "uiPressKeysEscCancels": "Нажмите клавиши · Esc отменяет",
      "uiKey": "Клавиша",
      "uiCheckAndSwitchTwoPresets": "Проверка и смена двух профилей",
      "uiStarsForHighReasoning": "Звёзды при глубоком анализе",
      "uiTurningOffKeepsPurpleAnd": "Без звёзд сохраняются фиолетовый цвет и шкалы",
      "uiShortcut": "Сочетание",
      "uiLeaveBlankForOneModel": "Для одной модели оставьте пустым",
      "uiModelName": "Название модели",
      "uiRescan": "Повторить поиск",
      "uiModel": "Модель",
      "uiReasoningLevel": "Глубина анализа",
      "uiUnlocked": "Свободно",
      "uiUseCurrent": "Взять текущую",
      "uiTestNow": "Проверить",
      "uiClear": "Очистить",
      "uiCannotLock": "Фиксация запрещена",
      "uiSet": "Задано",
      "uiNotSet": "Не задано",
      "uiChooseASpecificModelAuto": "Выберите конкретную модель. Авто нельзя закрепить.",
      "uiReadingModelMenu": "Чтение меню…",
      "uiCaptured": "Получено",
      "uiSetAModelFirst": "Сначала задайте модель",
      "uiTestingSwitch": "Проверка переключения…",
      "uiTestPassed": "Проверка пройдена",
      "uiTestIncomplete": "Проверка не завершена",
      "uiUnknownCause": "Причина неизвестна",
      "uiCleared": "Очищено",
      "uiModelButtonMissing": "Нет кнопки модели",
      "uiModelButtonUnavailable": "Кнопка модели недоступна",
      "uiCancelledOrUserTookOver": "Отмена или вмешательство пользователя",
      "uiModelMenuDidNotOpen": "Меню моделей не открылось",
      "uiModelMissing": "Нет модели",
      "uiModelNotAppliedYet": "Модель ещё не применена",
      "uiModelSwitchPending": "Переключение идёт",
      "uiCannotReopenModelMenu": "Меню не открылось повторно",
      "uiReasoningMenuMissing": "Нет меню анализа",
      "uiCannotOpenReasoningSubmenu": "Подменю анализа не открылось",
      "uiLevelMissing": "Нет уровня",
      "uiLevelNotAppliedYet": "Уровень ещё не применён",
      "uiSwitchStopped": "Переключение остановлено",
      "uiToolUnavailable": "Инструмент недоступен",
      "uiWrongAccountCheckTheCurrent": "Проверьте выбранный аккаунт.",
      "uiSwitchIncomplete": "Переключение не завершено",
      "uiScanningTestLater": "Идёт поиск. Проверьте позже.",
      "uiHighReasoning": "Глубокий анализ",
      "uiMainModel": "Основная модель",
      "uiPreset": "Профиль",
      "uiChatInputMissing": "Поле ввода не найдено",
      "uiSwitchManuallyOrWait": "Переключите вручную или подождите",
      "uiChatUnavailableOrUserTook": "Чат недоступен или вмешался пользователь",
      "uiPageChangedSwitchInterrupted": "Страница изменилась. Переключение прервано.",
      "uiModelOutsidePresets": "Модель вне профилей",
      "uiSwitchWith": "Переключить",
      "uiExtensionAlertFailed": "Сбой уведомления расширения",
      "uiSentViaExtension": "Отправлено расширением",
      "uiUnknownError": "Неизвестная ошибка",
      "uiExtensionAlertsUnavailable": "Уведомления расширения недоступны",
      "uiNotificationFailed": "Сбой уведомления",
      "uiBrowserNotificationsUnsupported": "Браузер не поддерживает уведомления",
      "uiSentViaBrowser": "Отправлено браузером",
      "uiBrowserError": "Ошибка браузера",
      "uiBlockedByBrowser": "Отклонено браузером",
      "uiClickTestNotificationToGrant": "Для разрешения нажмите «Тест уведомления»",
      "uiGeminiReplyReady": "Ответ Gemini готов",
      "uiClickToView": "Нажмите для просмотра",
      "uiFinishRecordingBeforePreviewing": "Сначала завершите запись",
      "uiNoVisibleWaveformOrEditor": "Не видно волны или поля ввода",
      "uiLanguage": "Язык",
      "uiAutoPageOrSystem": "Авто (страница или система)",
      "sampleAction": "Пример",
      "sampleTitle": "Пример",
      "sampleExit": "Назад",
      "sampleBase": "Начало",
      "sampleReset": "Сброс"
    }
  };

  const languageNames = {zh:'简体中文','zh-TW':'繁體中文',en:'English',es:'Español',ja:'日本語',ko:'한국어',fr:'Français',de:'Deutsch',pt:'Português',ru:'Русский'};
  function normalizeLanguage(value){
    return typeof value==='string' && Object.hasOwn(languageNames,value) ? value : 'auto';
  }
  function displayTier(value){
    const key={'高':'uiHigh','中':'uiMedium','低':'uiLow'}[value];
    return key ? translate(key) : value;
  }
  function displayModelLabel(text){
    return String(text).replace(/(^|s)(高|中|低)$/,(_,space,tier)=>space+displayTier(tier));
  }

  const LOCALE_MAP = {
    'zh': 'zh-CN',
    'zh-TW': 'zh-TW',
    en: 'en-GB',
    es: 'es-ES',
    ja: 'ja-JP',
    ko: 'ko-KR',
    fr: 'fr-FR',
    de: 'de-DE',
    pt: 'pt-BR',
    ru: 'ru-RU',
  };

  const MONTH_PATTERNS = [
    'jan|ene|janv|januar|janeiro|янв|января',
    'feb|fev|fevr|februar|febrero|fevereiro|фев|февраля',
    'mar|mars|marz|marco|marzo|мар|марта',
    'apr|abr|avr|avril|abril|апр|апреля',
    'may|mai|mayo|maio|мая|май',
    'jun|juin|juni|junio|junho|июн|июня',
    'jul|juil|juli|julio|julho|июл|июля',
    'aug|ago|aout|august|авг|августа',
    'sep|sept|septiembre|set|setembro|сен|сентября',
    'oct|okt|out|octubre|outubro|окт|октября',
    'nov|noviembre|novembro|ноя|ноября',
    'dec|dic|dez|decembre|dezembro|дек|декабря',
  ];

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const MINI_RING_RADIUS = 7.5;
  const MINI_RING_CIRCUMFERENCE = Number((2 * Math.PI * MINI_RING_RADIUS).toFixed(2));
  const ICON_PATHS = {
    refresh: 'M19 11a7 7 0 1 0-1.1 5M19 5v6h-6',
    check: 'M5.8 12.4l4.1 4.1L18.4 7.8',
    accounts: 'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 20c0-7 16-7 16 0Z',
    settings: 'M4 8h9M17 8h3M4 16h3M11 16h9',
    play: 'M8.5 6.4L18 12L8.5 17.6Z',
    minus: 'M6 12h12',
    plus: 'M12 6v12M6 12h12',
    close: 'M6 6L18 18M6 18L18 6',
    grip: 'M9 6h.05M15 6h.05M9 12h.05M15 12h.05M9 18h.05M15 18h.05',
  };

  /**
   * 识别当前文档界面语言，支持简繁中文及其他八种常用语言。
   * param {Document} [doc=document]
   */
  function detectLang(doc) {
    if (!doc && preferences.language !== 'auto') return preferences.language;
    const targetDoc = doc || document;
    const rawLang =
      targetDoc.documentElement?.lang ||
      new URLSearchParams(location.search).get('hl') ||
      navigator.language ||
      '';
    const normalized = rawLang.toLowerCase().replace(/_/g, '-');
    if (/^zh(?:-|$)/.test(normalized)) {
      return /^zh-(?:tw|hk|mo|hant)(?:-|$)/.test(normalized) ? 'zh-TW' : 'zh';
    }
    const baseLang = normalized.split('-')[0];
    return Object.hasOwn(I18N, baseLang) ? baseLang : 'en';
  }

  /** 读取当前语言对应的文案键。 */
  function translate(key, ...values) {
    const lang = detectLang();
    return (I18N[lang]?.[key] || I18N.en[key] || key).replace(/\{(\d+)\}/g, (m,i)=>values[i] ?? m);
  }

  /** 数值夹紧到指定区间。 */
  function clamp(value, min, max) {
    return Math.min(max, Math.max(min, value));
  }

  /** 检测系统是否启用「减弱动态效果」。 */
  function prefersReducedMotion() {
    try {
      return (
        typeof window.matchMedia === 'function' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
      );
    } catch (_) {
      return false;
    }
  }

  /** 从 GM 存储安全读取 JSON 对象。 */
  function readGmJson(key, fallbackValue) {
    if (typeof GM_getValue !== 'function') return fallbackValue;
    try {
      const raw = GM_getValue(key, null);
      if (raw == null) return fallbackValue;
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return parsed ?? fallbackValue;
    } catch (_) {
      return fallbackValue;
    }
  }

  /** 向 GM 存储安全写入 JSON。 */
  function writeGmJson(key, value) {
    if (typeof GM_setValue !== 'function') return;
    try {
      GM_setValue(key, JSON.stringify(value));
    } catch (_) {
      // 忽略写入异常
    }
  }


  function normalizeDeltaStyle(rawStyle) {
    if (VALID_DELTA_STYLES.includes(rawStyle)) return rawStyle;

    return 'soft';
  }

  function normalizeGlowColor(rawColor) {
    return VALID_GLOW_COLORS.includes(rawColor) ? rawColor : 'blue';
  }

  function normalizeInputBlurPx(rawValue) {
    if (rawValue === null || rawValue === undefined || rawValue === '') return INPUT_BLUR_DEFAULT;
    const n = Number(rawValue);
    return Number.isFinite(n)
      ? clamp(Math.round(n / INPUT_BLUR_STEP) * INPUT_BLUR_STEP, INPUT_BLUR_MIN, INPUT_BLUR_MAX)
      : INPUT_BLUR_DEFAULT;
  }

  function normalizeInputFeather(rawValue) {
    if (rawValue === null || rawValue === undefined || rawValue === '') return INPUT_FEATHER_DEFAULT;
    const n = Number(rawValue);
    return Number.isFinite(n)
      ? clamp(Math.round(n / INPUT_FEATHER_STEP) * INPUT_FEATHER_STEP, INPUT_FEATHER_MIN, INPUT_FEATHER_MAX)
      : INPUT_FEATHER_DEFAULT;
  }

  function normalizeSettingsTab(rawTab) {
    return VALID_SETTINGS_TABS.includes(rawTab) ? rawTab : 'appearance';
  }

  function computeGlowCssVars(prefs = preferences) {
    const colorKey = normalizeGlowColor(prefs.glowColor);
    const preset = GLOW_COLOR_PRESETS[colorKey];
    const blurPx = normalizeInputBlurPx(prefs.inputBlurPx);
    const feather = normalizeInputFeather(prefs.inputFeather);
    const f = feather / 100;
    const alpha = Number((preset.alpha * (1.08 - f * 0.14)).toFixed(3));
    const midAlpha = Number((alpha * 0.42).toFixed(3));
    return {
      '--gmh-glow-rgb': preset.rgb,
      '--gmh-glow-rim-rgb': preset.rimRgb,
      '--gmh-glow-border-rgb': preset.borderRgb,
      '--gmh-glow-alpha': String(alpha),
      '--gmh-glow-mid-alpha': String(midAlpha),
      '--gmh-glow-rx': Math.round(48 + f * 52) + '%',
      '--gmh-glow-ry': Math.round(36 + f * 54) + '%',
      '--gmh-glow-mid-stop': Math.round(28 + f * 24) + '%',
      '--gmh-glow-stop': Math.round(62 + f * 36) + '%',
      '--gmh-glow-rim-blur': Math.round(2 + f * 8) + 'px',
      '--gmh-input-blur': blurPx + 'px',
      '--gmh-input-backdrop': blurPx > 0 ? 'blur(' + blurPx + 'px) saturate(1.12)' : 'none',
      '--gmh-switch-bg': preset.switchBg,
      '--gmh-switch-border': preset.switchBorder,
      '--gmh-glow-text': preset.textLight,
    };
  }

  function applyProGlowVars() {
    const vars = computeGlowCssVars(preferences);
    const isPro = preferences.capsuleTheme === 'proglow';
    if (hostElement) {
      if (isPro) {
        for (const [key, val] of Object.entries(vars)) hostElement.style.setProperty(key, val);
      } else {
        for (const key of Object.keys(vars)) hostElement.style.removeProperty(key);
      }
    }
    const proVarsStyle = document.getElementById('gmh-pro-vars');
    if (isPro && preferences.syncInputPro !== false) {
      const targetStyle = proVarsStyle || (() => {
        const el = document.createElement('style');
        el.id = 'gmh-pro-vars';
        (document.head || document.documentElement).appendChild(el);
        return el;
      })();
      const decls = Object.entries(vars).map(([k, v]) => k + ':' + v + ';').join('');
      const css = 'html[data-gmh-input-pro="1"]{' + decls + '}';
      if (targetStyle.textContent !== css) targetStyle.textContent = css;
    } else if (proVarsStyle && proVarsStyle.textContent !== '') {
      proVarsStyle.textContent = '';
    }
  }

  /** 读取当前全局偏好（兼容旧版 workspace 键并做严格类型与区间归一化） */
  function loadPreferences() {
    const saved = readGmJson(PREFERENCES_KEY, {});
    const merged = {...DEFAULT_PREFERENCES};
    for (const key of Object.keys(saved || {})) {
      if (Object.hasOwn(merged,key) || /^viewu[0-9]+$/.test(key)) merged[key]=saved[key];
    }
    merged.language=normalizeLanguage(merged.language);
    Object.assign(merged,normalizedTimings({
      ...saved,barMs:saved?.barMs ?? saved?.motionTicks*100,
      badgeMs:saved?.badgeMs ?? saved?.deltaHoldSec*1000
    }));
    Object.assign(merged,chartPreferences(saved));
    merged.avatarFrame=saved?.avatarFrame==='four'?'four':'blue';
    merged.displayMode = merged.displayMode === 'remaining' ? 'remaining' : 'used';
    merged.sortMode = merged.sortMode === 'priority' ? 'priority' : 'smart';
    merged.capsuleTheme = VALID_CAPSULE_THEMES.includes(merged.capsuleTheme)
      ? merged.capsuleTheme
      : 'native';
    merged.listStyle = VALID_LIST_STYLES.includes(merged.listStyle) ? merged.listStyle : 'capsule';
    merged.showWeeklyReset = merged.showWeeklyReset === true;
    merged.hideWeekly = merged.hideWeekly === true;
    merged.lockNewChat=merged.lockNewChat===true;
    // 兼容旧默认值 Alt+M，升级到双预设默认 Alt+1；用户自定义键保留。
    const savedLockKey = saved?.lockShortcut;
    merged.lockShortcut = (!savedLockKey || savedLockKey === 'Alt+M')
      ? DEFAULT_PREFERENCES.lockShortcut
      : normalizeLockShortcut(savedLockKey, DEFAULT_PREFERENCES.lockShortcut);
    merged.highShortcut = normalizeLockShortcut(saved?.highShortcut, DEFAULT_PREFERENCES.highShortcut);
    if (merged.highShortcut === merged.lockShortcut) {
      merged.highShortcut = merged.lockShortcut === 'Alt+2' ? 'Alt+1' : 'Alt+2';
    }
    merged.chatTarget=cleanLock(merged.chatTarget);
    const cleanedHigh=cleanLock(saved?.highTarget);
    // 兼容旧默认值 { model:'', thinking:'高' }：未填模型名时不视为已生效的高思考通配预设。
    merged.highTarget=(!cleanedHigh.model && !cleanedHigh.tools.length)
      ? {model:'',thinking:'',tools:[]}
      : cleanedHigh;
    merged.highGlowEnabled = merged.highGlowEnabled !== false;
    merged.voiceFluidGlow=merged.voiceFluidGlow!==false;
    merged.ctrlEnterSend = merged.ctrlEnterSend === true;
    merged.syncInputPro = merged.syncInputPro !== false;
    merged.glowColor = normalizeGlowColor(merged.glowColor);
    merged.inputBlurPx = normalizeInputBlurPx(merged.inputBlurPx);
    merged.inputFeather = normalizeInputFeather(merged.inputFeather);
    merged.cleanExternalLinks = merged.cleanExternalLinks !== false;
    merged.settingsTab = normalizeSettingsTab(merged.settingsTab);
    merged.hoverExpandDetails = merged.hoverExpandDetails !== false;
    merged.chartType = saved?.chartType === 'bar' ? 'bar' : 'line';
    merged.chartHours = normalizeChartHours(saved?.chartHours);
    merged.chartRangeMode = normalizeChartRangeMode(saved?.chartRangeMode);

    merged.deltaStyle = normalizeDeltaStyle(merged.deltaStyle);

    merged.notifyOnDone = merged.notifyOnDone !== false;
    merged.accountPool = normalizeAccountPool(merged.accountPool);
    merged.slotColors = normalizeSlotColors(saved?.slotColors);
    return merged;
  }

  /** 规范化自定义槽位颜色映射：仅保留合法 uN 键与 #RRGGBB 六位十六进制色值。 */
  function normalizeSlotColors(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return out;
    for (const [key, val] of Object.entries(raw)) {
      const slot = key === 'default' ? 'u0' : key;
      if (SLOT_PATTERN.test(slot) && typeof val === 'string' && /^#[0-9a-fA-F]{6}$/.test(val.trim())) {
        out[slot] = val.trim().toUpperCase();
      }
    }
    return out;
  }

  /** 规范化账号池数组：去重、仅保留合法 uN 槽位，且补齐默认 u0–u3。 */
  function normalizeAccountPool(rawPool) {
    const list = Array.isArray(rawPool) ? rawPool : [];
    const valid = [];
    for (const item of list) {
      if (typeof item === 'string' && SLOT_PATTERN.test(item) && !valid.includes(item)) {
        valid.push(item);
      }
    }
    for (const defaultSlot of DEFAULT_SLOTS) {
      if (!valid.includes(defaultSlot)) valid.push(defaultSlot);
    }
    return valid;
  }

  let preferences = loadPreferences();

  /** 持久化偏好设置 */
  function savePreferences() {
    const nextPayload = normalizedTimings(preferences);
    nextPayload.language=normalizeLanguage(preferences.language);
    Object.assign(nextPayload,chartPreferences(preferences));
    nextPayload.avatarFrame=preferences.avatarFrame;
    nextPayload.displayMode = preferences.displayMode;
    nextPayload.sortMode = preferences.sortMode;
    nextPayload.capsuleTheme = VALID_CAPSULE_THEMES.includes(preferences.capsuleTheme)
      ? preferences.capsuleTheme
      : 'native';
    nextPayload.listStyle = VALID_LIST_STYLES.includes(preferences.listStyle)
      ? preferences.listStyle
      : 'capsule';
    nextPayload.showWeeklyReset = preferences.showWeeklyReset === true;
    nextPayload.hideWeekly = preferences.hideWeekly === true;
    nextPayload.lockNewChat=preferences.lockNewChat===true;
    nextPayload.lockShortcut=normalizeLockShortcut(preferences.lockShortcut, DEFAULT_PREFERENCES.lockShortcut);
    nextPayload.highShortcut=normalizeLockShortcut(preferences.highShortcut, DEFAULT_PREFERENCES.highShortcut);
    nextPayload.chatTarget=cleanLock(preferences.chatTarget);
    nextPayload.highTarget=cleanLock(preferences.highTarget);
    nextPayload.highGlowEnabled=preferences.highGlowEnabled!==false;
    nextPayload.voiceFluidGlow=preferences.voiceFluidGlow!==false;
    nextPayload.ctrlEnterSend = preferences.ctrlEnterSend === true;
    nextPayload.syncInputPro = preferences.syncInputPro !== false;
    nextPayload.glowColor = normalizeGlowColor(preferences.glowColor);
    nextPayload.inputBlurPx = normalizeInputBlurPx(preferences.inputBlurPx);
    nextPayload.inputFeather = normalizeInputFeather(preferences.inputFeather);
    nextPayload.cleanExternalLinks = preferences.cleanExternalLinks !== false;
    nextPayload.settingsTab = normalizeSettingsTab(preferences.settingsTab);
    nextPayload.hoverExpandDetails = preferences.hoverExpandDetails !== false;
    nextPayload.chartType = preferences.chartType === 'bar' ? 'bar' : 'line';
    nextPayload.chartHours = normalizeChartHours(preferences.chartHours);
    nextPayload.chartRangeMode = normalizeChartRangeMode(preferences.chartRangeMode);

    nextPayload.deltaStyle = normalizeDeltaStyle(preferences.deltaStyle);

    nextPayload.notifyOnDone = preferences.notifyOnDone !== false;
    nextPayload.accountPool = preferences.accountPool;
    nextPayload.slotColors = normalizeSlotColors(preferences.slotColors);
    for (const slotId of preferences.accountPool) {

      const viewKey = 'view' + slotId;
      if (typeof preferences[viewKey] === 'boolean') {
        nextPayload[viewKey] = preferences[viewKey];
      }
    }
    writeGmJson(PREFERENCES_KEY, nextPayload);
  }

  /** 当前是否显示「剩余%」口径 */
  function isRemainingMode() {
    return preferences.displayMode === 'remaining';
  }

  /** 将「已用百分比」转换为当前口径的显示数值。 */
  function getDisplayPercent(usedPercent) {
    const safeUsed = clamp(usedPercent, 0, 100);
    return isRemainingMode() ? 100 - safeUsed : safeUsed;
  }

  /** 解析百分比字符串为 0–100 之间的有限数字。 */
  function parsePercentNumber(raw) {
    if (raw == null) return null;
    const parsed = parseFloat(String(raw).replace(',', '.'));
    return Number.isFinite(parsed) ? clamp(parsed, 0, 100) : null;
  }

  /** 格式化简短百分比文字（如 "42%"）。 */
  function formatShortPercent(raw) {
    const numeric = parsePercentNumber(raw);
    return numeric == null ? '—' : numeric + '%';
  }

  /** 按当前语言与全局口径格式化额度文本（如 "已用 42%" / "剩余 58%" / "42% used"）。 */
  function formatQuotaText(usedPercent) {
    const numeric = parsePercentNumber(usedPercent);
    if (numeric == null) return '—';
    const shown = getDisplayPercent(numeric);
    const labelKey = isRemainingMode() ? 'remainingWord' : 'usedWord';
    return translate(labelKey) + ' ' + formatShortPercent(shown);
  }



  /** 将时间戳或 ISO 字符串校验并转为毫秒值。 */
  function parseResetTimestamp(value) {
    if (value == null || value === '') return null;
    const numeric =
      typeof value === 'number' || /^\d{10,13}$/.test(String(value))
        ? Number(value)
        : Date.parse(String(value));
    const ms = numeric < 1e11 ? numeric * 1000 : numeric;
    return Number.isFinite(ms) && ms > 946684800000 && ms < 4102444800000 ? ms : null;
  }

  /**
   * 解析十语种重置文案（相对时长或绝对日期时间）为毫秒时间戳。
   * param {Date} [now=new Date()]
   */
  function parseResetTextToMs(text, now = new Date()) {
    if (!text) return null;
    const normalized = String(text)
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .normalize('NFC');

    const isoMatch = normalized.match(
      /\d{4}-\d\d-\d\d[t ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:z|[+-]\d\d:\d\d)/i
    );
    if (isoMatch) return parseResetTimestamp(isoMatch[0]);

    // 相对时长格式（不含冒号），如 "2h 15m"、"3 天 4 小时"
    if (!/[:：]/.test(normalized)) {
      const durationRe =
        /(\d+(?:[.,]\d+)?)\s*(days?|d\b|hours?|hrs?|h\b|minutes?|mins?|m\b|天|日|小时|小時|時間|시간|시|분|分|jours?|heures?|stunden?|tage?|minuten?|dias?|horas?|minutos?|часов|часа|дней|минут)/gu;
      let totalMinutes = 0;
      let match;
      while ((match = durationRe.exec(normalized))) {
        const unit = match[2];
        const amount = Number(match[1].replace(',', '.'));
        const multiplier = /^(d|jour|tag|dia|天|日|дней)/.test(unit)
          ? 1440
          : /^(h|heur|stund|hora|小时|小時|時間|시간|시|час)/.test(unit)
            ? 60
            : 1;
        totalMinutes += amount * multiplier;
      }
      if (totalMinutes > 0) return now.getTime() + totalMinutes * 60000;
    }

    const timeMatch = normalized.match(/(\d{1,2})[:：](\d{2})/);
    if (!timeMatch) return null;
    let hour = Number(timeMatch[1]);
    const minute = Number(timeMatch[2]);
    if (/下午|午後|오후|\bpm\b/.test(normalized) && hour < 12) hour += 12;
    if (/上午|午前|오전|\bam\b/.test(normalized) && hour === 12) hour = 0;
    if (hour > 23 || minute > 59) return null;

    let month = null;
    let day = null;
    const eastMatch = normalized.match(/(\d{1,2})\s*(?:月|월)\s*(\d{1,2})\s*(?:日|일)/);
    if (eastMatch) {
      month = Number(eastMatch[1]) - 1;
      day = Number(eastMatch[2]);
    } else {
      for (let monthIdx = 0; monthIdx < MONTH_PATTERNS.length; monthIdx++) {
        const pattern = MONTH_PATTERNS[monthIdx];
        const dayFirst = normalized.match(
          new RegExp('(\\d{1,2})\\.?\\s+(?:de\\s+)?(?:' + pattern + ')(?![a-zа-я])', 'u')
        );
        const monthFirst = normalized.match(
          new RegExp('(?:^|[^a-zа-я])(?:' + pattern + ')\\.?\\s+(\\d{1,2})(?!\\d)', 'u')
        );
        if (dayFirst || monthFirst) {
          month = monthIdx;
          day = Number((dayFirst || monthFirst)[1]);
          break;
        }
      }
    }

    const targetDate = new Date(now);
    targetDate.setHours(hour, minute, 0, 0);
    if (month != null) {
      targetDate.setFullYear(now.getFullYear(), month, day);
      if (targetDate.getMonth() !== month || targetDate.getDate() !== day) return null;
      if (targetDate.getTime() < now.getTime() - 12 * 3600000) {
        targetDate.setFullYear(targetDate.getFullYear() + 1);
      }
    } else if (targetDate.getTime() <= now.getTime()) {
      targetDate.setDate(targetDate.getDate() + 1);
    }
    return targetDate.getTime();
  }

  /** 格式化重置倒计时短标签（如 "↻ 3h 12m" 或 "↻ 2d 5h"）。 */
  function formatCountdown(resetAtMs, fallbackText) {
    const targetMs = Number.isFinite(resetAtMs) ? resetAtMs : parseResetTextToMs(fallbackText);
    if (!Number.isFinite(targetMs)) return '';
    const diffMs = targetMs - Date.now();
    if (diffMs <= 0) return '↻ 0m';
    const totalMinutes = Math.ceil(diffMs / 60000);
    if (totalMinutes > 24 * 60) {
      const totalHours = Math.floor(totalMinutes / 60);
      return '↻ ' + Math.floor(totalHours / 24) + 'd ' + (totalHours % 24) + 'h';
    }
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return hours === 0 ? '↻ ' + minutes + 'm' : '↻ ' + hours + 'h ' + minutes + 'm';
  }

  /** 格式化简短时钟时间（如 "14:30"）。 */
  function formatClockTime(timestampMs) {
    try {
      const locale = LOCALE_MAP[usageState.lang] || 'en-GB';
      return new Date(timestampMs)
        .toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit', hour12: false })
        .replace(/\b(AM|PM)\b/g, (part) => part.toLowerCase());
    } catch (_) {
      return '';
    }
  }

  /** 格式化 ISO 重置时间为本地化说明句子。 */
  function formatResetIso(isoString, isWeekly) {
    const ms = Date.parse(isoString);
    if (!Number.isFinite(ms)) return null;
    const date = new Date(ms);
    const locale = LOCALE_MAP[usageState.lang] || 'en-GB';
    const timeText = date.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
    const dayText = date.toLocaleDateString(locale, { day: 'numeric', month: 'short' });
    return translate(isWeekly ? 'resetsOn' : 'resetsAt')
      .replace('{time}', timeText)
      .replace('{day}', dayText);
  }

  /** 格式化简洁月日时分（用于浮层重置悬停提示）。 */
  function formatShortDateTime(timestampMs) {
    if (!Number.isFinite(timestampMs)) return '—';
    try {
      return new Date(timestampMs).toLocaleString([], {
        month: 'numeric',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch (_) {
      return '—';
    }
  }

  /**
   * 创建普通 HTML 元素（纯 DOM API 构建，兼容 Trusted Types）。
   * param {string} [className]
   * param {string|null} [textContent]
   */
  function createElement(tagName, className, textContent) {
    const element = document.createElement(tagName);
    if (className) element.className = className;
    if (textContent != null) element.textContent = textContent;
    return element;
  }

  /** 创建 SVG 命名空间节点。 */
  function createSvgElement(tagName, attributes) {
    const element = document.createElementNS(SVG_NS, tagName);
    for (const [attrName, attrValue] of Object.entries(attributes)) {
      element.setAttribute(attrName, String(attrValue));
    }
    return element;
  }

  /**
   * 生成线性极简 SVG 图标。
   * param {number} [size=18]
   */
  function createIconSvg(iconName, size = 18) {
    const svg = createSvgElement('svg', {
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      fill: iconName === 'play' ? 'currentColor' : 'none',
      stroke: 'currentColor',
      'stroke-width': iconName === 'play' ? 1.5 : 1.85,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
      class: 'gmh-svg-' + iconName,
    });
    svg.appendChild(createSvgElement('path', { d: ICON_PATHS[iconName] || '' }));
    if (iconName === 'settings') {
      svg.append(
        createSvgElement('circle', { cx: 15, cy: 8, r: 2 }),
        createSvgElement('circle', { cx: 9, cy: 16, r: 2 })
      );
    }
    return svg;
  }

  /**
   * 生成「已用 / 剩余」双态纯 SVG 口径切换图标（左段消耗 vs 右段余量，视觉一眼可辨）。
   * param {number} [size=17]
   */
  function createModeIconSvg(mode, size = 17) {
    const isRem = mode === 'remaining';
    const svg = createSvgElement('svg', {
      viewBox: '0 0 24 24',
      width: size,
      height: size,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.8,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
      'aria-hidden': 'true',
      class: 'gmh-svg-mode',
      'data-icon-mode': isRem ? 'remaining' : 'used',
    });
    svg.appendChild(
      createSvgElement('rect', { x: 2.5, y: 6.5, width: 19, height: 11, rx: 5.5 })
    );
    if (isRem) {
      svg.append(
        createSvgElement('circle', {
          cx: 6.8,
          cy: 12,
          r: 1.15,
          fill: 'currentColor',
          stroke: 'none',
        }),
        createSvgElement('rect', {
          class: 'gmh-svg-mode-fill',
          x: 10.2,
          y: 9,
          width: 9,
          height: 6,
          rx: 3,
          fill: 'currentColor',
          stroke: 'none',
        })
      );
    } else {
      svg.appendChild(
        createSvgElement('rect', {
          class: 'gmh-svg-mode-fill',
          x: 4.8,
          y: 9,
          width: 7.4,
          height: 6,
          rx: 3,
          fill: 'currentColor',
          stroke: 'none',
        })
      );
    }
    return svg;
  }

  /** 生成账号行迷你 SVG 进度圆环（支持当前口径比例与语义色标）。 */

  function createMiniRingSvg(shownPercent, hasData) {
    const ratio = hasData ? clamp(shownPercent, 0, 100) / 100 : 0;
    const dashOffset = Number((MINI_RING_CIRCUMFERENCE * (1 - ratio)).toFixed(2));
    const svg = createSvgElement('svg', {
      viewBox: '0 0 22 22',
      width: 18,
      height: 18,
      fill: 'none',
      'aria-hidden': 'true',
      class: 'gmh-mini-ring',
    });
    svg.append(
      createSvgElement('circle', {
        class: 'gmh-ring-track',
        cx: 11,
        cy: 11,
        r: MINI_RING_RADIUS,
        'stroke-width': 2.35,
      }),
      createSvgElement('circle', {
        class: 'gmh-ring-arc',
        cx: 11,
        cy: 11,
        r: MINI_RING_RADIUS,
        'stroke-width': 2.35,
        'stroke-linecap': 'round',
        transform: 'rotate(-90 11 11)',
        'stroke-dasharray': MINI_RING_CIRCUMFERENCE,
        'stroke-dashoffset': dashOffset,opacity:ratio>0?1:0,
      })
    );
    return svg;
  }

  // 启动时从 localStorage 恢复当前槽位缓存
  try {
    const savedState = JSON.parse(localStorage.getItem(LOCAL_STORAGE_KEY) || 'null');
    if (savedState && savedState.at) {
      usageState.cur = savedState.cur ?? null;
      usageState.curReset = savedState.curReset ?? null;
      usageState.curResetAt = Number.isFinite(savedState.curResetAt)
        ? savedState.curResetAt
        : parseResetTextToMs(savedState.curReset);
      usageState.week = savedState.week ?? null;
      usageState.weekReset = savedState.weekReset ?? null;
      usageState.weekResetAt = Number.isFinite(savedState.weekResetAt)
        ? savedState.weekResetAt
        : parseResetTextToMs(savedState.weekReset);
      usageState.updated = savedState.updated ?? null;
      usageState.at = savedState.at;
      usageState.source = 'localStorage';
      logInfo('restored state from localStorage:', usageState.cur, '/', usageState.week);
    }
  } catch (_) {
    // 忽略损坏缓存
  }

  usageState.lang = detectLang();

  /** 持久化当前槽位用量至 localStorage */
  function saveUsageState() {
    try {
      localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(usageState));
    } catch (_) {
      // 忽略配额限制异常
    }
  }

  // 历史用量只保存已验收的数值快照，不保存对话、邮箱或账号资料。
  function usageHistoryKey(slot) {
    return (slot==='default'?'u0':slot) + ':gmh-usage-history-v1';
  }
  function readUsageHistory(slot, now=Date.now()) {
    const rows = readGmJson(usageHistoryKey(slot), []);
    return Array.isArray(rows)
      ? rows.filter(row => Number.isFinite(row?.at) && row.at >= now - 30 * 86400000).slice(-500)
      : [];
  }
  // 额度只提供采样快照。仅将可归属的本页生成轮次关联到新增用量。
  const TURN_ATTRIBUTION_MS = 5 * 60000;
  const OBSERVED_MODEL_TTL_MS = 10 * 60000;
  const TAB_ID = (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
    ? crypto.randomUUID().slice(0, 12)
    : Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
  let submittedModel = null, generatingTurn = null, completedTurns = [], unchangedAfterTurn = 0;
  let lastObservedModel = { model: '', thinking: '', at: 0, path: '' };
  let refreshSelfCheck = null;
  function activeTurnKey(slot) {
    return canonicalSlot(slot) + ':gmh-active-turn-v1';
  }
  function thinkingRank(t) {
    const n = normalizeThinkingTier(t);
    return n === '高' ? 3 : n === '中' ? 2 : n === '低' ? 1 : 0;
  }
  function modelRank(m) {
    const k = lockKey(m);
    if (/(?:ultra|neon|pro|argon)/.test(k)) return 3;
    if (/(?:carbon|helium|flash|lite)/.test(k)) return 2;
    return k ? 1 : 0;
  }
  function readActiveTurns(slot, now = Date.now()) {
    const raw = readGmJson(activeTurnKey(slot), []);
    if (!Array.isArray(raw)) return [];
    return raw.filter(item =>
      item && typeof item === 'object' && typeof item.model === 'string' && item.model &&
      Number.isFinite(item.at) && now - item.at < TURN_ATTRIBUTION_MS && item.at <= now + 60000
    ).map(item => ({
      tabId: typeof item.tabId === 'string' ? item.tabId.slice(0, 24) : '',
      model: lockLabel(item.model),
      thinking: normalizeThinkingTier(item.thinking),
      state: ['submitting', 'generating', 'completed'].includes(item.state) ? item.state : 'completed',
      at: Number(item.at),
    })).filter(item => item.model);
  }
  function writeActiveTurn(slot, model, thinking, state = 'generating', now = Date.now(), tabId = TAB_ID) {
    const safeModel = lockLabel(model);
    if (!safeModel) return;
    const safeState = ['submitting', 'generating', 'completed'].includes(state) ? state : 'completed';
    const existing = readActiveTurns(slot, now).filter(item => item.tabId !== tabId);
    existing.push({
      tabId: String(tabId || TAB_ID).slice(0, 24),
      model: safeModel,
      thinking: normalizeThinkingTier(thinking),
      state: safeState,
      at: now,
    });
    writeGmJson(activeTurnKey(slot), existing.slice(-12));
  }
  function clearConsumedActiveTurns(slot, now = Date.now()) {
    const kept = readActiveTurns(slot, now).filter(item => item.state === 'generating');
    writeGmJson(activeTurnKey(slot), kept);
  }
  function rememberObservedModel(state) {
    if (!state?.model) return;
    const now = Date.now();
    const curPath = location.pathname;
    const sameModel = lockKey(state.model) === lockKey(lastObservedModel.model);
    const keepWindow = sameModel && (lastObservedModel.path === curPath || now - lastObservedModel.at < OBSERVED_MODEL_TTL_MS);
    lastObservedModel = {
      model: state.model,
      thinking: state.thinking || (keepWindow ? lastObservedModel.thinking : ''),
      at: now,
      path: curPath,
    };
  }
  function trimCompletedTurns(now = Date.now()) {
    completedTurns = completedTurns.filter(turn => now - turn.completedAt < TURN_ATTRIBUTION_MS);
    if (!completedTurns.length) unchangedAfterTurn = 0;
  }
  function recordUsageHistory(slot, snapshot) {
    if (slot!=='default' && !/^u\d+$/.test(slot) || !Number.isFinite(snapshot.at)) return;
    if (snapshot.at < Date.now() - 30 * 86400000) return;
    const rows = readUsageHistory(slot);
    const previous = rows.at(-1);
    if (previous && snapshot.at <= previous.at) return;
    const row = {at:snapshot.at};
    let changed = false;
    for (const key of ['cur','week']) {
      const old = previous?.[key];
      const used = parsePercentNumber(snapshot[key]);
      if (!Number.isFinite(used) || used < 0 || used > 100) {
        row[key] = old ? {...old, delta:0, reset:false} : null;
        continue;
      }
      const reportedEnd = snapshot[key+'ResetAt'];
      const end = Number.isFinite(reportedEnd) ? reportedEnd : old?.end ?? null;
      const reset = !!old && (
        (old.end != null && end >= old.end + SAME_WINDOW_TOLERANCE_MS &&
          (snapshot.at >= old.end || used < old.used)) ||
        (used === 0 && old.used > 0)
      );
      const delta = old && !reset ? Math.max(0, used-old.used) : 0;
      row[key] = {used, delta, round:reset || !old ? 0 : old.round + (delta > 0 ? 1 : 0), reset, end};
      changed ||= !old || reset || used !== old.used;
    }
    if (!changed) return;
    if (row.cur?.delta > 0 || row.week?.delta > 0) {
      const isSameSlot = canonicalSlot(slot) === canonicalSlot(currentSlot);
      if (isSameSlot) trimCompletedTurns(snapshot.at);
      const active = isSameSlot && generatingTurn && !generatingTurn.observed ? generatingTurn : null;
      const localCandidates = isSameSlot
        ? (active ? [...completedTurns, { ...active, at: snapshot.at }] : completedTurns.map(c => ({ ...c, at: c.completedAt || snapshot.at })))
        : [];
      const xtabCandidates = readActiveTurns(slot, snapshot.at);
      const withModel = [...localCandidates, ...xtabCandidates].filter(c => c?.model);
      if (withModel.length >= 1) {
        // 多候选/跨标签并发挤入同一增量时，按思考等级（高>中>低>空）再按模型等级择高归属。
        withModel.sort((a, b) =>
          (thinkingRank(b.thinking) - thinkingRank(a.thinking)) ||
          (modelRank(b.model) - modelRank(a.model)) ||
          ((Number(b.at) || 0) - (Number(a.at) || 0))
        );
        const best = withModel[0];
        row.model = best.model;
        row.thinking = normalizeThinkingTier(best.thinking);
      }
      // 严禁在无真实对话记录时回退读取空闲标签页输入框默认模型污染历史。
      if (active) active.observed = true;
      if (isSameSlot) {
        completedTurns = [];
        unchangedAfterTurn = 0;
      }
      clearConsumedActiveTurns(slot, snapshot.at);
    }
    writeGmJson(usageHistoryKey(slot), [...rows,row].slice(-500));
  }

  // 旧记录按池保存周期轮次。展示时按快照合并两池的增量，重置不打断累计计数。
  function summarizeUsage(rows) {
    let rounds=0, cur=0, week=0;
    const records=rows.map(row=>{
      const sessionDelta=row.cur?.reset ? 0 : Number(row.cur?.delta)||0;
      const weekDelta=row.week?.reset ? 0 : Number(row.week?.delta)||0;
      const consumed=sessionDelta>0 || weekDelta>0;
      if (consumed) rounds++;
      cur+=Math.max(0,sessionDelta);
      week+=Math.max(0,weekDelta);
      return {...row, observedRound:consumed ? rounds : null};
    });
    return {records,cur,week,rounds};
  }

  // 色彩优先读取用户自定义槽位色，未设置时回退固定槽位色（第五个及以后自适应黑白灰）。
  const SLOT_COLOR_PRESETS = [
    ['#4285F4', ("glowBlue")],
    ['#EA4335', ("glowRed")],
    ['#FBBC04', ("glowYellow")],
    ['#34A853', ("glowGreen")],
    ['#A855F7', ("uiPurple")],
    ['#06B6D4', ("uiCyan")],
    ['#F97316', ("uiOrange")],
    ['#8E929B', ("uiGray")],
  ];
  function historySlotColor(slot) {
    const id = slot === 'default' ? 'u0' : slot;
    const custom = preferences.slotColors?.[id];
    if (typeof custom === 'string' && /^#[0-9a-fA-F]{6}$/.test(custom)) return custom;
    const colors = {u0:'#4285F4',u1:'#EA4335',u2:'#FBBC04',u3:'#34A853'};
    return colors[id] || 'light-dark(#303030,#e6e6e6)';
  }

  const displaySlot = slot => slot === 'default' ? 'U0' : slot.toUpperCase();
  const historySlots=()=>[...new Set([currentSlot,...preferences.accountPool].map(s=>s==='default'?'u0':s))];
  function buildUsageLegend(dataset) {
    const table=createElement('table','gmh-usage-legend');
    const caption=createElement('caption','',(translate('uiRecordedUsage')));
    caption.title=(translate('uiUpTo500RecordsPer'));
    const head=table.createTHead().insertRow();
    for(const text of [(translate('uiAccount')),(translate('ui5H')),(translate('weekly')),(translate('uiTurns'))]) {
      const th=createElement('th','',text);
      th.scope='col';
      head.append(th);
    }
    const body=table.createTBody();
    const total={cur:0,week:0,rounds:0};

    const canonical=slot=>slot==='default'?'u0':slot;
    const slots=dataset?Array.from(dataset.keys()):historySlots();
    function addRow(parent,label,summary,color) {
      const row=parent.insertRow();
      const name=createElement('th','',label);
      name.scope='row';
      if(color) name.style.setProperty('--slot-color',color);
      row.append(name);
      for(const field of ['cur','week','rounds']) {
        row.insertCell().textContent=summary ? Number(summary[field].toFixed(2))+(field==='rounds'?'':'%') : '—';
      }
    }
    let count=0;
    for(const slot of slots) {
      const rows=dataset?.get(slot) || readUsageHistory(slot);
      const summary=rows.length?summarizeUsage(rows):null;
      if(summary) {
        count++;
        for(const field of Object.keys(total)) total[field]+=summary[field];
      }
      const color=historySlotColor(slot);
      addRow(body,displaySlot(slot)+(slot===canonical(currentSlot)?(' · '+translate('uiThisAccount')):''),summary,color);
    }
    addRow(table.createTFoot(),(translate('uiTotal')),count?total:null);
    table.prepend(caption);
    return table;
  }

  function historyData(slot, format) {
    const rows = summarizeUsage(readUsageHistory(slot)).records;
    if (format === 'json') return JSON.stringify(rows,null,2);
    const cols = ['timestamp','5h_round','5h_used_pct','5h_delta_pct','5h_reset',
      'week_round','week_used_pct','week_delta_pct','week_reset','observed_round','model','thinking'];
    const csvLabel = value => {
      const label = lockLabel(value);
      return label ? '"' + (/^[+\-=]/.test(label) ? "'" : '') + label.replace(/"/g,'""') + '"' : '';
    };
    const values = rows.map(row => [new Date(row.at).toISOString(),
      ...['cur','week'].flatMap(key => {
        const p = row[key];
        return p ? [p.round || "",p.used,p.delta,p.reset ? 1 : 0] : ['','','',''];
       }), row.observedRound ?? "",csvLabel(row.model),csvLabel(row.thinking)].join(','));
    return [cols.join(','),...values].join('\r\n');
  }

  function historyTitle(key) {
    return (key === 'cur' ? (translate('ui5HSession')) : (translate('uiWeeklyQuota'))) + ' · ' + (translate('uiHistory'));
  }
  function historyTip(key) {
    const label = translate(key === 'cur' ? 'session' : 'weekly');
    return label + ' · ' + translate('uiViewHistory');
  }
  // 首次进入时沿用缓存的采集时间。过期快照和空读数不补造历史。
  function seedUsageHistory(slot, state) {
    if (readUsageHistory(slot).length) return;
    recordUsageHistory(slot,{...state,at:state.at || Date.now()});
  }

  function historyWords() {
    return ["sampleAction","sampleTitle","sampleExit","sampleBase","sampleReset"].map(key=>translate(key));
  }
  // 预览数组只传给绘图组件，导出与存储始终读取真实记录。
  function sampleHistory() {
    const now=Date.now();
    const session=[58,64,69,77,92,0,6,14,18,31,37];
    const week=[89,91,93,95,98,0,1,3,4,7,9];
    return session.map((_,i)=>{
      const point=values=>({
        used:values[i],round:i<5?i:i-5,reset:i===5,
        delta:i===0||i===5?0:values[i]-values[i-1]
      });
      return {at:now-(10-i)*1080000,cur:point(session),week:point(week)};
    });
  }
  function previewButton(update) {
    const words=historyWords();
    const button=createElement('button','gmh-text-btn gmh-sample-toggle',words[0]);
    button.type='button';
    button.setAttribute('aria-pressed','false');
    button.addEventListener('click',()=>{
      const active=button.getAttribute('aria-pressed')!=='true';
      button.setAttribute('aria-pressed',String(active));
      button.textContent=words[active?2:0];
      update(active?sampleHistory():null);
    });
    return button;
  }
  let historyPlotId=0;
  // 以槽位原色为基准，保持色相不变，沿饱和度和亮度两轴调节。中性槽位保持黑白灰。
  function chartFillColor(slot) {
    const base=historySlotColor(slot);
    const vivid=preferences.chartFillVivid;
    if(vivid===100 || !base.startsWith('#'))return base;
    const rgb=base.slice(1).match(/../g).map(hex=>parseInt(hex,16));
    const lo=Math.min(...rgb), hi=Math.max(...rgb);
    if(hi===lo)return base;
    const boost=Math.max(0,(vivid-100)/80);
    const top=hi+(255-hi)*boost;
    const bottom=vivid<100 ? hi-(hi-lo)*vivid/100 : lo*(1-boost);
    return 'rgb('+rgb.map(c=>Math.round(bottom+(c-lo)*(top-bottom)/(hi-lo))).join(',')+')';
  }

  function shadeHistoryArea(gradient,scheme){
    const multi=gradient.hasAttribute('data-multi');
    const isBar=gradient.getAttribute('data-bar')==='1';
    const alpha=multi ? preferences.chartMultiFillAlpha/100
      : preferences.chartFillTopAlpha/100*(scheme==='light' && !isBar ? .72 : 1);
    const fade=preferences.chartFillFadeStop;
    const color=chartFillColor(gradient.getAttribute('data-area-slot'));
    const stops=(scheme==='light' && isBar)
      ? [[0,Math.min(.88,Math.max(.58,alpha*1.45))],[fade*.5,Math.min(.72,Math.max(.42,alpha*1.04))],[fade,Math.min(.32,Math.max(.18,alpha*.44))]]
      : [[0,alpha],[fade*.46,alpha*(multi ? .32 : .50)],[fade,0]];
    gradient.replaceChildren(...stops.map(([offset,opacity])=>createSvgElement('stop',{
      offset: +offset.toFixed(2)+'%', 'stop-color':color, 'stop-opacity': +opacity.toFixed(4)
    })));
  }

  function createHistoryGradient(slot,multi,isBar=false) {
    const gradient=createSvgElement('linearGradient',{
      id:'gmh-area-'+(++historyPlotId), x1:0,x2:0,y1:0,y2:1,'data-area-slot':slot
    });
    if(multi)gradient.setAttribute('data-multi','');
    if(isBar)gradient.setAttribute('data-bar','1');
    shadeHistoryArea(gradient,hostElement?.dataset.pageScheme);
    return gradient;
  }

  function syncCurrentSlotColor() {
    if (!hostElement) return;
    hostElement.style.setProperty('--gmh-current-slot-color', historySlotColor(currentSlot));
  }

  // 不重建浮层和图表，保留输入焦点、当前展开项与列表位置。
  function syncChartAppearance(){
    if(!hostElement)return;
    syncCurrentSlotColor();
    const inset=preferences.chartBtnInsetPx+'px';
    if(hostElement.style.getPropertyValue('--gmh-chart-btn-inset')!==inset)
      hostElement.style.setProperty('--gmh-chart-btn-inset',inset);
    hostElement.shadowRoot?.querySelectorAll('linearGradient[data-area-slot]').forEach(gradient=>
      shadeHistoryArea(gradient,hostElement.dataset.pageScheme));
  }

  // 共用一条垂直渐变，把各片顶边贴到折线上。这样低位数据与重置后的小幅增长也能正常着色。
  function appendChartArea(layer, x0, h0, x1, h1, baseline) {
    if (x1 <= x0 || Math.max(h0,h1) <= 0) return;
    // 仅对宽而陡的线段细分。高密度历史无需增加额外采样。
    const steps = Math.max(1, Math.min(Math.ceil(Math.abs(h1-h0)/2), Math.floor((x1-x0)/1.5)));
    const dx = (x1-x0)/steps, dh = (h1-h0)/steps;
    for (let i=0; i<steps; i++) {
      const height = h0+i*dh;
      layer.append(createSvgElement('path', {
        d: 'M0 0 L1 0 L1 '+(height+dh)+' L0 '+height+' Z',
        transform: 'matrix('+dx+' '+(-dh)+' 0 1 '+(x0+i*dx)+' '+(baseline-height)+')'
      }));
    }
  }

  function chartAreaLayer(gradient) {
    return createSvgElement('g',{class:'gmh-chart-area',fill:'url(#'+gradient.id+')','pointer-events':'none','shape-rendering':'crispEdges'});
  }

  function modelPillTier(modelText) {
    const s = String(modelText || '');
    if (/(?:^|[\s·•(（])(?:高|high)(?:$|[\s·•)）])/i.test(s)) return 'high';
    if (/(?:^|[\s·•(（])(?:中|medium|med)(?:$|[\s·•)）])/i.test(s)) return 'mid';
    if (/(?:^|[\s·•(（])(?:低|low)(?:$|[\s·•)）])/i.test(s)) return 'low';
    return 'none';
  }
  function buildHistoryCard(slot,key,detailed=false,preview=null,rangeMode=null,cycleOffset=0,wheelNotice='') {
    const card=createElement('section','gmh-history-card');
    card.style.setProperty('--slot-color',historySlotColor(slot));
    const words=historyWords();
    const header=createElement('div','gmh-history-heading');
    const headLeft=createElement('div','gmh-history-head-left');
    const headRight=createElement('div','gmh-history-head-right');
    const rebuild=(nextPreview,nextRange,nextCycleOffset=0,nextNotice='')=>{
      const next=buildHistoryCard(slot,key,detailed,nextPreview,nextRange,nextCycleOffset,nextNotice);
      if(!detailed){
        next.dataset.historyView=key;
        next.historyStamp=card.historyStamp;
        next.tabIndex=-1;
      }
      card.replaceWith(next);
      positionPopover();
      return next;
    };
    if(detailed) headLeft.append(createElement('h3','',historyTitle(key)));
    else {
      const toggle=previewButton(rows=>{
        const next=rebuild(rows,rangeMode??preferences.chartRangeMode,cycleOffset);
        next.querySelector('button')?.focus({preventScroll:true});
      });
      if(preview) {
        toggle.textContent=words[2];
        toggle.setAttribute('aria-pressed','true');
      }
      headLeft.append(toggle);
    }
    if(preview && !(preview instanceof Map)) headLeft.append(createElement('small','gmh-example',words[1]));
    const remaining=isRemainingMode();
    const mode=translate(remaining?'remainingWord':'usedWord');
    headLeft.append(createElement('small','gmh-history-unit',mode+' %'));
    header.append(headLeft,headRight);
    card.append(header);
    card.dataset.mode=preferences.displayMode;
    const multi=slot==='all';
    const sources=preview instanceof Map ? preview : new Map([[slot,preview||readUsageHistory(slot)]]);
    const allSamples=[];
    for(const [id,rows] of sources){
      for(const row of summarizeUsage(rows).records){
        const p=row[key];
        if(!p)continue;
        const delta=p.reset?0:Number(p.delta)||0;
        allSamples.push({at:row.at,slot:id,...p,round:row.observedRound,
          model:[lockLabel(row.model),normalizeThinkingTier(row.thinking)].filter(Boolean).join(" "),
          value:+getDisplayPercent(p.used).toFixed(2),change:remaining?-delta:delta});
      }
    }
    allSamples.sort((a,b)=>a.at-b.at);
    if (!allSamples.length) {
      card.append(createElement('p','gmh-empty-tip',(translate('uiHistoryStartsWithTheNext'))));
      return card;
    }
    const nowMs=Date.now();
    const HOUR_MS=3600000;
    const CYCLE_MS=5*HOUR_MS;
    const startOfToday=new Date(nowMs);
    startOfToday.setHours(0,0,0,0);
    const chartHours=normalizeChartHours(preferences.chartHours);
    const effectiveRange=normalizeChartRangeMode(rangeMode??preferences.chartRangeMode);

    // 锚定「本轮 5h」重置周期窗口：优先取有效未来 curResetAt，其次最近 reset 起点，最后 [now-5h, now]。
    let anchorEnd=nowMs;
    if(!(preview instanceof Map) && !preview){
      const snapSlots=multi?historySlots():[slot];
      let bestReset=0;
      for(const sid of snapSlots){
        const snap=canonicalSlot(sid)===canonicalSlot(currentSlot)?usageState:readGmJson(sid+':gmh-latest-v1',{});
        const ra=Number(snap?.curResetAt);
        if(Number.isFinite(ra) && ra>nowMs && ra<=nowMs+CYCLE_MS+HOUR_MS){
          if(!bestReset || ra<bestReset)bestReset=ra;
        }
      }
      if(bestReset)anchorEnd=bestReset;
      else{
        const lastReset=[...allSamples].reverse().find(p=>p.reset);
        if(lastReset && nowMs-lastReset.at<=CYCLE_MS)anchorEnd=lastReset.at+CYCLE_MS;
      }
    }else{
      const lastReset=[...allSamples].reverse().find(p=>p.reset);
      if(lastReset && allSamples.at(-1).at-lastReset.at<=CYCLE_MS)anchorEnd=lastReset.at+CYCLE_MS;
      else anchorEnd=allSamples.at(-1).at;
    }
    const minSampleAt=allSamples[0].at;
    const maxSampleAt=allSamples.at(-1).at;
    const minCycleOffset=Math.min(0,Math.floor((minSampleAt-(anchorEnd-CYCLE_MS))/CYCLE_MS));
    const safeOffset=clamp(cycleOffset,minCycleOffset,0);
    const cycleEnd=anchorEnd+safeOffset*CYCLE_MS;
    const cycleStart=cycleEnd-CYCLE_MS;

    let winStart=null, winEnd=null;
    let data=[];
    if(effectiveRange==='cycle5h'){
      winStart=cycleStart;
      winEnd=cycleEnd;
      data=allSamples.filter(p=>p.at>=winStart && p.at<=winEnd);
    }else if(effectiveRange==='hours'){
      winEnd=nowMs;
      winStart=nowMs-chartHours*HOUR_MS;
      data=allSamples.filter(p=>p.at>=winStart && p.at<=winEnd);
    }else if(effectiveRange==='today'){
      winStart=startOfToday.getTime();
      winEnd=nowMs;
      data=allSamples.filter(p=>p.at>=winStart);
    }else{
      data=allSamples;
    }
    card.dataset.range=effectiveRange;
    card.dataset.chartHours=String(chartHours);
    card.dataset.cycleOffset=String(safeOffset);

    const hoursLabel=(translate('uiLast')+' ')+formatChartHoursLabel(chartHours);
    const rangeSeg=createElement('div','gmh-seg-ctrl gmh-range-seg');
    rangeSeg.setAttribute('role','group');
    rangeSeg.setAttribute('aria-label',(translate('uiTimeRange')));
    for(const [rk,labelText] of [['cycle5h',(translate('ui5HCycle'))],['hours',hoursLabel],['today',(translate('uiToday'))],['all',(translate('uiAll'))]]){
      const rb=createElement('button','',labelText);
      rb.type='button';
      rb.setAttribute('data-range',rk);
      const active=effectiveRange===rk;
      rb.classList.toggle('is-active',active);
      rb.setAttribute('aria-pressed',String(active));
      rb.addEventListener('click',()=>{
        if(effectiveRange===rk && rk!=='cycle5h')return;
        preferences.chartRangeMode=rk;
        savePreferences();
        const next=rebuild(preview,rk,rk==='cycle5h'?0:0);
        next.querySelector('[data-range="'+rk+'"]')?.focus({preventScroll:true});
      });
      rangeSeg.append(rb);
    }
    const chartType = preferences.chartType === 'bar' ? 'bar' : 'line';
    const chartTypeSeg=createElement('div','gmh-seg-ctrl gmh-range-seg gmh-chart-type-seg');
    chartTypeSeg.setAttribute('role','group');
    chartTypeSeg.setAttribute('aria-label',(translate('uiChartType')));
    for(const [ct,labelText] of [['line',(translate('uiLine'))],['bar',(translate('uiBars'))]]){
      const cb=createElement('button','',labelText);
      cb.type='button';
      cb.setAttribute('data-chart-type',ct);
      const active=chartType===ct;
      cb.classList.toggle('is-active',active);
      cb.setAttribute('aria-pressed',String(active));
      cb.addEventListener('click',()=>{
        if(preferences.chartType===ct)return;
        preferences.chartType=ct;
        savePreferences();
        const prevScroll=card.querySelector('.gmh-history-list')?.scrollTop||0;
        const next=rebuild(preview,effectiveRange,safeOffset);
        const nextList=next.querySelector('.gmh-history-list');
        if(nextList)nextList.scrollTop=prevScroll;
        next.querySelector('[data-chart-type="'+ct+'"]')?.focus({preventScroll:true});
      });
      chartTypeSeg.append(cb);
    }
    headRight.append(rangeSeg,chartTypeSeg);

    let cycleNavEl=null;
    if(effectiveRange==='cycle5h'){
      const nav=createElement('div','gmh-cycle-nav');
      const prevBtn=createElement('button','gmh-cycle-btn','‹');
      prevBtn.type='button';
      prevBtn.title=(translate('uiPrevious5HCycle'));
      prevBtn.setAttribute('aria-label',prevBtn.title);
      prevBtn.setAttribute('data-cycle-nav','prev');
      prevBtn.disabled=safeOffset<=minCycleOffset;
      prevBtn.addEventListener('click',()=>{
        const next=rebuild(preview,'cycle5h',safeOffset-1);
        next.querySelector('[data-cycle-nav="prev"]')?.focus({preventScroll:true});
      });
      const fmtC=ts=>{
        const d=new Date(ts);
        return (d.getMonth()+1)+'/'+d.getDate()+' '+d.toTimeString().slice(0,5);
      };
      const cycleLbl=createElement('small','gmh-cycle-label',
        fmtC(cycleStart)+'–'+new Date(cycleEnd).toTimeString().slice(0,5));
      const nextBtn=createElement('button','gmh-cycle-btn','›');
      nextBtn.type='button';
      nextBtn.title=(translate('uiNext5HCycle'));
      nextBtn.setAttribute('aria-label',nextBtn.title);
      nextBtn.setAttribute('data-cycle-nav','next');
      nextBtn.disabled=safeOffset>=0;
      nextBtn.addEventListener('click',()=>{
        const next=rebuild(preview,'cycle5h',safeOffset+1);
        next.querySelector('[data-cycle-nav="next"]')?.focus({preventScroll:true});
      });
      nav.append(prevBtn,cycleLbl,nextBtn);
      cycleNavEl=nav;
    }

    if(!detailed && popoverEl){
      const expandBtn=createElement('button','gmh-text-btn gmh-history-expand',
        popoverEl.classList.contains('is-chart-expanded')?(translate('uiRestore')):(translate('uiEnlarge')));
      expandBtn.type='button';
      expandBtn.dataset.action='toggle-expand-chart';
      expandBtn.setAttribute('aria-pressed',String(popoverEl.classList.contains('is-chart-expanded')));
      expandBtn.addEventListener('click',()=>{
        const prevScroll=card.querySelector('.gmh-history-list')?.scrollTop||0;
        const expanded=popoverEl.classList.toggle('is-chart-expanded');
        const next=rebuild(preview,effectiveRange,safeOffset);
        const nextList=next.querySelector('.gmh-history-list');
        if(nextList)nextList.scrollTop=prevScroll;
        next.querySelector('[data-action="toggle-expand-chart"]')?.focus({preventScroll:true});
      });
      headRight.append(expandBtn);
    }

    const isWideChart = !detailed && !!popoverEl?.classList.contains('is-chart-expanded');
    const vbW = isWideChart ? 640 : 380;
    const vbH = isWideChart ? 240 : 198;
    const xMin = isWideChart ? 38 : 34;
    const xMax = isWideChart ? 634 : 376;
    const yTop = 24;
    const yBase = isWideChart ? 194 : 152;
    const plotH = isWideChart ? 170 : 128;
    const yTickX = isWideChart ? 32 : 29;
    const xTickY = isWideChart ? 212 : 170;
    const resetLabelY = isWideChart ? 228 : 186;

    const plot=createElement('div','gmh-history-plot');
    const svg=createSvgElement('svg',{viewBox:'0 0 '+vbW+' '+vbH,role:'group','aria-label':historyTitle(key)});
    const note=createElement('span','gmh-history-tip');
    note.hidden=true;
    const wheelToast=createElement('span','gmh-wheel-toast',wheelNotice);
    wheelToast.hidden=!wheelNotice;
    if(wheelNotice){
      setTimeout(()=>{if(wheelToast.isConnected)wheelToast.hidden=true},1400);
    }
    const roundLabel=p=>p.reset?words[4]:p.round?translate('uiTurn0', p.round):words[3];
    const changeText=p=>(p.change>0?'+':'')+p.change+'%';
    const describe=(p,full=false)=>{
      const date=new Date(p.at);
      const time=full?date.toLocaleString():[date.getMonth()+1,date.getDate()].join('/')+' '+
        date.toTimeString().slice(0,5);
      return (multi?displaySlot(p.slot)+' · ':'')+time+' · '+roundLabel(p)+' · '+mode+' '+p.value+'% · '+changeText(p)+(p.model?' · '+displayModelLabel(p.model):'');
    };
    const yAt=v=>yBase-v*plotH/100;
    for (const pct of [0,25,50,75,100]) {
      const y=yAt(pct);
      svg.append(createSvgElement('line',{x1:xMin-2,x2:xMax+2,y1:y,y2:y,class:'gmh-history-grid'}));
      const tick=createSvgElement('text',{x:yTickX,y:y+3.5,'text-anchor':'end'});
      tick.textContent=pct+'%';
      svg.append(tick);
    }
    const start=(effectiveRange==='hours'||effectiveRange==='cycle5h')&&winStart!=null
      ? winStart : (data[0]?.at ?? maxSampleAt);
    const endAt=(effectiveRange==='hours'||effectiveRange==='cycle5h')&&winEnd!=null
      ? winEnd : (data.at(-1)?.at ?? maxSampleAt);
    const span=Math.max(1,endAt-start);
    const sameDay=new Date(start).toDateString()===new Date(endAt).toDateString();
    const fmtTick=ts=>{
      const d=new Date(ts);
      const hm=d.toTimeString().slice(0,5);
      return sameDay?hm:(d.getMonth()+1)+'/'+d.getDate()+' '+hm;
    };
    const xAt=p=>start===endAt?(xMin+xMax)/2:xMin+(xMax-xMin)*(p.at-start)/span;

    // hours / cycle5h 使用规整等分时间刻度（如 4h 每格 1h、2h 每格 30m、5h 每格 1h）。
    const gridStepsMap={0.5:3,1:4,2:4,3:3,4:4,5:5,6:3,8:4,12:4,24:4};
    const segCount=effectiveRange==='cycle5h'?5
      :effectiveRange==='hours'?(gridStepsMap[chartHours]||4)
      :(start===endAt?0:4);
    const tickCount=segCount+1;
    const minTickGap=sameDay?46:68;
    let lastTickX=-999;
    for(let i=0;i<tickCount;i++){
      const ratio=tickCount===1?0.5:i/(tickCount-1);
      const ts=start+span*ratio;
      const x=xMin+(xMax-xMin)*ratio;
      svg.append(createSvgElement('line',{x1:x,x2:x,y1:yTop,y2:yBase,class:'gmh-history-vgrid'}));
      if(x-lastTickX<minTickGap && i>0 && i<tickCount-1)continue;
      const anchor=tickCount===1?'middle':i===0?'start':i===tickCount-1?'end':'middle';
      const tEl=createSvgElement('text',{x,y:xTickY,'text-anchor':anchor,class:'gmh-history-x-tick'});
      tEl.textContent=fmtTick(ts);
      svg.append(tEl);
      lastTickX=x;
    }

    // 重置起点竖向参考线与时间标注（防重叠）。
    let lastResetX=-999;
    for(const p of data){
      if(!p.reset)continue;
      const rx=xAt(p);
      svg.append(createSvgElement('line',{x1:rx,x2:rx,y1:yTop,y2:yBase+4,class:'gmh-history-reset-line'}));
      if(rx-lastResetX>=52){
        const anchor=rx<xMin+28?'start':rx>xMax-28?'end':'middle';
        const rText=createSvgElement('text',{x:rx,y:resetLabelY,'text-anchor':anchor,class:'gmh-history-reset-label'});
        rText.textContent='↻ '+new Date(p.at).toTimeString().slice(0,5);
        svg.append(rText);
        lastResetX=rx;
      }
    }

    // 滚轮缩放时间区间（上滚缩窄放大细节，下滚拉宽直至 24h -> 全部）。
    plot.addEventListener('wheel',event=>{
      if(!event.deltaY)return;
      event.preventDefault();
      event.stopPropagation();
      const idx=CHART_HOUR_STEPS.indexOf(chartHours);
      if(event.deltaY<0){
        if(effectiveRange!=='hours'){
          const nextH=effectiveRange==='cycle5h'?4:effectiveRange==='today'?6:12;
          preferences.chartRangeMode='hours';
          preferences.chartHours=nextH;
          savePreferences();
          rebuild(preview,'hours',0,(translate('uiLast')+' ')+formatChartHoursLabel(nextH)+(' · '+translate('uiScrollToAdjust')));
        }else if(idx>0){
          const nextH=CHART_HOUR_STEPS[idx-1];
          preferences.chartHours=nextH;
          savePreferences();
          rebuild(preview,'hours',0,(translate('uiLast')+' ')+formatChartHoursLabel(nextH)+(' · '+translate('uiScrollToAdjust')));
        }
      }else{
        if(effectiveRange==='all')return;
        if(effectiveRange!=='hours'){
          const nextH=effectiveRange==='cycle5h'?6:12;
          preferences.chartRangeMode='hours';
          preferences.chartHours=nextH;
          savePreferences();
          rebuild(preview,'hours',0,(translate('uiLast')+' ')+formatChartHoursLabel(nextH)+(' · '+translate('uiScrollToAdjust')));
        }else if(idx<CHART_HOUR_STEPS.length-1){
          const nextH=CHART_HOUR_STEPS[idx+1];
          preferences.chartHours=nextH;
          savePreferences();
          rebuild(preview,'hours',0,(translate('uiLast')+' ')+formatChartHoursLabel(nextH)+(' · '+translate('uiScrollToAdjust')));
        }else{
          preferences.chartRangeMode='all';
          savePreferences();
          rebuild(preview,'all',0,(translate('uiAll')+' · '+translate('uiScrollToAdjust')));
        }
      }
    },{passive:false});

    if(chartType==='bar'){
      const defs=createSvgElement('defs',{});
      const gradIds=new Map();
      const slotOrder=[...sources.keys()];
      for(const idSlot of slotOrder){
        const gradient=createHistoryGradient(idSlot,multi,true);
        defs.append(gradient);
        gradIds.set(idSlot,gradient.id);
      }
      svg.prepend(defs);
      const uniqueXs=[...new Set(data.map(p=>xAt(p)))].sort((a,b)=>a-b);
      let minGap=24;
      for(let i=1;i<uniqueXs.length;i++){
        const g=uniqueXs[i]-uniqueXs[i-1];
        if(g>0.5 && g<minGap)minGap=g;
      }
      const barW=uniqueXs.length<=1?14:clamp(minGap*0.72,4.5,16);
      const bars=data.slice().sort((a,b)=>{
        if(b.value!==a.value)return b.value-a.value;
        const sa=slotOrder.indexOf(a.slot), sb=slotOrder.indexOf(b.slot);
        if(sa!==sb)return sa-sb;
        return a.at-b.at;
      });
      const lastPoint=data.at(-1);
      for(const p of bars){
        const cx=xAt(p);
        const rawH=yBase-yAt(p.value);
        const h=p.value>0?Math.max(3,rawH):0;
        const topY=yBase-h;
        const bx=clamp(cx-barW/2,xMin-2,xMax+2-barW);
        const color=historySlotColor(p.slot);
        const g=createSvgElement('g',{class:'gmh-history-bar-group'});
        g.style.color=color;
        const rect=createSvgElement('rect',{
          class:'gmh-history-bar'+(p.reset?' is-reset':''),
          x:bx.toFixed(2),y:topY.toFixed(2),width:barW.toFixed(2),height:h.toFixed(2),
          rx:Math.min(2.5,barW/2).toFixed(2),ry:Math.min(2.5,barW/2).toFixed(2),
          fill:'url(#'+(gradIds.get(p.slot)||'')+')',
          'data-slot':p.slot,'data-value':String(p.value),
          tabindex:p===lastPoint?'0':'-1','aria-label':describe(p,true)
        });
        const show=()=>{
          note.textContent=describe(p,true);
          note.hidden=false;
          const frame=plot.getBoundingClientRect(), dot=rect.getBoundingClientRect();
          const x=dot.left-frame.left+dot.width/2-note.offsetWidth/2;
          const y=dot.top-frame.top;
          note.style.left=clamp(x,0,Math.max(0,frame.width-note.offsetWidth))+'px';
          note.style.top=clamp(y>note.offsetHeight+6?y-note.offsetHeight-5:y+9,0,
            Math.max(0,frame.height-note.offsetHeight))+'px';
        };
        rect.addEventListener('pointerleave',()=>{note.hidden=true});
        rect.addEventListener('blur',()=>{note.hidden=true});
        rect.addEventListener('pointerenter',show);
        rect.addEventListener('focus',show);
        g.append(rect);
        if(h>=2){
          const cap=createSvgElement('line',{
            class:'gmh-history-bar-cap',
            x1:(bx+0.75).toFixed(2),x2:(bx+barW-0.75).toFixed(2),
            y1:(topY+0.75).toFixed(2),y2:(topY+0.75).toFixed(2),
            stroke:color,'stroke-width':1.8,'stroke-linecap':'round','pointer-events':'none'
          });
          g.append(cap);
        }
        svg.append(g);
      }
    }else{
      // 全部面积置于网格下方，避免后画的账号覆盖前面的折线。
      const fills=document.createDocumentFragment();
      for(const idSlot of sources.keys()){
        const series=data.filter(p=>p.slot===idSlot);
        if(!series.length)continue;
        const group=createSvgElement('g',{});
        group.style.color=historySlotColor(idSlot);
        svg.append(group);
        const gradient=createHistoryGradient(idSlot,multi);
        group.append(gradient);
        const area=chartAreaLayer(gradient);
        fills.append(area);
        let curve='',lastX,lastValue;
        for(const p of series) {
          const x=xAt(p), y=yAt(p.value);
          const isStart=!curve || p.reset;
          if(!isStart)appendChartArea(area,lastX,lastValue*plotH/100,x,p.value*plotH/100,yBase);
          curve+=(isStart?'M':' L')+x+' '+y;
          lastX=x;
          lastValue=p.value;
        }
        group.append(createSvgElement('path',{d:curve,fill:'none',stroke:'currentColor','stroke-width':2,
          'stroke-linecap':'round','stroke-linejoin':'round'}));
      }
      svg.prepend(fills);
      for (const p of data) {
        const point=createSvgElement('circle',{cx:xAt(p),cy:yAt(p.value),r:p.reset?5:data.length>80?2.6:4,
          fill:'currentColor',tabindex:p===data.at(-1)?'0':'-1','aria-label':describe(p,true)});
        if(p.reset)point.classList.add('is-reset');
        point.style.color=historySlotColor(p.slot);
        const show=()=>{
          note.textContent=describe(p,true);
          note.hidden=false;
          const frame=plot.getBoundingClientRect(), dot=point.getBoundingClientRect();
          const x=dot.left-frame.left+dot.width/2-note.offsetWidth/2;
          const y=dot.top-frame.top;
          note.style.left=clamp(x,0,Math.max(0,frame.width-note.offsetWidth))+'px';
          note.style.top=clamp(y>note.offsetHeight+6?y-note.offsetHeight-5:y+9,0,
            Math.max(0,frame.height-note.offsetHeight))+'px';
        };
        point.addEventListener('pointerleave',()=>{note.hidden=true});
        point.addEventListener('blur',()=>{note.hidden=true});
        point.addEventListener('pointerenter',show);
        point.addEventListener('focus',show);
        svg.append(point);
      }
    }
    const list=createElement('ol','gmh-history-list');
    const recent=data.slice().reverse();
    const todayStr=new Date(nowMs).toDateString();
    function details(rows){
      for(const p of rows){
        const li=createElement('li',p.reset?'is-reset':'');
        li.style.setProperty('--slot-color',historySlotColor(p.slot));
        li.title=describe(p,true);
        const time=new Date(p.at);
        const hm=time.toTimeString().slice(0,5);
        const timeText=time.toDateString()===todayStr?hm:(time.getMonth()+1)+'/'+time.getDate()+' '+hm;
        const meta=createElement('div','gmh-history-meta');
        const timePill=createElement('span','gmh-time-pill',timeText);
        const roundModelPill=createElement('span','gmh-round-model-pill');
        const roundSpan=createElement('span','gmh-history-round'+(p.reset?' is-reset-label':''),roundLabel(p));
        roundModelPill.append(roundSpan);
        if(p.model){
          const pill=createElement('span','gmh-model-pill',displayModelLabel(p.model));
          pill.setAttribute('data-tier',modelPillTier(p.model));
          roundModelPill.append(pill);
        }
        meta.append(timePill,roundModelPill);
        li.append(meta,createElement('span','gmh-history-value',mode+' '+p.value+'%'),
          createElement('b','',changeText(p)));
        list.append(li);
      }
    }
    const rounds=recent.filter(p=>p.round);
    const visible=rounds.length>5?rounds.slice(0,5):recent.slice(0,5);
    const footer=createElement('div','gmh-history-footer');
    const syncHeadingGutter=()=>{
      const sbw=Math.max(0,list.offsetWidth-list.clientWidth);
      header.style.paddingInlineEnd=sbw?sbw+'px':'';
      footer.style.paddingInlineEnd=sbw?sbw+'px':'';
    };
    details(visible);
    if(typeof requestAnimationFrame==='function')requestAnimationFrame(syncHeadingGutter);
    if(recent.length>visible.length){
      const more=createElement('button','gmh-text-btn gmh-history-more',(translate('uiShowMore')));
      more.type='button';
      more.setAttribute('aria-expanded','false');
      more.onclick=()=>{
        const open=more.getAttribute('aria-expanded')!=='true';
        more.setAttribute('aria-expanded',String(open));
        more.textContent=open?(translate('uiCollapse')):(translate('uiShowMore'));
        list.replaceChildren();
        details(open?recent:visible);
        list.scrollTop=0;
        syncHeadingGutter();
      };
      footer.append(more);
    }
    svg.addEventListener('keydown',event=>{
      if(!['ArrowLeft','ArrowRight'].includes(event.key))return;
      const points=[...svg.querySelectorAll(chartType==='bar'?'rect.gmh-history-bar':'circle')];
      const index=points.indexOf(event.target);
      if(index<0)return;
      event.preventDefault();
      points[index].setAttribute('tabindex','-1');
      const next=points[clamp(index+(event.key==='ArrowRight'?1:-1),0,points.length-1)];
      next.setAttribute('tabindex','0');next.focus({preventScroll:true});
    });
    plot.append(svg,note,wheelToast);
    if(cycleNavEl)plot.append(cycleNavEl);
    if(!data.length){
      const emptyWrap=createElement('div','gmh-history-empty-wrap');
      emptyWrap.append(createElement('p','gmh-empty-tip',(translate('uiNoDataZoomOrChange'))));
      card.append(plot,emptyWrap);
      return card;
    }
    card.append(plot,list);
    if(footer.childNodes.length)card.append(footer);
    return card;
  }
  // 账号列表内共用一个展开区。预览不参与存储、导出或清空。
  function poolExport(slots,format){
    if(slots.length===1)return historyData(slots[0],format);
    if(format==='json')return JSON.stringify(Object.fromEntries(slots.map(s=>[s,JSON.parse(historyData(s,'json'))])),null,2);
    const lines=[];
    for(const s of slots){
      const [head,...data]=historyData(s,'csv').split('\r\n');
      if(!lines.length)lines.push('slot,'+head);
      for(const row of data)lines.push(s+','+row);
    }
    return lines.join('\r\n');
  }
  function historyPanel(slot,slots){
    const section=createElement('section','gmh-history-settings');
    const controls=createElement('div','gmh-history-actions');
    const cards=createElement('div','gmh-history-cards');
    const draw=rows=>{
      const dataset=new Map(slots.map((s,i)=>[s,rows?rows.map(r=>{
        const scale=p=>({...p,used:Math.round(p.used/(1+i*.36)),delta:Math.round(p.delta/(1+i*.36))});
        return {at:r.at,cur:scale(r.cur),week:scale(r.week)};
      }):readUsageHistory(s)]));
      cards.replaceChildren();
      if(rows)cards.append(createElement('small','gmh-example',historyWords()[1]));
      if(slot==='all'){
        const summary=createElement('div','gmh-legend-card');
        summary.append(buildUsageLegend(dataset));
        cards.append(summary);
      }
      for(const key of ['cur','week'])cards.append(buildHistoryCard(slot,key,true,dataset));
    };
    controls.append(previewButton(rows=>{
      draw(rows);
      for(const button of controls.querySelectorAll('button:not(.gmh-sample-toggle)')) button.disabled=!!rows;
    }));
    function action(label,fn) {
      const btn=createElement('button','gmh-text-btn',label);
      btn.type='button';
      btn.addEventListener('click',fn);
      controls.append(btn);
    }
    for(const format of ['csv','json']) {
      action((translate('uiExport')+' ')+format.toUpperCase(),()=>{
        const url=URL.createObjectURL(new Blob([poolExport(slots,format)],{
          type:format==='csv'?'text/csv;charset=utf-8':'application/json',
        }));
        const link=createElement('a');
        link.href=url;
        link.download='gemini-usage-'+slot+'.'+format;
        section.append(link);
        link.click();
        link.remove();
        setTimeout(()=>URL.revokeObjectURL(url),1000);
      });
    }
    action(slot==='all'?(translate('uiClearAll')):(translate('uiClearAccount')),()=>{
      if(!window.confirm(translate('uiPermanentlyDeleteHistoryFor0', slots.join(', '))))return;
      for(const id of slots)writeGmJson(usageHistoryKey(id),[]);
      renderUnifiedPanel();
    });
    draw(null);
    section.append(controls,cards);
    return section;
  }
  function chartIcon(){
    const svg=createSvgElement('svg',{viewBox:'0 0 20 20',width:17,height:17,'aria-hidden':'true'});
    svg.append(createSvgElement('path',{d:'M2 3v14h16M4 13l4-5 4 3 6-7',fill:'none',stroke:'currentColor',
      'stroke-width':1.6,'stroke-linecap':'round','stroke-linejoin':'round'}));
    return svg;
  }

  // 预览与真实图表共用色标和内缩列。示例固定在内存中，不读写用量历史。
  function chartPreview(){
    const preview=createElement('div','gmh-chart-preview');
    preview.setAttribute('aria-hidden','true');
    const plots=createElement('div','gmh-preview-plots');
    for(const multi of [false,true]){
      const cell=createElement('div','gmh-preview-plot');
      const svg=createSvgElement('svg',{viewBox:'0 0 120 44',preserveAspectRatio:'none'});
      const lines=document.createDocumentFragment();
      const series=multi ? [['u1',[33,25,27,8,18,5]],['u3',[21,18,22,17,26,15,19]]]
                         : [['u0',[34,25,29,11,17,7,4]]];
      for(const [slot,ys] of series){
        const gradient=createHistoryGradient(slot,multi);
        const area=chartAreaLayer(gradient);
        svg.append(gradient,area);
        const dx=120/(ys.length-1);
        for(let i=1;i<ys.length;i++)appendChartArea(area,(i-1)*dx,44-ys[i-1],i*dx,44-ys[i],44);
        const d=ys.map((y,i)=>(i?'L':'M')+i*dx+' '+y).join(' ');
        lines.append(createSvgElement('path',{d,fill:'none',stroke:historySlotColor(slot),
          'stroke-width':1.8,'vector-effect':'non-scaling-stroke','stroke-linejoin':'round'}));
      }
      svg.append(lines);
      cell.append(svg,createElement('small','',multi?(translate('uiMultiple')):(translate('uiSingle'))));
      plots.append(cell);
    }
    const sample=createElement('span','gmh-chart-icon-sample');
    sample.append(chartIcon());
    preview.append(plots,sample);
    return preview;
  }

  const HOVER_EXPAND_DELAY_MS = 160;
  let historyView=null, expandedSlot=null;
  function accountDisclosure(slot,link=null,retained=null){
    const slots=link?[slot]:historySlots();
    const wrap=createElement('div','gmh-disclosure');
    if(link?.classList.contains('is-current'))wrap.classList.add('is-current');
    const top=createElement('div',link?'gmh-account-line':'');
    const btn=createElement('button',link?'gmh-graph-btn':'gmh-total');
    btn.type='button';
    btn.dataset.chart=slot;
    const body=createElement('div','gmh-inline-history');
    body.id='gmh-inline-'+slot;
    btn.setAttribute('aria-controls',body.id);
    let hoverTimer=0;
    const clearHoverTimer=()=>{if(hoverTimer){clearTimeout(hoverTimer);hoverTimer=0}};
    if(link){
      top.append(link);
      btn.title=(translate('uiViewHistory')+' ')+displaySlot(slot);
      btn.setAttribute('aria-label',btn.title);
      btn.append(chartIcon());
      const detail=link.querySelector('.gmh-account-detail-wrap');
      const syncAria=()=>{
        const open=preferences.hoverExpandDetails!==false &&
          (top.classList.contains('is-hover-open') || link.matches(':focus-visible'));
        detail?.setAttribute('aria-hidden',String(!open));
      };
      link.addEventListener('mouseenter',()=>{
        clearHoverTimer();
        if(preferences.hoverExpandDetails===false)return;
        hoverTimer=setTimeout(()=>{
          hoverTimer=0;
          if(link.matches(':hover') && preferences.hoverExpandDetails!==false){
            top.classList.add('is-hover-open');
            syncAria();
          }
        },HOVER_EXPAND_DELAY_MS);
      });
      link.addEventListener('mouseleave',()=>{
        clearHoverTimer();
        top.classList.remove('is-hover-open');
        syncAria();
      });
      link.addEventListener('focus',syncAria);
      link.addEventListener('blur',syncAria);
      syncAria();
    }else{
      const stack=createElement('span','gmh-stack');
      let cur=0,week=0,rounds=0;
      for(const id of slots){
        const summary=summarizeUsage(readUsageHistory(id));
        cur+=summary.cur;week+=summary.week;rounds+=summary.rounds;
        if(!summary.cur)continue;
        const segment=createElement('span');
        segment.style.background=historySlotColor(id);
        segment.style.flex=summary.cur+' 1 0px';
        segment.title=displaySlot(id)+' · '+Number(summary.cur.toFixed(2))+'%';
        stack.append(segment);
      }
      btn.removeAttribute('title');
      const heading=createElement('span','gmh-total-heading');
      heading.append(createElement('span','',(translate('uiTotal')+' · '+translate('session')+' ')+Number(cur.toFixed(2))+('% · '+translate('weekly')+' ')+
        Number(week.toFixed(2))+'% · '+rounds+(' '+ translate('uiTurns'))));
      const pull=createElement('span','gmh-total-pull');
      pull.setAttribute('aria-hidden','true');
      pull.append(createElement('span','',(translate('uiShowAccountDetails'))));
      btn.append(heading,stack,pull);
      btn.addEventListener('mouseenter',()=>{
        clearHoverTimer();
        hoverTimer=setTimeout(()=>{
          hoverTimer=0;
          if(btn.matches(':hover') && btn.getAttribute('aria-expanded')==='false'){
            btn.classList.add('is-hover-open');
          }
        },HOVER_EXPAND_DELAY_MS);
      });
      btn.addEventListener('mouseleave',()=>{
        clearHoverTimer();
        btn.classList.remove('is-hover-open');
      });
    }
    function expand(open){
      body.hidden=!open;
      btn.setAttribute('aria-expanded',String(open));
      if(open){
        const stamp=JSON.stringify([preferences.displayMode,preferences.chartType,slots.map(id=>{
          const rows=readUsageHistory(id);
          return [id,rows.length,rows.at(-1)?.at];
        })]);
        const panel=retained?.historyStamp===stamp?retained:historyPanel(slot,slots);
        panel.historyStamp=stamp;
        body.replaceChildren(panel);
      }
      else body.replaceChildren();
    }
    btn.onclick=event=>{
      event.stopPropagation();
      clearHoverTimer();
      btn.classList.remove('is-hover-open');
      const open=expandedSlot!==slot;
      const previous=popoverBodyEl.querySelector('[data-chart][aria-expanded=true]');
      if(previous && previous!==btn){
        previous.setAttribute('aria-expanded','false');
        const old=previous.parentElement.nextElementSibling;
        old.hidden=true;old.replaceChildren();
      }
      expandedSlot=open?slot:null;
      expand(open);
      if(open)popoverBodyEl.scrollTop+=top.getBoundingClientRect().top-popoverBodyEl.getBoundingClientRect().top;
    };
    top.append(btn);wrap.append(top,body);
    expand(expandedSlot===slot);
    return wrap;
  }
  function bindHistoryTrigger(button,key) {
    button.type='button';
    button.classList.add('gmh-history-trigger');
    button.title=historyTip(key);
    button.setAttribute('aria-controls','gmh-panel');
    button.setAttribute('aria-expanded','false');
    button.setAttribute('aria-haspopup','dialog');
    button.addEventListener('click',()=>{
      if (!popoverEl) return;
      if (historyView===key && isPopoverOpen) {closePopover();return;}
      // 与设置共用同一浮层，原位切换视图。
      expandedSlot=null;
      historyView=key;
      toggleUnifiedPopover(button);
      popoverBodyEl.querySelector('.gmh-history-card')?.focus({preventScroll:true});
    });
  }
  // 模块三：用量数据抓取、防回退校验与跨标签同步（继承 v3.2.7 稳定链路）

  let lastScrapedSignature = null;
  let postSendTimer = null;
  let lastAutoFetchAt = -Infinity;

  /** 防止同一槽位并发重复 fetch /usage */
  const inflightFetches = new Map();
  /** 记录已注册的跨标签监听器 ID，便于移除与卸载时注销 */
  const gmListenerIds = new Map();

  /** 从用量 DOM 容器内提取第一个合法百分比文本。 */
  function extractPercentFromContainer(container) {
    if (!container) return null;
    const candidates = [...container.querySelectorAll('strong, span'), container];
    for (const node of candidates) {
      const match = (node.textContent || '').match(/(?:^|[^\d.,])(\d{1,3}(?:[.,]\d+)?)\s*[%％]/);
      if (match && Number(match[1].replace(',', '.')) <= 100) return match[1] + '%';
    }
    return null;
  }

  /** 从用量 DOM 容器内提取重置时间提示文本。 */
  function extractResetTextFromContainer(container) {
    if (!container) return null;
    const keywordRe =
      /reset|restablec|reinici|réinitial|reinitial|zurücksetz|zurucksetz|redefin|сброс|обнов|重置|重設|重新|リセット|초기화|재설정/i;
    for (const node of container.querySelectorAll('span, strong, p')) {
      const text = (node.textContent || '').trim();
      if (text.length < 120 && keywordRe.test(text)) return text;
    }
    const fullText = container.textContent || '';
    const timeMatch = fullText.match(/\d{1,2}[:：]\d{2}/);
    return timeMatch
      ? fullText.slice(Math.max(0, timeMatch.index - 35), timeMatch.index + 12).trim()
      : null;
  }

  /** 判断新数据是否属于同一有效重置窗口内的旧值回退（若是则返回 true 予以忽略）。 */
  function isSameWindowRegression(oldPctStr, newPctStr, oldResetAt, newResetAt) {
    const oldPercent = parsePercentNumber(oldPctStr);
    const newPercent = parsePercentNumber(newPctStr);
    if (oldPercent == null || newPercent == null || newPercent >= oldPercent) return false;
    if (!Number.isFinite(oldResetAt) || !Number.isFinite(newResetAt)) return false;
    if (oldResetAt <= Date.now()) return false;
    return Math.abs(newResetAt - oldResetAt) < SAME_WINDOW_TOLERANCE_MS;
  }

  /**
   * 抓取 /usage 页面 DOM 中的会话与每周额度。
   * param {Document} [doc=document]
   */
  function scrapeUsagePage(doc) {
    const targetDoc = doc || document;
    const isForeignDoc = targetDoc !== document;
    const curNode = targetDoc.querySelector('[data-testid="current-usage"]');
    if (!curNode) return false;

    const weekNode = targetDoc.querySelector('[data-testid="weekly-usage"]');
    const updatedNode = targetDoc.querySelector('[data-testid="usage-updated"]');

    const nextCur = extractPercentFromContainer(curNode) || usageState.cur;
    const nextCurResetStr = extractResetTextFromContainer(curNode) || usageState.curReset;
    const nextCurResetAt = parseResetTextToMs(nextCurResetStr) || usageState.curResetAt;

    const nextWeek = weekNode ? extractPercentFromContainer(weekNode) || usageState.week : usageState.week;
    const nextWeekResetStr = weekNode
      ? extractResetTextFromContainer(weekNode) || usageState.weekReset
      : usageState.weekReset;
    const nextWeekResetAt = parseResetTextToMs(nextWeekResetStr) || usageState.weekResetAt;

    // 避免空闲 /usage 页每 3 秒重复广播未变化的相同读数
    const signature = [nextCur, nextCurResetStr, nextWeek, nextWeekResetStr].join('|');
    if (signature === lastScrapedSignature && !isBgTab) return true;
    lastScrapedSignature = signature;

    const keepCur = isSameWindowRegression(
      usageState.cur,
      nextCur,
      usageState.curResetAt,
      nextCurResetAt
    );
    const keepWeek = isSameWindowRegression(
      usageState.week,
      nextWeek,
      usageState.weekResetAt,
      nextWeekResetAt
    );
    if (keepCur && keepWeek) {
      logInfo('scrape ignored stale regression:', nextCur, '/', nextWeek);
      return true;
    }

    Object.assign(usageState, {
      cur: keepCur ? usageState.cur : nextCur,
      curReset: keepCur ? usageState.curReset : nextCurResetStr,
      curResetAt: keepCur ? usageState.curResetAt : nextCurResetAt,
      week: keepWeek ? usageState.week : nextWeek,
      weekReset: keepWeek ? usageState.weekReset : nextWeekResetStr,
      weekResetAt: keepWeek ? usageState.weekResetAt : nextWeekResetAt,
      updated: updatedNode ? updatedNode.textContent.trim() : usageState.updated,
      at: Date.now(),
      source: isBgTab ? 'bg-tab' : isForeignDoc ? 'iframe' : 'dom',
      lang: detectLang(targetDoc),
    });

    recordUsageHistory(currentSlot,usageState);
    saveUsageState();
    writeGmJson(GM_STORAGE_KEY, usageState);
    if (!isBgTab) renderBar(!isForeignDoc);
    return true;
  }

  /**
   * 合并来自其他标签页或后台采集标签的更新状态。
   * param {string} [sourceLabel]
   */
  function applyRemoteState(incoming, sourceLabel) {
    if (!incoming || !incoming.at || incoming.at <= (usageState.at || 0)) return false;

    const inCurResetAt = Number.isFinite(incoming.curResetAt)
      ? incoming.curResetAt
      : parseResetTextToMs(incoming.curReset);
    const inWeekResetAt = Number.isFinite(incoming.weekResetAt)
      ? incoming.weekResetAt
      : parseResetTextToMs(incoming.weekReset);

    const keepCur = isSameWindowRegression(
      usageState.cur,
      incoming.cur,
      usageState.curResetAt,
      inCurResetAt
    );
    const keepWeek = isSameWindowRegression(
      usageState.week,
      incoming.week,
      usageState.weekResetAt,
      inWeekResetAt
    );
    if (keepCur && keepWeek) {
      logInfo('remote sync ignored stale regression:', incoming.cur, '/', incoming.week);
      return false;
    }

    Object.assign(usageState, {
      cur: keepCur ? usageState.cur : incoming.cur ?? usageState.cur,
      curReset: keepCur ? usageState.curReset : incoming.curReset ?? usageState.curReset,
      curResetAt: keepCur ? usageState.curResetAt : inCurResetAt,
      week: keepWeek ? usageState.week : incoming.week ?? usageState.week,
      weekReset: keepWeek ? usageState.weekReset : incoming.weekReset ?? usageState.weekReset,
      weekResetAt: keepWeek ? usageState.weekResetAt : inWeekResetAt,
      updated: incoming.updated ?? usageState.updated,
      at: incoming.at,
      source: sourceLabel || incoming.source || 'bg-tab',
      lang: detectLang(),
    });

    recordUsageHistory(currentSlot,usageState);
    saveUsageState();
    logInfo('data updated (' + usageState.source + '):', usageState.cur, '/', usageState.week);
    renderBar(!!sourceLabel && sourceLabel !== 'localStorage');
    return true;
  }

  /**
   * 从 /usage SSR HTML 文本中解析 GXU_FIVE_HOURLY 与 GXU_WEEKLY 用量池。
   * param {string} [targetSlot=currentSlot]
   */
  function parsePoolsFromHtml(htmlText, targetSlot = currentSlot) {
    if (!htmlText) return false;
    const normalizedText =
      htmlText.indexOf('\\"') !== -1 ? htmlText.replace(/\\"/g, '"') : htmlText;
    if (
      normalizedText.indexOf('GXU_FIVE_HOURLY') === -1 &&
      normalizedText.indexOf('GXU_WEEKLY') === -1
    ) {
      return false;
    }

    const extractPool = (poolName) => {
      const marker = '"poolType":"' + poolName + '"';
      let startIdx = normalizedText.indexOf(marker);
      if (startIdx === -1) startIdx = normalizedText.indexOf(poolName);
      if (startIdx === -1) return null;

      let slice = normalizedText.slice(startIdx, startIdx + 8192);
      const nextPoolIdx = slice.indexOf('"poolType"', marker.length);
      if (nextPoolIdx !== -1) slice = slice.slice(0, nextPoolIdx);

      const pctMatch = /"percentageUsed"\s*:\s*([0-9.eE+-]+)/.exec(slice);
      const timeMatch = /"windowRefreshesAt"\s*:\s*"?([^",}\s]+)"?/.exec(slice);
      const amount = pctMatch ? Number(pctMatch[1]) : NaN;
      if (!Number.isFinite(amount)) return null;

      const percentValue = Math.round(clamp(amount, 0, 1) * 100);
      const resetMs = timeMatch ? parseResetTimestamp(timeMatch[1]) : null;
      const isoString = resetMs ? new Date(resetMs).toISOString() : null;
      return {
        pct: percentValue + '%',
        iso: isoString,
        ms: Number.isFinite(resetMs) ? resetMs : null,
      };
    };

    const curPool = extractPool('GXU_FIVE_HOURLY');
    const weekPool = extractPool('GXU_WEEKLY');
    if (!curPool && !weekPool) return false;

    const snapshot =
      targetSlot === currentSlot ? usageState : readGmJson(targetSlot + ':gmh-latest-v1', {});

    const nextCur = curPool ? curPool.pct : snapshot.cur;
    const nextCurReset =
      (curPool && curPool.iso && formatResetIso(curPool.iso, false)) || snapshot.curReset;
    const nextCurResetAt = (curPool && curPool.ms) || snapshot.curResetAt;

    const nextWeek = weekPool ? weekPool.pct : snapshot.week;
    const nextWeekReset =
      (weekPool && weekPool.iso && formatResetIso(weekPool.iso, true)) || snapshot.weekReset;
    const nextWeekResetAt = (weekPool && weekPool.ms) || snapshot.weekResetAt;

    const keepCur = isSameWindowRegression(
      snapshot.cur,
      nextCur,
      snapshot.curResetAt,
      nextCurResetAt
    );
    const keepWeek = isSameWindowRegression(
      snapshot.week,
      nextWeek,
      snapshot.weekResetAt,
      nextWeekResetAt
    );

    Object.assign(snapshot, {
      cur: keepCur ? snapshot.cur : nextCur,
      curReset: keepCur ? snapshot.curReset : nextCurReset,
      curResetAt: keepCur ? snapshot.curResetAt : nextCurResetAt,
      week: keepWeek ? snapshot.week : nextWeek,
      weekReset: keepWeek ? snapshot.weekReset : nextWeekReset,
      weekResetAt: keepWeek ? snapshot.weekResetAt : nextWeekResetAt,
      updated: translate('updatedNow'),
      at: Date.now(),
      source: 'fetch',
    });

    recordUsageHistory(targetSlot,snapshot);
    if (targetSlot !== currentSlot) {
      writeGmJson(targetSlot + ':gmh-latest-v1', snapshot);
      return true;
    }

    saveUsageState();
    writeGmJson(GM_STORAGE_KEY, usageState);
    if (!isBgTab) renderBar(true);
    logInfo('data updated (fetch /usage):', snapshot.cur, '/', snapshot.week);
    return true;
  }

  /**
   * 静默拉取目标槽位的 /u/N/usage SSR HTML（带重定向路径防串额守卫）。
   * param {string} [targetSlot=currentSlot]
   */
  const refreshErrors=new Map(), lastRequests=new Map();
  let refreshQueue=Promise.resolve(), lastRequestTime=0, guardUntil=0;
  function throttleEnd(){
    return Math.max(guardUntil,readThrottle('hold'));
  }
  function refreshGuardMessage(){
    return translate('uiCheckGeminiRetryIn0', Math.ceil((throttleEnd()-Date.now())/60000));
  }
  function refreshFailure(slot, message, selfCheck=false){
    refreshErrors.set(slot,message);
    if(slot===currentSlot){
      showRefreshError(btnRefresh,message);
      clearTimeout(refreshSelfCheck);
      refreshSelfCheck=null;
      if(!selfCheck && throttleEnd()<=Date.now()){
        refreshSelfCheck=setTimeout(()=>{
          refreshSelfCheck=null;
          if(!inputDisposed && !document.hidden && !wasGenerating && !postSendTimer &&
            !isGeneratingResponse(currentInputContainer)) fetchUsageHtml(currentSlot,true);
        },AUTO_COOLDOWN_MS+250);
      }
    }
    return false;
  }
  function clearRefreshError(slot){
    refreshErrors.delete(slot);
    if(slot!==currentSlot)return;
    clearTimeout(refreshSelfCheck);
    refreshSelfCheck=null;
    if(btnRefresh?.hasAttribute('data-refresh-error'))clearButtonRefreshRipple(btnRefresh,17);
  }
  function refreshCoolingDown(slot){
    const key=slot==='default'?'u0':slot;
    return Math.max(lastRequests.get(key)||0,readThrottle(key))+AUTO_COOLDOWN_MS>Date.now();
  }
  function readThrottle(key){
    try{return Number(localStorage.getItem('gmh:rate:'+key))||0}catch{return 0}
  }
  function writeThrottle(key,value){
    try{localStorage.setItem('gmh:rate:'+key,String(value))}catch{ /* 存储受限时保留本标签冷却 */ }
  }
  function quotaSignature(slot){
    const s=slot===currentSlot?usageState:readGmJson(slot+':gmh-latest-v1',{});
    return [parsePercentNumber(s.cur),parsePercentNumber(s.week)].join('/');
  }
  async function requestQuota(slot,selfCheck){
    const fail=msg=>refreshFailure(slot,msg,selfCheck);
    const block=()=>throttleEnd()>Date.now();
    const rateKey=slot==='default'?'u0':slot;
    if(block())return fail(refreshGuardMessage());
    if(refreshCoolingDown(slot))return null;
    const wait=Math.max(lastRequestTime,readThrottle('all'))+1200-Date.now();
    if(wait>0)await new Promise(resolve=>setTimeout(resolve,Math.min(wait,1200)));
    if(inputDisposed)return null;
    if(block())return fail(refreshGuardMessage());
    if(refreshCoolingDown(slot))return null;
    lastRequestTime=Date.now();lastRequests.set(rateKey,lastRequestTime);
    writeThrottle('all',lastRequestTime);writeThrottle(rateKey,lastRequestTime);
    const path=slot===currentSlot?usagePath:'/u/'+slot.slice(1)+'/usage';
    const ctrl=new AbortController();
    const timer=setTimeout(()=>ctrl.abort(),FETCH_TIMEOUT_MS);
    const halt=()=>{
      guardUntil=Date.now()+15*60000;writeThrottle('hold',guardUntil);
      return fail(refreshGuardMessage());
    };
    try{
      const response=await fetch(path,{credentials:'same-origin',cache:'no-store',signal:ctrl.signal,redirect:'manual'});
      if([403,429].includes(response.status))return halt();
      if(response.type==='opaqueredirect'||response.redirected)return halt();
      if(!response.ok)return fail((translate('uiRequestFailed')+' · HTTP ')+response.status);
      const url=new URL(response.url||path,location.origin);
      if(url.origin!==location.origin||url.pathname.replace(/\/$/,'')!==path)return fail((translate('uiWrongAccountPathCheckSignin')));
      const html=await response.text();
      if(/unusual traffic|异常流量|异常的流量|id=["']captcha-form|title>.*?not a robot/i.test(html) ||
        (!html.includes('GXU_')&&/recaptcha|人机验证|captcha/i.test(html)))return halt();
      const before=quotaSignature(slot);
      if(!parsePoolsFromHtml(html,slot))return fail((translate('uiNoValidQuota')));
      if(slot===currentSlot){
        trimCompletedTurns();
        if(before!==quotaSignature(slot)){
          completedTurns=[];
          unchangedAfterTurn=0;
        }else if(!wasGenerating && completedTurns.length && ++unchangedAfterTurn>=2){
          completedTurns=[];
          unchangedAfterTurn=0;
          return fail((translate('uiNoChangeInTwoChecks')));
        }
      }
      clearRefreshError(slot);
      return true;
    }catch(err){
      return fail(ctrl.signal.aborted?(translate('uiQuotaRequestTimedOut')):(translate('uiNetworkOrParsingError')));
    }finally{clearTimeout(timer)}
  }
  function fetchUsageHtml(targetSlot=currentSlot,selfCheck=false){
    if(inflightFetches.has(targetSlot))return inflightFetches.get(targetSlot);
    const task=()=>requestQuota(targetSlot,selfCheck);
    const promise=refreshQueue.then(()=>navigator.locks?.request
      ?navigator.locks.request('gmh-quota-fetch',task):task())
      .catch(()=>refreshFailure(targetSlot,(translate('uiQuotaRequestIncomplete')),selfCheck))
      .finally(()=>inflightFetches.delete(targetSlot));
    refreshQueue=promise;
    inflightFetches.set(targetSlot,promise);
    return promise;
  }
  /** 判断当前是否有已过期或缺失的重置时间戳需要强制刷新 */
  function needsResetRefresh() {
    const now = Date.now();
    return [
      [usageState.cur, usageState.curResetAt],
      [usageState.week, usageState.weekResetAt],
    ].some(([pct, resetAt]) => pct != null && (!Number.isFinite(resetAt) || resetAt <= now));
  }

  // 手动刷新与自动更新共用请求队列，失败不再打开后台标签。
  async function refreshUsage(isManual, reason) {
    if (!isTopWindow || isBgTab) return false;
    if (location.pathname === usagePath || location.pathname.startsWith(usagePath + '/')) {
      return scrapeUsagePage();
    }
    const now=Date.now();
    if (!isManual) {
      if (postSendTimer!==null || wasGenerating || isGeneratingResponse(currentInputContainer) ||
          now-lastAutoFetchAt<AUTO_COOLDOWN_MS || inflightFetches.has(currentSlot)) return false;
      if (reason!=='post-send' && reason!=='reset' && usageState.at &&
          now-usageState.at<REFRESH_INTERVAL_MIN*60000-FRESH_CACHE_MARGIN_MS) return false;
      lastAutoFetchAt=now;
      return fetchUsageHtml(currentSlot);
    }
    if(btnRefresh?.getAttribute('aria-busy')==='true')return null;
    if(throttleEnd()<=Date.now() && refreshCoolingDown(currentSlot))return null;
    setRefreshingVisual(true);
    const succeeded=await fetchUsageHtml(currentSlot);
    if(succeeded===true)setRefreshingVisual(false);
    else if(succeeded===null){
      btnRefresh?.classList.remove('is-spinning');
      btnRefresh?.setAttribute('aria-busy','false');
      const previous=refreshErrors.get(currentSlot);
      if(previous)showRefreshError(btnRefresh,previous);
    }
    return succeeded;
  }

  function clearPostSendTimers(){
    if(postSendTimer!==null) clearTimeout(postSendTimer);
    postSendTimer=null;
  }

  function clearGenerationHoldTimer() {
    if (generationHoldTimer !== null) {
      clearTimeout(generationHoldTimer);
      generationHoldTimer = null;
    }
  }

  function observeGeneration(generating, { allowHold = false } = {}) {
    if (generating) {
      clearGenerationHoldTimer();
      if (!wasGenerating) {
        wasGenerating = true;
        const sent=submittedModel?.box===currentInputContainer && Date.now()-submittedModel.at<15000
          ? submittedModel : null;
        const live=readCollapsedModelState(picker(currentInputContainer,'model'));
        if(live.model)rememberObservedModel(live);
        const base=sent || (live.model ? live : ((lastObservedModel.path===location.pathname || Date.now()-lastObservedModel.at<OBSERVED_MODEL_TTL_MS) ? lastObservedModel : live));
        const model=base.model||'';
        const thinking=base.thinking||(model&&lockKey(model)===lockKey(lastObservedModel.model)?lastObservedModel.thinking:'');
        submittedModel=null;
        generatingTurn={model,thinking,observed:false};
        if(model)writeActiveTurn(currentSlot,model,thinking,'generating');
        clearPostSendTimers();
      }
      return;
    }
    if (!wasGenerating) return;
    if (allowHold) {
      if (generationHoldTimer === null) {
        generationHoldTimer = setTimeout(() => {
          generationHoldTimer = null;
          if (currentInputContainer?.isConnected && isGeneratingResponse(currentInputContainer)) {
            return;
          }
          observeGeneration(false, { allowHold: false });
        }, GENERATION_REBUILD_HOLD_MS);
      }
      return;
    }
    clearGenerationHoldTimer();
    wasGenerating = false;
    if(generatingTurn && !generatingTurn.observed){
      const doneAt=Date.now();
      trimCompletedTurns(doneAt);
      completedTurns.push({...generatingTurn,completedAt:doneAt});
      if(generatingTurn.model)writeActiveTurn(currentSlot,generatingTurn.model,generatingTurn.thinking,'completed',doneAt);
      unchangedAfterTurn=0;
    }
    generatingTurn=null;
    clearPostSendTimers();
    postSendTimer = setTimeout(() => {
      postSendTimer = null;
      refreshUsage(false, 'post-send');
    }, POST_SEND_SETTLE_MS);
    notifyBackgroundResponseComplete();
  }

  /** 注册一个受管理的 GM 值监听（防止重复注册，便于卸载清理）。 */
  function registerGmListener(key, callback) {
    if (typeof GM_addValueChangeListener !== 'function' || gmListenerIds.has(key)) return;
    try {
      const listenerId = GM_addValueChangeListener(key, callback);
      if (listenerId != null) gmListenerIds.set(key, listenerId);
    } catch (_) {
      // 忽略异常环境
    }
  }

  /** 注销指定键的 GM 值监听。 */
  function unregisterGmListener(key) {
    if (!gmListenerIds.has(key)) return;
    const listenerId = gmListenerIds.get(key);
    gmListenerIds.delete(key);
    if (typeof GM_removeValueChangeListener === 'function') {
      try {
        GM_removeValueChangeListener(listenerId);
      } catch (_) {
        // 忽略注销异常
      }
    }
  }

  /** 同步账号池内全部槽位的跨标签用量与资料监听，并移除已删除槽位的旧监听 */
  function syncAccountPoolWatchers() {
    const activeKeys = new Set();
    for (const slotId of preferences.accountPool) {
      const latestKey = slotId + ':gmh-latest-v1';
      const profileKey = slotId + PROFILE_KEY_SUFFIX;
      activeKeys.add(latestKey);
      activeKeys.add(profileKey);

      registerGmListener(latestKey, (_key, _oldVal, _newVal, remote) => {
        if (!remote) return;
        if (slotId === currentSlot && _newVal) {
          try {
            const parsed = typeof _newVal === 'string' ? JSON.parse(_newVal) : _newVal;
            applyRemoteState(parsed, 'bg-tab');
          } catch (_) {
            // 忽略解析异常
          }
        } else {
          renderUnifiedPanel();
        }
      });

      registerGmListener(profileKey, (_key, _oldVal, _newVal, remote) => {
        if (remote) renderUnifiedPanel();
      });
    }

    // 清理已从账号池移除槽位的残留监听，防止内存泄漏
    for (const registeredKey of [...gmListenerIds.keys()]) {
      if (
        registeredKey === PREFERENCES_KEY ||
        registeredKey === GM_STORAGE_KEY ||
        activeKeys.has(registeredKey)
      ) {
        continue;
      }
      unregisterGmListener(registeredKey);
    }
  }

  // 模块四：真实头像提取与纯净昵称清洗（继承 v3.2.7 已验证逻辑）

  /**
   * 清洗账号显示昵称：移除 Google 账号前缀、邮箱及 Google One 会员尾巴。
   * 源码中统一使用 Unicode 转义表示 半角及全角邮箱分隔符，确保零明文邮箱特征。
   */
  function cleanAccountName(rawValue, fallbackName) {
    const text = String(rawValue || '')
      .replace(/\s+/g, ' ')
      // 剥离多语种 "Google 账号：" / "Cuenta de Google:" 等前缀
      .replace(
        /^\s*(?:google\s*(?:account|账号|帳號|帳戶|アカウント|계정|konto|cuenta|compte|conta|аккаунт)|(?:cuenta|compte|conta|аккаунт)\s+(?:(?:de|do)\s+)?google)\s*[:：,\-]?\s*/i,
        ''
      )
      // 剥离包含邮箱分隔符的括号块（如邮箱括注）
      .replace(/[(（\[][^)）\]]*[\u0040\uFF20][^)）\]]*[)）\]]/g, ' ')
      // 剥离独立出现的邮箱片段
      .replace(/[^\s,，;；()]*[\u0040\uFF20][^\s,，;；()]*/g, ' ')
      // 剥离多语种账号状态提醒尾巴（如「，关于账号的...」「, about your account」「action needed」）
      .replace(
        /[\s,，;；:：|—–-]*(?:关于\s*(?:账号|帐号)|關於\s*(?:帳號|帳戶|賬號|賬戶)|(?:账号|帐号|帳號|帳戶)(?:的)?(?:重要信息|重要資訊|提醒|警报|警報)|需要(?:采取|採取)(?:措施|行动|行動)|管理您的\s*google\s*(?:账号|帐号|帳號|帳戶)|about\s+(?:your|this)\s+account|important\s+account|action\s+(?:needed|required)|account\s+alert|manage\s+your\s+google\s+account).*$/i,
        ''
      )
      // 剥离 Google One 会员 / Google Account 等尾部标签
      .replace(
        /[\s,，;；:：|—–-]*(?:google\s+one\b.*|google\s*(?:account|账号|帳號|帳戶|アカウント|계정|konto|cuenta|compte|conta|аккаунт)\s*)$/i,
        ''
      )
      .replace(/^[\s,，;；:：|—–-]+|[\s,，;；:：|—–-]+$/g, '')
      .trim();

    if (!text || /[\u0040\uFF20]/.test(text)) return fallbackName;
    return Array.from(text).slice(0, 48).join('');
  }

  /**
   * 校验并规范化真实用户头像 URL：仅放行 lh3–6.googleusercontent.com，
   * 自动跳过 gstatic.com 等 Google One 彩色外圈装饰图。
   */
  function sanitizeAvatarUrl(rawUrl) {
    try {
      const parsed = new URL(rawUrl);
      if (
        parsed.protocol !== 'https:' ||
        !/^lh[3-6]\.googleusercontent\.com$/.test(parsed.hostname) ||
        parsed.port ||
        parsed.username ||
        parsed.password ||
        parsed.href.length > 512 ||
        /[\u0040\uFF20]/.test(decodeURIComponent(parsed.pathname))
      ) {
        return '';
      }
      parsed.search = '';
      parsed.hash = '';
      return parsed.href;
    } catch (_) {
      return '';
    }
  }

  /** 从当前 Gemini 页面账号入口提取真实头像与纯净昵称。 */
  function extractCurrentProfile(doc, slotId) {
    const controls = doc.querySelectorAll(
      'a[href*="SignOutOptions"],button[aria-label*="Google" i],a[aria-label*="Google" i],button[data-testid*="account" i]'
    );
    let nameOnlyFallback = null;

    for (const control of controls) {
      const rawLabel = control.getAttribute('aria-label') || control.getAttribute('title') || '';
      const cleanedName = cleanAccountName(rawLabel, slotId);

      // 遍历该控件内全部图片，跳过外圈装饰图，取第一个合法 lh3–6 头像
      for (const img of control.querySelectorAll('img')) {
        const avatar =
          sanitizeAvatarUrl(img.currentSrc) || sanitizeAvatarUrl(img.getAttribute('src'));
        if (avatar) return { name: cleanedName, avatar };
      }

      if (
        cleanedName !== slotId &&
        /account|账号|帳號|帳戶|アカウント|계정|konto|cuenta|compte|conta|аккаунт/i.test(rawLabel)
      ) {
        nameOnlyFallback = { name: cleanedName, avatar: '' };
      }
    }
    return nameOnlyFallback;
  }

  /** 读取当前槽位头像昵称并按需写入 GM 存储 */
  function saveCurrentProfile() {
    if (!SLOT_PATTERN.test(currentSlot)) return;
    const extracted = extractCurrentProfile(document, currentSlot);
    if (!extracted) return;

    const storageKey = currentSlot + PROFILE_KEY_SUFFIX;
    const previous = readGmJson(storageKey, {});
    const nextProfile = {
      name:
        extracted.name === currentSlot
          ? cleanAccountName(previous.name, currentSlot)
          : extracted.name,
      avatar: extracted.avatar || sanitizeAvatarUrl(previous.avatar),
    };
    if (previous.name !== nextProfile.name || previous.avatar !== nextProfile.avatar) {
      writeGmJson(storageKey, nextProfile);
    }
  }

  // 隐藏「隐私守护」模式：专为录屏、截 README 实机图与公开发帖演示设计，纯实色替换零透底，不修改已保存缓存。
  const PRIVACY_GUARD_SESSION_KEY = 'gmh:privacy-guard-v1';
  const PRIVACY_GUARD_PROFILES = [
    { name: 'Work', letter: 'W', bg: '#1A73E8', fg: '#FFFFFF' },
    { name: 'Personal', letter: 'P', bg: '#D93025', fg: '#FFFFFF' },
    { name: 'School', letter: 'S', bg: '#188038', fg: '#FFFFFF' },
    { name: 'Studio', letter: 'U', bg: '#8430CE', fg: '#FFFFFF' },
  ];
  let privacyGuardEnabled = false;
  try {
    privacyGuardEnabled = sessionStorage.getItem(PRIVACY_GUARD_SESSION_KEY) === '1';
  } catch (_) {
    privacyGuardEnabled = false;
  }

  function getPrivacyGuardProfile(slotNumber) {
    if (slotNumber >= 0 && slotNumber < PRIVACY_GUARD_PROFILES.length) {
      return PRIVACY_GUARD_PROFILES[slotNumber];
    }
    const labelNum = slotNumber + 1;
    return { name: 'Account ' + labelNum, letter: String(labelNum), bg: '#5F6368', fg: '#FFFFFF' };
  }

  function applyPrivacyGuardState() {
    if (document.documentElement) {
      if (privacyGuardEnabled) document.documentElement.dataset.gmhPrivacyGuard = '1';
      else delete document.documentElement.dataset.gmhPrivacyGuard;
    }
    if (hostElement) {
      if (privacyGuardEnabled) hostElement.dataset.privacyGuard = '1';
      else delete hostElement.dataset.privacyGuard;
    }
    syncPopoverHeaderState();
    if (isPopoverOpen) renderUnifiedPanel(true);
  }

  let privacyGuardNoticeTimer = null;
  function flashPrivacyGuardNotice(enabled) {
    if (!isPopoverOpen) return;
    const msg = enabled ? 'Privacy Guard ON' : 'Privacy Guard OFF';
    setPopoverNotice(msg);
    if (privacyGuardNoticeTimer) clearTimeout(privacyGuardNoticeTimer);
    privacyGuardNoticeTimer = setTimeout(() => {
      privacyGuardNoticeTimer = null;
      if (popoverNoticeEl && popoverNoticeEl.textContent === msg) setPopoverNotice('');
    }, 2000);
  }

  function setPrivacyGuard(enabled, options) {
    privacyGuardEnabled = Boolean(enabled);
    try {
      if (privacyGuardEnabled && options && options.persist) {
        sessionStorage.setItem(PRIVACY_GUARD_SESSION_KEY, '1');
      } else if (!privacyGuardEnabled) {
        sessionStorage.removeItem(PRIVACY_GUARD_SESSION_KEY);
      }
    } catch (_) {
      // 忽略受限环境的 sessionStorage 异常
    }
    applyPrivacyGuardState();
    if (options && options.notify) flashPrivacyGuardNotice(privacyGuardEnabled);
    return privacyGuardEnabled;
  }

  function togglePrivacyGuard(options) {
    return setPrivacyGuard(!privacyGuardEnabled, { ...(options || {}), notify: true });
  }

  /**
   * 解析指定槽位的展示身份（头像地址、纯净昵称与无图时的首字/序号圆徽标）。
   * 界面主文案彻底告别裸 u0/u1，未命名新槽位仅以「账号 N」兜底。
   */
  function resolveSlotIdentity(slotId) {
    const slotNumber = Number(slotId.slice(1));
    if (privacyGuardEnabled) {
      const pg = getPrivacyGuardProfile(slotNumber);
      return {
        slotNumber,
        displayName: pg.name,
        hasCustomName: true,
        avatarUrl: '',
        fallbackLabel: pg.letter,
        privacyBg: pg.bg,
        privacyFg: pg.fg,
      };
    }
    const fallbackName = (translate('uiAccount')+' ') + (slotNumber + 1);
    const profile = readGmJson(slotId + PROFILE_KEY_SUFFIX, {});
    const rawCandidate = preferences['name' + slotId] || (profile && profile.name);
    const displayName = cleanAccountName(rawCandidate, fallbackName);
    const hasCustomName = displayName !== fallbackName;
    const avatarUrl = sanitizeAvatarUrl(profile && profile.avatar);
    const fallbackLabel = hasCustomName
      ? Array.from(displayName)[0].toUpperCase()
      : String(slotNumber + 1);
    return { slotNumber, displayName, hasCustomName, avatarUrl, fallbackLabel };
  }

  /** 构建统一圆形头像节点（优先真实头像 img + no-referrer，加载失败自动退回首字/序号）。 */
  let frameSerial=0;
  function avatarRing(diameter,preview=false){
    // Keep an identical circular path for both palettes. Scale the 28px design for previews.
    const d=preview?28:diameter, c=d/2;
    const ring=createSvgElement('svg',{class:'gmh-avatar-ring',viewBox:'0 0 '+d+' '+d,
      'aria-hidden':'true',focusable:'false',fill:'none','shape-rendering':'geometricPrecision'});
    const defs=createSvgElement('defs',{});
    ring.append(defs,createSvgElement('circle',{class:'rim-inner',cx:c,cy:c,r:c+1,'stroke-width':2}));
    for(const [style,colors] of [
      ['blue',['#5596FF','#8FA4FF','#B8ACFF']],
      ['four',['#4285F4','#34A853','#FBBC04','#EA4335']]
    ]){
      const id='gmh-avatar-gradient-'+(++frameSerial);
      const gradient=createSvgElement('linearGradient',{id,x1:'10%',y1:'90%',x2:'90%',y2:'10%'});
      colors.forEach((color,i)=>gradient.append(createSvgElement('stop',{
        offset:i/(colors.length-1),'stop-color':color
      })));
      defs.append(gradient);
      ring.append(createSvgElement('circle',{class:'rim-'+style,cx:c,cy:c,r:c+3.25,
        stroke:'url(#'+id+')','stroke-width':2.5,opacity:style==='blue'?.8:.94}));
    }
    return ring;
  }

  function createAvatarElement(identity,diameter=34) {
    const avatarBox = createElement('span', 'gmh-avatar', identity.fallbackLabel);
    if (privacyGuardEnabled || identity.privacyBg) {
      avatarBox.classList.add('is-privacy-guard');
      avatarBox.style.setProperty('--gmh-pg-bg', identity.privacyBg || '#1A73E8');
      avatarBox.style.setProperty('--gmh-pg-fg', identity.privacyFg || '#FFFFFF');
      avatarBox.append(avatarRing(diameter));
      return avatarBox;
    }
    if (identity.avatarUrl) {
      const img = createElement('img');
      img.alt = '';
      img.referrerPolicy = 'no-referrer';
      img.src = identity.avatarUrl;
      img.addEventListener('error', () => img.remove(), { once: true });
      avatarBox.appendChild(img);
    }
    avatarBox.append(avatarRing(diameter));
    return avatarBox;
  }

  // 模块五：唯一统一 Shadow DOM 样式表（严禁重复追加或覆盖补丁）

  const SHADOW_STYLESHEET = `
     .gmh-avatar.is-privacy-guard { background: var(--gmh-pg-bg, #1A73E8); color: var(--gmh-pg-fg, #FFFFFF); font-weight: 650; }
     .gmh-privacy-badge { display: inline-block; width: 7px; height: 7px; border-radius: 50%; margin-inline-start: 6px; vertical-align: middle; background: #188038; box-shadow: 0 0 0 2px rgba(24, 128, 56, 0.24); }
     :host .gmh-version { display: inline-block; padding: 4px 7px; margin: -4px -2px -4px 4px; cursor: pointer; user-select: none; border-radius: 6px; }
     .gmh-dropdown-trigger {
       appearance: none;
       box-sizing: border-box;
       min-width: 0;
       display: inline-flex;
       align-items: center;
       justify-content: space-between;
       gap: 8px;
       padding: 6px 10px;
       border-radius: 10px;
       border: 1px solid var(--gmh-border-soft, rgba(131, 131, 145, 0.20));
       background: var(--gmh-fill-1, rgba(131, 131, 145, 0.12));
       color: var(--gmh-ink);
       font: inherit;
       font-size: 12px;
       line-height: 1.25;
       cursor: pointer;
       text-align: start;
       transition: background-color 140ms ease, border-color 140ms ease, box-shadow 140ms ease;
     }
     .gmh-dropdown-trigger:hover { background: var(--gmh-fill-2, rgba(131, 131, 145, 0.18)); }
     .gmh-dropdown-trigger:focus-visible { outline: 2px solid color-mix(in srgb, var(--gmh-ui-accent) 68%, transparent); outline-offset: 1px; }
     .gmh-dropdown-trigger[aria-expanded="true"] { background: var(--gmh-fill-3, rgba(131, 131, 145, 0.24)); }
     :host .gmh-language.gmh-dropdown-trigger { max-width: 65%; border: 1px solid var(--gmh-border-soft, rgba(131, 131, 145, 0.20)); background: var(--gmh-fill-1, rgba(131, 131, 145, 0.12)); padding: 6px 10px; border-radius: 10px; }
     :host .gmh-model-select.gmh-dropdown-trigger { flex: 1 1 124px; max-width: 100%; border: 1px solid var(--gmh-border-soft, rgba(131, 131, 145, 0.20)); background: var(--gmh-fill-1, rgba(131, 131, 145, 0.12)); padding: 6px 10px; border-radius: 10px; }
     :host([data-page-scheme="light"]) .gmh-dropdown-trigger { background: #FFFFFF; border-color: rgba(15, 23, 42, 0.12); color: #1F2328; box-shadow: 0 1px 2px rgba(15, 23, 42, 0.04); }
     :host([data-page-scheme="light"]) .gmh-dropdown-trigger:hover { background: #F8FAFC; border-color: rgba(15, 23, 42, 0.18); }
     :host([data-capsule-theme="proglow"][data-page-scheme="dark"]) .gmh-dropdown-trigger { background: rgba(255, 255, 255, 0.06); border-color: rgba(var(--gmh-glow-rgb, 66, 133, 244), 0.24); }
     :host([data-capsule-theme="proglow"][data-page-scheme="light"]) .gmh-dropdown-trigger { background: rgba(255, 255, 255, 0.80); border-color: rgba(var(--gmh-glow-rgb, 66, 133, 244), 0.24); }
     :host([data-capsule-theme="proglow"][data-page-scheme="light"]) .gmh-dropdown-trigger:focus-visible { outline-color: rgba(var(--gmh-glow-rgb, 66, 133, 244), 0.55); }
     .gmh-dropdown-label { min-width: 0; flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
     .gmh-dropdown-caret { flex: 0 0 auto; display: inline-flex; align-items: center; justify-content: center; opacity: 0.72; transition: transform 160ms ease, opacity 160ms ease; }
     .gmh-dropdown-trigger[aria-expanded="true"] .gmh-dropdown-caret { transform: rotate(180deg); opacity: 0.95; }
     .gmh-dropdown-menu {
       position: fixed;
       inset: auto;
       margin: 0;
       z-index: 9200;
       box-sizing: border-box;
       min-width: 172px;
       max-width: min(320px, calc(100vw - 16px));
       max-height: 260px;
       overflow-y: auto;
       overscroll-behavior: contain;
       padding: 6px;
       border-radius: 14px;
       border: 1px solid rgba(255, 255, 255, 0.12);
       background: rgba(30, 31, 34, 0.92);
       color: var(--gmh-ink);
       box-shadow: 0 12px 30px rgba(0, 0, 0, 0.34);
       -webkit-backdrop-filter: blur(16px) saturate(1.16);
       backdrop-filter: blur(16px) saturate(1.16);
       display: flex;
       flex-direction: column;
       gap: 3px;
       scrollbar-width: thin;
       scrollbar-color: rgba(131, 131, 145, 0.42) transparent;
     }
     .gmh-dropdown-menu[hidden] { display: none; }
     .gmh-dropdown-menu::-webkit-scrollbar { width: 6px; }
     .gmh-dropdown-menu::-webkit-scrollbar-track { background: transparent; }
     .gmh-dropdown-menu::-webkit-scrollbar-thumb { background: rgba(131, 131, 145, 0.42); border-radius: 999px; }
     .gmh-dropdown-menu::-webkit-scrollbar-button { display: none; width: 0; height: 0; }
     :host([data-page-scheme="light"]) .gmh-dropdown-menu {
       background: rgba(255, 255, 255, 0.94);
       color: #1F2328;
       border-color: rgba(15, 23, 42, 0.10);
       box-shadow: 0 10px 28px rgba(15, 23, 42, 0.16);
       scrollbar-color: rgba(15, 23, 42, 0.22) transparent;
     }
     :host([data-page-scheme="light"]) .gmh-dropdown-menu::-webkit-scrollbar-thumb { background: rgba(15, 23, 42, 0.22); }
     :host([data-capsule-theme="proglow"][data-page-scheme="dark"]) .gmh-dropdown-menu {
       background: rgba(24, 26, 32, 0.88);
       border-color: rgba(var(--gmh-glow-rgb, 66, 133, 244), 0.28);
       box-shadow: 0 12px 32px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.08);
     }
     :host([data-capsule-theme="proglow"][data-page-scheme="light"]) .gmh-dropdown-menu {
       background: rgba(255, 255, 255, 0.82);
       border-color: rgba(var(--gmh-glow-rgb, 66, 133, 244), 0.26);
       box-shadow: 0 12px 30px rgba(15, 23, 42, 0.14), inset 0 1px 0 #FFFFFF;
     }
     .gmh-dropdown-opt {
       appearance: none;
       box-sizing: border-box;
       width: 100%;
       border: none;
       background: transparent;
       color: inherit;
       font: inherit;
       font-size: 12px;
       line-height: 1.3;
       padding: 7px 10px;
       border-radius: 9px;
       display: flex;
       align-items: center;
       justify-content: space-between;
       gap: 8px;
       cursor: pointer;
       text-align: start;
       transition: background-color 120ms ease, color 120ms ease;
     }
     .gmh-dropdown-opt:hover,
     .gmh-dropdown-opt:focus-visible { background: rgba(255, 255, 255, 0.10); outline: none; }
     :host([data-page-scheme="light"]) .gmh-dropdown-opt:hover,
     :host([data-page-scheme="light"]) .gmh-dropdown-opt:focus-visible { background: rgba(15, 23, 42, 0.06); }
     .gmh-dropdown-opt.is-active { background: rgba(131, 131, 145, 0.24); color: var(--gmh-base-text); font-weight: 600; }
     :host([data-page-scheme="light"]) .gmh-dropdown-opt.is-active { background: rgba(15, 23, 42, 0.09); color: #1F2328; }
     :host([data-capsule-theme="proglow"][data-page-scheme="dark"]) .gmh-dropdown-opt.is-active { background: rgba(var(--gmh-glow-rgb, 66, 133, 244), 0.20); color: #F8F9FA; }
     :host([data-capsule-theme="proglow"][data-page-scheme="light"]) .gmh-dropdown-opt.is-active { background: rgba(var(--gmh-glow-rgb, 66, 133, 244), 0.14); color: var(--gmh-glow-text, #0B57D0); }
     .gmh-dropdown-opt-text { min-width: 0; flex: 1 1 auto; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
     .gmh-dropdown-check { flex: 0 0 auto; width: 13px; height: 13px; display: inline-flex; align-items: center; justify-content: center; opacity: 0; }
     .gmh-dropdown-opt.is-active .gmh-dropdown-check { opacity: 1; }
     @media (prefers-reduced-motion: reduce) {
       .gmh-dropdown-trigger, .gmh-dropdown-caret, .gmh-dropdown-opt { transition: none; }
     }
     .gmh-language {
      min-width:0; max-width:65%; border:1px solid currentColor; border-radius:10px;
      color:inherit; background:transparent; font:inherit; padding:5px 8px; cursor:pointer;
    }
    .gmh-language option { color:CanvasText; background:Canvas }
    .gmh-pref-row .gmh-pref-title { overflow-wrap:anywhere; min-width:0 }
    .gmh-settings-tabs .gmh-settings-tab { white-space:normal; overflow-wrap:anywhere; line-height:1.2; height:auto }
    /* 1. 宿主变量与双质感外观：默认「低调深灰」融入原生底栏，可选「Pro 徽章微光」冷靛内缘微光 */
    :host {
      color-scheme:inherit;
      display: block;
      box-sizing: border-box;
      align-self: center;
      position: relative;
      z-index: 1;
      pointer-events: auto;
      margin: 8px auto 10px;
      max-width: 100%;
      container: gmh-shell / inline-size;
      font-family: var(--gem-sys-typography-type-scale--body-s-font-name, "Google Sans Flex"),
        "Google Sans", Roboto, system-ui, -apple-system, sans-serif;
      -webkit-font-smoothing: antialiased;

    --gmh-chart-btn-inset:14px;
      --gmh-surface: var(--gem-sys-color--surface-container, Canvas);
      --gmh-surface-raised: color-mix(in srgb, var(--gmh-surface) 95%, var(--gmh-ink));
      /* 对齐 BewlyCat 的四级半透明冷灰阶填充体系，用面块明暗而非白线框分层。 */
      --gmh-fill-1: light-dark(rgb(131 131 145 / 11%), rgb(131 131 145 / 10%));
      --gmh-fill-2: light-dark(rgb(255 255 255 / 82%), rgb(131 131 145 / 18%));
      --gmh-fill-3: light-dark(rgb(131 131 145 / 20%), rgb(131 131 145 / 26%));
      --gmh-fill-4: light-dark(rgb(131 131 145 / 30%), rgb(131 131 145 / 36%));
      --gmh-border-soft: light-dark(rgb(131 131 145 / 16%), rgb(131 131 145 / 14%));
      --gmh-card-item: var(--gmh-fill-1);
      --gmh-card-current: var(--gmh-fill-2);
      --gmh-card-hover: var(--gmh-fill-3);
      --gmh-ink: var(--gem-sys-color--on-surface, CanvasText);
      --gmh-muted: var(--gem-sys-color--on-surface-variant, color-mix(in srgb, var(--gmh-ink) 64%, var(--gmh-surface)));
      --gmh-border: color-mix(in srgb, var(--gem-sys-color--outline-variant, var(--gmh-ink)) 36%, transparent);
      --gmh-hover: color-mix(in srgb, var(--gmh-ink) 7%, transparent);
      --gmh-track: color-mix(in srgb, var(--gmh-ink) 12%, transparent);


      --gmh-base-text:light-dark(#22252a,#f8f9fa);
      --gmh-tone-ok:light-dark(#4b5056,#dadce0);
      --gmh-tone-low:light-dark(#805b00,#ebc46c);
      --gmh-tone-full:light-dark(#ae302e,#ef8982);
      --gmh-ui-accent: color-mix(in srgb, var(--gmh-ink) 78%, var(--gmh-surface));

      --gmh-capsule-bg:var(--gmh-surface);
      --gmh-capsule-border: var(--gmh-border);
      --gmh-capsule-glow: none;

      --gmh-pill-solid:color-mix(in srgb,var(--gmh-ink) 11%,var(--gmh-surface));

      --gmh-badge-bg:var(--gmh-surface-raised);
      --gmh-badge-border: color-mix(in srgb, var(--gmh-ink) 18%, transparent);
    }


    :host([data-page-scheme="light"]) {
      color-scheme:light;
      --gmh-surface:#FFFFFF;
      --gmh-surface-raised:#FFFFFF;
      --gmh-ink:#1F2328;
      --gmh-muted:#5F6368;
      --gmh-base-text:#1F2328;
      --gmh-border:rgba(15,23,42,.10);
      --gmh-border-soft:rgba(15,23,42,.08);
      --gmh-hover:rgba(15,23,42,.04);
      --gmh-track:rgba(15,23,42,.10);
      --gmh-fill-1:#FFFFFF;
      --gmh-fill-2:#FFFFFF;
      --gmh-fill-3:#FFFFFF;
      --gmh-fill-4:#F8FAFC;
      --gmh-card-item:#FFFFFF;
      --gmh-card-current:#FFFFFF;
      --gmh-card-hover:#FFFFFF;
      --gmh-capsule-bg:#FFFFFF;
      --gmh-capsule-border:rgba(15,23,42,.10);
      --gmh-pill-solid:rgba(66,133,244,.14);
      --gmh-tone-ok:#1A73E8;
      --gmh-tone-low:#C26401;
      --gmh-tone-full:#D93025;
      --gmh-ui-accent:#1F2328;
      --gmh-badge-bg:#FFFFFF;
      --gmh-badge-border:rgba(15,23,42,.12);
    }
    :host([data-page-scheme="light"]:not([data-capsule-theme="proglow"])) .gmh-popover {
      background-color:#FFFFFF;
      border:1px solid rgba(15,23,42,.10);
      box-shadow:0 8px 28px rgba(15,23,42,.12);
    }
    :host([data-page-scheme="light"]) :is(.gmh-capsule,.gmh-icon-btn) {
      border:1px solid rgba(15,23,42,.10);
      box-shadow:0 1px 4px rgba(15,23,42,.05);
    }
    :host([data-page-scheme="light"]) :is(.gmh-account-row.is-compact,.gmh-total,.gmh-pref-group,.gmh-graph-btn) {
      background-color:#FFFFFF;
      border:1px solid rgba(15,23,42,.08);
      box-shadow:0 1px 3px rgba(15,23,42,.04);
    }
    :host([data-page-scheme="light"]) :is(.gmh-account-row.is-current,.gmh-disclosure.is-current .gmh-graph-btn) {
      background-color:#FFFFFF;
      border:1px solid rgba(15,23,42,.11);
      box-shadow:0 2px 10px rgba(15,23,42,.06);
    }
    :host([data-page-scheme="light"]:not([data-capsule-theme="proglow"])) :is(.gmh-account-row:hover,.gmh-account-row:focus-visible,.gmh-total:hover,.gmh-total:focus-visible,.gmh-graph-btn:hover,.gmh-graph-btn:focus-visible,.gmh-account-line.is-hover-open .gmh-graph-btn,.gmh-account-line:has(.gmh-account-row:focus-visible) .gmh-graph-btn) {
      background-color:#FFFFFF;
      border-color:rgba(15,23,42,.18);
      box-shadow:0 4px 14px rgba(15,23,42,.08);
    }
    :host([data-page-scheme="light"]) :is(.gmh-seg-ctrl,.gmh-settings-tabs,.gmh-choice) {
      background-color:rgba(255,255,255,.85);
      border:1px solid rgba(15,23,42,.09);
    }
    :host([data-page-scheme="light"]) :is(.gmh-seg-ctrl:not(.gmh-think-seg) button.is-active,.gmh-settings-tab.is-active) {
      background-color:#FFFFFF;
      color:#1F2328;
      box-shadow:0 1px 3px rgba(15,23,42,.10);
    }
    :host([data-page-scheme="light"]) .gmh-think-seg button[data-tier="none"].is-active {
      background-color:#FFFFFF;
      color:#374151;
      box-shadow:0 1px 2px rgba(15,23,42,.10),inset 0 0 0 1px rgba(15,23,42,.12);
    }
    :host([data-page-scheme="light"]) .gmh-think-seg button[data-tier="low"].is-active {
      background-color:#E6F4EA;
      color:#137333;
      box-shadow:inset 0 0 0 1px rgba(24,128,56,.45);
    }
    :host([data-page-scheme="light"]) .gmh-think-seg button[data-tier="mid"].is-active {
      background-color:#E8F0FE;
      color:#1557B0;
      box-shadow:inset 0 0 0 1px rgba(26,115,232,.48);
    }
    :host([data-page-scheme="light"]) .gmh-think-seg button[data-tier="high"].is-active {
      background-color:#F3E8FF;
      color:#6D28D9;
      box-shadow:inset 0 0 0 1px rgba(124,58,237,.50);
    }
    :host([data-page-scheme="light"]) :is(.gmh-capsule,.gmh-visual-meter.is-capsule)[data-tone="low"] {
      --gmh-pill-solid:rgba(251,188,4,.24);
    }
    :host([data-page-scheme="light"]) :is(.gmh-capsule,.gmh-visual-meter.is-capsule)[data-tone="full"] {
      --gmh-pill-solid:rgba(234,67,53,.19);
    }
    :host([data-page-scheme="light"]) .gmh-visual-meter.is-ring[data-tone="ok"] {--gmh-vm-color:#1A73E8}
    :host([data-page-scheme="light"]) .gmh-visual-meter.is-ring[data-tone="low"] {--gmh-vm-color:#F59E0B}
    :host([data-page-scheme="light"]) .gmh-visual-meter.is-ring[data-tone="full"] {--gmh-vm-color:#EA4335}
    :host([data-page-scheme="light"]) .gmh-ring-track {stroke:rgba(15,23,42,.12)}
    :host([data-page-scheme="light"]) .gmh-pool-toggle input[type="checkbox"]:checked {
      background-color:#1A73E8;
      border-color:transparent;
    }
    :host([data-page-scheme="light"]) :focus-visible {
      outline:2px solid rgba(26,115,232,.55);
    }
    :host([data-page-scheme="light"]) .gmh-tile {
      background:#FFFFFF;
      border:1px solid rgba(15,23,42,.16);
    }
    :host([data-page-scheme="light"]) .gmh-tile.proglow {
      background:radial-gradient(ellipse 82% 90% at 50% 110%,rgba(var(--gmh-glow-rgb,66,133,244),.38),transparent 85%),#FFFFFF;
      border-color:rgba(15,23,42,.16);
      box-shadow:inset 0 1px 1px #FFFFFF;
    }
    :host([data-page-scheme="dark"]) {
      color-scheme:dark;
      --gmh-surface:#1E1F20;
      --gmh-surface-raised:#282A2C;
      --gmh-ink:#E3E3E3;
      --gmh-muted:#9AA0A6;
      --gmh-base-text:#F8F9FA;
      --gmh-border:rgba(255,255,255,0.11);
      --gmh-border-soft:rgba(255,255,255,0.08);
      --gmh-hover:rgba(255,255,255,0.08);
      --gmh-track:rgba(255,255,255,0.12);
      --gmh-fill-1:rgb(131 131 145 / 10%);
      --gmh-fill-2:rgb(131 131 145 / 18%);
      --gmh-fill-3:rgb(131 131 145 / 26%);
      --gmh-fill-4:rgb(131 131 145 / 36%);
      --gmh-card-item:var(--gmh-fill-1);
      --gmh-card-current:var(--gmh-fill-2);
      --gmh-card-hover:var(--gmh-fill-3);
      --gmh-capsule-bg:#1E1F20;
      --gmh-capsule-border:rgba(255,255,255,0.11);
      --gmh-pill-solid:rgba(227,227,227,0.14);
      --gmh-tone-ok:#DADCE0;
      --gmh-tone-low:#EBC46C;
      --gmh-tone-full:#EF8982;
      --gmh-ui-accent:#D5D8DE;
      --gmh-badge-bg:#282A2C;
      --gmh-badge-border:rgba(255,255,255,0.14);
    }
    :host([data-capsule-theme="proglow"]) {
      --gmh-panel-glass:rgba(17,19,24,.79);
      --gmh-card-glass:rgba(20,22,28,.92);
      --gmh-fill-1:rgb(131 131 145 / 12%);
      --gmh-fill-2:rgb(131 131 145 / 20%);
      --gmh-fill-3:rgb(131 131 145 / 28%);
      --gmh-fill-4:rgb(131 131 145 / 38%);
      --gmh-border-soft:rgb(131 131 145 / 14%);
      --gmh-card-item:var(--gmh-fill-1);
      --gmh-card-current:var(--gmh-fill-2);
      --gmh-card-hover:var(--gmh-fill-3);
      --gmh-active-text:#f4f7fc;
      --gmh-surface:#121419;
      --gmh-surface-raised:#1c1e23;
      --gmh-ink:#f1f2f4;
      --gmh-muted:#bcbec4;
      --gmh-border:rgba(255,255,255,.09);
      --gmh-track:rgba(14,16,20,.72);
      --gmh-ui-accent:#d5d8de;
      --gmh-base-text:#f8f9fa;
      --gmh-capsule-bg:var(--gmh-track);
      --gmh-capsule-border:var(--gmh-border);
      --gmh-capsule-glow:inset 0 1px 1px rgba(255,255,255,.07),inset 0 -1px var(--gmh-glow-rim-blur,6px) rgba(var(--gmh-glow-rim-rgb,114,173,255),.14);
      --gmh-pill-solid:rgba(174,178,186,.18);
      --gmh-badge-bg:#24262b;
      --gmh-badge-border:var(--gmh-border);
    }
    :host([data-capsule-theme="proglow"][data-page-scheme="light"]) {
      --gmh-surface:#FFFFFF;
      --gmh-surface-raised:#FFFFFF;
      --gmh-ink:#1F2328;
      --gmh-base-text:#1F2328;
      --gmh-muted:#5F6368;
      --gmh-border:rgba(15,23,42,.11);
      --gmh-border-soft:rgba(15,23,42,.08);
      --gmh-track:rgba(15,23,42,.10);
      --gmh-hover:rgba(15,23,42,.04);
      --gmh-ui-accent:#1F2328;
      --gmh-capsule-bg:rgba(255,255,255,.64);
      --gmh-capsule-border:rgba(15,23,42,.11);
      --gmh-panel-glass:rgba(255,255,255,.68);
      --gmh-card-glass:rgba(255,255,255,.76);
      --gmh-fill-1:rgba(255,255,255,.58);
      --gmh-fill-2:rgba(255,255,255,.74);
      --gmh-fill-3:rgba(255,255,255,.86);
      --gmh-fill-4:#F8FAFC;
      --gmh-card-item:var(--gmh-fill-1);
      --gmh-card-current:var(--gmh-fill-2);
      --gmh-card-hover:var(--gmh-fill-3);
      --gmh-active-text:#1F2328;
      --gmh-capsule-glow:inset 0 1px 1px rgba(255,255,255,.94),inset 0 -1px var(--gmh-glow-rim-blur,6px) rgba(var(--gmh-glow-rgb,66,133,244),.14);
      --gmh-pill-solid:rgba(var(--gmh-glow-rgb,66,133,244),.15);
      --gmh-tone-ok:#1A73E8;
      --gmh-tone-low:#C26401;
      --gmh-tone-full:#D93025;
      --gmh-badge-bg:#FFFFFF;
      --gmh-badge-border:rgba(15,23,42,.12);
    }
    :host([data-capsule-theme="proglow"][data-page-scheme="light"]) :is(.gmh-popover,.gmh-capsule,.gmh-icon-btn) {
      backdrop-filter:blur(18px) saturate(1.18);
    }
    :host([data-capsule-theme="proglow"][data-page-scheme="light"]) :is(.gmh-account-row:hover,.gmh-account-row:focus-visible,.gmh-total:hover,.gmh-total:focus-visible,.gmh-graph-btn:hover,.gmh-graph-btn:focus-visible,.gmh-account-line.is-hover-open .gmh-graph-btn,.gmh-account-line:has(.gmh-account-row:focus-visible) .gmh-graph-btn) {
      background-color:color-mix(in srgb,rgb(var(--gmh-glow-rgb,66,133,244)) 3%,#FFFFFF);
      border-color:rgba(var(--gmh-glow-rgb,66,133,244),.30);
      box-shadow:0 4px 16px rgba(var(--gmh-glow-rgb,66,133,244),.10),inset 0 1px 1px #FFFFFF;
    }
    :host([data-capsule-theme="proglow"][data-page-scheme="light"]) :is(.gmh-settings-tab.is-active,.gmh-sort-seg button.is-active,.gmh-choice button.is-active,.gmh-seg-ctrl:not(.gmh-think-seg) button.is-active) {
      background:rgba(var(--gmh-glow-rgb,66,133,244),.14);
      color:var(--gmh-glow-text,#0B57D0);
      border-color:rgba(var(--gmh-glow-rgb,66,133,244),.26);
      box-shadow:0 1px 3px rgba(15,23,42,.08),inset 0 1px 0 #FFFFFF;
    }
    :host([data-capsule-theme="proglow"][data-page-scheme="light"]) :focus-visible {
      outline:2px solid rgba(var(--gmh-glow-rgb,66,133,244),.55);
    }
    :host([data-capsule-theme="proglow"][data-page-scheme="light"]) .gmh-pool-toggle input[type="checkbox"]:checked {
      background-color:rgba(var(--gmh-glow-rgb,26,115,232),.92);
      border-color:transparent;
    }
    :host([data-capsule-theme="proglow"]) :is(.gmh-popover,.gmh-capsule,.gmh-icon-btn) {
      backdrop-filter:blur(12px);
    }
    :host([data-capsule-theme="proglow"]) :is(.gmh-popover,.gmh-capsule,.gmh-icon-btn,.gmh-visual-meter.is-capsule) {
      background-image:radial-gradient(ellipse var(--gmh-glow-rx,84%) var(--gmh-glow-ry,74%) at 50% 108%,
        rgba(var(--gmh-glow-rgb,66,133,244),var(--gmh-glow-alpha,.24)) 0%,
        rgba(var(--gmh-glow-rgb,66,133,244),var(--gmh-glow-mid-alpha,.10)) var(--gmh-glow-mid-stop,45%),
        transparent var(--gmh-glow-stop,87%)),
        linear-gradient(180deg,rgba(255,255,255,.035),transparent 33%);
      border:1px solid var(--gmh-capsule-border);
    }
    :host([data-capsule-theme="proglow"]) .gmh-popover {
      background-color:var(--gmh-panel-glass);
      box-shadow:var(--gmh-capsule-glow),0 12px 40px #0004;
    }
    :host([data-capsule-theme="proglow"]) :is(.gmh-fill,.gmh-vm-fill) {
      box-shadow:inset 0 1px 2px rgba(255,255,255,.045);
    }
    :host .gmh-avatar {overflow:visible}
    .gmh-avatar img {border-radius:50%}
    .gmh-avatar-ring {
      display:block;position:absolute;inset:0;width:100%;height:100%;
      overflow:visible;pointer-events:none;
    }
    .gmh-avatar-ring .rim-inner {stroke:light-dark(#FFFFFF,#101114)}
    .gmh-avatar-ring .rim-four {display:none}
    :host([data-avatar-frame="four"]) .gmh-avatar .rim-blue,.gmh-demo-face.four .rim-blue {display:none}
    :host([data-avatar-frame="four"]) .gmh-avatar .rim-four,.gmh-demo-face.four .rim-four {display:inline}
    :host([data-capsule-theme="proglow"]) :is(.gmh-pool-row,.gmh-pref-group) {
      background-color:var(--gmh-fill-1);
    }
    :host([data-capsule-theme="proglow"]) .gmh-icon-btn {
      background-color:var(--gmh-capsule-bg);box-shadow:var(--gmh-capsule-glow);
      color:var(--gmh-ink);
    }
    :host([data-capsule-theme="proglow"]) .gmh-icon-btn:hover {box-shadow:var(--gmh-capsule-glow),0 0 8px rgba(var(--gmh-glow-rgb,66,133,244),.18)}
    .gmh-capsule .gmh-delta-badge.is-loss {background:#663a40;color:white}
    .gmh-icon-btn[data-model-mismatch],.gmh-icon-btn[data-switch-error] {
      background:color-mix(in srgb,#ed534c 24%,var(--gmh-surface)) !important;
      box-shadow:inset 0 0 0 1.5px #ed534c !important;
      color:light-dark(#a22019,#ffaba6) !important;
    }
    /* 失败红叉直接复用原有毛玻璃圆形按钮底材，仅在上下边缘叠克制的红色环绕光。 */
    button[data-refresh-error] {
      background-image:
        radial-gradient(ellipse 92% 62% at 50% -10%, rgba(237,83,76,.46) 0%, rgba(237,83,76,.14) 48%, transparent 82%),
        radial-gradient(ellipse 92% 64% at 50% 110%, rgba(237,83,76,.50) 0%, rgba(237,83,76,.16) 48%, transparent 84%) !important;
      border-color:rgba(237,83,76,.48) !important;
      box-shadow:
        inset 0 1.5px 4px rgba(255,112,102,.55),
        inset 0 -1.5px 5px rgba(237,83,76,.62),
        0 0 0 1px rgba(237,83,76,.32),
        0 2px 10px rgba(237,83,76,.18) !important;
      color:light-dark(#b91812,#ff6b66) !important;
    }
    button[data-refresh-error] svg {stroke:light-dark(#b91812,#ff6b66);stroke-width:2.6}
    .gmh-turn-estimate {font-size:11px;color:var(--gmh-muted);flex:none}
    @container gmh-meter (max-width: 290px){.gmh-turn-estimate{display:none}}
.gmh-history-trigger {cursor:pointer;transition:box-shadow 150ms ease}
.gmh-history-trigger:hover,.gmh-history-trigger:focus-visible {
  box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--gmh-ink) 24%,transparent);
}
.gmh-capsule.gmh-history-trigger {font:inherit;text-align:start}
    /* 左侧账号卡片与右侧独立浮动折线按钮列完全分离，留 8px 清晰间距。 */
    .gmh-popover-body {
      container:gmh-accounts / inline-size;
      --gmh-chart-size:30px;
      --gmh-chart-gap:8px;
      --gmh-chart-edge:var(--gmh-chart-btn-inset);
      --gmh-chart-rail:calc(var(--gmh-chart-size) + var(--gmh-chart-edge));
      --gmh-quota-cols:repeat(2,72px);--gmh-col-gap:8px;
    }
    .gmh-popover-body[data-list-style="ring"] {--gmh-quota-cols:repeat(2,60px);--gmh-col-gap:6px}
    .gmh-popover-body[data-hide-weekly="true"] {--gmh-quota-cols:72px}
    .gmh-popover-body[data-hide-weekly="true"][data-list-style="ring"] {--gmh-quota-cols:60px}
    .gmh-account-line,.gmh-chart-preview {
      display:grid;grid-template-columns:minmax(0,1fr) var(--gmh-chart-rail);
      column-gap:var(--gmh-chart-gap);align-items:stretch;
    }
    .gmh-graph-btn,.gmh-chart-icon-sample {
      display:grid;place-items:center;justify-self:end;align-self:center;
      width:var(--gmh-chart-size);height:var(--gmh-chart-size);
      margin-inline-end:var(--gmh-chart-edge);padding:0;border-radius:9999px;
      border:1px solid transparent;background-color:var(--gmh-card-item);
      box-shadow:none;box-sizing:border-box;
    }
    .gmh-disclosure.is-current .gmh-graph-btn {
      background-color:var(--gmh-card-current);
      box-shadow:var(--gmh-capsule-glow);
    }
    .gmh-graph-btn {
      color:var(--gmh-muted);cursor:pointer;font:inherit;
      transition:height 200ms cubic-bezier(.22,1,.36,1),margin 200ms cubic-bezier(.22,1,.36,1),
        background-color 150ms ease,color 150ms ease,box-shadow 150ms ease;
    }
    @media (prefers-reduced-motion: reduce) {.gmh-graph-btn {transition:none}}
    .gmh-graph-btn:hover,.gmh-graph-btn[aria-expanded=true],
    .gmh-account-line.is-hover-open .gmh-graph-btn,
    .gmh-account-line:has(.gmh-account-row:focus-visible) .gmh-graph-btn {
      color:var(--gmh-ink);background-color:var(--gmh-card-hover);border-color:transparent;
    }
    /* 经 160ms 悬停防抖确认后或键盘聚焦/展开历史时，右侧圆球平滑拉长为竖向胶囊。 */
    .gmh-account-line.is-hover-open .gmh-graph-btn,
    .gmh-account-line:has(.gmh-account-row:focus-visible) .gmh-graph-btn,
    .gmh-graph-btn[aria-expanded="true"] {
      align-self:stretch;height:calc(100% - 4px);margin-block:2px;border-radius:9999px;
    }
    .gmh-total {
      width:100%;display:grid;grid-template-columns:minmax(0,1fr);text-align:start;
      padding:10px 11px;font-size:12px;border-radius:14px;margin-top:8px;
      border:1px solid transparent;background-color:var(--gmh-card-item);
      color:var(--gmh-muted);cursor:pointer;font:inherit;
      transition:background-color 160ms ease,color 160ms ease,box-shadow 160ms ease
    }
    .gmh-total:hover {
      color:var(--gmh-ink);background-color:var(--gmh-card-hover);
    }
    .gmh-total-heading {display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:7px;text-wrap:balance}
    .gmh-total-pull {display:grid;grid-template-rows:0fr;opacity:0;transition:grid-template-rows 180ms ease,padding-top 180ms ease,opacity 140ms ease}
    .gmh-total-pull > span {min-height:0;overflow:hidden;justify-self:center;font-size:11px;line-height:20px;
      display:flex;gap:6px;align-items:center;border-radius:99px;background:var(--gmh-surface);padding-inline:10px}
    .gmh-total-pull > span::before {content:'';height:2px;width:13px;border-radius:9px;background:currentColor;opacity:.55}
    .gmh-total[aria-expanded=false]:is(.is-hover-open,:focus-visible) .gmh-total-pull {grid-template-rows:1fr;opacity:1;padding-top:7px}
    .gmh-total:focus-visible,.gmh-graph-btn:focus-visible {outline:2px solid var(--gmh-ink);outline-offset:-2px}
    .gmh-stack {display:flex;gap:1px;height:5px;background:var(--gmh-border);border-radius:8px;overflow:hidden}
    .gmh-history-settings {min-width:0;padding:4px 7px;container:history-tools / inline-size}
    .gmh-inline-history[hidden] {display:none!important}
    .gmh-inline-history .gmh-history-list {max-height:310px}
    .gmh-history-list li {
      display:grid;grid-template-columns:6px minmax(0,1fr) 5.4em 3.8em;
      align-items:center;gap:6px;font-variant-numeric:tabular-nums
    }
    .gmh-history-meta {
      min-width:0;display:flex;flex-direction:row;align-items:center;gap:5px;
      line-height:1.25;overflow:hidden;white-space:nowrap;
    }
    .gmh-time-pill {
      display:inline-flex;align-items:center;flex:none;
      padding:1px 6px;border-radius:9999px;font-size:10px;line-height:1.35;
      color:var(--gmh-muted);
      background:color-mix(in srgb,var(--slot-color) 16%,transparent);
      border:1px solid color-mix(in srgb,var(--slot-color) 24%,transparent);
      font-variant-numeric:tabular-nums;
    }
    .gmh-round-model-pill {
      display:inline-flex;align-items:center;gap:4px;flex:0 1 auto;min-width:0;overflow:hidden;
      padding:1px 7px;border-radius:9999px;font-size:10.5px;line-height:1.35;
      color:var(--gmh-ink);
      background:color-mix(in srgb,var(--slot-color) 16%,transparent);
      border:1px solid color-mix(in srgb,var(--slot-color) 24%,transparent);
    }
    .gmh-round-model-pill:has(.gmh-model-pill) {padding-inline-end:2px}
    .gmh-history-round {flex:none;white-space:nowrap}
    .gmh-history-round.is-reset-label {font-weight:650;color:var(--gmh-ink)}
    .gmh-history-bar-group {transition:opacity 140ms ease}
    .gmh-history-plot svg:has(.gmh-history-bar-group:is(:hover,:focus-within)) .gmh-history-bar-group:not(:hover):not(:focus-within) {opacity:.42}
    .gmh-history-bar {
      stroke:color-mix(in srgb,currentColor 38%,var(--gmh-surface));stroke-width:.75;
      cursor:pointer;transition:opacity 140ms ease,filter 140ms ease;
    }
    .gmh-history-bar:is(:hover,:focus) {filter:brightness(1.12);outline:none}
    .gmh-model-pill {
      display:inline-flex;align-items:center;flex:0 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;
      padding:0 5px;border-radius:9999px;font-size:9.5px;line-height:1.4;font-weight:550;
      border:1px solid var(--gmh-border);background:var(--gmh-surface);color:var(--gmh-muted);
    }
    .gmh-model-pill[data-tier="high"] {
      border-color:rgba(168,85,247,.52);background:light-dark(#f5ecff,#2a1d3d);color:light-dark(#7e22ce,#d8b4fe);
    }
    .gmh-model-pill[data-tier="mid"] {
      border-color:rgba(66,133,244,.52);background:light-dark(#eaf2ff,#192942);color:light-dark(#1d4ed8,#93c5fd);
    }
    .gmh-model-pill[data-tier="low"] {
      border-color:rgba(52,168,83,.52);background:light-dark(#e8f6ec,#172e21);color:light-dark(#15803d,#86efac);
    }
    .gmh-history-value {text-align:right;white-space:nowrap;font-weight:400;font-variant-numeric:tabular-nums}
    .gmh-history-list li b {
      box-sizing:border-box;width:100%;text-align:center;font-weight:550;line-height:16px;
      border-radius:10px;padding:1px 5px;
      background:color-mix(in srgb,var(--slot-color) 16%,transparent);
      border:1px solid color-mix(in srgb,var(--slot-color) 24%,transparent);
      white-space:nowrap
    }
    .gmh-icon-btn.has-slot-bar svg {transform:translateY(-1.5px)}
    .gmh-acct-color-bar {
      position:absolute;left:50%;bottom:4px;transform:translateX(-50%);
      width:10px;height:2.5px;border-radius:999px;
      background-color:var(--gmh-current-slot-color,#4285F4);
      opacity:.88;pointer-events:none;
    }
    .gmh-title-slot-badge {
      display:inline-flex;align-items:center;gap:4px;flex:0 1 auto;max-width:130px;min-width:0;
      margin-inline-start:6px;padding:1px 7px;border-radius:9999px;
      font-size:10.5px;font-weight:500;line-height:1.35;color:var(--gmh-ink);
      background:color-mix(in srgb,var(--slot-color) 16%,transparent);
      border:1px solid color-mix(in srgb,var(--slot-color) 28%,transparent);
      overflow:hidden;text-overflow:ellipsis;white-space:nowrap;vertical-align:middle;
    }
    .gmh-title-slot-bar {
      width:2.5px;height:9px;border-radius:999px;flex:none;background-color:var(--slot-color);
    }
.gmh-usage-legend {width:100%;border-collapse:collapse;font-size:12px;
  color:var(--gmh-ink);font-variant-numeric:tabular-nums}
.gmh-usage-legend caption {text-align:start;font-weight:550;font-size:13px;margin-bottom:6px}
    .gmh-usage-legend thead,.gmh-usage-legend tbody tr:not(:last-child) {border-bottom:1px solid var(--gmh-border)}
    .gmh-usage-legend :is(th,td) {padding:7px 3px;text-align:right;font-weight:400}
.gmh-usage-legend th:first-child {text-align:left}
.gmh-usage-legend thead {color:var(--gmh-muted);font-size:11px}
.gmh-usage-legend tbody th::before {content:'';display:inline-block;width:8px;height:8px;
  border-radius:50%;margin-inline-end:6px;background:var(--slot-color)}
.gmh-usage-legend tfoot {border-top:1px solid var(--gmh-border)}
.gmh-usage-legend tfoot :is(th,td) {font-weight:600;padding-top:8px}
.gmh-history-plot svg {color:var(--slot-color)}
    :host([data-page-scheme="dark"]) .gmh-chart-area {mix-blend-mode:screen}
.gmh-history-list li::before {content:'';display:inline-block;width:6px;height:6px;flex:none;border-radius:50%;background:var(--slot-color)}
.gmh-popover[hidden],.gmh-history-tip[hidden],.gmh-usage-legend[hidden] {display:none!important}
.gmh-popover-body > .gmh-history-card {isolation:isolate;overflow:hidden}
.gmh-popover-body > .gmh-history-card .gmh-history-heading {flex:none}
.gmh-popover-body > .gmh-history-card .gmh-history-list {flex:1 1 auto}

.gmh-history-card {min-width:0;box-sizing:border-box;color:var(--gmh-ink)}
    .gmh-history-cards {display:grid;grid-template-columns:minmax(0,1fr);gap:10px}
    .gmh-history-cards > :is(.gmh-legend-card,.gmh-history-card) {
      min-width:0;padding:11px;border:1px solid transparent;border-radius:14px;background-color:var(--gmh-fill-1)
    }
    .gmh-legend-card {overflow-x:auto;scrollbar-width:thin}
    .gmh-history-list li:first-child {border-top:0}
.gmh-history-heading,.gmh-history-actions {display:flex;align-items:center;gap:6px}
.gmh-history-heading {justify-content:space-between;flex-wrap:wrap;margin-bottom:6px}
.gmh-history-head-left,.gmh-history-head-right {display:flex;align-items:center;gap:5px;min-width:0}
.gmh-history-head-left {flex:0 1 auto}
.gmh-history-head-right {flex:0 1 auto;max-width:100%;margin-inline-start:auto;flex-wrap:wrap;justify-content:flex-end}
.gmh-history-unit {color:var(--gmh-muted);font-size:10.5px;white-space:nowrap;flex:none}
.gmh-range-seg {padding:1px;gap:1px}
.gmh-range-seg button {padding:2px 6px;font-size:10.5px;line-height:1.2}
.gmh-cycle-nav {
  position:absolute;top:0;left:34px;z-index:2;
  display:inline-flex;align-items:center;gap:3px;font-size:10px;line-height:16px;color:var(--gmh-muted);
  padding:0 5px;border-radius:9999px;
  background:color-mix(in srgb,var(--gmh-surface) 82%,transparent);
  backdrop-filter:blur(6px);border:1px solid var(--gmh-border-soft,var(--gmh-border));
}
.gmh-popover.is-chart-expanded .gmh-cycle-nav {left:38px}
.gmh-cycle-btn {
  appearance:none;display:inline-grid;place-items:center;width:16px;height:16px;padding:0;
  border-radius:9999px;border:1px solid var(--gmh-border);background:var(--gmh-surface);
  color:var(--gmh-ink);font-size:12px;line-height:1;cursor:pointer;
}
.gmh-cycle-btn:disabled {opacity:.35;cursor:default}
.gmh-cycle-label {font-size:10px;font-variant-numeric:tabular-nums;white-space:nowrap}
.gmh-wheel-toast {
  position:absolute;top:4px;right:4px;pointer-events:none;z-index:2;
  padding:2px 7px;border-radius:9999px;font-size:10px;line-height:1.35;
  background:var(--gmh-surface-raised);color:var(--gmh-ink);border:1px solid var(--gmh-border);
  box-shadow:0 1px 4px rgba(15,23,42,.12);
}
.gmh-history-more {min-width:56px;box-sizing:border-box;text-align:center}
.gmh-history-settings h3,.gmh-history-card h3 {margin:0;font-size:13px;font-weight:550}
.gmh-history-actions {display:grid;grid-template-columns:repeat(4,minmax(0,1fr));padding-block:8px}
.gmh-history-actions .gmh-text-btn,.gmh-history-heading .gmh-text-btn {padding:4px 5px;min-width:0;font-size:11px;white-space:nowrap;justify-content:center}
.gmh-history-heading .gmh-history-more {min-width:56px}
.gmh-history-actions .gmh-text-btn {width:100%}
@container history-tools (max-width:324px) {.gmh-history-actions {grid-template-columns:1fr 1fr}}
.gmh-example,.gmh-sample-toggle[aria-pressed="true"] {color:var(--gmh-ink);background:var(--gmh-hover);border-radius:999px;padding:4px 7px}
    .gmh-history-plot {position:relative;min-width:0;padding-bottom:8px;border-bottom:1px solid var(--gmh-border)}
.gmh-history-plot svg {display:block;width:100%;height:auto;max-height:210px}
.gmh-history-plot text {fill:var(--gmh-muted);font-size:9.5px}
.gmh-history-grid {stroke:var(--gmh-border)}
.gmh-history-vgrid {stroke:var(--gmh-border);stroke-opacity:.55;stroke-dasharray:2 3}
.gmh-history-reset-line {stroke:light-dark(#d93025,#f28b82);stroke-opacity:.65;stroke-width:1;stroke-dasharray:2 2}
.gmh-history-reset-label {fill:light-dark(#c5221f,#f28b82) !important;font-size:9px !important;font-weight:550}
    .gmh-history-card circle {stroke:var(--gmh-surface);stroke-width:1.5;paint-order:stroke fill}
    .gmh-history-card circle.is-reset {stroke:light-dark(#1f2328,#fff);stroke-width:2.2}
    .gmh-history-card circle:is(:hover,:focus) {r:5.5px}
.gmh-history-tip {position:absolute;pointer-events:none;max-width:100%;box-sizing:border-box;
  background:var(--gmh-surface-raised);color:var(--gmh-ink);border-radius:9px;padding:5px 8px;
  font-size:11px;box-shadow:0 2px 8px #0002;overflow-wrap:anywhere}
.gmh-history-list {overflow-y:auto;overflow-x:hidden;list-style:none;padding:0;margin:6px 0 0;
  font-size:11px;font-variant-numeric:tabular-nums}
.gmh-history-list::-webkit-scrollbar {width:6px}
.gmh-history-list::-webkit-scrollbar-thumb {background:var(--gmh-border);border-radius:999px}
.gmh-history-list::-webkit-scrollbar-track {background:transparent}
.gmh-history-list li {white-space:nowrap;padding:5px 0;border-top:1px solid var(--gmh-border)}
.gmh-popover-body:has(> .gmh-settings-tabs),.gmh-popover-body:has(> .gmh-history-card) {
  display:flex;flex-direction:column;overflow:hidden;padding:0;min-height:0}
.gmh-popover-body > .gmh-history-card {display:flex;flex-direction:column;min-height:0;flex:1 1 auto;height:100%}
.gmh-history-empty-wrap {flex:1 1 auto;display:grid;place-items:center;min-height:0}
.gmh-history-footer {flex:none;display:flex;justify-content:flex-end;padding-top:4px}
.gmh-history-footer .gmh-text-btn {padding:4px 6px;min-width:56px;font-size:11px;white-space:nowrap;justify-content:center}
.gmh-popover-body > .gmh-history-card .gmh-history-list {min-height:0;flex:1 1 auto;max-height:none;overscroll-behavior:contain}
.gmh-popover.is-chart-expanded .gmh-history-plot svg {max-height:290px}
.gmh-popover-body > .gmh-history-card .gmh-history-plot {flex:none}
.gmh-settings-panel {flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;
  padding:0 9px 26px 0;scrollbar-width:thin;scrollbar-gutter:stable}

.gmh-popover:has(.gmh-history-card[data-history-view]) .gmh-popover-title {white-space:normal;flex:1}
.gmh-popover.is-open:has(.gmh-settings-tabs,.gmh-history-card) {box-sizing:border-box;display:flex;overflow:hidden}
@media (prefers-reduced-motion: reduce) {.gmh-history-trigger {transition:none}}

    @container gmh-shell (max-width:435px) {
      .gmh-shell {flex-wrap:wrap}

    }
    *, *::before, *::after {
      box-sizing: border-box;
    }

    [hidden] {
      display: none !important;
    }

    /* 2. 底部外框与双独立整颗水位胶囊（会话 flex 1.32 / 每周 flex 1.0，与右侧按钮等高 34px） */
    .gmh-shell {
      display: flex;
      align-items: center;
      gap: 8px;
      width: 100%;
      color: var(--gmh-ink);
      user-select: none;
    }

    .gmh-capsules {
      flex: 1 1 auto;
      min-width: 0;
      display: flex;
      align-items: stretch;
      gap: 8px;
    }

    .gmh-loading {
      flex: 1 1 auto;
      min-width: 0;
      height: 34px;
      display: flex;
      align-items: center;
      padding: 0 14px;
      border-radius: 9999px;
      border: 1px solid var(--gmh-border);
      background: var(--gmh-surface);
      color: var(--gmh-muted);
      font-size: 12px;
      line-height: 1;
    }

    .gmh-capsule {
      --water:var(--gmh-pill-solid);
      container:gmh-meter / inline-size;
      isolation:isolate;
      position: relative;
      min-width: 0;
      height: 34px;
      display: flex;
      align-items: center;
      padding: 0 14px;
      border-radius: 9999px;
      border: 1px solid var(--gmh-capsule-border);
      background-color: var(--gmh-capsule-bg);
      box-shadow:none;
      overflow: hidden;
    }

    .gmh-capsule-session {
      flex: 1.32 1 0;
    }

    /* 底部「每周」次胶囊适度收小一档（短于左侧「会话」主胶囊，形成清晰主次比例） */
    .gmh-capsule-weekly {
      flex: 1 1 0;
      padding: 0 11px;
    }

    .gmh-capsule-weekly .gmh-capsule-content {
      gap: 5px;
      font-size: 11.5px;
    }

    .gmh-capsule-weekly .gmh-reset {
      font-size: 10.5px;
    }


    /* Tint the fill only. The glass surface and its outline stay neutral. */
    :is(.gmh-capsule,.gmh-visual-meter.is-capsule)[data-tone="low"] {
      --gmh-pill-solid:color-mix(in srgb,color-mix(in srgb,#FBBC04 46%,#aeb2ba) 13%,transparent);
    }
    :is(.gmh-capsule,.gmh-visual-meter.is-capsule)[data-tone="full"] {
      --gmh-pill-solid:color-mix(in srgb,color-mix(in srgb,#EA4335 58%,#918e94) 19%,transparent);
    }
    .gmh-visual-meter.is-capsule:is([data-tone="low"],[data-tone="full"]) .gmh-vm-dot {
      background:var(--gmh-vm-color);
    }
    .gmh-fill {
      position:absolute; inset:0 auto 0 0; pointer-events:none; background:var(--water);
      mask-image:linear-gradient(to right,#000 max(0px,100% - 4px),transparent);
      --highlight:light-dark(rgba(149,155,167,.36),rgba(158,164,175,.32));
    }
    .gmh-fill.damage {--highlight:light-dark(rgba(209,91,92,.46),rgba(237,119,124,.51))}
    .gmh-fill.tracing {
      background:linear-gradient(90deg,var(--water) max(0%,calc(var(--join) - 2px)),
        color-mix(in srgb,var(--highlight) var(--strength),var(--water)) min(100%,calc(var(--join) + 2px)));
    }
    .gmh-fill.is-edge-full {mask-image:none}
    .gmh-capsule::after {
      content:"";position:absolute;inset:0;border-radius:inherit;
      box-shadow:var(--gmh-capsule-glow);pointer-events:none;z-index:1
    }
    .gmh-capsule .gmh-delta-badge {z-index:5;position:relative}
    .gmh-capsule:not(.has-delta) .gmh-delta-badge {display:none}
    @keyframes gmh-badge-in {
      from {opacity:0;transform:scale(.75)}
      to {opacity:1;transform:scale(1)}
    }
    .gmh-capsule.has-delta .gmh-delta-badge {animation:gmh-badge-in 150ms ease-out both}
    .gmh-capsule.has-delta.leaving .gmh-delta-badge {animation:gmh-badge-out 150ms ease-in both}
    @keyframes gmh-badge-out {
      from {opacity:1;transform:scale(1)}
      to {opacity:0;transform:scale(.75)}
    }
    @container gmh-meter (max-width: 173px) { .gmh-capsule-content .gmh-reset {display:none} }
    @container gmh-meter (max-width: 131px) { .gmh-pct-prefix {display:none} }
    @container gmh-meter (max-width: 105px) {
      .gmh-capsule-content .gmh-delta-badge {padding:2px;font-size:10px}
      .gmh-capsule-content .gmh-label {max-width:2em;overflow:hidden}
    }
    @container gmh-meter (max-width: 86px) {
      .gmh-capsule.has-delta .gmh-label {display:none}
      .gmh-capsule-content .gmh-tail {flex-shrink:0}
    }
    .gmh-capsule-content {
      position: relative;
      z-index: 4;
      width: 100%;
      min-width: 0;
      display: flex;
      align-items: center;
      gap: 6px;
      white-space: nowrap;
      font-size: 12px;
      line-height: 1;
    }

    .gmh-label,.gmh-pct,.gmh-pct-prefix,.gmh-num-roll {
      font-family:inherit;font-weight:500;
    }
    .gmh-label,.gmh-pct {color:var(--gmh-base-text)}
    .gmh-pct {display:inline-flex;align-items:center;gap:3px;font-variant-numeric:tabular-nums}
    .gmh-capsule.is-low .gmh-num-roll {color:var(--gmh-tone-low)}
    .gmh-capsule.is-full .gmh-num-roll {color:var(--gmh-tone-full)}
    .gmh-fill.damage.tracing ~ .gmh-capsule-content .gmh-num-roll {
      border-radius: 6px;
      background:light-dark(#ffffff73,#090b116b);
      box-shadow:0 0 3px 1px light-dark(#ffffff50,#090b1150);
    }
    .gmh-num-roll {
      display:inline-flex;direction:ltr;align-items:center;font-variant-numeric:tabular-nums;
      line-height:1.3;flex:none;
    }
    .gmh-digit {
      position:relative;display:block;width:1ch;flex:0 0 1ch;
      height:1.3em;overflow:hidden;text-align:center;
    }
    .gmh-digit span {position:absolute;inset:0;line-height:1.3em}
    .gmh-unit {display:block;flex:none;margin-inline-start:1px}




    .gmh-tail {
      margin-inline-start: auto;
      position: relative;
      display: inline-grid;
      align-items: center;
      justify-items: end;
      height: 20px;
      overflow: hidden;
    }

    .gmh-reset,
    .gmh-delta-badge {
      grid-area: 1 / 1;
      font-variant-numeric: tabular-nums;
      transition: opacity 240ms ease, transform 260ms cubic-bezier(0.22, 1, 0.36, 1);
    }

    .gmh-reset {
      color: var(--gmh-muted);
      font-size: 11px;
      opacity: 1;
      transform: translateY(0);
    }

    .gmh-delta-badge {
      padding: 2px 7px;
      border-radius: 9999px;
      border: 1px solid var(--gmh-badge-border);
      background: var(--gmh-badge-bg);
      color: var(--gmh-ink);
      font-size: 11px;
      font-weight: 600;
      line-height: 1.2;
      opacity: 0;
      transform: translateY(8px);
      pointer-events: none;
    }

    .gmh-capsule.has-delta .gmh-reset {
      opacity: 0;
      transform: translateY(-8px);
    }

    .gmh-capsule.has-delta .gmh-delta-badge {
      opacity: 1;
      transform: translateY(0);
    }



    /* 4. 右侧 2 枚圆形线性 SVG 按钮（刷新 + 统一账号与设置面板，严格居中） */
    .gmh-controls {
      display: flex;
      align-items: center;
      gap: 6px;
      flex: 0 0 auto;
    }

    .gmh-icon-btn {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 34px;
      height: 34px;
      padding: 0;
      border-radius: 9999px;
      border: 1px solid var(--gmh-border);
      background: var(--gmh-surface);
      color: var(--gmh-muted);
      cursor: pointer;
      flex: 0 0 auto;
      transition: background-color 160ms ease, color 160ms ease, transform 160ms ease;
    }

    .gmh-icon-btn:hover,
    .gmh-icon-btn[aria-expanded="true"] {
      background: var(--gmh-surface-raised);
      color: var(--gmh-ink);
    }

    .gmh-icon-btn:active {
      transform: scale(0.92);
    }

    .gmh-icon-btn:focus-visible {
      outline: 2px solid var(--gmh-ink);
      outline-offset: 2px;
    }

    .gmh-icon-btn.is-spinning {
      color: var(--gmh-ink);
    }

    /* 极速利落旋转（单圈 380ms，轻快不拖泥带水） */
    .gmh-icon-btn.is-spinning svg {
      animation: gmh-spin 380ms cubic-bezier(0.36, 0.1, 0.24, 1) infinite;
    }

    @keyframes gmh-spin {
      from { transform: rotate(0deg); }
      to { transform: rotate(360deg); }
    }

    /* 刷新完成瞬间反馈：向外柔和扩散并淡出的圆形波纹 + 清爽勾选轻弹，零生硬叉号/停止态 */
    .gmh-icon-btn.is-rippling,
    .gmh-head-icon-btn.is-rippling {
      color: var(--gmh-ink);
    }

    .gmh-icon-btn.is-rippling::after,
    .gmh-head-icon-btn.is-rippling::after {
      content: "";
      position: absolute;
      inset: -1px;
      border-radius: 9999px;
      border: 1.5px solid color-mix(in srgb, var(--gmh-ink) 42%, transparent);
      background: radial-gradient(
        circle,
        color-mix(in srgb, var(--gmh-ink) 13%, transparent) 0%,
        transparent 72%
      );
      pointer-events: none;
      animation: gmh-refresh-ripple 460ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
    }

    .gmh-icon-btn.is-rippling svg,
    .gmh-head-icon-btn.is-rippling svg {
      animation: gmh-check-pop 220ms cubic-bezier(0.2, 0.9, 0.3, 1) forwards;
    }

    @keyframes gmh-refresh-ripple {
      0% { transform: scale(0.84); opacity: 0.86; }
      100% { transform: scale(1.52); opacity: 0; }
    }

    @keyframes gmh-check-pop {
      0% { transform: scale(0.72); opacity: 0.45; }
      100% { transform: scale(1); opacity: 1; }
    }

    /* 5. 统一浮层面板基础与纯 SVG 极简顶栏（口径双态图标 + 旋转刷新 + 设置 + 关闭） */
    .gmh-popover {
      position: fixed;
      inset: auto;
      margin: 0;
      padding: 12px 14px 14px;
      width: min(408px, calc(100vw - 24px));
      max-height: min(560px, calc(100dvh - 32px));
      border-radius: 20px;
      border: 1px solid var(--gmh-border);
      background: var(--gmh-surface);
      color: var(--gmh-ink);
      box-shadow: 0 8px 24px rgb(0 0 0 / 0.2);
      font-size: 13px;
      line-height: 1.4;
      overflow: hidden;
    }

    .gmh-popover.is-open {
      display: flex;
      box-sizing:border-box;
      flex-direction: column;
    }
    .gmh-popover.is-short:not(:has(.gmh-settings-tabs,.gmh-history-card)) {display:block;overflow:auto;overscroll-behavior:contain}

    .gmh-popover-head {
      display: flex;
      flex-wrap:wrap;
      align-items: center;
      gap: 4px;
      padding-bottom: 9px;
      margin-bottom: 9px;
      border-bottom: 1px solid var(--gmh-border);
      flex: 0 0 auto;
    }

    .gmh-version {font-size:10px;font-weight:400;margin-inline-start:6px;color:var(--gmh-muted)}
    @container gmh-shell (max-width:325px){.gmh-version{display:block;margin:2px 0 0}}
    .gmh-popover-title {
      font-size: 14px;
      font-weight: 560;
      margin-inline-end: auto;
      white-space: nowrap;
    }

    .gmh-head-icon-btn {
      position: relative;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 30px;
      height: 30px;
      padding: 0;
      border: 1px solid transparent;
      border-radius: 9999px;
      background: transparent;
      color: var(--gmh-muted);
      cursor: pointer;
      flex: 0 0 auto;
      transition: background-color 150ms ease, color 150ms ease, border-color 150ms ease, transform 140ms ease;
    }

    .gmh-head-icon-btn:hover:not(:disabled) {
      background: var(--gmh-hover);
      color: var(--gmh-ink);
    }

    .gmh-head-icon-btn:active:not(:disabled) {
      transform: scale(0.92);
    }

    .gmh-head-icon-btn.is-active {
      background: var(--gmh-surface-raised);
      border-color: var(--gmh-border);
      color: var(--gmh-ink);
    }

    .gmh-head-icon-btn.is-alt {
      background: var(--gmh-hover);
      border-color: var(--gmh-border);
      color: var(--gmh-ink);
    }

    .gmh-head-icon-btn:disabled {
      opacity: 0.42;
      cursor: default;
    }

    .gmh-head-icon-btn.is-spinning {
      color: var(--gmh-ink);
    }

    .gmh-head-icon-btn.is-spinning svg {
      animation: gmh-spin 380ms cubic-bezier(0.36, 0.1, 0.24, 1) infinite;
    }

    .gmh-text-btn {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 10px;
      border-radius: 9999px;
      border: 1px solid var(--gmh-border);
      background: transparent;
      color: var(--gmh-ink);
      font: inherit;
      font-size: 11.5px;
      line-height: 1.25;
      cursor: pointer;
      white-space: nowrap;
      transition: background-color 150ms ease;
    }

    .gmh-text-btn:hover,
    .gmh-text-btn.is-active {
      background: var(--gmh-hover);
    }

    .gmh-text-btn:disabled {
      opacity: 0.45;
      cursor: default;
    }

    .gmh-mini-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 28px;
      height: 28px;
      padding: 0;
      border: none;
      border-radius: 9999px;
      background: transparent;
      color: var(--gmh-muted);
      cursor: pointer;
      flex: 0 0 auto;
      transition: background-color 140ms ease, color 140ms ease;
    }

    .gmh-mini-btn:hover:not(:disabled) {
      background: var(--gmh-hover);
      color: var(--gmh-ink);
    }

    .gmh-mini-btn:disabled {
      opacity: 0.32;
      cursor: default;
    }

    .gmh-notice {
      margin: 0 0 8px;
      padding: 6px 10px;
      border-radius: 10px;
      background: var(--gmh-hover);
      color: var(--gmh-ink);
      font-size: 12px;
      flex: 0 0 auto;
    }

    .gmh-popover-body {
      flex: 1 1 auto;
      min-height: 0;
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-color: var(--gmh-border) transparent;
      padding-bottom:26px; overscroll-behavior:contain;
    }

    /* 6. 四账号面板进度可视化（独立四角圆角卡片 + 右侧独立圆球/胶囊折线栏） */
    .gmh-account-row {
      display: grid;
      grid-template-columns:34px minmax(0,1fr) var(--gmh-quota-cols);
      column-gap:var(--gmh-col-gap);padding-block:7px;padding-inline:10px;
      align-items: center;
      color: inherit;
      text-decoration: none;
      border-radius: 14px;
      border: 1px solid transparent;
      background-color: var(--gmh-card-item);
      box-sizing: border-box;
      transition: background-color 140ms ease, opacity 140ms ease, box-shadow 140ms ease;
    }

    .gmh-account-row.is-current {
      padding-block:9px;
      border-radius:14px;
      border-color: transparent;
      background-color: var(--gmh-card-current);
      box-shadow: var(--gmh-capsule-glow);
    }

    .gmh-account-row:hover,
    .gmh-account-row:focus-visible {
      background-color: var(--gmh-card-hover);
      border-color: transparent;
      box-shadow: inset 0 1px 0 light-dark(rgba(255,255,255,.72), rgba(255,255,255,.08));
    }

    .gmh-account-row:focus-visible {
      outline: 2px solid var(--gmh-ink);
      outline-offset: -2px;
    }

    .gmh-disclosure.is-current {
      border: 0;
      background: transparent;
      box-shadow: none;
    }


    .gmh-avatar {
      position: relative;
      width: 34px;
      height: 34px;
      border-radius: 50%;
      display: grid;
      place-items: center;
      background: var(--gmh-track);
      color: var(--gmh-muted);
      font-size: 12px;
      font-weight: 560;
      overflow: hidden;
      flex: 0 0 auto;
    }

    .gmh-avatar img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }

    .gmh-account-meta {
      min-width: 0;
    }

    .gmh-account-name {
      display: block;
      font-size: 13px;
      font-weight: 560;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .gmh-current-tag,
    .gmh-account-sub {
      display: block;
      font-size: 10.8px;
      color: var(--gmh-muted);
      white-space: normal;
      overflow-wrap:anywhere;
      font-variant-numeric: tabular-nums;
    }

    .gmh-cur-meter-col {
      display: flex;
      flex-direction: column;
      align-items: stretch;
      gap: 2px;
    }

    .gmh-cur-col-label {
      font-size: 10px;
      line-height: 1.1;
      color: var(--gmh-muted);
      text-align: center;
    }

    .gmh-other-head {
      display: grid;
      grid-template-columns:minmax(0,1fr) var(--gmh-quota-cols);
      align-items: center;
      gap:var(--gmh-col-gap);
      margin-inline-end:calc(var(--gmh-chart-rail) + var(--gmh-chart-gap));
      border-inline:1px solid transparent;
      padding-block:10px 5px;padding-inline:10px;
      font-size: 11px;
      color: var(--gmh-muted);
    }

    .gmh-other-head span:not(:first-child) {
      text-align: center;
    }

    .gmh-sort-seg {
      justify-self: start;
      padding: 2px;
      gap: 1px;
    }
    .gmh-sort-seg button {
      padding: 2px 7px;
      font-size: 10.5px;
      line-height: 1.2;
    }
    :host([data-capsule-theme="proglow"]) .gmh-sort-seg button.is-active {
      background: rgba(var(--gmh-glow-rgb,66,133,244),.24);
      color: var(--gmh-active-text);
      box-shadow: inset 0 0 0 1px rgba(var(--gmh-glow-border-rgb,170,206,255),.22);
    }

    .gmh-account-list {
      display: flex;
      flex-direction: column;
      gap: 6px;
      border: 0;
      overflow: visible;
    }

    .gmh-account-row.is-compact .gmh-avatar {
      width: 28px;
      height: 28px;
      font-size: 11px;
    }

    .gmh-account-row.is-compact .gmh-account-name {
      font-weight: 500;
      line-height: 1.25;
    }

    /* 账号行视觉进度单元（胶囊水位条 / 迷你 SVG 圆环共用语义色标变量） */
    .gmh-visual-meter {
      --gmh-vm-color: var(--gmh-tone-ok);
      position: relative;
      height: 22px;
      font-size: 11.5px;
      font-weight: 560;
      font-variant-numeric: tabular-nums;
      color: var(--gmh-ink);
    }

    .gmh-visual-meter[data-tone="low"] {--gmh-vm-color:var(--gmh-tone-low)}
    .gmh-visual-meter[data-tone="full"] {--gmh-vm-color:var(--gmh-tone-full)}
    .gmh-visual-meter .gmh-vm-text {color:var(--gmh-base-text)}
    .gmh-visual-meter:is([data-tone="low"],[data-tone="full"],[data-tone="none"]) .gmh-vm-text {color:var(--gmh-vm-color)}
    .gmh-visual-meter[data-tone="none"] {
      --gmh-vm-color: var(--gmh-muted);
      color: var(--gmh-muted);
    }

    .gmh-visual-meter.is-capsule {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 4px;
      padding:0 7px;padding-inline-end:5px;
      border-radius: 9999px;
      border: 1px solid var(--gmh-capsule-border);
      background-color: var(--gmh-capsule-bg);
      box-shadow: var(--gmh-capsule-glow);
      overflow: hidden;
    }

    .gmh-vm-fill {
      --gmh-vm-fill-solid: var(--gmh-pill-solid);
      position: absolute;
      inset-block: 0;
      inset-inline-start: 0;
      width: 0%;
      background: linear-gradient(
        90deg,
        var(--gmh-vm-fill-solid) 0%,
        var(--gmh-vm-fill-solid) calc(100% - 7px),
        transparent 100%
      );
      transition: width 240ms cubic-bezier(0.2, 0.9, 0.3, 1);
      pointer-events: none;
    }

    .gmh-vm-fill.is-edge-full {
      background: var(--gmh-vm-fill-solid);
    }

    .gmh-vm-dot {
      position: relative;
      z-index: 1;
      width: 4.5px;
      height: 4.5px;
      border-radius: 50%;
      background: var(--gmh-tone-ok);
      opacity: 0.72;
      flex: 0 0 auto;
    }

    .gmh-visual-meter[data-tone="none"] .gmh-vm-dot {
      opacity: 0.4;
    }

    .gmh-vm-text {
      position: relative;
      z-index: 1;
      line-height: 1;
    }

    .gmh-visual-meter.is-capsule .gmh-vm-text {
      margin-inline-start: auto;
    }

    .gmh-visual-meter.is-ring {
      display:inline-grid;
      grid-template-columns:18px minmax(0,1fr);
      align-items:center;
      justify-content:start;
      gap:5px;
      width:100%;
      padding:0;
      direction:ltr;
    }
    .gmh-mini-ring {display:block;flex:none;width:18px;height:18px}
    .gmh-visual-meter.is-ring .gmh-vm-text {
      min-width:0;text-align:left;white-space:nowrap;font-variant-numeric:tabular-nums;
    }

    .gmh-ring-track {
      stroke: color-mix(in srgb, var(--gmh-ink) 21%, transparent);
    }

    .gmh-ring-arc {
      stroke:var(--gmh-vm-color);
      transition: stroke-dashoffset 260ms cubic-bezier(0.22, 1, 0.36, 1), stroke 200ms ease;
    }

    /* 窄浮层仍让头像、两列读数和折线按钮在一行内对齐。 */
    @container gmh-accounts (max-width:310px) {
      .gmh-account-line,.gmh-other-head {--gmh-quota-cols:repeat(2,58px);--gmh-col-gap:4px}
      .gmh-popover-body[data-hide-weekly="true"] :is(.gmh-account-line,.gmh-other-head) {--gmh-quota-cols:58px}
      .gmh-account-row,.gmh-other-head {padding-inline:6px}
      .gmh-visual-meter.is-capsule {padding-inline:4px;gap:2px}
      .gmh-visual-meter.is-ring {grid-template-columns:16px minmax(38px,1fr);gap:4px}
      .gmh-visual-meter.is-ring .gmh-vm-text {min-width:38px}
      .gmh-mini-ring {width:16px;height:16px}
      .gmh-sort-seg button {padding:2px 5px;font-size:10px}
    }
    @container gmh-accounts (max-width:300px) {
      /* 把昵称与重置时间放在读数上方，窄屏也给百分比和历史按钮预留完整热区。 */
      .gmh-account-row {row-gap:3px;padding-inline:8px;grid-template-columns:32px minmax(0,1fr) var(--gmh-quota-cols)}
      .gmh-account-row > .gmh-avatar {grid-row:1/3;width:28px;height:28px}
      .gmh-account-meta {grid-column:2/-1;display:flex;align-items:baseline;gap:6px;padding-inline-end:2px}
      .gmh-account-name {font-size:12px;flex:1}
      .gmh-account-sub,.gmh-current-tag {max-width:75%;text-align:end}
      .gmh-account-row > :is(.gmh-cur-meter-col,.gmh-visual-meter):nth-child(3) {grid-column:3}
      .gmh-account-detail-wrap {grid-row:3}
      .gmh-sort-seg button {padding:2px 5px;font-size:10px}
    }

    /* 悬停平滑展开详情区（CSS Grid 0fr -> 1fr，零抖动、零裁切） */
    .gmh-account-detail-wrap {
      grid-column: 1 / -1;
      display: grid;
      grid-template-rows: 0fr;
      opacity: 0;
      pointer-events: none;
      transition:
        grid-template-rows 190ms cubic-bezier(0.22, 1, 0.36, 1),
        opacity 150ms ease;
    }

    .gmh-popover-body[data-hover-expand="true"] .gmh-account-line.is-hover-open .gmh-account-detail-wrap,
    .gmh-popover-body[data-hover-expand="true"] .gmh-account-row:focus-visible .gmh-account-detail-wrap {
      grid-template-rows: 1fr;
      opacity: 1;
    }

    .gmh-account-detail-inner {
      overflow: hidden;
      min-height: 0;
    }

    .gmh-account-detail-box {
      margin-top: 7px;
      padding: 6px 4px 1px;
      border-top: 1px dashed var(--gmh-border);
      display: grid;
      gap: 3px;
      font-size: 10.8px;
      line-height: 1.35;
      color: var(--gmh-muted);
      font-variant-numeric: tabular-nums;
    }

    .gmh-detail-line {
      display: flex;
      align-items: center;
      gap: 7px;
      white-space: nowrap;
      overflow: hidden;
    }

    .gmh-detail-key {
      flex: 0 0 auto;
      color: var(--gmh-muted);
    }

    /* 极细低透明度柔和水平虚线引导线，消除左右两端之间的空洞大留白 */
    .gmh-detail-leader {
      flex: 1 1 12px;
      min-width: 10px;
      height: 0;
      border-bottom: 1px dashed color-mix(in srgb, var(--gmh-ink) 13%, transparent);
    }

    .gmh-detail-line strong {
      flex: 0 1 auto;
      min-width: 0;
      font-weight: 520;
      color: color-mix(in srgb, var(--gmh-ink) 86%, var(--gmh-muted));
      overflow: hidden;
      text-overflow: ellipsis;
    }

    .gmh-empty-tip {
      margin: 12px 4px;
      color: var(--gmh-muted);
      font-size: 12px;
    }

    /* 7. 内联账号池管理（全头像 + 纯昵称展示，告别裸 u0/u1 列表） */
    .gmh-manage-tip {
      margin:9px;
      font-size: 11.5px;
      color: var(--gmh-muted);
    }

    .gmh-add-slot-row {
      display: flex;
      gap: 6px;
      margin:8px;
    }

    .gmh-slot-input {
      flex: 1 1 auto;
      min-width: 0;
      padding: 6px 10px;
      border-radius: 10px;
      border: 1px solid var(--gmh-border);
      background: transparent;
      color: var(--gmh-ink);
      font: inherit;
      font-size: 12px;
    }

    .gmh-pool-list {
      position: relative;
      overflow: hidden;
    }

    .gmh-pool-row {
      position: relative;
      display: flex;
      align-items: center;
      gap:6px;flex-wrap:wrap;
      padding: 8px 10px 8px 7px;
      border-bottom: 1px solid var(--gmh-border);
      background: var(--gmh-surface);
      font-size: 12px;
      cursor: grab;
      touch-action:pan-y;
      transition: background-color 140ms ease, box-shadow 140ms ease;
    }

    .gmh-pool-row:hover {
      background: var(--gmh-hover);
    }

    .gmh-pool-row:focus-visible {
      outline: 2px solid var(--gmh-ink);
      outline-offset: -2px;
    }

    .gmh-pool-row.is-dragging {
      z-index: 5;
      cursor: grabbing;
      background: var(--gmh-surface-raised);
      box-shadow: 0 6px 16px rgb(0 0 0 / 0.18);
      transition: none;
    }

    .gmh-pool-row:last-child {
      border-bottom: none;
    }

    .gmh-drag-grip {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      touch-action:none;
      width: 16px;
      height: 24px;
      color: var(--gmh-muted);
      opacity: 0.72;
      flex: 0 0 auto;
    }

    .gmh-drag-grip svg {
      stroke-width: 2.5;
    }

    .gmh-pool-row .gmh-avatar {
      width: 28px;
      height: 28px;
      font-size: 11px;
    }

    .gmh-pool-meta {
      flex: 1 1 auto;
      min-width:55px;
    }

    .gmh-pool-name {
      display: block;
      font-weight: 530;
      color: var(--gmh-ink);
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      line-height: 1.25;
    }

    .gmh-pool-sub {
      display: block;
      font-size: 10.5px;
      color: var(--gmh-muted);
      line-height: 1.2;
    }

    .gmh-pool-row .gmh-pool-toggle {font-size:11px;gap:6px}
    .gmh-slot-color-btn {
      flex:none;width:18px;height:18px;padding:0;border-radius:50%;cursor:pointer;
      border:1.5px solid light-dark(rgba(0,0,0,.18),rgba(255,255,255,.32));
      background:var(--slot-color);
      box-shadow:inset 0 1px 1px rgba(255,255,255,.28);
      transition:transform 120ms ease,box-shadow 120ms ease;
    }
    .gmh-slot-color-btn:hover,.gmh-slot-color-btn[aria-expanded="true"] {
      transform:scale(1.1);
      box-shadow:0 0 0 2px color-mix(in srgb,var(--slot-color) 42%,transparent);
    }
    .gmh-slot-color-btn:focus-visible {outline:2px solid var(--gmh-ink);outline-offset:1px}
    .gmh-color-picker {
      flex:1 0 100%;display:flex;flex-wrap:wrap;align-items:center;gap:5px;
      margin-top:4px;padding:6px 8px;border-radius:10px;
      border:1px solid var(--gmh-border);background:var(--gmh-surface-raised);
    }
    .gmh-color-swatch {
      width:18px;height:18px;padding:0;border-radius:50%;cursor:pointer;
      border:1.5px solid light-dark(rgba(0,0,0,.14),rgba(255,255,255,.26));
    }
    .gmh-color-swatch[aria-pressed="true"] {
      outline:2px solid var(--gmh-ink);outline-offset:1px;
    }
    .gmh-pool-toggle {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      color: var(--gmh-muted);
      cursor: pointer;
      white-space: nowrap;
      user-select: none;
    }

    .gmh-pref-row > .gmh-pool-toggle {
      margin-inline-start: auto;
    }

    .gmh-pool-toggle input[type="checkbox"] {
      appearance: none;
      -webkit-appearance: none;
      position: relative;
      flex: none;
      width: 34px;
      height: 20px;
      margin: 0;
      padding: 0;
      border-radius: 9999px;
      border: 1px solid var(--gmh-border);
      background-color: light-dark(rgba(30, 34, 42, 0.14), rgba(255, 255, 255, 0.14));
      cursor: pointer;
      transition: background-color 160ms ease, border-color 160ms ease;
    }

    .gmh-pool-toggle input[type="checkbox"]::before {
      content: "";
      position: absolute;
      top: 2px;
      left: 2px;
      width: 14px;
      height: 14px;
      border-radius: 50%;
      background-color: light-dark(#6e737b, #c7cbd2);
      transition: transform 160ms cubic-bezier(0.2, 0.9, 0.3, 1), background-color 160ms ease;
    }

    .gmh-pool-toggle input[type="checkbox"]:checked {
      background-color: var(--gmh-ink);
      border-color: transparent;
    }

    .gmh-pool-toggle input[type="checkbox"]:checked::before {
      transform: translateX(14px);
      background-color: light-dark(#ffffff, #16181d);
    }

    :host([data-capsule-theme="proglow"]) .gmh-pool-toggle input[type="checkbox"]:checked {
      background-color: var(--gmh-switch-bg, rgba(66, 133, 244, 0.72));
      border-color: var(--gmh-switch-border, rgba(170, 206, 255, 0.32));
    }

    :host([data-capsule-theme="proglow"]) .gmh-pool-toggle input[type="checkbox"]:checked::before {
      background-color: #ffffff;
    }

    .gmh-pool-toggle input[type="checkbox"]:focus-visible {
      outline: 2px solid var(--gmh-ink);
      outline-offset: 2px;
    }

    .gmh-pool-toggle input[type="checkbox"]:disabled {
      opacity: 0.45;
      cursor: default;
    }

    .gmh-pref-group h3 {
      font:600 13px/1.5 system-ui;color:var(--gmh-ink);margin:0;
      padding:13px 10px 6px;background:transparent;
    }
    .gmh-pref-group {
      margin-top: 10px;
      border: 1px solid transparent;
      border-radius: 14px;
      background-color: var(--gmh-fill-1);
      overflow: hidden;
    }

    .gmh-pref-row {
      display: flex;
      flex-wrap:wrap;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 7px 10px;
      border-bottom: 1px solid var(--gmh-border-soft);
      font-size: 12px;
    }

    .gmh-pref-row:last-child {
      border-bottom: none;
    }

    .gmh-pref-meta {
      min-width: 0;
    }

    .gmh-pref-title {
      display: block;
      font-weight: 520;
      color: var(--gmh-ink);
      line-height: 1.25;
    }

    .gmh-shortcut {justify-content:flex-start;gap:6px}
    .gmh-shortcut output {margin-inline-end:auto;max-width:100%;overflow-wrap:anywhere;color:var(--gmh-muted);font:inherit}
    .gmh-shortcut button {padding:5px 8px;font-size:11px}
    .gmh-shortcut button[aria-pressed=true] {outline:1px solid var(--gmh-ui-accent)}
    .gmh-lock-actions {justify-content:flex-start;gap:6px}
    .gmh-lock-actions small {flex:1 0 100%;overflow-wrap:anywhere}
    .gmh-lock-actions button:disabled {opacity:.45}
    .gmh-model-select {min-width:0;max-width:100%;flex:1 1 124px;padding:6px 8px;border:1px solid var(--gmh-border);background:var(--gmh-surface);color:var(--gmh-ink);font:inherit;border-radius:10px}
    .gmh-model-select option {color:CanvasText;background:Canvas}
    .gmh-model-scan {display:inline-grid;place-items:center;flex:none;width:30px;height:30px;border:0;border-radius:50%;background:var(--gmh-hover);color:var(--gmh-ink);cursor:pointer}
    .gmh-model-scan:hover {box-shadow:inset 0 0 0 1px var(--gmh-border)}
    .gmh-lock-model-input {
      flex:0 1 196px;
      max-width:196px;
      height:28px;
      padding:4px 9px;
      font-size:11.5px;
    }
    .gmh-pref-row .gmh-pref-meta {
      flex:1 1 150px;
    }
    .gmh-notify-status {
      flex:1 0 100%;
      overflow-wrap:anywhere;
    }
    .gmh-pref-desc {
      display: block;
      margin-top: 1px;
      font-size: 10.5px;
      color: var(--gmh-muted);
      line-height: 1.25;
    }

    .gmh-seg-ctrl {
      display: inline-flex;
      align-items: center;
      padding: 2px;
      border-radius: 9999px;
      border: 1px solid var(--gmh-border);
      background: var(--gmh-hover);
      flex: 0 0 auto;
    }

    .gmh-seg-ctrl button {
      border: none;
      border-radius: 9999px;
      padding: 3px 8px;
      background: transparent;
      color: var(--gmh-muted);
      font: inherit;
      font-size: 11px;
      font-weight: 520;
      line-height: 1.25;
      cursor: pointer;
      white-space: nowrap;
      transition: background-color 140ms ease, color 140ms ease;
    }

    .gmh-preset-card {
      margin:8px 8px 0;padding:8px 9px;border-radius:12px;
      border:1px solid transparent;background:var(--gmh-card-item);
      display:flex;flex-direction:column;gap:4px;
    }
    .gmh-preset-card.is-normal {
      border-left:3px solid #4285F4;
      background:color-mix(in srgb,#4285F4 7%,var(--gmh-surface-raised));
    }
    .gmh-preset-card.is-high {
      border-left:3px solid #A855F7;
      background:color-mix(in srgb,#A855F7 8%,var(--gmh-surface-raised));
    }
    .gmh-preset-card-title {
      font-size:11.5px;font-weight:600;color:var(--gmh-ink);line-height:1.3;
    }
    .gmh-preset-card.is-normal .gmh-preset-card-title {color:light-dark(#1d4ed8,#93c5fd)}
    .gmh-preset-card.is-high .gmh-preset-card-title {color:light-dark(#7e22ce,#d8b4fe)}
    .gmh-preset-card > .gmh-pref-row {padding-inline:0;border-bottom:0}
    .gmh-think-seg {display:grid;grid-template-columns:repeat(4,minmax(44px,1fr));gap:2px;flex:1 1 auto;max-width:240px}
    .gmh-think-seg button {padding:4px 8px;text-align:center}
    .gmh-think-seg button[data-tier="low"].is-active {
      background:rgba(52,168,83,.2);color:light-dark(#15803d,#86efac);box-shadow:inset 0 0 0 1px rgba(52,168,83,.55);
    }
    .gmh-think-seg button[data-tier="mid"].is-active {
      background:rgba(66,133,244,.22);color:light-dark(#1d4ed8,#93c5fd);box-shadow:inset 0 0 0 1px rgba(66,133,244,.58);
    }
    .gmh-think-seg button[data-tier="high"].is-active {
      background:rgba(168,85,247,.24);color:light-dark(#7e22ce,#d8b4fe);box-shadow:inset 0 0 0 1px rgba(168,85,247,.62);
    }
    .gmh-seg-ctrl button.is-active {
      background: var(--gmh-surface);
      color: var(--gmh-ink);
      box-shadow: 0 1px 2px rgb(0 0 0 / 0.1);
    }

    .gmh-pref-group:has(.gmh-looks) {container:gmh-looks / inline-size}
    .gmh-pref-group .gmh-looks {
      display:grid;grid-template-columns:minmax(max-content,1fr) minmax(0,218px);
      gap:6px;align-items:center;
    }
    .gmh-looks .gmh-pref-title {white-space:nowrap}
    .gmh-choice {
      display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px;
      padding:3px;background:light-dark(#14161b10,#ffffff12);border-radius:14px;
    }
    .gmh-choice button {
      appearance:none;display:flex;align-items:center;justify-content:center;
      gap:6px;min-width:0;height:32px;padding:0 4px;white-space:nowrap;
      border:1px solid transparent;border-radius:11px;background:transparent;
      line-height:1.2;font-family:inherit;font-size:11px;font-weight:500;
      color:var(--gmh-muted);cursor:pointer;transition:background-color .15s,color .15s,box-shadow .15s;
    }
    .gmh-choice button:not(.is-active):hover {background-color:var(--gmh-hover);color:var(--gmh-ink)}
    .gmh-choice button:focus-visible {outline:2px solid currentColor;outline-offset:-2px}
    .gmh-choice button.is-active {
      color:light-dark(#17191c,#fff);background:light-dark(#fff,#56595f);
      border-color:light-dark(#14182035,#ffffff42);
      box-shadow:0 1px 4px #0003,inset 0 1px 0 #ffffff26;
    }
    :host([data-capsule-theme="proglow"]) .gmh-choice button.is-active {
      background:radial-gradient(ellipse 75% 68% at 50% 108%,rgba(var(--gmh-glow-rgb,66,133,244),.26),transparent),#ffffff21;
      border-color:rgba(var(--gmh-glow-border-rgb,197,220,255),.28);box-shadow:inset 0 1px 1px #ffffff20,0 2px 4px #0003;
    }
    .gmh-sample {display:grid;place-items:center;flex:none;width:22px;height:20px;pointer-events:none}
    .gmh-sample svg {display:block;--gmh-vm-color:currentColor}
    .gmh-demo-face,.gmh-demo-face.four {
      position:relative;display:grid;place-items:center;width:13px;height:13px;
      background:light-dark(#EEF0F3,#272b32);color:light-dark(#3C4043,#d4d7de);border-radius:50%;
    }

    .gmh-tile {width:21px;height:15px;background:#303134;border-radius:5px;border:1px solid #ffffff36}
    .gmh-tile.proglow {
      background:radial-gradient(ellipse 82% 90% at 50% 110%,rgba(var(--gmh-glow-rgb,66,133,244),.68),transparent 90%),#10151de8;
      box-shadow:inset 0 1px 1px #ffffff23;
    }
    .gmh-settings-tabs {
      flex:0 0 auto;overflow-x:auto;scrollbar-width:thin;
      display:flex;
      flex-wrap:nowrap;
      align-items:center;
      gap:2px;
      padding:3px;
      margin:0 0 10px;
      border-radius:9999px;
      border:1px solid var(--gmh-border);
      background:light-dark(#edf0f4,#24262b);
    }
    .gmh-settings-tab {
      flex:1 1 auto;
      min-width:max-content;
      border:none;
      border-radius:9999px;
      padding:5px 5px;
      background:transparent;
      color:var(--gmh-muted);
      font:inherit;
      font-size:11.5px;
      font-weight:520;
      line-height:1.25;
      cursor:pointer;
      white-space:nowrap;
      text-align:center;
      transition:background-color 140ms ease,color 140ms ease;
    }
    .gmh-settings-tab:hover:not(.is-active) {
      background:var(--gmh-hover);
      color:var(--gmh-ink);
    }
    .gmh-settings-tab:focus-visible {
      outline:2px solid var(--gmh-ink);
      outline-offset:-2px;
    }
    .gmh-settings-tab.is-active {
      background:var(--gmh-surface);
      color:var(--gmh-ink);
      font-weight:560;
      box-shadow:0 1px 2px rgb(0 0 0 / 0.1);
    }
    :host([data-capsule-theme="proglow"]) .gmh-settings-tab.is-active {
      background:rgba(var(--gmh-glow-rgb,66,133,244),.24);
      color:var(--gmh-active-text);
      box-shadow:inset 0 0 0 1px rgba(var(--gmh-glow-border-rgb,170,206,255),.22);
    }
    .gmh-settings-panel > .gmh-pref-group:first-child {
      margin-top:0;
    }
    .gmh-color-seg button {
      display:inline-flex;
      align-items:center;
      gap:4px;
      padding:3px 7px;
    }
    .gmh-color-dot {
      display:inline-block;
      width:8px;
      height:8px;
      border-radius:50%;
      flex:none;
    }
    .gmh-section-note {
      margin:0 10px 8px;
      font-size:11px;
      line-height:1.35;
      color:var(--gmh-muted);
    }
    /* 窄窗时标签仍占一行；保留完整可读名称，不需要横向拖动找最后一项。 */
    @container gmh-accounts (max-width:290px) {
      .gmh-settings-tab {padding-inline:1px;font-size:11px}
    }
    @container gmh-accounts (max-width:240px) {
      .gmh-settings-tabs {display:grid;grid-template-columns:repeat(2,1fr);border-radius:16px}
    }
    @container gmh-looks (max-width:305px){
      .gmh-pref-group .gmh-looks {padding-inline:6px;gap:3px}
      .gmh-choice {padding:2px;gap:1px}
      .gmh-choice button {gap:3px;padding:0 1px;font-size:10.5px}
    }
    @container gmh-looks (max-width:245px){
      .gmh-pref-group .gmh-looks {grid-template-columns:1fr}
    }

    .gmh-inline-actions {
      display: inline-flex;
      flex-wrap:wrap;
      align-items: center;
      gap: 5px;
      flex: 0 0 auto;
    }

    .gmh-preview-btn {
      width:auto;padding:0 9px;gap:4px;
      height: 26px;
      border: 1px solid var(--gmh-border);
      background: var(--gmh-surface);
      color: var(--gmh-ui-accent);
    }

    .gmh-preview-btn:hover:not(:disabled) {
      background: var(--gmh-hover);
      color: var(--gmh-ink);
    }

    .gmh-chart-heading {display:flex;align-items:center;justify-content:space-between;padding:9px 10px 8px;gap:4px}
    .gmh-chart-heading h3 {padding:0}
    .gmh-chart-preview {
      margin:0 9px 5px;padding-block:7px;padding-inline-start:9px;
      border-radius:12px;border:1px solid var(--gmh-border);background:var(--gmh-surface-raised);
    }
    .gmh-preview-plots {display:grid;grid-template-columns:1fr 1fr;gap:10px;min-width:0;padding-inline-end:6px}
    .gmh-preview-plot {min-width:0;text-align:center;color:var(--gmh-muted);font-size:12px;line-height:1.2}
    .gmh-preview-plot svg {display:block;width:100%;height:39px;margin-bottom:3px}
    .gmh-chart-icon-sample {color:var(--gmh-ink);background:var(--gmh-hover)}
    .gmh-chart-tuning .gmh-pref-row {gap:4px;flex-wrap:nowrap}
    .gmh-chart-tuning .gmh-step-val {min-width:39px}
    @container gmh-accounts (max-width:275px) {
      .gmh-chart-tuning .gmh-pref-row {font-size:11px;padding-inline:6px}
      .gmh-chart-tuning .gmh-step-val {min-width:32px}
    }

    .gmh-stepper {
      display: inline-flex;
      align-items: center;
      gap: 2px;
      padding: 2px;
      border-radius: 9999px;
      border: 1px solid var(--gmh-border);
      background: var(--gmh-hover);
      flex: 0 0 auto;
    }

    .gmh-step-btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width:28px;height:28px;background-clip:padding-box;
      padding: 0;
      border:3px solid transparent;
      border-radius: 9999px;
      background-color:var(--gmh-surface);
      color: var(--gmh-ink);
      cursor: pointer;
      transition: background-color 140ms ease, opacity 140ms ease;
    }

    .gmh-step-btn:hover:not(:disabled) {
      background-color:var(--gmh-surface-raised);
    }

    .gmh-step-btn:disabled {
      opacity: 0.35;
      cursor: default;
    }

    .gmh-step-val {
      min-width: 34px;
      text-align: center;
      font-size: 11.5px;
      font-weight: 560;
      font-variant-numeric: tabular-nums;
      color: var(--gmh-ink);
    }

    /* 8. 容器响应式适配与减弱动效降级 */
    @container gmh-shell (max-width: 560px) {
      .gmh-capsule {
        height: 31px;
        padding: 0 11px;
      }
      .gmh-loading {
        height: 31px;
      }
      .gmh-reset {
        display: none;
      }
      .gmh-icon-btn {
        width: 31px;
        height: 31px;
      }
    }

    @container gmh-shell (max-width: 360px) {
      .gmh-shell,
      .gmh-capsules {
        gap: 5px;
      }
      .gmh-controls {
        gap: 4px;
      }
      .gmh-capsule {
        height: 28px;
        padding: 0 9px;
      }
      .gmh-loading {
        height: 28px;
      }
      .gmh-capsule .gmh-capsule-content {
        font-size: 11px;
        gap: 4px;
      }
      .gmh-icon-btn {
        width: 28px;
        height: 28px;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      *, *::before, *::after {transition:none !important;animation:none !important}
    }
  `;

  // 模块六：底部整颗胶囊水位条、数字滚动、两套动效状态机与悬停耗额估算

  let hostElement = null;
  let shadowRootRef = null;
  let capsulesContainer=null;
  let btnRefresh = null;
  let btnAccounts = null;
  let popoverEl = null;
  let popoverTitleEl = null;
  let popoverModeBtn = null;
  let popoverRefreshBtn = null;
  let popoverManageBtn = null;
  let popoverNoticeEl = null;
  let popoverBodyEl = null;
  let isPopoverOpen = false;
  let isManageMode = false;
  let activeTriggerBtn = null;
  const lastAutoPoolFetchMap = new Map();
  const refreshRippleTimers = new Map();

  /** 记录已渲染的两条胶囊对象，Key 为 "session" | "weekly" */
  const meterMap = new Map();
  /** 记录上一帧已渲染的用量快照，用于检测同窗口正向增量 */
  const renderedSnapshot = { session: null, weekly: null };

  /**
   * 从 localStorage 读取任意指定槽位的同窗口增量采样（同源 /u/N/ 共享 localStorage，仅纯数字）。
   * param {string} [slotId=currentSlot]
   */
  function loadBurnHistoryForSlot(slotId = currentSlot) {
    const empty = {
      session: { resetAt: null, samples: [] },
      weekly: { resetAt: null, samples: [] },
    };
    try {
      const storageKey = slotId === currentSlot ? BURN_STORAGE_KEY : slotId + ':gmh-burn-v1';
      const parsed = JSON.parse(localStorage.getItem(storageKey) || 'null');
      if (!parsed || typeof parsed !== 'object') return empty;
      for (const key of ['session', 'weekly']) {
        const item = parsed[key];
        if (!item || !Number.isFinite(item.resetAt)) continue;
        const validSamples = Array.isArray(item.samples)
          ? item.samples
              .filter((val) => Number.isFinite(val) && val > 0 && val <= MAX_SINGLE_TURN_DELTA_PCT)
              .slice(-MAX_BURN_SAMPLES)
          : [];
        empty[key] = { resetAt: item.resetAt, samples: validSamples };
      }
    } catch (_) {
      // 忽略损坏采样缓存
    }
    return empty;
  }

  const burnHistory = loadBurnHistoryForSlot(currentSlot);

  /** 持久化同窗口耗额采样 */
  function saveBurnHistory() {
    try {
      localStorage.setItem(BURN_STORAGE_KEY, JSON.stringify(burnHistory));
    } catch (_) {
      // 忽略配额限制
    }
  }

  /** 同步采样窗口并在捕获到真实单轮正向增量时写入样本；跨窗口或过期自动清空旧样本。 */
  function syncBurnWindowAndRecord(meterKey, deltaPct, resetAtMs, nowMs) {
    const bucket = burnHistory[meterKey];
    if (!bucket) return;

    if (!Number.isFinite(resetAtMs) || resetAtMs <= nowMs) {
      if (bucket.resetAt !== null || bucket.samples.length) {
        bucket.resetAt = null;
        bucket.samples = [];
        saveBurnHistory();
      }
      return;
    }

    if (
      !Number.isFinite(bucket.resetAt) ||
      Math.abs(resetAtMs - bucket.resetAt) >= SAME_WINDOW_TOLERANCE_MS
    ) {
      bucket.resetAt = resetAtMs;
      bucket.samples = [];
      saveBurnHistory();
    }

    if (deltaPct > 0 && deltaPct <= MAX_SINGLE_TURN_DELTA_PCT) {
      bucket.samples.push(Number(deltaPct.toFixed(2)));
      if (bucket.samples.length > MAX_BURN_SAMPLES) {
        bucket.samples.splice(0, bucket.samples.length - MAX_BURN_SAMPLES);
      }
      saveBurnHistory();
    }
  }

  /** 获取当前输入区可见模型与思考档位，用于底栏「约剩 X 轮」按模型动态估算。 */
  function getActiveModelForEstimate() {
    const live = currentInputContainer?.isConnected
      ? readCollapsedModelState(picker(currentInputContainer, 'model'))
      : { model: '', thinking: '' };
    if (live.model) {
      return {
        model: live.model,
        thinking:
          live.thinking ||
          (lockKey(live.model) === lockKey(lastObservedModel.model) &&
          (lastObservedModel.path === location.pathname || Date.now() - lastObservedModel.at < OBSERVED_MODEL_TTL_MS)
            ? lastObservedModel.thinking
            : ''),
      };
    }
    if (lastObservedModel.model &&
        (lastObservedModel.path === location.pathname || Date.now() - lastObservedModel.at < OBSERVED_MODEL_TTL_MS)) {
      return { model: lastObservedModel.model, thinking: lastObservedModel.thinking || '' };
    }
    return { model: '', thinking: '' };
  }

  /** 计算指定槽位的单轮耗额与预计剩余可聊轮数；优先按当前模型＋思考档位近 30 天历史样本估算，不足 2 条再回退同重置窗口综合均值。 */
  function formatSlotBurnEstimate(slotId, meterKey, currentUsedPct, resetAtMs, nowMs, brief=false, modelCtx=null) {
    const isCur = canonicalSlot(slotId) === canonicalSlot(currentSlot);
    const store = isCur ? burnHistory : loadBurnHistoryForSlot(slotId);
    const bucket = store && store[meterKey];
    if(!Number.isFinite(currentUsedPct)||!Number.isFinite(resetAtMs)||resetAtMs<=nowMs)return '';
    const key=meterKey==='session'?'cur':'week';
    const historyRows=readUsageHistory(slotId);
    let list=[];
    let modelTag='';
    const targetModel=modelCtx?.model ? lockKey(modelCtx.model) : '';
    const targetTier=normalizeThinkingTier(modelCtx?.thinking);
    let fellBackFromModel=false;
    if(targetModel){
      const byModel=[];
      for(const row of historyRows){
        const point=row[key];
        if(!point||point.reset||!(point.delta>0)||point.delta>MAX_SINGLE_TURN_DELTA_PCT)continue;
        if(lockKey(row.model)!==targetModel)continue;
        if(normalizeThinkingTier(row.thinking)!==targetTier)continue;
        byModel.push(point.delta);
      }
      if(byModel.length>=MIN_BURN_SAMPLES){
        list=byModel.slice(-MAX_BURN_SAMPLES);
        modelTag=[lockLabel(modelCtx.model),displayTier(targetTier)].filter(Boolean).join(' ');
      } else {
        fellBackFromModel=true;
      }
    }
    if(list.length<MIN_BURN_SAMPLES){
      const same=end=>Number.isFinite(end)&&Math.abs(end-resetAtMs)<SAME_WINDOW_TOLERANCE_MS;
      list=same(bucket?.resetAt)?bucket.samples.slice():[];
      // 同槽位的历史增量也可补足跨标签或重载后缺失的样本，不合并重复观测。
      if(list.length<MIN_BURN_SAMPLES){
        const recovered=[];
        for(const row of historyRows){
          const point=row[key];
          if(point?.reset)recovered.length=0;
          if(point&&!point.reset&&same(point.end)&&point.delta>0&&point.delta<=MAX_SINGLE_TURN_DELTA_PCT)
            recovered.push(point.delta);
        }
        if(recovered.length>list.length)list=recovered.slice(-MAX_BURN_SAMPLES);
      }
    }
    if(list.length<MIN_BURN_SAMPLES)return '';
    let trimmed = list;
    if (list.length >= 4) {
      list.sort((a, b) => a - b);
      trimmed = list.slice(1, -1);
    }
    const rawAvg = trimmed.reduce((sum, val) => sum + val, 0) / trimmed.length;
    if (!Number.isFinite(rawAvg) || rawAvg <= 0) return '';

    const avgLabel = Number(rawAvg.toFixed(1));
    const remainingPct = clamp(100 - currentUsedPct, 0, 100);
    const remainingTurns = remainingPct <= 0 ? 0 : Math.floor(remainingPct / rawAvg);
    if(brief) return translate('ui0TurnsLeft', remainingTurns);
    const count = list.length;

    const fallbackLabel = fellBackFromModel
      ? [lockLabel(modelCtx.model), displayTier(targetTier)].filter(Boolean).join(' ') + (' · '+translate('uiTooFewSamplesUsingWindow'))
      : '';
    return [modelTag || fallbackLabel, translate('ui0turn12Samples', avgLabel, translate('ui0TurnsLeft', remainingTurns), count)].filter(Boolean).join(' ');








  }

  /** 当前槽位底部胶囊悬停估算文本。 */
  function formatBurnEstimateLine(meterKey, currentUsedPct, resetAtMs, nowMs, modelCtx=null) {
    return formatSlotBurnEstimate(currentSlot, meterKey, currentUsedPct, resetAtMs, nowMs, false, modelCtx || getActiveModelForEstimate());
  }

  /** 切模型或档位后仅原地刷新底栏估算文本与悬停说明，不重播动画、不发网络请求。 */
  function refreshBarBurnEstimates() {
    if (!meterMap.size) return;
    const nowMs = Date.now();
    const activeModel = getActiveModelForEstimate();
    const meta = {
      session: [usageState.cur, usageState.curResetAt, usageState.curReset],
      weekly: [usageState.week, usageState.weekResetAt, usageState.weekReset],
    };
    for (const [meterKey, meter] of meterMap.entries()) {
      const entry = meta[meterKey];
      if (!entry) continue;
      const [rawPct, resetAt, resetText] = entry;
      const numericPct = parsePercentNumber(rawPct);
      if (!Number.isFinite(numericPct)) continue;
      if (meter.estimate) {
        const brief = formatSlotBurnEstimate(currentSlot, meterKey, numericPct, resetAt, nowMs, true, activeModel);
        meter.estimate.textContent = brief;
        meter.estimate.hidden = !brief;
      }
      meter.capsule.title = [
        translate(meterKey) + ': ' + formatQuotaText(rawPct),
        resetText,
        formatBurnEstimateLine(meterKey, numericPct, resetAt, nowMs, activeModel),
        buildMetaTooltip(),
        historyTip(meterKey === 'weekly' ? 'week' : 'cur'),
      ]
        .filter(Boolean)
        .join('\n');
    }
  }

  /** 根据实际已用百分比返回四档语义色标（与已用/剩余显示口径解耦，始终真实反映额度健康度）。 */
  function getQuotaTone(usedPercent) {
    if (usedPercent == null || !Number.isFinite(usedPercent)) return 'none';
    if (usedPercent >= 100) return 'full';
    const remaining = 100 - usedPercent;
    if (remaining <= LOW_REMAINING_THRESHOLD) return 'low';
    if (remaining <= MODERATE_REMAINING_THRESHOLD) return 'mid';
    return 'ok';
  }

  /** 计算某次更新在同重置窗口内产生的正向用量增量（百分比点数）。 */
  function computeUsageDelta(previous, currentPct, resetAt, isLiveUpdate, nowMs) {
    if (
      !isLiveUpdate ||
      !previous ||
      !Number.isFinite(currentPct) ||
      !Number.isFinite(previous.pct) ||
      !Number.isFinite(resetAt) ||
      !Number.isFinite(previous.resetAt) ||
      previous.resetAt <= nowMs ||
      resetAt <= nowMs ||
      Math.abs(resetAt - previous.resetAt) >= SAME_WINDOW_TOLERANCE_MS
    ) {
      return 0;
    }
    return currentPct - previous.pct;
  }

  /** 清理某个胶囊正在执行的水位动效、数字滚动与原位徽章定时器 */

  function syncDisplayMode() {
    for(const meter of meterMap.values()) {
      stopInlineDelta(meter);
      paintMeter(meter,meter.value,false);
      if(meter.capsule.title)meter.capsule.title=[
        translate(meter.key)+': '+formatQuotaText(meter.value),
        ...meter.capsule.title.split('\n').slice(1)
      ].join('\n');
    }
  }

  function stopInlineDelta(meter) {
    cancelAnimationFrame(meter.frame);
    clearTimeout(meter.badgeTimer);
    meter.animating=false;
    meter.fill.classList.remove('tracing');
    meter.capsule.classList.remove('has-delta','leaving');
    meter.deltaBadge.textContent='';
  }

  function displayDigits(meter, value, next=value, fraction=0) {
    const from = String(Math.round(value)).padStart(3);
    const to = String(Math.round(next)).padStart(3);
    const direction=Math.sign(next-value);
    for(let i=0;i<3;i++) {
      const {face,incoming}=meter.digits[i];
      if(face.textContent!==from[i]) face.textContent=from[i];
      const moving=from[i]!==to[i] && fraction>0;
      if(!moving) {
        if(!incoming.hidden) {
          incoming.hidden=true;
          face.style.removeProperty('transform');
        }
        continue;
      }
      incoming.hidden=false;
      if(incoming.textContent!==to[i]) incoming.textContent=to[i];
      face.style.transform='translateY('+(-direction*fraction*100)+'%)';
      incoming.style.transform='translateY('+(direction*(1-fraction)*100)+'%)';
    }
    meter.shownValue=value;
  }

  function applyHostCapsuleTheme() {
    if (hostElement) {
      const theme = VALID_CAPSULE_THEMES.includes(preferences.capsuleTheme)
        ? preferences.capsuleTheme
        : 'native';
      hostElement.setAttribute('data-capsule-theme', theme);
      hostElement.dataset.avatarFrame = preferences.avatarFrame;
    }
    syncChartAppearance();
    applyProGlowVars();
    syncInputSurface();
  }

  /**
   * 更新单颗整颗水位胶囊的填充宽度、窄羽化边缘态、口径前缀、数字滚动与克制警示色。
   * param {boolean} [animateRoll=false]
   */
  function paintMeter(meter, usedPercent, animateRoll = false) {
    const safeUsed = clamp(usedPercent, 0, 100);
    const remaining = 100 - safeUsed;
    const shownPercent = getDisplayPercent(safeUsed);
    const tone = getQuotaTone(safeUsed);

    meter.capsule.setAttribute('data-tone', tone);
    meter.capsule.classList.toggle('is-full', safeUsed >= 100);
    meter.capsule.classList.toggle('is-low', safeUsed < 100 && remaining <= LOW_REMAINING_THRESHOLD);
    meter.fill.style.width = shownPercent + '%';
    meter.fill.classList.toggle('is-edge-full', shownPercent >= 99.5);

    const prefixWord = translate(isRemainingMode() ? 'remainingWord' : 'usedWord');
    meter.pctPrefix.textContent = prefixWord;
    meter.pct.setAttribute('aria-label', formatQuotaText(safeUsed));
    if (!animateRoll) displayDigits(meter,Math.round(shownPercent));
  }


  function playInlineDeltaAnimation(meter, fromUsedPct, toUsedPct, isPreview=false) {
    stopInlineDelta(meter);
    const start=getDisplayPercent(fromUsedPct);
    const end=getDisplayPercent(toUsedPct);
    const diff=Number((end-start).toFixed(2));
    if(!diff) return paintMeter(meter,meter.value);
    const {barMs,pauseMs,collapseMs,digitMs,badgeMs}=preferences;
    const damage=preferences.deltaStyle==='damage';
    const reduced=prefersReducedMotion();
    const first=Math.round(start),last=Math.round(end);
    const count=Math.abs(last-first),dir=Math.sign(last-first);
    const rollStep=n=>n>10?Math.min(digitMs,1700/n):digitMs;
    const stepMs=rollStep(count);
    const traceEnd=barMs+pauseMs+collapseMs;
    const endMs=reduced ? 0 : Math.max(traceEnd,count*stepMs);
    const started=performance.now();
    const ease=x=>x*x*(3-2*x);
    paintMeter(meter,toUsedPct,!reduced);
    meter.animating=true;
    const loss=damage && diff<0;
    meter.fill.classList.toggle('damage',damage);
    meter.deltaBadge.classList.toggle('is-loss',loss);
    meter.capsule.classList.add('has-delta');
    meter.deltaBadge.textContent=(diff>0?'+':'')+diff+'%';
    let animationDone=reduced, badgeDone=false;
    function finish() {
      if(!animationDone || !badgeDone) return;
      const target=getDisplayPercent(meter.value);
      if(!isPreview || reduced || target===end) {
        meter.animating=false;
        if(isPreview) paintMeter(meter,meter.value);
        return;
      }
      // Return once, without another badge or damage trail.
      const backStart=performance.now();
      const distance=Math.abs(Math.round(target)-last);
      const direction=Math.sign(Math.round(target)-last);
      const backStep=rollStep(distance);
      paintMeter(meter,meter.value,true);
      function restore(now) {
        const elapsed=Math.max(0,now-backStart);
        const width=end+(target-end)*ease(Math.min(1,elapsed/barMs));
        meter.fill.style.width=width+'%';
        meter.fill.classList.toggle('is-edge-full',width>=99.5);
        const tick=elapsed/backStep, i=Math.floor(tick);
        if(i<distance) {
          const n=last+i*direction;
          displayDigits(meter,n,n+direction,ease(clamp((tick-i-.22)/.68,0,1)));
        } else displayDigits(meter,Math.round(target));
        if(elapsed<Math.max(barMs,distance*backStep)) meter.frame=requestAnimationFrame(restore);
        else {meter.animating=false;paintMeter(meter,meter.value)}
      }
      restore(backStart);
    }
    function clearBadge() {
      meter.capsule.classList.remove('has-delta','leaving');
      meter.deltaBadge.textContent='';
      badgeDone=true;
      finish();
    }
    meter.badgeTimer=setTimeout(()=>{
      if(reduced) return clearBadge();
      meter.capsule.classList.add('leaving');
      meter.badgeTimer=setTimeout(clearBadge,150);
    },badgeMs+(reduced?0:150));
    function frame(now) {
      const elapsed=Math.max(0,now-started);
      const progress=ease(Math.min(1,elapsed/barMs));
      const front=start+diff*progress;
      // One painted surface. The shared stop moves toward the final edge from either direction.
      const closing=ease(clamp((elapsed-barMs-pauseMs)/collapseMs,0,1));
      const trail=start+diff*closing;
      const extent=Math.max(trail,front);
      const boundary=Math.min(trail,front);
      const tracing=elapsed<traceEnd && extent>boundary;
      meter.fill.style.width=extent+'%';
      meter.fill.classList.toggle('is-edge-full',extent>=99.5);
      meter.fill.classList.toggle('tracing',tracing);
      if(tracing){
        meter.fill.style.setProperty('--join',100*boundary/extent+'%');
        meter.fill.style.setProperty('--strength',100*(1-closing)+'%');
      }
      const tick=elapsed/stepMs;
      const index=Math.floor(tick);
      if(index<count) {
        const value=first+index*dir;
        displayDigits(meter,value,value+dir,ease(clamp((tick-index-.22)/.68,0,1)));
      } else if(meter.shownValue!==last) displayDigits(meter,last);
      if(elapsed<endMs) meter.frame=requestAnimationFrame(frame);
      else {
        animationDone=true;
        finish();
      }
    }
    if(!reduced) frame(started);
  }


  /**
   * 试播/调试接口：严格遵循当前口径（已用口径演 +6%/+3% 涨额，剩余口径演 -6%/-3% 游戏扣血条）。
   * param {number} [deltaCur=6]
   * param {number} [deltaWeek=3]
   */
  function testDelta(deltaCur = 6, deltaWeek = 3) {
    if (!meterMap.size && capsulesContainer) {
      capsulesContainer.replaceChildren();
      for (const [meterKey, seedPct] of [
        ['session', 24],
        ['weekly', 12],
      ]) {
        const seededMeter = createCapsuleMeter(meterKey);
        seededMeter.value = seedPct;
        seededMeter.label.textContent = translate(meterKey);
        seededMeter.reset.textContent = meterKey === 'session' ? '↻ 3h 20m' : '↻ 4d 12h';
        capsulesContainer.appendChild(seededMeter.capsule);
        meterMap.set(meterKey, seededMeter);
        paintMeter(seededMeter, seedPct, false);
      }
    }

    for (const [meterKey, deltaValue] of [
      ['session', deltaCur],
      ['weekly', deltaWeek],
    ]) {
      const meter = meterMap.get(meterKey);
      if (!meter || !Number.isFinite(deltaValue) || deltaValue <= 0 || deltaValue > 100) {
        continue;
      }
      const fromPct = Math.min(meter.value, 100 - deltaValue);
      playInlineDeltaAnimation(meter, fromPct, fromPct + deltaValue, true);
    }
  }

  /** 构造底部单颗整颗水位胶囊节点（水位层 + 局部裁剪增量/残影层 + 前景内容层） */
  function createCapsuleMeter(meterKey) {
    const capsule = createElement('button', 'gmh-capsule gmh-capsule-' + meterKey);
    bindHistoryTrigger(capsule,meterKey==='weekly'?'week':'cur');

    const fill = createElement('div', 'gmh-fill');
    fill.setAttribute('aria-hidden', 'true');


    const content = createElement('div', 'gmh-capsule-content');
    const label = createElement('span', 'gmh-label');

    const pct = createElement('span', 'gmh-pct');
    const pctPrefix = createElement('span', 'gmh-pct-prefix');
    const numRoll = createElement('span', 'gmh-num-roll');
    numRoll.setAttribute('aria-hidden','true');
    const digits=Array.from({length:3},()=>{
      const slot=createElement('span','gmh-digit');
      const face=createElement('span','');
      const incoming=createElement('span','');
      incoming.hidden=true;
      slot.append(face,incoming);
      numRoll.appendChild(slot);
      return {face,incoming};
    });
    numRoll.appendChild(createElement('span','gmh-unit','%'));
    pct.append(pctPrefix,numRoll);
    const tail = createElement('span', 'gmh-tail');
    const reset = createElement('span', 'gmh-reset');
    const deltaBadge = createElement('span', 'gmh-delta-badge');
    deltaBadge.setAttribute('aria-live', 'polite');
    tail.append(reset, deltaBadge);

    content.append(label, pct, tail);
    const estimate=meterKey==='session'?createElement('span','gmh-turn-estimate'):null;
    if(estimate)pct.after(estimate);
    capsule.append(fill,content);

    return {
      key: meterKey,estimate,
      capsule,
      fill,

      label,
      pct,
      pctPrefix,
      digits,
      reset,
      deltaBadge,
      value: 0,
      shownValue: null,
      animating: false,
      frame:0, badgeTimer:0,
    };
  }

  /** 构建悬浮提示的更新来源元数据 */
  function buildMetaTooltip() {
    const parts = [];
    if (!usageState.at && usageState.updated) parts.push(usageState.updated);
    if (usageState.at) {
      parts.push(
        translate('seen') +
          ' ' +
          formatClockTime(usageState.at) +
          (usageState.source ? ' (' + usageState.source + ')' : '')
      );
    }
    return parts.join(' · ');
  }

  /** 清理按钮上正在播放的刷新完成波纹定时器并还原刷新图标 */
  function syncGuardTooltip(btn){
    const update=()=>{
      if(btn.hasAttribute('data-refresh-error') && throttleEnd()>Date.now()){
        btn.title=refreshGuardMessage();
        btn.setAttribute('aria-label',(translate('uiRefresh')+ ' · ')+btn.title);
      }
    };
    btn.addEventListener('pointerenter',update);
    btn.addEventListener('focus',update);
  }
  function showRefreshError(btn,message){
    if(!btn)return;
    clearButtonRefreshRipple(btn,17);
    btn.classList.remove('is-spinning');
    btn.setAttribute('aria-busy','false');
    btn.setAttribute('data-refresh-error','1');
    btn.title=message;btn.setAttribute('aria-label',(translate('uiRefresh')+ ' · ')+message);
    btn.replaceChildren(createIconSvg('close',18));
    const hold=throttleEnd()-Date.now();
    refreshRippleTimers.set(btn,setTimeout(()=>{
      if(btn===btnRefresh)refreshErrors.delete(currentSlot);
      clearButtonRefreshRipple(btn,btn===btnRefresh?17:16);
    },hold>0?hold:45000));
  }
  function clearButtonRefreshRipple(btn, iconSize) {
    if (!btn) return;
    if (refreshRippleTimers.has(btn)) {
      clearTimeout(refreshRippleTimers.get(btn));
      refreshRippleTimers.delete(btn);
    }
    btn.classList.remove('is-rippling');
    btn.removeAttribute('data-refresh-state');
    if (btn.hasAttribute('data-refresh-error')||btn.querySelector('.gmh-svg-check')) {
      btn.removeAttribute('data-refresh-error');
      btn.title=btn===btnRefresh?translate('refreshTitle'):(translate('uiRefreshVisibleAccounts'));
      btn.setAttribute('aria-label',btn.title);
      btn.replaceChildren(createIconSvg('refresh', iconSize));
    }
  }

  /** 刷新完成瞬间反馈：原位触发一圈向外柔和扩散并淡出的圆形波纹 + 短暂清爽勾选轻提示，随后丝滑恢复刷新图标。 */
  function triggerRefreshCompleteRipple(btn, iconSize, restoreTitleFn) {
    if (!btn) return;
    clearButtonRefreshRipple(btn, iconSize);
    btn.classList.remove('is-spinning');
    btn.setAttribute('aria-busy', 'false');

    if (prefersReducedMotion()) {
      btn.replaceChildren(createIconSvg('refresh', iconSize));
      const baseTitle = restoreTitleFn();
      btn.title = baseTitle;
      return;
    }

    btn.replaceChildren(createIconSvg('check', iconSize));
    btn.classList.add('is-rippling');
    btn.setAttribute('data-refresh-state', 'done');
    btn.title = (translate('uiRefreshed'));

    const timerId = setTimeout(() => {
      refreshRippleTimers.delete(btn);
      btn.classList.remove('is-rippling');
      btn.removeAttribute('data-refresh-state');
      btn.replaceChildren(createIconSvg('refresh', iconSize));
      btn.title = restoreTitleFn();
    }, REFRESH_RIPPLE_HOLD_MS);
    refreshRippleTimers.set(btn, timerId);
  }

  /** 设置底部刷新按钮极速旋转态与完成波纹反馈 */
  function setRefreshingVisual(isBusy) {
    if (!btnRefresh) return;
    if (isBusy) {
      clearButtonRefreshRipple(btnRefresh, 17);
      btnRefresh.classList.add('is-spinning');
      btnRefresh.setAttribute('aria-busy', 'true');
      return;
    }
    const wasSpinning = btnRefresh.classList.contains('is-spinning');
    btnRefresh.classList.remove('is-spinning');
    btnRefresh.setAttribute('aria-busy', 'false');
    if (wasSpinning) {
      triggerRefreshCompleteRipple(btnRefresh, 17, () =>
        translate('refreshTitle') +
        (usageState.at ? ' (' + translate('seen') + ' ' + formatClockTime(usageState.at) + ')' : '')
      );
    }
  }

  /**
   * 渲染底部双胶囊进度条（并同步更新已打开的账号面板）。
   * param {boolean} [isLiveUpdate=false]
   */

  function renderBar(isLiveUpdate = false) {
    if (!capsulesContainer) return;
    usageState.lang = detectLang();

    if (btnRefresh && !btnRefresh.hasAttribute("data-refresh-error") && !btnRefresh.classList.contains('is-rippling')) {
      btnRefresh.title =
        translate('refreshTitle') +
        (usageState.at ? ' (' + translate('seen') + ' ' + formatClockTime(usageState.at) + ')' : '');
      btnRefresh.setAttribute('aria-label', translate('refreshTitle'));
    }

    if (usageState.cur == null) {

      if (!meterMap.size) {
        capsulesContainer.replaceChildren(createElement('div', 'gmh-loading', translate('loading')));
      }
      return;
    }

    // 首次从加载态切换为双胶囊时清空占位文字
    if (!meterMap.size) capsulesContainer.replaceChildren();

    const nowMs = Date.now();
    const entries = [
      ['session', usageState.cur, usageState.curResetAt, usageState.curReset],
      ['weekly', usageState.week, usageState.weekResetAt, usageState.weekReset],
    ];

    for (const [meterKey, rawPct, resetAt, resetText] of entries) {
      let meter = meterMap.get(meterKey);
      const numericPct = parsePercentNumber(rawPct);
      const hideThis = meterKey === 'weekly' && preferences.hideWeekly === true;

      if (numericPct == null) {
        if (meter) {
          stopInlineDelta(meter);
          meter.capsule.remove();
          meterMap.delete(meterKey);
        }
        renderedSnapshot[meterKey] = null;
        continue;
      }

      const previous = renderedSnapshot[meterKey];
      const delta = computeUsageDelta(previous, numericPct, resetAt, isLiveUpdate, nowMs);
      renderedSnapshot[meterKey] = { pct: numericPct, resetAt };
      syncBurnWindowAndRecord(meterKey, isLiveUpdate ? delta : 0, resetAt, nowMs);

      // 隐藏每周胶囊时仅移除前台显示，后台快照与导出统计继续照常更新。
      if (hideThis) {
        if (meter) {
          stopInlineDelta(meter);
          meter.capsule.remove();
          meterMap.delete(meterKey);
        }
        continue;
      }

      if (!meter) {
        meter = createCapsuleMeter(meterKey);
        capsulesContainer.appendChild(meter.capsule);
        meterMap.set(meterKey, meter);
      }

      meter.value = numericPct;
      meter.label.textContent = translate(meterKey);
      if(meter.estimate){
        const brief=formatSlotBurnEstimate(currentSlot,meterKey,numericPct,resetAt,nowMs,true,getActiveModelForEstimate());
        meter.estimate.textContent=brief;
        meter.estimate.hidden=!brief;
      }
      meter.reset.textContent = formatCountdown(resetAt, resetText) || '';
      meter.capsule.title = [
        translate(meterKey) + ': ' + formatQuotaText(rawPct),
        resetText,
        formatBurnEstimateLine(meterKey, numericPct, resetAt, nowMs, getActiveModelForEstimate()),
        buildMetaTooltip(),
        historyTip(meterKey==='weekly'?'week':'cur'),
      ]
        .filter(Boolean)
        .join('\n');

      if (delta !== 0) {
        playInlineDeltaAnimation(meter, previous.pct, numericPct, false);
      } else if (
        !meter.animating ||
        !previous ||
        previous.pct !== numericPct ||
        Math.abs((previous.resetAt || 0) - (resetAt || 0)) >= SAME_WINDOW_TOLERANCE_MS
      ) {
        stopInlineDelta(meter);
        paintMeter(meter, numericPct, false);
      }
    }


    if (isPopoverOpen && !isManageMode) renderUnifiedPanel();
  }

  // 模块七：统一账号与额度浮层（纯 SVG 顶栏、胶囊/圆环进度、周重置常驻与悬停详情、设置）

  /** 显示或清空浮层顶部提示消息 */
  function setPopoverNotice(text) {
    if (!popoverNoticeEl) return;
    popoverNoticeEl.textContent = text || '';
    popoverNoticeEl.hidden = !text;
  }

  /** 同步顶栏纯 SVG 图标按钮的图标形态、激活色与无障碍悬停提示 */
  function syncPopoverHeaderState() {
    syncCurrentSlotColor();
    if (btnAccounts) btnAccounts.setAttribute('aria-expanded', String(isPopoverOpen && !historyView));
    for (const trigger of [meterMap.get('session')?.capsule,meterMap.get('weekly')?.capsule]) {
      trigger?.setAttribute('aria-expanded',String(isPopoverOpen && !!historyView && trigger===activeTriggerBtn));
    }
    if (popoverTitleEl) {
      popoverTitleEl.textContent = isManageMode ? (translate('uiSettings')) : historyView ? historyTitle(historyView) : (translate('uiAccountsLimits'));
      if(isManageMode) popoverTitleEl.append(createElement('small','gmh-version',VERSION));
      if(historyView) {
        const slotBadge = createElement('span', 'gmh-title-slot-badge');
        slotBadge.style.setProperty('--slot-color', historySlotColor(currentSlot));
        const bar = createElement('span', 'gmh-title-slot-bar');
        bar.setAttribute('aria-hidden', 'true');
        slotBadge.append(bar, document.createTextNode(displaySlot(currentSlot)));
        popoverTitleEl.append(slotBadge);
      }
      if (privacyGuardEnabled) {
        const pgBadge = createElement('span', 'gmh-privacy-badge');
        pgBadge.title = 'Privacy Guard';
        pgBadge.setAttribute('aria-label', 'Privacy Guard');
        popoverTitleEl.append(pgBadge);
      }
    }
    if (popoverModeBtn) {
      const rem = isRemainingMode();
      const modeTip = rem
        ? (translate('uiRemainingShowUsed'))
        : (translate('uiUsedShowRemaining'));
      if(popoverModeBtn.dataset.mode!==preferences.displayMode)popoverModeBtn.replaceChildren(createModeIconSvg(preferences.displayMode,17));
      popoverModeBtn.setAttribute('data-mode', preferences.displayMode);
      popoverModeBtn.classList.toggle('is-alt', rem);
      popoverModeBtn.setAttribute('aria-pressed', String(rem));
      popoverModeBtn.title = modeTip;
      popoverModeBtn.setAttribute('aria-label', modeTip);
    }
    if (popoverRefreshBtn) {
      popoverRefreshBtn.hidden = isManageMode || !!historyView;
    }
    if (popoverManageBtn) {
      const manageTip = isManageMode ? (translate('uiBackToAccounts')) : (translate('uiSettings'));
      popoverManageBtn.classList.toggle('is-active', isManageMode);
      popoverManageBtn.setAttribute('aria-pressed', String(isManageMode));
      popoverManageBtn.title = manageTip;
      popoverManageBtn.setAttribute('aria-label', manageTip);
    }
    if (isManageMode && popoverBodyEl) {
      for (const btn of popoverBodyEl.querySelectorAll('button[data-display-mode]')) {
        const active = btn.getAttribute('data-display-mode') === preferences.displayMode;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
      }
    }
  }

  /** 立即收起浮层面板并复位管理态（兼容原生 Popover API 与降级 class） */
  let dropdownSerial = 0;
  let activeDropdown = null;

  function closeActiveDropdown(restoreFocus = false) {
    if (!activeDropdown) return;
    const current = activeDropdown;
    activeDropdown = null;
    if (typeof current.menu.hidePopover === 'function') {
      try {
        if (current.menu.matches(':popover-open')) current.menu.hidePopover();
      } catch (_) {
        // 降级隐藏
      }
    }
    current.menu.hidden = true;
    current.menu.remove();
    current.trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus && current.trigger.isConnected) {
      current.trigger.focus({ preventScroll: true });
    }
  }

  function createCustomDropdown({ className = '', ariaLabel = '', dataset = {}, options = [], value = '', onChange } = {}) {
    const id = 'gmh-dd-menu-' + (++dropdownSerial);
    const trigger = createElement('button', ('gmh-dropdown-trigger ' + className).trim());
    trigger.type = 'button';
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.setAttribute('aria-controls', id);
    if (ariaLabel) trigger.setAttribute('aria-label', ariaLabel);
    for (const [k, v] of Object.entries(dataset || {})) trigger.dataset[k] = String(v);

    const labelEl = createElement('span', 'gmh-dropdown-label');
    const caretEl = createElement('span', 'gmh-dropdown-caret');
    caretEl.setAttribute('aria-hidden', 'true');
    const caretSvg = createSvgElement('svg', {
      viewBox: '0 0 12 12',
      width: 12,
      height: 12,
      fill: 'none',
      stroke: 'currentColor',
      'stroke-width': 1.6,
      'stroke-linecap': 'round',
      'stroke-linejoin': 'round',
    });
    caretSvg.append(createSvgElement('path', { d: 'M3 4.5l3 3 3-3' }));
    caretEl.append(caretSvg);
    trigger.append(labelEl, caretEl);

    const menu = createElement('div', 'gmh-dropdown-menu');
    menu.id = id;
    menu.setAttribute('role', 'listbox');
    menu.setAttribute('popover', 'manual');
    if (ariaLabel) menu.setAttribute('aria-label', ariaLabel);
    menu.hidden = true;

    let currentOptions = [];
    let currentValue = String(value ?? '');

    function syncLabel() {
      const matched = currentOptions.find((o) => String(o.value) === currentValue);
      labelEl.textContent = matched ? matched.label : (currentOptions[0]?.label || '');
      if (matched && matched.lang) labelEl.lang = matched.lang;
      else labelEl.removeAttribute('lang');
    }

    function renderOptions() {
      menu.replaceChildren();
      for (const opt of currentOptions) {
        const optVal = String(opt.value);
        const btn = createElement('button', 'gmh-dropdown-opt');
        btn.type = 'button';
        btn.setAttribute('role', 'option');
        btn.dataset.value = optVal;
        const selected = optVal === currentValue;
        btn.classList.toggle('is-active', selected);
        btn.setAttribute('aria-selected', String(selected));
        if (opt.lang) btn.lang = opt.lang;
        const txt = createElement('span', 'gmh-dropdown-opt-text', opt.label);
        const checkWrap = createElement('span', 'gmh-dropdown-check');
        checkWrap.setAttribute('aria-hidden', 'true');
        const checkSvg = createSvgElement('svg', {
          viewBox: '0 0 13 13',
          width: 13,
          height: 13,
          fill: 'none',
          stroke: 'currentColor',
          'stroke-width': 1.8,
          'stroke-linecap': 'round',
          'stroke-linejoin': 'round',
        });
        checkSvg.append(createSvgElement('path', { d: 'M2.5 7l3 3 5.5-6' }));
        checkWrap.append(checkSvg);
        btn.append(txt, checkWrap);
        btn.addEventListener('click', (event) => {
          event.stopPropagation();
          const prev = currentValue;
          currentValue = optVal;
          syncLabel();
          renderOptions();
          closeActiveDropdown(true);
          if (typeof onChange === 'function' && (optVal !== prev || opt.value === '')) {
            onChange(optVal);
          }
        });
        menu.appendChild(btn);
      }
    }

    function positionMenu() {
      const rect = trigger.getBoundingClientRect();
      const vw = window.innerWidth || document.documentElement.clientWidth || 1024;
      const vh = window.innerHeight || document.documentElement.clientHeight || 768;
      const width = Math.min(Math.max(rect.width, 172), Math.min(320, vw - 16));
      menu.style.width = width + 'px';
      const maxH = 260;
      const spaceBelow = vh - rect.bottom - 10;
      const spaceAbove = rect.top - 10;
      const flipUp = spaceBelow < Math.min(180, maxH) && spaceAbove > spaceBelow;
      const avail = Math.max(96, Math.min(maxH, flipUp ? spaceAbove : spaceBelow));
      menu.style.maxHeight = avail + 'px';
      const left = Math.min(Math.max(8, rect.left), Math.max(8, vw - width - 8));
      menu.style.left = left + 'px';
      if (flipUp) {
        menu.style.top = 'auto';
        menu.style.bottom = Math.max(8, vh - rect.top + 6) + 'px';
      } else {
        menu.style.bottom = 'auto';
        menu.style.top = Math.min(vh - 8, rect.bottom + 6) + 'px';
      }
    }

    function openMenu(focusEdge = 'active') {
      if (activeDropdown && activeDropdown.trigger === trigger) {
        closeActiveDropdown(false);
        return;
      }
      closeActiveDropdown(false);
      renderOptions();
      const mountParent = shadowRootRef || document.body;
      menu.hidden = false;
      mountParent.appendChild(menu);
      if (typeof menu.showPopover === 'function') {
        try {
          if (!menu.matches(':popover-open')) menu.showPopover();
        } catch (_) {
          // 降级使用普通 fixed 浮层
        }
      }
      positionMenu();
      trigger.setAttribute('aria-expanded', 'true');
      activeDropdown = { trigger, menu };
      const opts = Array.from(menu.querySelectorAll('.gmh-dropdown-opt'));
      const targetBtn =
        focusEdge === 'last'
          ? opts[opts.length - 1]
          : focusEdge === 'first'
            ? opts[0]
            : opts.find((b) => b.classList.contains('is-active')) || opts[0];
      targetBtn?.focus({ preventScroll: true });
      targetBtn?.scrollIntoView?.({ block: 'nearest' });
    }

    trigger.addEventListener('click', (event) => {
      event.stopPropagation();
      openMenu('active');
    });

    trigger.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        openMenu('active');
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        openMenu('last');
      } else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        openMenu('active');
      }
    });

    menu.addEventListener('keydown', (event) => {
      const opts = Array.from(menu.querySelectorAll('.gmh-dropdown-opt'));
      if (!opts.length) return;
      const idx = opts.indexOf(shadowRootRef?.activeElement || document.activeElement);
      if (event.key === 'ArrowDown') {
        event.preventDefault();
        const next = opts[(idx + 1) % opts.length];
        next.focus({ preventScroll: true });
        next.scrollIntoView?.({ block: 'nearest' });
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        const next = opts[(idx - 1 + opts.length) % opts.length];
        next.focus({ preventScroll: true });
        next.scrollIntoView?.({ block: 'nearest' });
      } else if (event.key === 'Home') {
        event.preventDefault();
        opts[0].focus({ preventScroll: true });
        opts[0].scrollIntoView?.({ block: 'nearest' });
      } else if (event.key === 'End') {
        event.preventDefault();
        opts[opts.length - 1].focus({ preventScroll: true });
        opts[opts.length - 1].scrollIntoView?.({ block: 'nearest' });
      } else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeActiveDropdown(true);
      } else if (event.key === 'Tab') {
        closeActiveDropdown(false);
      }
    });

    const apiSetOptions = (nextOptions, nextValue) => {
      currentOptions = Array.isArray(nextOptions) ? nextOptions : [];
      if (nextValue !== undefined) currentValue = String(nextValue ?? '');
      syncLabel();
      if (activeDropdown && activeDropdown.trigger === trigger) {
        renderOptions();
        positionMenu();
      }
    };

    Object.defineProperty(trigger, 'value', {
      get: () => currentValue,
      set: (v) => {
        currentValue = String(v ?? '');
        syncLabel();
        if (activeDropdown && activeDropdown.trigger === trigger) renderOptions();
      },
      configurable: true,
    });
    trigger.setOptions = apiSetOptions;
    trigger.open = openMenu;
    trigger.close = (restoreFocus = false) => {
      if (activeDropdown && activeDropdown.trigger === trigger) closeActiveDropdown(restoreFocus);
    };
    apiSetOptions(options, currentValue);
    return trigger;
  }

  function closePopover() {
    closeActiveDropdown(false);
    if (!popoverEl || popoverEl.hidden) return;
    if (typeof popoverEl.hidePopover === 'function') {
      try {
        if (popoverEl.matches(':popover-open')) popoverEl.hidePopover();
      } catch (_) {
        // 忽略状态不一致异常
      }
    }
    popoverEl.classList.remove('is-open', 'is-chart-expanded');
    popoverEl.style.height = '';
    popoverEl.hidden = true;
    isPopoverOpen = false;
    isManageMode = false;
    historyView=null; expandedSlot=null;
    popoverBodyEl?.replaceChildren();
    activeTriggerBtn = null;
    syncPopoverHeaderState();
  }

  /** 基于触发按钮与 visualViewport 定位浮层，避免遮挡输入框或越界 */
  function positionPopover() {
    if (!popoverEl || popoverEl.hidden) return;
    const view=window.visualViewport;
    const vw=view?.width??innerWidth, vh=view?.height??innerHeight;
    const pad=Math.min(12,vw/12,vh/12);
    const x=(view?.offsetLeft||0)+pad, y=(view?.offsetTop||0)+pad;
    const right=x+vw-2*pad, bottom=y+vh-2*pad;
    const expandedChart = !!historyView && popoverEl.classList.contains('is-chart-expanded');
    const width=Math.min(historyView?(expandedChart?680:412):420,right-x);
    const rect=(activeTriggerBtn||btnRefresh)?.getBoundingClientRect();
    let anchorTop=rect?.top??bottom;
    if (historyView && markedSurface?.isConnected) {
      const input=markedSurface.getBoundingClientRect();
      if(input.bottom<=anchorTop+3 && anchorTop-input.bottom<80 && input.top-y>=200) anchorTop=input.top;
    }
    const above=clamp(anchorTop-10,y,bottom);
    const below=clamp((rect?.bottom??bottom)+10,y,bottom);
    const up=historyView ? above-y>=180 || above-y>=bottom-below : above-y>=Math.min(300,vh*.55)||above-y>=bottom-below;
    const room=up?above-y:bottom-below;
    const height=Math.min(historyView?(expandedChart?560:476):560,Math.floor(room));
    if(historyView) {
      const chart=popoverBodyEl.querySelector('.gmh-history-plot svg');
      if(chart) chart.style.maxHeight=(expandedChart?clamp(height-200,180,290):clamp(height-175,110,215))+'px';
    }
    popoverEl.classList.toggle('is-short',height<180);
    Object.assign(popoverEl.style,{
      left:clamp((rect?.right??right)-width,x,right-width)+'px',
      width:width+'px',
      height:historyView?height+'px':'',
      maxHeight:height+'px',
      top:up?'auto':below+'px',bottom:up?(innerHeight-above)+'px':'auto',
      padding:height<60?'0':''
    });
  }

  /** 读取账号池全部槽位的当前快照 */
  function getPoolSnapshots() {
    return preferences.accountPool.map((slotId) => {
      const data = canonicalSlot(slotId) === canonicalSlot(currentSlot) ? usageState : readGmJson(slotId + ':gmh-latest-v1', {});
      return {
        slotId,
        data: data && typeof data === 'object' ? data : {},
        curPct: parsePercentNumber(data && data.cur),
        weekPct: parsePercentNumber(data && data.week),
      };
    });
  }

  /**
   * 计算单个账号的可用额度优先级指标与恢复时间：
   *   tier 0：当前有额度（会话与每周均未满 100%），记录有效瓶颈余量 effectiveRem 与最早重置时间 earliestResetMs；
   *   tier 1：已满待恢复（任一池达 100%），记录真实解封时间 recoveryAtMs（取所有满额池重置时间的较大值）；
   *   tier 2：暂无读数。
   */
  function computeAccountPriorityMetrics(row, nowMs) {
    const hasData = (Number.isFinite(row.curPct) && Number.isFinite(row.weekPct)) ||
      row.curPct>=100 || row.weekPct>=100;
    if (!hasData) {
      return {
        tier: 2,
        effectiveRem: -1,
        curRem: -1,
        weekRem: -1,
        earliestResetMs: Infinity,
        recoveryAtMs: Infinity,
        postRecoveryRem: -1,
        subtitle: (translate('uiAwaitingQuota')),
      };
    }

    const curRem = row.curPct == null ? 100 : clamp(100 - row.curPct, 0, 100);
    const weekRem = row.weekPct == null ? 100 : clamp(100 - row.weekPct, 0, 100);
    const effectiveRem = Math.min(curRem, weekRem);

    if (effectiveRem >= 10) {
      const futureResets = [row.data.curResetAt, row.data.weekResetAt].filter(
        (ts) => Number.isFinite(ts) && ts > nowMs
      );
      const earliestResetMs = Math.min(...futureResets);
      const weekResetMs = Number.isFinite(row.data.weekResetAt) && row.data.weekResetAt>nowMs ? row.data.weekResetAt : Infinity;
      const countdown = Number.isFinite(earliestResetMs)
        ? formatCountdown(earliestResetMs, '')
        : '';
      return {
        tier: 0,
        effectiveRem,
        curRem,
        weekRem,
        earliestResetMs,weekResetMs,
        recoveryAtMs: 0,
        postRecoveryRem: weekRem,
        subtitle: countdown ? countdown + (' '+translate('uiUntilReset')) : '',
      };
    }

    // 不可用/低余量沉底（任一池已用 >90%，即剩余 <10%），与 100% 满额账号一起按最早恢复/重置时间排序。
    const blockingResets = [];
    if (curRem < 10) {
      blockingResets.push(Number.isFinite(row.data.curResetAt) ? row.data.curResetAt : Infinity);
    }
    if (weekRem < 10) {
      blockingResets.push(Number.isFinite(row.data.weekResetAt) ? row.data.weekResetAt : Infinity);
    }
    const recoveryAtMs = blockingResets.length ? Math.max(...blockingResets) : Infinity;
    const postRecoveryRem = weekRem < 10 ? 0 : weekRem;

    let subtitle;
    if (effectiveRem === 0) {
      subtitle = (translate('uiLimitReached'));
      if (Number.isFinite(recoveryAtMs)) {
        subtitle =
          recoveryAtMs <= nowMs
            ? (translate('uiundefinedRefreshDue'))
            : formatCountdown(recoveryAtMs, '') + (' '+translate('uiUntilAvailable'));
      }
    } else {
      subtitle = Number.isFinite(recoveryAtMs)
        ? (recoveryAtMs <= nowMs
            ? (translate('uiLowQuota')+' · ↻')
            : (translate('uiLowQuota')+' · ') + formatCountdown(recoveryAtMs, '') + (' '+translate('uiUntilReset')))
        : (translate('uiLowQuota'));
    }

    return {
      tier: 1,
      effectiveRem,
      curRem,
      weekRem,
      earliestResetMs: recoveryAtMs,
      recoveryAtMs,
      postRecoveryRem,
      subtitle,
    };
  }

  // Anchor each 15-minute band at its earliest reset to avoid non-transitive pairwise ties.
  function sortOtherAccounts(entries) {
    const byPool=(a,b)=>a.poolIndex-b.poolIndex;
    if(preferences.sortMode==='priority') return entries.sort(byPool);
    entries.sort((a,b)=>a.metrics.tier-b.metrics.tier ||
      (a.metrics.tier===0 ? a.metrics.earliestResetMs-b.metrics.earliestResetMs :
       (a.metrics.recoveryAtMs-b.metrics.recoveryAtMs || b.metrics.effectiveRem-a.metrics.effectiveRem)) || byPool(a,b));
    const result=[];
    let i=0;
    while(i<entries.length && entries[i].metrics.tier===0){
      const limit=entries[i].metrics.earliestResetMs+900000;
      let j=i+1;
      while(j<entries.length && entries[j].metrics.tier===0 && entries[j].metrics.earliestResetMs<=limit) j++;
      result.push(...entries.slice(i,j).sort((a,b)=>a.metrics.weekResetMs-b.metrics.weekResetMs ||
        b.metrics.effectiveRem-a.metrics.effectiveRem || byPool(a,b)));
      i=j;
    }
    return result.concat(entries.slice(i));
  }

  /** 构建单个账号额度项的悬停提示文案。 */
  function buildAccountMetricTitle(labelKey, usedPercent, resetAtMs) {
    const quotaPart = usedPercent == null ? (translate('uiNoReading')) : formatQuotaText(usedPercent);
    const resetPart =
      Number.isFinite(resetAtMs) && resetAtMs > Date.now()
        ? (' · '+translate('uiReset')+ ' · ') + formatShortDateTime(resetAtMs)
        : '';
    return translate(labelKey) + ' ' + quotaPart + resetPart;
  }

  /** 构建账号行的紧凑胶囊水位条或迷你 SVG 圆环进度单元。 */
  function createAccountVisualMeter(labelKey, usedPercent, resetAtMs) {
    const hasData = usedPercent != null && Number.isFinite(usedPercent);
    const shownPct = hasData ? getDisplayPercent(usedPercent) : 0;
    const text = hasData ? formatShortPercent(shownPct) : '—';
    const tone = getQuotaTone(usedPercent);
    const isRing = preferences.listStyle === 'ring';

    const box = createElement('div', 'gmh-visual-meter ' + (isRing ? 'is-ring' : 'is-capsule'));
    box.setAttribute('data-style', isRing ? 'ring' : 'capsule');
    box.setAttribute('data-meter', labelKey);
    box.setAttribute('data-tone', tone);
    box.title = buildAccountMetricTitle(labelKey, usedPercent, resetAtMs);

    if (isRing) {
      box.append(createMiniRingSvg(shownPct, hasData), createElement('span', 'gmh-vm-text', text));
    } else {
      const fill = createElement('span', 'gmh-vm-fill');
      fill.style.width = (hasData ? shownPct : 0) + '%';
      fill.classList.toggle('is-edge-full', hasData && shownPct >= 99.5);
      const dot = createElement('span', 'gmh-vm-dot');
      box.append(fill, dot, createElement('span', 'gmh-vm-text', text));
    }
    return box;
  }

  /**
   * 生成账号行副标题：默认关闭「常驻显示周重置时间」，仅精简展示当前会话重置倒计时（杜绝 ... 截断）；
   * 用户主动开启该开关时才同排紧凑展示会话与每周倒计时。
   */
  function buildAccountSubtitleText(row, metrics, isCurrent) {
    if (metrics.tier === 2) {
      return isCurrent ? (translate('uiCurrent')+' · '+translate('uiAwaitingQuota')) : (translate('uiAwaitingQuota'));
    }

    const curCd = formatCountdown(row.data.curResetAt, row.data.curReset);
    if (preferences.showWeeklyReset !== true) {
      if (metrics.tier === 1) {
        return isCurrent ? (translate('uiCurrent')+ ' · ') + metrics.subtitle : metrics.subtitle || (translate('uiLimitReached'));
      }
      if (isCurrent) return curCd ? (translate('uiCurrent')+ ' · ') + curCd : (translate('uiInUse'));
      return curCd ? curCd + (' '+translate('uiUntilReset')) : metrics.subtitle || '';
    }

    const weekCd = formatCountdown(row.data.weekResetAt, row.data.weekReset);
    const parts = [];

    if (row.curPct != null && row.curPct >= 100) {
      parts.push((translate('ui5HLimit')) + (curCd ? ' ' + curCd : ''));
    } else if (curCd) {
      parts.push((translate('session')+' ') + curCd);
    }

    if (row.weekPct != null && row.weekPct >= 100) {
      parts.push((translate('uiWeeklyLimit')) + (weekCd ? ' ' + weekCd : ''));
    } else if (weekCd) {
      parts.push((translate('weekly')+' ') + weekCd);
    }

    const dualText = parts.join(' · ') || metrics.subtitle || '';
    if (isCurrent) return dualText ? (translate('uiCurrent')+ ' · ') + dualText : (translate('uiInUse'));
    return dualText;
  }

  /** 生成悬停平滑展开的账号详情抽屉（完整会话/周重置倒计时、具体重置时间点、上次同步时间与单轮估算）。 */
  function buildAccountDetailDrawer(row, nowMs) {
    const wrap = createElement('div', 'gmh-account-detail-wrap');
    const inner = createElement('div', 'gmh-account-detail-inner');
    const box = createElement('div', 'gmh-account-detail-box');

    const curCd = formatCountdown(row.data.curResetAt, row.data.curReset) || '—';
    const curExact = Number.isFinite(row.data.curResetAt)
      ? formatShortDateTime(row.data.curResetAt)
      : row.data.curReset || (translate('uiTimeUnknown'));

    const weekCd = formatCountdown(row.data.weekResetAt, row.data.weekReset) || '—';
    const weekExact = Number.isFinite(row.data.weekResetAt)
      ? formatShortDateTime(row.data.weekResetAt)
      : row.data.weekReset || (translate('uiTimeUnknown'));

    const syncLabel = row.data.at
      ? formatShortDateTime(row.data.at) + (row.data.source ? ' (' + row.data.source + ')' : '')
      : (translate('uiNotSynced'));

    const burnLine =
      formatSlotBurnEstimate(row.slotId, 'session', row.curPct, row.data.curResetAt, nowMs) ||
      (translate('uiNeed2Increases'));

    const makeDetailLine = (leftText, rightText) => {
      const line = createElement('div', 'gmh-detail-line');
      const leader = createElement('span', 'gmh-detail-leader');
      leader.setAttribute('aria-hidden', 'true');
      line.append(
        createElement('span', 'gmh-detail-key', leftText),
        leader,
        createElement('strong', '', rightText)
      );
      return line;
    };

    box.append(
      makeDetailLine((translate('uiSessionReset')), curCd + ' · ' + curExact),
      makeDetailLine((translate('uiWeeklyReset')), weekCd + ' · ' + weekExact),
      makeDetailLine((translate('uiLastSync')), syncLabel),
      makeDetailLine((translate('uiPerTurn')), burnLine)
    );
    inner.appendChild(box);
    wrap.appendChild(inner);
    return wrap;
  }

  /** 渲染统一浮层（默认显示智能排序的账号额度列表，点击设置图标原地切换为管理与设置视图） */
  function renderUnifiedPanel(openSettings=false) {
    closeActiveDropdown(false);
    if (!popoverBodyEl || !isPopoverOpen) return;
    if(isManageMode&&!openSettings)return;
    if (historyView) {
      const existing=popoverBodyEl.firstElementChild;
      const latest=readUsageHistory(currentSlot);
      const stamp=latest.length+':'+latest.at(-1)?.at;
      if (!openSettings && existing?.historyStamp===stamp && existing?.dataset.historyView===historyView && existing.dataset.mode===preferences.displayMode) return;
      syncPopoverHeaderState();
      const card=buildHistoryCard(currentSlot,historyView,false,existing?.querySelector('.gmh-example')?sampleHistory():null);
      card.historyStamp=stamp;
      card.tabIndex=-1;
      card.dataset.historyView=historyView;
      popoverBodyEl.replaceChildren(card);
      popoverBodyEl.scrollTop=0;
      return;
    }
    syncPopoverHeaderState();
    popoverBodyEl.setAttribute(
      'data-list-style',
      preferences.listStyle === 'ring' ? 'ring' : 'capsule'
    );
    popoverBodyEl.setAttribute(
      'data-hover-expand',
      String(!isManageMode && preferences.hoverExpandDetails !== false)
    );
    popoverBodyEl.setAttribute('data-hide-weekly', String(preferences.hideWeekly === true));

    if (isManageMode) {
      expandedSlot=null;
      renderInlineManageView();
      return;
    }

    const focusedSlot = popoverBodyEl
      .getRootNode()
      .activeElement?.closest?.('a[data-slot]')?.dataset.slot;
    const oldScroll=popoverBodyEl.scrollTop;
    const oldChart=popoverBodyEl.getRootNode().activeElement?.dataset.chart;
    const retained=popoverBodyEl.querySelector('.gmh-history-settings');
    popoverBodyEl.replaceChildren();

    const nowMs = Date.now();
    const visibleRows = getPoolSnapshots().filter(
      (row) => preferences['view' + row.slotId] !== false
    );
    if (!visibleRows.length) {
      popoverBodyEl.appendChild(
        createElement('p', 'gmh-empty-tip', (translate('uiAllAccountsHiddenEnableThem')))
      );
      popoverBodyEl.append(accountDisclosure('all'));return;
    }

    const currentRow = visibleRows.find((row) => canonicalSlot(row.slotId) === canonicalSlot(currentSlot));
    const sortedOtherEntries = sortOtherAccounts(visibleRows
      .filter((row) => canonicalSlot(row.slotId) !== canonicalSlot(currentSlot))
      .map((row) => ({
        row,
        poolIndex: preferences.accountPool.indexOf(row.slotId),
        metrics: computeAccountPriorityMetrics(row, nowMs),
      })));


    const buildAccountLink = (row, metrics, isCurrent) => {
      const identity = resolveSlotIdentity(row.slotId);
      const exhaustedClass = !isCurrent && metrics.tier === 1 ? ' is-exhausted' : '';

      // 严格使用标准 <a href="https://gemini.google.com/u/N/app"> 保证左键/中键/Ctrl+左键原生跳转
      const link = createElement(
        'a',
        'gmh-account-row ' + (isCurrent ? 'is-current' : 'is-compact') + exhaustedClass
      );
      link.setAttribute('data-slot', row.slotId);
      link.href = 'https://gemini.google.com/u/' + identity.slotNumber + '/app';
      if(!isCurrent)link.addEventListener('click',event=>{
        if(event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
        try{sessionStorage.setItem('gmh:expected-slot',JSON.stringify({slot:row.slotId,at:Date.now()}))}catch{}
      });

      if (isCurrent) {
        link.setAttribute('aria-current', 'page');
        link.addEventListener('click', (event) => {
          if (
            event.button === 0 &&
            !event.ctrlKey &&
            !event.metaKey &&
            !event.shiftKey &&
            !event.altKey
          ) {
            event.preventDefault();
            closePopover();
          }
        });
      }

      const avatarBox = createAvatarElement(identity,isCurrent?34:28);
      const meta = createElement('div', 'gmh-account-meta');
      const nameEl = createElement('span', 'gmh-account-name', identity.displayName);
      nameEl.title = identity.displayName;
      meta.appendChild(nameEl);

      const subtitleText = buildAccountSubtitleText(row, metrics, isCurrent);
      if (subtitleText) {
        meta.appendChild(
          createElement('small', isCurrent ? 'gmh-current-tag' : 'gmh-account-sub', subtitleText)
        );
      }

      const hideWeek = preferences.hideWeekly === true;
      const sessionVisual = createAccountVisualMeter('session', row.curPct, row.data.curResetAt);
      const weeklyVisual = hideWeek ? null : createAccountVisualMeter('weekly', row.weekPct, row.data.weekResetAt);

      if (isCurrent) {
        const sessionCol = createElement('div', 'gmh-cur-meter-col');
        sessionCol.append(createElement('small', 'gmh-cur-col-label', translate('session')), sessionVisual);
        if (weeklyVisual) {
          const weeklyCol = createElement('div', 'gmh-cur-meter-col');
          weeklyCol.append(createElement('small', 'gmh-cur-col-label', translate('weekly')), weeklyVisual);
          link.append(avatarBox, meta, sessionCol, weeklyCol);
        } else {
          link.append(avatarBox, meta, sessionCol);
        }
      } else {
        if (weeklyVisual) link.append(avatarBox, meta, sessionVisual, weeklyVisual);
        else link.append(avatarBox, meta, sessionVisual);
      }

      const detail=buildAccountDetailDrawer(row,nowMs);
      link.appendChild(detail);
      return accountDisclosure(row.slotId,link,retained);
    };

    if (currentRow) {
      const currentMetrics = computeAccountPriorityMetrics(currentRow, nowMs);
      popoverBodyEl.appendChild(buildAccountLink(currentRow, currentMetrics, true));
    }

    if (sortedOtherEntries.length) {
      const header = createElement('div', 'gmh-other-head');
      const sortSeg = createElement('div', 'gmh-seg-ctrl gmh-sort-seg');
      sortSeg.setAttribute('role', 'group');
      sortSeg.setAttribute('aria-label', (translate('uiSortAccounts')));
      for (const [modeKey, labelText, tip] of [
        ['smart', (translate('uiSmart')), (translate('uiEarliestResetFirstWith10'))],
        ['priority', (translate('uiManual')), (translate('uiUseDragOrderFromAccounts'))],
      ]) {
        const btn = createElement('button', '', labelText);
        btn.type = 'button';
        btn.setAttribute('data-sort', modeKey);
        const active = (preferences.sortMode === 'priority' ? 'priority' : 'smart') === modeKey;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
        btn.title = tip;
        btn.addEventListener('click', () => {
          if ((preferences.sortMode === 'priority' ? 'priority' : 'smart') === modeKey) return;
          preferences.sortMode = modeKey;
          savePreferences();
          renderUnifiedPanel();
        });
        sortSeg.appendChild(btn);
      }
      if (preferences.hideWeekly === true) {
        header.append(sortSeg, createElement('span', '', translate('session')));
      } else {
        header.append(
          sortSeg,
          createElement('span', '', translate('session')),
          createElement('span', '', translate('weekly'))
        );
      }
      popoverBodyEl.appendChild(header);

      const list = createElement('div', 'gmh-account-list');
      for (const entry of sortedOtherEntries) {
        list.appendChild(buildAccountLink(entry.row, entry.metrics, false));
      }
      popoverBodyEl.appendChild(list);
    }
    popoverBodyEl.append(accountDisclosure('all',null,retained));
    popoverBodyEl.scrollTop=oldScroll;
    if(oldChart)popoverBodyEl.querySelector('[data-chart="'+oldChart+'"]')?.focus({preventScroll:true});
    if (focusedSlot) {
      popoverBodyEl.querySelector('a[data-slot="' + focusedSlot + '"]')?.focus({
        preventScroll: true,
      });
    }
  }

  /** 实时刷新账号管理列表中每张卡片的优先级副标题（#1、#2…） */
  function refreshPoolRankLabels(listEl) {
    const rows = [...listEl.querySelectorAll('.gmh-pool-row')];
    rows.forEach((rowEl, idx) => {
      const slotId = rowEl.dataset.slot;
      const subEl = rowEl.querySelector('.gmh-pool-sub');
      if (!subEl) return;
      const rankPart = (translate('uiPriority')+ ' #') + (idx + 1);
      const extraPart = rowEl.dataset.subHint ? ' · ' + rowEl.dataset.subHint : '';
      subEl.textContent = rankPart + extraPart;
      if (canonicalSlot(slotId) === canonicalSlot(currentSlot) && !rowEl.dataset.subHint) {
        subEl.textContent = rankPart + (translate('uiCurrentAccount'));
      }
    });
  }

  /** 为账号池卡片绑定平滑的指针拖动排序（无上移/下移按钮，支持鼠标、触控板与键盘上下键）。 */
  function attachPoolCardDragHandlers(listEl, rowEl) {
    rowEl.addEventListener('pointerdown', (downEvent) => {
      if (downEvent.button !== 0) return;
      const target = downEvent.target;
      if (target && target.closest && target.closest('input, label, button, .gmh-color-picker')) return;
      if(downEvent.isPrimary===false||listEl.hasAttribute('data-dragging'))return;
      if(downEvent.pointerType==='touch'&&!target.closest('.gmh-drag-grip'))return;
      const originalNext=rowEl.nextElementSibling;
      const id=downEvent.pointerId;
      listEl.dataset.dragging='1';
      downEvent.preventDefault();
      let anchorY = downEvent.clientY;
      let dragging = false;

      // 捕获在稳定的父节点上，重排卡片时不丢失指针。
      try{listEl.setPointerCapture(id)}catch(_){ /* 合成事件没有活动指针 */ }

      const handleMove = (moveEvent) => {
        if(moveEvent.pointerId!==id)return;
        let deltaY = moveEvent.clientY - anchorY;
        if (!dragging) {
          if (Math.abs(deltaY) < 3) return;
          dragging = true;
          rowEl.classList.add('is-dragging');
        }

        // 检查是否越过相邻卡片中线，若是则原地重排 DOM 并平滑补偿偏移量
        while (true) {
          const allRows = [...listEl.children];
          const curIdx = allRows.indexOf(rowEl);
          const prevRow = curIdx > 0 ? allRows[curIdx - 1] : null;
          const nextRow = curIdx >= 0 && curIdx < allRows.length - 1 ? allRows[curIdx + 1] : null;

          if (prevRow) {
            const stepUp = prevRow.getBoundingClientRect().height || 44;
            if (deltaY < -stepUp * 0.55) {
              listEl.insertBefore(rowEl, prevRow);
              anchorY -= stepUp;
              deltaY = moveEvent.clientY - anchorY;
              refreshPoolRankLabels(listEl);
              continue;
            }
          }
          if (nextRow) {
            const stepDown = nextRow.getBoundingClientRect().height || 44;
            if (deltaY > stepDown * 0.55) {
              const afterNext = allRows[curIdx + 2] || null;
              if (afterNext) listEl.insertBefore(rowEl, afterNext);
              else listEl.appendChild(rowEl);
              anchorY += stepDown;
              deltaY = moveEvent.clientY - anchorY;
              refreshPoolRankLabels(listEl);
              continue;
            }
          }
          break;
        }

        rowEl.style.transform = 'translateY(' + Math.round(deltaY) + 'px)';
      };

      const finishDrag = event => {
        if(event.pointerId!==id)return;
        listEl.removeEventListener('pointermove',handleMove);
        for(const name of ['pointerup','pointercancel','lostpointercapture'])listEl.removeEventListener(name,finishDrag);
        delete listEl.dataset.dragging;
        if(listEl.hasPointerCapture?.(id))listEl.releasePointerCapture(id);
        rowEl.classList.remove('is-dragging');
        rowEl.style.transform = '';

        if(dragging&&event.type!=='pointerup'){
          listEl.insertBefore(rowEl,originalNext?.parentNode===listEl?originalNext:null);
          refreshPoolRankLabels(listEl);
        }else if(dragging){
          const nextPoolOrder = [...listEl.querySelectorAll('.gmh-pool-row')].map(
            (item) => item.dataset.slot
          );
          preferences.accountPool = normalizeAccountPool(nextPoolOrder);
          savePreferences();
          refreshPoolRankLabels(listEl);
        }
      };

      listEl.addEventListener('pointermove',handleMove);
      for(const name of ['pointerup','pointercancel','lostpointercapture'])listEl.addEventListener(name,finishDrag);
    });

    // 键盘无障碍支持：聚焦卡片时按上下方向键调整优先级
    rowEl.addEventListener('keydown', (keyEvent) => {
      if(listEl.hasAttribute('data-dragging'))return;
      if (keyEvent.target !== rowEl) return;
      if (keyEvent.key !== 'ArrowUp' && keyEvent.key !== 'ArrowDown') return;
      keyEvent.preventDefault();
      const allRows = [...listEl.children];
      const idx = allRows.indexOf(rowEl);
      if (keyEvent.key === 'ArrowUp' && idx > 0) {
        listEl.insertBefore(rowEl, allRows[idx - 1]);
      } else if (keyEvent.key === 'ArrowDown' && idx >= 0 && idx < allRows.length - 1) {
        const afterNext = allRows[idx + 2] || null;
        if (afterNext) listEl.insertBefore(rowEl, afterNext);
        else listEl.appendChild(rowEl);
      } else {
        return;
      }
      preferences.accountPool = normalizeAccountPool(
        [...listEl.querySelectorAll('.gmh-pool-row')].map((item) => item.dataset.slot)
      );
      savePreferences();
      refreshPoolRankLabels(listEl);
      rowEl.focus();
    });
  }

  /** 设置导航固定占位，各板块独立滚动。 */
  function renderInlineManageView(preserveScroll = true) {
    closeActiveDropdown(false);
    if (historyView) return;
    const scroll = preserveScroll ? popoverBodyEl.querySelector('.gmh-settings-panel')?.scrollTop || 0 : 0;
    const activeTab = normalizeSettingsTab(preferences.settingsTab);
    popoverBodyEl.replaceChildren();

    const tabs = [
      ['accounts', (translate('uiAccounts'))],
      ['appearance', translate('tabAppearance')],
      ['glow', translate('tabGlowInput')],
      ['features', translate('tabFeatures')],

    ];
    const tablist = createElement('div', 'gmh-settings-tabs');
    tablist.setAttribute('role', 'tablist');
    tablist.setAttribute('aria-label', (translate('uiSettingsSections')));
    tabs.forEach(([tabId, tabLabel], idx) => {
      const btn = createElement('button', 'gmh-settings-tab', tabLabel);
      btn.type = 'button';
      btn.id = 'gmh-tab-' + tabId;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-controls', 'gmh-settings-tabpanel');
      btn.setAttribute('aria-selected', String(tabId === activeTab));
      btn.setAttribute('data-settings-tab', tabId);
      btn.tabIndex = tabId === activeTab ? 0 : -1;
      btn.classList.toggle('is-active', tabId === activeTab);
      btn.addEventListener('click', () => {
        if (preferences.settingsTab === tabId) return;
        preferences.settingsTab = tabId;
        savePreferences();
        renderInlineManageView(false);
        positionPopover();
      });
      btn.addEventListener('keydown', (event) => {
        if (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight') return;
        event.preventDefault();
        const dir = event.key === 'ArrowRight' ? 1 : -1;
        const nextIdx = (idx + dir + tabs.length) % tabs.length;
        const nextTabId = tabs[nextIdx][0];
        preferences.settingsTab = nextTabId;
        savePreferences();
        renderInlineManageView(false);
        positionPopover();
        popoverBodyEl.querySelector('[data-settings-tab="' + nextTabId + '"]')?.focus();
      });
      tablist.appendChild(btn);
    });
    popoverBodyEl.appendChild(tablist);

    const panel = createElement('div', 'gmh-settings-panel');
    panel.id = 'gmh-settings-tabpanel';
    panel.setAttribute('role', 'tabpanel');
    panel.setAttribute('aria-labelledby', 'gmh-tab-' + activeTab);
    panel.setAttribute('data-active-tab', activeTab);
    popoverBodyEl.appendChild(panel);

    function section(title) {
      const group = createElement('section', 'gmh-pref-group');
      group.appendChild(createElement('h3', '', title));
      panel.appendChild(group);
      return group;
    }

    const buildPrefToggleRow = (prefKey, titleText, descText) => {
      const row = createElement('div', 'gmh-pref-row');
      const meta = createElement('div', 'gmh-pref-meta');
      meta.appendChild(createElement('span', 'gmh-pref-title', titleText));
      if (descText) meta.appendChild(createElement('small', 'gmh-pref-desc', descText));

      const toggleLabel = createElement('label', 'gmh-pool-toggle');
      const checkbox = createElement('input');
      checkbox.type = 'checkbox';
      checkbox.setAttribute('role', 'switch');
      checkbox.setAttribute('data-pref', prefKey);
      checkbox.checked =
        prefKey === 'showWeeklyReset' || prefKey === 'hideWeekly' || prefKey === 'ctrlEnterSend'
          ? preferences[prefKey] === true
          : preferences[prefKey] !== false;
      checkbox.addEventListener('change', () => {
        preferences[prefKey] = checkbox.checked;
        if (prefKey === 'syncInputPro') {
          syncInputSurface();
          applyProGlowVars();
        }
        if (prefKey === 'hideWeekly') {
          renderBar(false);
        }
        if (prefKey === 'ctrlEnterSend') syncSendShortcut();
        if (prefKey === 'lockNewChat' || prefKey === 'highGlowEnabled') syncChatLock();
        savePreferences();
      });
      toggleLabel.appendChild(checkbox);
      row.append(meta, toggleLabel);
      return row;
    };

    const makeMetricStepper = (prefKey, labelText, min, max, step, unit, normalizer, apply = applyProGlowVars, updates = null) => {
      const row = createElement('div', 'gmh-pref-row');
      const controls = createElement('div', 'gmh-stepper');
      const output = createElement('span', 'gmh-step-val');
      output.dataset.role = prefKey;
      function stepBtn(direction) {
        const btn = createElement('button', 'gmh-step-btn');
        btn.type = 'button';
        btn.dataset.action = prefKey + (direction < 0 ? '-dec' : '-inc');
        btn.setAttribute('aria-label', (direction < 0 ? (translate('uiDecrease')+' ') : (translate('uiIncrease')+' ')) + labelText);
        btn.appendChild(createIconSvg(direction < 0 ? 'minus' : 'plus', 13));
        btn.addEventListener('click', () => {
          const current = normalizer(preferences[prefKey]);
          preferences[prefKey] = clamp(current + direction * step, min, max);
          savePreferences();
          apply();
          update();
        });
        return btn;
      }
      const minus = stepBtn(-1);
      const plus = stepBtn(1);
      function update() {
        const val = normalizer(preferences[prefKey]);
        output.textContent = val + unit;
        minus.disabled = val <= min;
        plus.disabled = val >= max;
      }
      updates?.push(update);
      update();
      controls.append(minus, output, plus);
      row.append(createElement('span', 'gmh-pref-title', labelText), controls);
      return row;
    };

    if (activeTab === 'appearance') {
      const prefGroup = section((translate('uiAppearance')));
      const localeRow=createElement('div','gmh-pref-row');
      const localeOptions=Object.entries({auto:translate('uiAutoPageOrSystem'),...languageNames}).map(([code,name])=>({
        value:code,
        label:name,
        lang:code!=='auto'?code:'',
      }));
      const picker=createCustomDropdown({
        className:'gmh-language',
        ariaLabel:translate('uiLanguage'),
        dataset:{pref:'language'},
        options:localeOptions,
        value:preferences.language,
        onChange:(val)=>{
          preferences.language=normalizeLanguage(val);
          savePreferences();
          refreshLanguage();
          popoverBodyEl.querySelector('.gmh-language')?.focus({preventScroll:true});
        },
      });
      localeRow.append(createElement('span','gmh-pref-title',translate('uiLanguage')),picker);
      prefGroup.appendChild(localeRow);

      function sample(key) {
        const preview = createElement('span', 'gmh-sample');
        preview.setAttribute('aria-hidden', 'true');
        if (key === 'native' || key === 'proglow') {
          preview.append(createElement('span', 'gmh-tile ' + key));
        } else if (key === 'blue' || key === 'four') {
          const face = createElement('span', 'gmh-demo-face ' + key);
          const icon = createSvgElement('svg', { viewBox: '0 0 16 16', width: 12, height: 12, fill: 'currentColor' });
          icon.append(
            createSvgElement('circle', { cx: 8, cy: 5, r: 3 }),
            createSvgElement('path', { d: 'M2.5 13.5c0-5.8 11-5.8 11 0Z' })
          );
          face.append(icon, avatarRing(13, true));
          preview.append(face);
        } else if (key === 'capsule') {
          const icon = createSvgElement('svg', { viewBox: '0 0 22 12', width: 22, height: 12, fill: 'currentColor' });
          icon.append(
            createSvgElement('rect', { x: 0, y: 1, width: 22, height: 10, rx: 5, opacity: 0.22 }),
            createSvgElement('rect', { x: 2, y: 3, width: 11, height: 6, rx: 3, opacity: 0.85 })
          );
          preview.append(icon);
        } else {
          preview.append(createMiniRingSvg(68, true));
        }
        return preview;
      }

      function appearanceRow(title, property, attribute, choices) {
        const row = createElement('div', 'gmh-pref-row gmh-looks');
        const group = createElement('div', 'gmh-choice');
        group.setAttribute('role', 'group');
        group.setAttribute('aria-label', title);
        function sync() {
          for (const button of group.children) {
            const selected = button.getAttribute(attribute) === preferences[property];
            button.classList.toggle('is-active', selected);
            button.setAttribute('aria-pressed', String(selected));
          }
        }
        for (const [key, label, tip] of choices) {
          const button = createElement('button', '');
          button.type = 'button';
          button.title = tip || label;
          button.setAttribute(attribute, key);
          button.append(sample(key), createElement('span', '', label));
          button.addEventListener('click', () => {
            if (preferences[property] === key) return;
            preferences[property] = key;
            savePreferences();
            applyHostCapsuleTheme();
            popoverBodyEl.dataset.listStyle = preferences.listStyle;
            sync();
          });
          group.append(button);
        }
        sync();
        row.append(createElement('span', 'gmh-pref-title', title), group);
        prefGroup.appendChild(row);
      }

      appearanceRow((translate('uiTheme')), 'capsuleTheme', 'data-capsule-theme', [
        ['native', (translate('uiNative')), (translate('uiMatchGeminiTheme'))],
        ['proglow', (translate('uiProGlow')), (translate('uiFrostedGlassInLightAnd'))],
      ]);
      appearanceRow((translate('uiAvatarFrame')), 'avatarFrame', 'data-frame', [
        ['four', (translate('uiFourColors'))],
        ['blue', (translate('uiProGlow'))],
      ]);
      appearanceRow((translate('uiListStyle')), 'listStyle', 'data-list-style', [
        ['capsule', (translate('uiPills'))],
        ['ring', (translate('uiRings'))],
      ]);
      prefGroup.appendChild(
        buildPrefToggleRow('showWeeklyReset', (translate('uiAlwaysShowWeeklyReset')), (translate('uiShowBothCountdownsInEach')))
      );
      prefGroup.appendChild(
        buildPrefToggleRow('hideWeekly', (translate('uiHideWeeklyQuota')), (translate('uiHideWeeklyBarAndColumn')))
      );
      prefGroup.appendChild(
        buildPrefToggleRow('hoverExpandDetails', (translate('uiDetailsOnHover')), (translate('uiShowResetTimesAndPerturn')))
      );

      const chartGroup = section((translate('uiChartAndLayout')));
      chartGroup.classList.add('gmh-chart-tuning');
      const heading = createElement('div', 'gmh-chart-heading');
      const reset = createElement('button', 'gmh-mini-btn gmh-preview-btn', (translate('uiRestoreDefaults')));
      reset.type = 'button';
      reset.dataset.action = 'reset-chart';
      reset.setAttribute('aria-label', (translate('uiResetChartAndLayout')));
      heading.append(chartGroup.querySelector('h3'), reset);
      chartGroup.append(heading, chartPreview());
      const updates = [];
      for (const [key,labelKey,min,max,step,,unit] of chartControls) {
        const label=translate(labelKey);
        chartGroup.append(makeMetricStepper(key,label,min,max,step,unit,n=>n,syncChartAppearance,updates));
      }
      reset.addEventListener('click', () => {
        Object.assign(preferences, chartPreferences());
        savePreferences();
        syncChartAppearance();
        for (const update of updates) update();
      });

      const motion = section((translate('uiBarAnimation')));
      const animStyleRow = createElement('div', 'gmh-pref-row');
      animStyleRow.appendChild(createElement('span', 'gmh-pref-title', (translate('uiAnimationStyle'))));
      const animActions = createElement('div', 'gmh-inline-actions');
      const animSeg = createElement('div', 'gmh-seg-ctrl');
      const currentDeltaStyle = normalizeDeltaStyle(preferences.deltaStyle);
      for (const [deltaKey, shortText, fullTip] of [
        ['soft', (translate('uiNormal')), (translate('uiGrayTrailPausesThenShrinks'))],
        ['damage', (translate('uiHealthBar')), (translate('uiRedTrailPausesThenShrinks'))],
      ]) {
        const btn = createElement('button', '', shortText);
        btn.type = 'button';
        btn.title = fullTip;
        btn.setAttribute('data-delta-style', deltaKey);
        const active = currentDeltaStyle === deltaKey;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
        btn.addEventListener('click', () => {
          if (normalizeDeltaStyle(preferences.deltaStyle) === deltaKey) return;
          preferences.deltaStyle = deltaKey;
          savePreferences();
          for (const item of animSeg.children) {
            const selected = item === btn;
            item.classList.toggle('is-active', selected);
            item.setAttribute('aria-pressed', String(selected));
          }
        });
        animSeg.appendChild(btn);
      }

      const previewTip = isRemainingMode() ? (translate('uiPreviewDecreasingBalance')) : (translate('uiPreviewRisingUsage'));
      const previewBtn = createElement('button', 'gmh-mini-btn gmh-preview-btn');
      previewBtn.type = 'button';
      previewBtn.title = previewTip;
      previewBtn.setAttribute('aria-label', previewTip);
      previewBtn.setAttribute('data-action', 'preview-delta');
      previewBtn.append(createIconSvg('play', 13), document.createTextNode((translate('uiPreview'))));
      previewBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        testDelta(6, 3);
      });
      animActions.append(animSeg, previewBtn);
      animStyleRow.appendChild(animActions);
      motion.appendChild(animStyleRow);

      for (const [key, labelKey, min, max, step] of timings) {
        const label=translate(labelKey);
        const row = createElement('div', 'gmh-pref-row');
        const controls = createElement('div', 'gmh-stepper');
        const output = createElement('span', 'gmh-step-val');
        output.dataset.role = key;
        function button(direction) {
          const btn = createElement('button', 'gmh-step-btn');
          btn.type = 'button';
          btn.dataset.action = key + (direction < 0 ? '-dec' : '-inc');
          btn.setAttribute('aria-label', (direction < 0 ? (translate('uiDecrease')+' ') : (translate('uiIncrease')+' ')) + label);
          btn.appendChild(createIconSvg(direction < 0 ? 'minus' : 'plus', 13));
          btn.addEventListener('click', () => {
            preferences[key] = clamp(preferences[key] + direction * step, min, max);
            savePreferences();
            update();
          });
          return btn;
        }
        const minus = button(-1);
        const plus = button(1);
        function update() {
          output.textContent = (preferences[key] / 1000).toFixed(step === 50 ? 2 : 1) + 's';
          minus.disabled = preferences[key] <= min;
          plus.disabled = preferences[key] >= max;
        }
        update();
        controls.append(minus, output, plus);
        row.append(createElement('span', 'gmh-pref-title', label), controls);
        motion.appendChild(row);
      }
    } else if (activeTab === 'glow') {
      const glowGroup = section((translate('uiInputAndProEffects')));
      if (preferences.capsuleTheme !== 'proglow') {
        glowGroup.appendChild(
          createElement('p', 'gmh-section-note', (translate('uiSwitchToProGlowTo')))
        );
      }
      glowGroup.appendChild(
        buildPrefToggleRow('syncInputPro', (translate('uiProInputStyle')), (translate('uiMatchGlassAndLowerGlow')))
      );

      const colorRow = createElement('div', 'gmh-pref-row');
      colorRow.appendChild(createElement('span', 'gmh-pref-title', translate('glowColor')));
      const colorSeg = createElement('div', 'gmh-seg-ctrl gmh-color-seg');
      colorSeg.setAttribute('role', 'group');
      colorSeg.setAttribute('aria-label', translate('glowColor'));
      const colorDefs = [
        ['blue', translate('glowBlue')],
        ['red', translate('glowRed')],
        ['yellow', translate('glowYellow')],
        ['green', translate('glowGreen')],
      ];
      const activeGlowColor = normalizeGlowColor(preferences.glowColor);
      for (const [colorKey, colorLabel] of colorDefs) {
        const btn = createElement('button', '');
        btn.type = 'button';
        btn.setAttribute('data-glow-color', colorKey);
        btn.setAttribute('aria-pressed', String(colorKey === activeGlowColor));
        btn.classList.toggle('is-active', colorKey === activeGlowColor);
        const dot = createElement('span', 'gmh-color-dot');
        dot.style.backgroundColor = GLOW_COLOR_PRESETS[colorKey].dotHex;
        dot.setAttribute('aria-hidden', 'true');
        btn.append(dot, createElement('span', '', colorLabel));
        btn.addEventListener('click', () => {
          if (normalizeGlowColor(preferences.glowColor) === colorKey) return;
          preferences.glowColor = colorKey;
          savePreferences();
          applyProGlowVars();
          for (const item of colorSeg.children) {
            const selected = item === btn;
            item.classList.toggle('is-active', selected);
            item.setAttribute('aria-pressed', String(selected));
          }
        });
        colorSeg.appendChild(btn);
      }
      colorRow.appendChild(colorSeg);
      glowGroup.appendChild(colorRow);


      glowGroup.appendChild(
        makeMetricStepper(
          'inputBlurPx',
          translate('inputBlur'),
          INPUT_BLUR_MIN,
          INPUT_BLUR_MAX,
          INPUT_BLUR_STEP,
          'px',
          normalizeInputBlurPx
        )
      );
      glowGroup.appendChild(
        makeMetricStepper(
          'inputFeather',
          translate('inputFeather'),
          INPUT_FEATHER_MIN,
          INPUT_FEATHER_MAX,
          INPUT_FEATHER_STEP,
          '%',
          normalizeInputFeather
        )
      );

      const voiceGroup = section((translate('uiVoiceEffects')));
      const voiceRow = createElement('div', 'gmh-pref-row');
      const voiceMeta = createElement('div', 'gmh-pref-meta');
      voiceMeta.appendChild(createElement('span', 'gmh-pref-title', (translate('uiProRecordingWaves'))));
      voiceMeta.appendChild(createElement('small', 'gmh-pref-desc', (translate('uiReplaceTheWaveformWithBlue'))));
      const voiceActions = createElement('div', 'gmh-inline-actions');
      const voicePreviewBtn = createElement('button', 'gmh-mini-btn gmh-preview-btn');
      voicePreviewBtn.type = 'button';
      voicePreviewBtn.setAttribute('data-action', 'preview-voice-glow');
      voicePreviewBtn.title = (translate('uiPreviewWavesFor35S'));
      voicePreviewBtn.append(createIconSvg('play', 13), document.createTextNode((translate('uiPreviewGlow'))));
      voicePreviewBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        if(previewVoiceFluidGlow(3500)&&popoverEl&&voiceCanvas){
          const panel=popoverEl.getBoundingClientRect(),wave=voiceCanvas.getBoundingClientRect();
          if(panel.bottom>wave.top&&panel.top<wave.bottom&&panel.left<wave.right&&panel.right>wave.left)closePopover();
        }
      });
      const voiceToggleLabel = createElement('label', 'gmh-pool-toggle');
      const voiceCheckbox = createElement('input');
      voiceCheckbox.type = 'checkbox';
      voiceCheckbox.setAttribute('role', 'switch');
      voiceCheckbox.setAttribute('data-pref', 'voiceFluidGlow');
      voiceCheckbox.checked = preferences.voiceFluidGlow !== false;
      voiceCheckbox.addEventListener('change', () => {
        preferences.voiceFluidGlow = voiceCheckbox.checked;
        savePreferences();
        if (!voiceCheckbox.checked) {
          if (voiceGlowPreviewTimer !== null) {
            clearTimeout(voiceGlowPreviewTimer);
            voiceGlowPreviewTimer = null;
          }
          voiceGlowPreviewActive = false;
        }
        syncVoiceRecordingGlow();
      });
      voiceToggleLabel.appendChild(voiceCheckbox);
      voiceActions.append(voicePreviewBtn, voiceToggleLabel);
      voiceRow.append(voiceMeta, voiceActions);
      voiceGroup.appendChild(voiceRow);
    } else if (activeTab === 'features') {
      const interactGroup = section((translate('uiDisplayAndInteraction')));
      const modeRow = createElement('div', 'gmh-pref-row');
      modeRow.appendChild(createElement('span', 'gmh-pref-title', translate('displayModeTitle')));
      const modeSeg = createElement('div', 'gmh-seg-ctrl');
      modeSeg.setAttribute('role', 'group');
      modeSeg.setAttribute('aria-label', translate('displayModeTitle'));
      for (const [modeKey, modeLabel] of [
        ['used', translate('usedWord') + ' %'],
        ['remaining', translate('remainingWord') + ' %'],
      ]) {
        const btn = createElement('button', '', modeLabel);
        btn.type = 'button';
        btn.setAttribute('data-display-mode', modeKey);
        const active = preferences.displayMode === modeKey;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-pressed', String(active));
        btn.addEventListener('click', () => {
          if (preferences.displayMode === modeKey) return;
          preferences.displayMode = modeKey;
          savePreferences();
          syncDisplayMode();
          syncPopoverHeaderState();
        });
        modeSeg.appendChild(btn);
      }
      modeRow.appendChild(modeSeg);
      interactGroup.appendChild(modeRow);
      interactGroup.appendChild(
        buildPrefToggleRow('ctrlEnterSend', (translate('uiSendWithCtrlEnter')), (translate('uiEnterAddsALineCtrlEnter')))
      );
      interactGroup.appendChild(
        buildPrefToggleRow(
          'cleanExternalLinks',
          translate('cleanLinksTitle'),
          translate('cleanLinksDesc')
        )
      );

      const notifyGroup = section((translate('uiNotifications')));
      const notifyRow = createElement('div', 'gmh-pref-row');
      const notifyMeta = createElement('div', 'gmh-pref-meta');
      notifyMeta.appendChild(createElement('span', 'gmh-pref-title', (translate('uiBackgroundReplyAlert'))));
      notifyMeta.appendChild(createElement('small', 'gmh-pref-desc', (translate('uiWhenAwayClickTheAlert'))));
      const notifyActions = createElement('div', 'gmh-inline-actions');
      const testNotifyBtn = createElement('button', 'gmh-mini-btn gmh-preview-btn', (translate('uiTestNotification')));
      testNotifyBtn.type = 'button';
      testNotifyBtn.setAttribute('data-action', 'test-notify');
      testNotifyBtn.title = (translate('uiTestSystemNotificationsNow'));
      const notifyToggleLabel = createElement('label', 'gmh-pool-toggle');
      const notifyCheckbox = createElement('input');
      notifyCheckbox.type = 'checkbox';
      notifyCheckbox.setAttribute('role', 'switch');
      notifyCheckbox.setAttribute('data-pref', 'notifyOnDone');
      notifyCheckbox.checked = preferences.notifyOnDone !== false;
      notifyCheckbox.addEventListener('change', () => {
        preferences.notifyOnDone = notifyCheckbox.checked;
        savePreferences();
        if (notifyCheckbox.checked && typeof Notification === 'function' && Notification.permission === 'default') {
          void requestNotificationPermissionOnGesture();
        }
      });
      notifyToggleLabel.appendChild(notifyCheckbox);
      notifyActions.append(testNotifyBtn, notifyToggleLabel);
      const notifyStatus = createElement('small', 'gmh-pref-desc gmh-notify-status');
      notifyStatus.setAttribute('role', 'status');
      notifyStatus.setAttribute('data-role', 'notify-status');
      if (lastNotifyDiagnostic) notifyStatus.textContent = lastNotifyDiagnostic;
      testNotifyBtn.addEventListener('click', async () => {
        testNotifyBtn.disabled = true;
        notifyStatus.textContent = (translate('uiTestingNotifications'));
        try {
          const slotForName = SLOT_PATTERN.test(currentSlot) ? currentSlot : 'u0';
          const identity = resolveSlotIdentity(slotForName);
          const result = await dispatchSystemNotification({
            title: ('Gemini · '+translate('uiTestNotification')),
            text: identity.displayName + (' · '+translate('uiClickToReturnToThis')),
            isUserGesture: true,
          });
          lastNotifyDiagnostic = result.message;
          notifyStatus.textContent = result.message;
          setPopoverNotice(result.message);
        } finally {
          testNotifyBtn.disabled = false;
        }
      });
      notifyRow.append(notifyMeta, notifyActions, notifyStatus);
      notifyGroup.appendChild(notifyRow);

      const lockGroup = section((translate('uiModelAndReasoningLock')));
      renderLockSettings(lockGroup, buildPrefToggleRow);
    } else {
      const accounts = section((translate('uiAccounts')));
      accounts.appendChild(
        createElement('p', 'gmh-manage-tip', (translate('uiDragAccountsToReorderPriority')))
      );

      const addRow = createElement('div', 'gmh-add-slot-row');
      const slotInput = createElement('input', 'gmh-slot-input');
      slotInput.type = 'text';
      slotInput.placeholder = (translate('uiAccountIndexEg4'));
      slotInput.setAttribute('aria-label', (translate('uiNewAccountIndex')));

      const addBtn = createElement('button', 'gmh-text-btn', (translate('uiAdd')));
      addBtn.type = 'button';
      addBtn.addEventListener('click', () => {
        const normalizedSlot = 'u' + slotInput.value.trim().replace(/^\/?u\/?/i, '');
        if (!SLOT_PATTERN.test(normalizedSlot)) {
          setPopoverNotice((translate('uiEnterAValidIndexEg')));
          return;
        }
        if (preferences.accountPool.includes(normalizedSlot)) {
          setPopoverNotice((translate('uiAccountAlreadyListed')));
          return;
        }
        preferences.accountPool = [...preferences.accountPool, normalizedSlot];
        savePreferences();
        syncAccountPoolWatchers();
        setPopoverNotice('');
        renderInlineManageView();
      });
      addRow.append(slotInput, addBtn);
      accounts.appendChild(addRow);

      const list = createElement('div', 'gmh-pool-list');
      list.setAttribute('role', 'list');
      for (const slotId of preferences.accountPool) {
        const identity = resolveSlotIdentity(slotId);
        const row = createElement('div', 'gmh-pool-row');
        row.setAttribute('role', 'listitem');
        row.tabIndex = 0;
        row.dataset.slot = slotId;
        row.dataset.subHint =
          canonicalSlot(slotId) === canonicalSlot(currentSlot)
            ? (translate('uiCurrentAccount'))
            : !identity.hasCustomName
              ? (translate('uiPath')+' /u/') + identity.slotNumber
              : '';
        row.title = (translate('uiDragAccountsToReorderPriority')+' · '+translate('uiPath')+' /u/') + identity.slotNumber + '/app';

        const grip = createElement('span', 'gmh-drag-grip');
        grip.setAttribute('aria-hidden', 'true');
        grip.appendChild(createIconSvg('grip', 15));
        row.appendChild(grip);

        row.appendChild(createAvatarElement(identity, 28));

        const meta = createElement('div', 'gmh-pool-meta');
        meta.appendChild(createElement('span', 'gmh-pool-name', identity.displayName));
        meta.appendChild(createElement('small', 'gmh-pool-sub', ''));
        row.appendChild(meta);

        const colorBtn = createElement('button', 'gmh-slot-color-btn');
        colorBtn.type = 'button';
        colorBtn.setAttribute('data-action', 'pick-slot-color');
        colorBtn.setAttribute('data-slot', slotId);
        colorBtn.setAttribute('aria-label', (translate('uiChartColor')+' ') + identity.displayName);
        colorBtn.setAttribute('aria-expanded', 'false');
        colorBtn.title = (translate('uiSetChartAndHistoryMarker'));
        colorBtn.style.setProperty('--slot-color', historySlotColor(slotId));
        colorBtn.addEventListener('click', (event) => {
          event.stopPropagation();
          const existing = row.querySelector('.gmh-color-picker');
          for (const openPicker of list.querySelectorAll('.gmh-color-picker')) openPicker.remove();
          for (const b of list.querySelectorAll('.gmh-slot-color-btn')) b.setAttribute('aria-expanded', 'false');
          if (existing) return;
          colorBtn.setAttribute('aria-expanded', 'true');
          const pickerBox = createElement('div', 'gmh-color-picker');
          pickerBox.setAttribute('role', 'group');
          pickerBox.setAttribute('aria-label', identity.displayName + (' · '+translate('uiChooseColor')));
          const applySlotColor = (hex) => {
            const next = { ...normalizeSlotColors(preferences.slotColors) };
            if (hex) next[slotId === 'default' ? 'u0' : slotId] = hex.toUpperCase();
            else delete next[slotId === 'default' ? 'u0' : slotId];
            preferences.slotColors = next;
            savePreferences();
            const resolved = historySlotColor(slotId);
            colorBtn.style.setProperty('--slot-color', resolved);
            syncChartAppearance();
            for (const sw of pickerBox.querySelectorAll('.gmh-color-swatch')) {
              sw.setAttribute('aria-pressed', String(!!hex && sw.dataset.hex === hex.toUpperCase()));
            }
          };
          for (const [hex, labelKey] of SLOT_COLOR_PRESETS) {
        const label=translate(labelKey);
            const sw = createElement('button', 'gmh-color-swatch');
            sw.type = 'button';
            sw.dataset.hex = hex;
            sw.title = label;
            sw.setAttribute('aria-label', label);
            sw.style.backgroundColor = hex;
            sw.setAttribute('aria-pressed', String(preferences.slotColors?.[slotId === 'default' ? 'u0' : slotId] === hex));
            sw.addEventListener('click', () => applySlotColor(hex));
            pickerBox.appendChild(sw);
          }
          const resetBtn = createElement('button', 'gmh-text-btn', (translate('uiRestoreDefaults')));
          resetBtn.type = 'button';
          resetBtn.setAttribute('data-action', 'reset-slot-color');
          resetBtn.addEventListener('click', () => applySlotColor(''));
          pickerBox.append(resetBtn);
          row.appendChild(pickerBox);
        });
        row.appendChild(colorBtn);

        const toggleLabel = createElement('label', 'gmh-pool-toggle');
        const checkbox = createElement('input');
        checkbox.type = 'checkbox';
        checkbox.setAttribute('role', 'switch');
        checkbox.checked = preferences['view' + slotId] !== false;
        checkbox.addEventListener('change', () => {
          preferences['view' + slotId] = checkbox.checked;
          savePreferences();
        });
        toggleLabel.append(document.createTextNode((translate('uiViewQuota'))), checkbox);
        row.appendChild(toggleLabel);

        if (!DEFAULT_SLOTS.includes(slotId)) {
          const delBtn = createElement('button', 'gmh-mini-btn');
          delBtn.type = 'button';
          delBtn.title = (translate('uiRemove')+' ') + identity.displayName;
          delBtn.setAttribute('aria-label', (translate('uiRemove')+' ') + identity.displayName);
          delBtn.appendChild(createIconSvg('close', 14));
          delBtn.addEventListener('click', () => {
            preferences.accountPool = preferences.accountPool.filter((item) => item !== slotId);
            savePreferences();
            syncAccountPoolWatchers();
            renderInlineManageView();
          });
          row.appendChild(delBtn);
        }

        attachPoolCardDragHandlers(list, row);
        list.appendChild(row);
      }
      refreshPoolRankLabels(list);
      accounts.appendChild(list);

    }

    for (const input of popoverBodyEl.querySelectorAll('input[type=checkbox]')) {
      input.setAttribute('role', 'switch');
      const row = input.closest('.gmh-pref-row,.gmh-pool-row');
      const title = row.querySelector('.gmh-pref-title,.gmh-pool-name');
      const desc = row.querySelector('.gmh-pref-desc,.gmh-pool-sub');
      const key = 'gmh-opt-' + (input.dataset.pref || row.dataset.slot);
      if (title) {
        title.id = key;
        if (row.dataset.slot) {
          input.parentElement.id = key + '-toggle';
          input.setAttribute('aria-labelledby', key + ' ' + input.parentElement.id);
        } else {
          input.setAttribute('aria-labelledby', key);
        }
      }
      if (desc) {
        desc.id = key + '-desc';
        input.setAttribute('aria-describedby', desc.id);
      }
    }
    panel.scrollTop = scroll;
  }

  /** 打开浮层时，对无读数或重置时间已过期的非当前可见账号执行静默后台补新 */
  function refreshStalePoolAccountsSilently() {
    const nowMs = Date.now();
    for (const row of getPoolSnapshots()) {
      if (canonicalSlot(row.slotId) === canonicalSlot(currentSlot) || preferences['view' + row.slotId] === false) continue;
      const lastAttempt = lastAutoPoolFetchMap.get(row.slotId) || 0;
      if (nowMs - lastAttempt < AUTO_POOL_FETCH_COOLDOWN_MS) continue;

      const noData = !row.data.at || (row.curPct == null && row.weekPct == null);
      const curExpired = Number.isFinite(row.data.curResetAt) && row.data.curResetAt <= nowMs;
      const weekExpired = Number.isFinite(row.data.weekResetAt) && row.data.weekResetAt <= nowMs;
      if (!noData && !curExpired && !weekExpired) continue;

      lastAutoPoolFetchMap.set(row.slotId, nowMs);
      fetchUsageHtml(row.slotId).then((updated) => {
        if (updated && isPopoverOpen && !isManageMode) renderUnifiedPanel();
      });
    }
  }

  /** 手动刷新账号池中已勾选显示的全部槽位额度（按槽位去重并串行执行） */
  async function refreshSelectedAccounts() {
    if (!popoverRefreshBtn || popoverRefreshBtn.disabled) return;
    clearButtonRefreshRipple(popoverRefreshBtn, 16);
    popoverRefreshBtn.disabled = true;
    popoverRefreshBtn.classList.add('is-spinning');
    popoverRefreshBtn.setAttribute('aria-busy', 'true');
    let failure='';
    setPopoverNotice((translate('uiRefreshingAccounts')));
    try {
      const targets = preferences.accountPool.filter(
        (slotId) => preferences['view' + slotId] !== false
      );
      for (const slotId of targets) {
        lastAutoPoolFetchMap.set(slotId, Date.now());
        const ok=canonicalSlot(slotId)===canonicalSlot(currentSlot)?await refreshUsage(true,'manual'):await fetchUsageHtml(slotId);
        if(ok===false)failure=refreshErrors.get(slotId)||(translate('uiSomeAccountsAreOutOf'));
        if(guardUntil>Date.now())break;
      }
      setPopoverNotice('');
      renderUnifiedPanel();
    } catch (_) {
      failure=(translate('uiSomeUpdatesFailedTryLater'));
    } finally {
      if (popoverRefreshBtn) {
        popoverRefreshBtn.disabled = false;
        if(failure)showRefreshError(popoverRefreshBtn,failure);
        else triggerRefreshCompleteRipple(popoverRefreshBtn, 16, () => (translate('uiRefreshVisibleAccounts')));
      }
    }
  }

  /** 切换统一账号与设置浮层的开关状态。 */
  function toggleUnifiedPopover(triggerBtn) {
    if (!popoverEl) return;
    if (isPopoverOpen && !popoverEl.hidden) {
      if (triggerBtn===activeTriggerBtn) {
        closePopover();
        return;
      }
      activeTriggerBtn?.setAttribute('aria-expanded','false');
      isManageMode=false;
      if (triggerBtn===btnAccounts) historyView=null;
      activeTriggerBtn=triggerBtn;
      setPopoverNotice('');
      popoverBodyEl.replaceChildren();
      popoverBodyEl.scrollTop=0;
      renderUnifiedPanel();
      positionPopover();
      return;
    }

    isPopoverOpen = true;
    isManageMode = false;
    activeTriggerBtn = triggerBtn;
    if (triggerBtn===btnAccounts) historyView=null;
    setPopoverNotice('');

    popoverEl.hidden = false;
    popoverEl.classList.add('is-open');
    if (typeof popoverEl.showPopover === 'function') {
      try {
        if (!popoverEl.matches(':popover-open')) popoverEl.showPopover();
      } catch (_) {
        // 降级使用普通 fixed 浮层
      }
    }

    saveCurrentProfile();
    renderUnifiedPanel();
    positionPopover();
    if (!historyView) refreshStalePoolAccountsSilently();
  }

  /** 在 Shadow DOM 中构建完整 Widget（仅注入唯一一段统一样式表） */
  function ensureWidgetBuilt() {
    if (hostElement) return;
    hostElement = document.createElement('div');
    hostElement.id = 'gmh-chat-usage';
    hostElement.lang=detectLang();
    applyHostCapsuleTheme();

    shadowRootRef = hostElement.attachShadow
      ? hostElement.attachShadow({ mode: 'open' })
      : hostElement;

    const styleEl = document.createElement('style');
    styleEl.textContent = SHADOW_STYLESHEET;
    shadowRootRef.appendChild(styleEl);

    const shell = createElement('div', 'gmh-shell');
    capsulesContainer = createElement('div', 'gmh-capsules');

    const controls = createElement('div', 'gmh-controls');

    btnRefresh = createElement('button', 'gmh-icon-btn');
    syncGuardTooltip(btnRefresh);
    btnRefresh.type = 'button';
    btnRefresh.title = translate('refreshTitle');
    btnRefresh.setAttribute('aria-label', translate('refreshTitle'));
    btnRefresh.appendChild(createIconSvg('refresh', 17));
    btnRefresh.addEventListener('click', (event) => {
      event.stopPropagation();
      if (event.shiftKey) {
        testDelta(5, 2);
        return;
      }
      logInfo('manual refresh');
      refreshUsage(true, 'manual');
    });

    btnAccounts = createElement('button', 'gmh-icon-btn');
    verifyAccountEntry();
    btnAccounts.type = 'button';
    btnAccounts.title = (translate('uiAccountsLimits')+' (')+VERSION+')';
    btnAccounts.setAttribute('aria-label', (translate('uiAccountsLimits')));
    btnAccounts.setAttribute('aria-controls','gmh-panel');
    btnAccounts.setAttribute('aria-expanded', 'false');
    btnAccounts.classList.add('has-slot-bar');
    btnAccounts.appendChild(createIconSvg('accounts', 17));
    const acctBar = createElement('span', 'gmh-acct-color-bar');
    acctBar.setAttribute('aria-hidden', 'true');
    btnAccounts.appendChild(acctBar);
    syncCurrentSlotColor();
    btnAccounts.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleUnifiedPopover(btnAccounts);
      if(event.detail===0&&isPopoverOpen)popoverModeBtn.focus({preventScroll:true});
    });

    controls.append(btnRefresh, btnAccounts);
    shell.append(capsulesContainer,controls);
    shadowRootRef.appendChild(shell);
    // 统一浮层面板（合并多账号额度、内联口径切换与头像化账号管理）
    popoverEl = createElement('section', 'gmh-popover');
    popoverEl.setAttribute('popover', 'manual');
    popoverEl.id='gmh-panel';
    popoverEl.setAttribute('aria-labelledby','gmh-panel-title');
    popoverEl.setAttribute('role','dialog');
    popoverEl.hidden = true;

    const head = createElement('header', 'gmh-popover-head');
    popoverTitleEl = createElement('strong', 'gmh-popover-title', (translate('uiAccountsLimits')));

    popoverTitleEl.id='gmh-panel-title';
    let privacyVersionClicks = [];
    popoverTitleEl.addEventListener('click', (event) => {
      if (event.shiftKey) {
        event.preventDefault();
        togglePrivacyGuard();
        return;
      }
      if (event.target && event.target.closest && event.target.closest('.gmh-version')) {
        const now = Date.now();
        privacyVersionClicks = privacyVersionClicks.filter((ts) => now - ts < 2000);
        privacyVersionClicks.push(now);
        if (privacyVersionClicks.length >= 5) {
          privacyVersionClicks = [];
          togglePrivacyGuard();
        }
      }
    });
    // 面板顶部按钮全面纯 SVG 图标化（口径双态切换 + 旋转刷新全部 + 管理与设置 + 关闭）
    popoverModeBtn = createElement('button', 'gmh-head-icon-btn');
    popoverModeBtn.type = 'button';
    popoverModeBtn.setAttribute('data-action', 'toggle-mode');
    popoverModeBtn.appendChild(createModeIconSvg(preferences.displayMode, 17));
    popoverModeBtn.addEventListener('click', () => {
      preferences.displayMode = isRemainingMode() ? 'used' : 'remaining';
      savePreferences();
      syncDisplayMode();
      if(isManageMode)syncPopoverHeaderState();
      else renderUnifiedPanel();
    });

    popoverRefreshBtn = createElement('button', 'gmh-head-icon-btn');
    syncGuardTooltip(popoverRefreshBtn);
    popoverRefreshBtn.type = 'button';
    popoverRefreshBtn.title = (translate('uiRefreshVisibleAccounts'));
    popoverRefreshBtn.setAttribute('aria-label', (translate('uiRefreshVisibleAccounts')));
    popoverRefreshBtn.setAttribute('data-action', 'refresh-all');
    popoverRefreshBtn.appendChild(createIconSvg('refresh', 16));
    popoverRefreshBtn.addEventListener('click', () => {
      refreshSelectedAccounts();
    });

    popoverManageBtn = createElement('button', 'gmh-head-icon-btn');
    popoverManageBtn.type = 'button';
    popoverManageBtn.title = (translate('uiSettings'));
    popoverManageBtn.setAttribute('aria-label', (translate('uiSettings')));
    popoverManageBtn.setAttribute('data-action', 'toggle-manage');
    popoverManageBtn.appendChild(createIconSvg('settings', 16));
    popoverManageBtn.addEventListener('click', () => {
      if (historyView) {historyView=null;isManageMode=true;}
      else isManageMode = !isManageMode;
      setPopoverNotice('');
      renderUnifiedPanel(true);
      positionPopover();
    });

    const closeBtn = createElement('button', 'gmh-head-icon-btn');
    closeBtn.type = 'button';
    closeBtn.title = (translate('uiClose'));
    closeBtn.setAttribute('aria-label', (translate('uiClose')));
    closeBtn.setAttribute('data-action', 'close-popover');
    closeBtn.appendChild(createIconSvg('close', 16));
    closeBtn.addEventListener('click', closePopover);
    head.append(popoverTitleEl, popoverModeBtn, popoverRefreshBtn, popoverManageBtn, closeBtn);

    popoverNoticeEl = createElement('div', 'gmh-notice');
    popoverNoticeEl.setAttribute('role', 'status');
    popoverNoticeEl.hidden = true;

    popoverBodyEl = createElement('div', 'gmh-popover-body');
    popoverBodyEl.addEventListener('scroll', () => closeActiveDropdown(false), { passive: true });
    popoverEl.append(head, popoverNoticeEl, popoverBodyEl);
    shadowRootRef.appendChild(popoverEl);

    // 监听外部点击（使用 composedPath 穿透 Shadow 边界）与 Escape
    document.addEventListener('pointerdown', handleDocumentPointerDown, true);
    window.addEventListener('keydown', handleGlobalKeyDown, true);
    document.addEventListener('click',captureSubmittedModel,true);
    window.addEventListener('resize', closePopover);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', closePopover);
    }
  }

  /** Shadow DOM 外部点击自动收起浮层 */
  function handleDocumentPointerDown(event) {
    if (ownLockClick || !hostElement || !isPopoverOpen) return;
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    if (activeDropdown && !path.includes(activeDropdown.trigger) && !path.includes(activeDropdown.menu)) {
      closeActiveDropdown(false);
    }
    if (!path.includes(hostElement)) closePopover();
  }

  /** 按下 Escape 键自动收起浮层 */
  let handlingEnter=false;

  // 新对话偏好只保存选择器上的短名称（model / thinking / tools），不读取对话正文或账号信息。
  function lockLabel(value) {
    if (typeof value !== 'string') return '';
    const label = value.normalize('NFKC').replace(/\s+/g, ' ').trim();
    return !label ||
      label.length > 48 ||
      /[\u0040\uFF20:/\\?=]|[\w-]{25,}|password|bearer|token|secret|密钥|密码/i.test(label)
      ? ''
      : label;
  }
  function normalizeThinkingTier(raw) {
    const val = lockLabel(raw).toLowerCase();
    if (val === '低' || val === 'low') return '低';
    if (val === '中' || val === 'medium' || val === 'med') return '中';
    if (val === '高' || val === 'high') return '高';
    return '';
  }
  function splitModelAndThinking(rawModel, rawThinking = '') {
    let model = lockLabel(rawModel);
    let thinking = normalizeThinkingTier(rawThinking);
    const tailMatch = model.match(
      /^(.+?)(?:[\s·•\-—/|]+|[（(])\s*(?:思考[\s:：\-]*|thinking[\s:：\-]*)?(低|中|高|low|medium|med|high)(?:思考)?\s*[)）]?$/i
    );
    if (tailMatch) {
      const base = lockLabel(tailMatch[1]);
      if (base) {
        model = base;
        if (!thinking) thinking = normalizeThinkingTier(tailMatch[2]);
      }
    } else {
      const tightMatch = model.match(/^(.+?[A-Za-z0-9)])\s*(低|中|高)(?:思考)?$/);
      if (tightMatch) {
        const base = lockLabel(tightMatch[1]);
        if (base) {
          model = base;
          if (!thinking) thinking = normalizeThinkingTier(tightMatch[2]);
        }
      }
    }
    return { model, thinking };
  }
  function cleanLock(value) {
    if (!value || typeof value !== 'object') return { model: '', thinking: '', tools: [] };
    const { model, thinking } = splitModelAndThinking(value.model, value.thinking);
    const tools = Array.isArray(value.tools)
      ? [...new Set(value.tools.map(lockLabel).filter(Boolean))].slice(0, 6)
      : [];
    return { model, thinking, tools };
  }
  function hasLockTarget(target) {
    return Boolean(
      target &&
        (target.model ||
          target.thinking ||
          (Array.isArray(target.tools) && target.tools.length > 0))
    );
  }
  function formatLockTargetText(target) {
    const parts = [];
    if (target?.model) parts.push((translate('uiModel')+' · ') + target.model);
    if (target?.thinking) parts.push((translate('uiReasoningLevel')+' · ') + displayTier(target.thinking));
    if (Array.isArray(target?.tools) && target.tools.length) {
      parts.push(...target.tools);
    }
    return parts.join(' · ');
  }

  const lockPickers = {
    model:
      'button.input-area-switch,[data-test-id="bard-mode-menu-button"],[data-test-id*="mode-menu-button"],[data-test-id="model-selector"],[data-test-id*="model-picker"],bard-mode-switcher button[aria-haspopup],bard-mode-switcher button,button.model-picker,button[aria-label*="切换模型"],button[aria-label*="切換模型"],button[aria-label*="选择模型"],button[aria-label*="選擇模型"],button[aria-label*="Switch model" i],button[aria-label*="Select model" i],button[aria-label*="Change model" i],button[aria-label*="mode picker" i],button[aria-label*="model picker" i],[role="button"][aria-label*="切换模型"],[role="button"][aria-label*="Switch model" i],[role="button"][aria-label*="mode picker" i]',
    tool:
      'toolbox-drawer-button button,button.toolbox-drawer-button,button[data-test-id="toolbox-drawer-button"],button[data-test-id="tools-menu-button"],button[aria-label="工具"],button[aria-label="Tools" i]',
  };
  const MENU_CORE_SEL = '[role="menu"],[role="listbox"],.mat-mdc-menu-panel';
  const MENU_ANY_SEL = MENU_CORE_SEL + ',.cdk-overlay-pane';
  const lockItems =
    'button,[role="menuitem"],[role="menuitemradio"],[role="menuitemcheckbox"],[role="option"],[role="radio"]';
  const lockChips =
    '[data-test-id="selected-tool"],.selected-tool,.tool-chip,toolbox-drawer-button [aria-pressed="true"],button[data-tool-name][aria-pressed="true"],[data-test-id*="tool-chip"]';
  const GENERIC_PICKER_LABEL_RE =
    /^(?:切换模型|切換模型|选择模型|選擇模型|模型选择器?|工具|switch\s+model|select\s+model|change\s+model|mode\s+picker|model\s+picker|tools)(?:\s*[(（][^）)]*[)）])?$/i;
  const THINKING_ENTRY_RE =
    /思考等级|思考等級|思考预算|思考預算|思考深度|思考程度|thinking\s*(?:level|budget|depth|mode|effort)/i;
  const THINKING_OPTION_RES = {
    '低': /^(?:低|low)(?:[\s·•:：\-—(/（]|$)/i,
    '中': /^(?:中|medium|med)(?:[\s·•:：\-—(/（]|$)/i,
    '高': /^(?:高|high)(?:[\s·•:：\-—(/（]|$)/i,
  };

  function lockVisible(el) {
    if (!el || typeof el.getClientRects !== 'function') return false;
    return (
      !!el.getClientRects().length &&
      getComputedStyle(el).visibility === 'visible' &&
      !el.closest('[hidden],[aria-hidden="true"]')
    );
  }
  function lockEnabled(el) {
    return (
      lockVisible(el) &&
      !el.closest(':disabled,[aria-disabled="true"],.disabled') &&
      !el.querySelector('[fonticon="lock"],[data-mat-icon-name="lock"]')
    );
  }
  function isValidPicker(el) {
    return (
      lockVisible(el) &&
      !(hostElement && hostElement.contains(el)) &&
      !el.closest(MENU_ANY_SEL) &&
      !el.closest('a,button.send-button') &&
      !el.querySelector('[data-mat-icon-name="send"]')
    );
  }
  function picker(box, kind) {
    const sel = lockPickers[kind];
    if (box && typeof box.querySelectorAll === 'function') {
      const inside = [...box.querySelectorAll(sel)].find(isValidPicker);
      if (inside) return inside;
    }
    const scopes = [
      box?.parentElement,
      document.querySelector('chat-window,div.chat-container,div.content-container,main'),
      document,
    ].filter(Boolean);
    const boxTop = box && typeof box.getBoundingClientRect === 'function'
      ? box.getBoundingClientRect().top
      : null;
    for (const scope of scopes) {
      if (typeof scope.querySelectorAll !== 'function') continue;
      const candidates = [...scope.querySelectorAll(sel)].filter(isValidPicker);
      if (!candidates.length) continue;
      if (candidates.length === 1 || boxTop == null) return candidates[0];
      candidates.sort(
        (a, b) =>
          Math.abs(a.getBoundingClientRect().top - boxTop) -
          Math.abs(b.getBoundingClientRect().top - boxTop)
      );
      return candidates[0];
    }
    return null;
  }
  function stripLockLabelPrefix(text) {
    return String(text || '').replace(
      /^(?:当前模型|當前模型|切换模型|切換模型|选择模型|選擇模型|更改模型|模型|model|selected model|switch model|change model|select model|remove tool|移除工具)\s*[:：]\s*/i,
      ''
    );
  }
  function lockNames(el) {
    if (!el) return [];
    const copy = el.cloneNode(true);
    copy
      .querySelectorAll('svg,mat-icon,[aria-hidden="true"],.mat-mdc-menu-submenu-icon')
      .forEach((n) => n.remove());
    const childTexts = [...copy.querySelectorAll('span,div,strong,b,small,p,label')]
      .filter((n) => !n.children || n.children.length === 0)
      .map((n) => n.textContent);
    const raw = [
      el.dataset?.modelName,
      el.dataset?.toolName,
      el.getAttribute('data-value'),
      copy.querySelector('.model-name,.tool-name,.mdc-list-item__primary-text')?.textContent,
      ...childTexts,
      ...(String(el.innerText || '')).split(/[\r\n]+/),
      ...(String(copy.textContent || '')).split(/[\r\n]+/),
      copy.textContent,
      el.getAttribute('aria-label'),
      el.getAttribute('title'),
    ];
    const names = raw
      .map((x) => lockLabel(stripLockLabelPrefix(x)))
      .filter((x) => x && !GENERIC_PICKER_LABEL_RE.test(x));
    return [...new Set(names)];
  }
  const STANDALONE_TIER_RE = /^(?:低|中|高|低思考|中思考|高思考|low|medium|med|high)$/i;
  function extractTierFromText(raw) {
    const s = String(raw || '').normalize('NFKC').trim();
    if (!s) return '';
    const thinkMatch = s.match(/(?:思考|thinking)\s*[:：\-]?\s*(低|中|高|low|medium|med|high)\b/i);
    if (thinkMatch) return normalizeThinkingTier(thinkMatch[1]);
    const cleaned = lockLabel(stripLockLabelPrefix(s));
    if (cleaned) {
      if (STANDALONE_TIER_RE.test(cleaned)) {
        return normalizeThinkingTier(cleaned.replace(/思考$/i, ''));
      }
      const split = splitModelAndThinking(cleaned, '');
      if (split.thinking) return split.thinking;
    }
    const tailSeg = s.split(/[:：]/).pop().trim();
    const safeTail = lockLabel(tailSeg);
    if (safeTail) {
      if (STANDALONE_TIER_RE.test(safeTail)) return normalizeThinkingTier(safeTail.replace(/思考$/i, ''));
      const tailSplit = splitModelAndThinking(safeTail, '');
      if (tailSplit.thinking) return tailSplit.thinking;
    }
    return '';
  }
  function readCollapsedModelState(trigger) {
    if (!trigger) return { raw: '', model: '', thinking: '' };
    const copy = trigger.cloneNode(true);
    copy
      .querySelectorAll('svg,mat-icon,[aria-hidden="true"],.mat-mdc-menu-submenu-icon')
      .forEach((n) => n.remove());
    const leafTexts = [];
    const walker = document.createTreeWalker(copy, NodeFilter.SHOW_TEXT);
    let tn;
    while ((tn = walker.nextNode())) {
      const s = lockLabel(tn.nodeValue || '');
      if (s) leafTexts.push(s);
    }
    const cleanJoined = leafTexts.join(' ').replace(/\s+/g, ' ').trim();
    const visibleCandidates = [
      trigger.dataset?.modelName,
      copy.querySelector('.model-name,.mdc-list-item__primary-text')?.textContent,
      cleanJoined,
      ...leafTexts,
    ]
      .map((x) => lockLabel(stripLockLabelPrefix(x)))
      .filter((x) => x && !GENERIC_PICKER_LABEL_RE.test(x));
    let primary = visibleCandidates[0] || '';
    if (!primary) {
      const aria = trigger.getAttribute('aria-label') || trigger.getAttribute('title') || '';
      const cleaned = lockLabel(stripLockLabelPrefix(aria));
      if (cleaned && !GENERIC_PICKER_LABEL_RE.test(cleaned)) primary = cleaned;
    }
    let { model, thinking } = splitModelAndThinking(primary, '');
    if (model && !thinking) {
      for (const leaf of leafTexts) {
        if (STANDALONE_TIER_RE.test(leaf)) {
          thinking = normalizeThinkingTier(leaf.replace(/思考$/i, ''));
          if (thinking) break;
        }
      }
    }
    if (model && !thinking && cleanJoined) {
      const combined = splitModelAndThinking(cleanJoined, '');
      if (combined.thinking && (!combined.model || lockKey(combined.model) === lockKey(model))) {
        thinking = combined.thinking;
      }
    }
    if (model && !thinking) {
      for (const attr of ['aria-label', 'title']) {
        const val = trigger.getAttribute(attr) || '';
        if (!val) continue;
        const found = extractTierFromText(val);
        if (found) {
          thinking = found;
          break;
        }
      }
    }
    return { raw: primary || cleanJoined, model, thinking };
  }
  function lockKey(name) {
    return String(name || '').toLowerCase().replace(/\s+/g, ' ').trim();
  }
  function matchesLock(el, name) {
    if (!el || !name) return false;
    const key = lockKey(name);
    return lockNames(el).some((s) => lockKey(s) === key);
  }
  function matchesModelItem(el, targetModel) {
    if (!el || !targetModel) return false;
    const key = lockKey(targetModel);
    return lockNames(el).some((s) => {
      if (lockKey(s) === key) return true;
      const split = splitModelAndThinking(s, '');
      return split.model && lockKey(split.model) === key;
    });
  }
  function isThinkingSubmenuTrigger(item) {
    if (!item) return false;
    const text = [
      item.innerText || '',
      item.textContent || '',
      item.getAttribute('aria-label') || '',
      item.getAttribute('title') || '',
    ].join(' ');
    return THINKING_ENTRY_RE.test(text);
  }
  function isSubmenuEntry(item) {
    if (!item) return false;
    const hp = (item.getAttribute('aria-haspopup') || '').toLowerCase();
    return (
      hp === 'menu' ||
      hp === 'true' ||
      isThinkingSubmenuTrigger(item) ||
      !!item.querySelector('.mat-mdc-menu-submenu-icon')
    );
  }
  function matchesThinkingOption(item, targetTier) {
    const tier = normalizeThinkingTier(targetTier);
    const re = THINKING_OPTION_RES[tier];
    if (!re || !item) return false;
    const lines = [
      ...lockNames(item),
      ...String(item.innerText || '').split(/[\r\n]+/),
      ...String(item.textContent || '').split(/[\r\n]+/),
    ]
      .map((x) => lockLabel(x))
      .filter(Boolean);
    return lines.some((line) => re.test(line));
  }
  function isMenuItemSelected(item) {
    if (!item) return false;
    if (
      item.getAttribute('aria-checked') === 'true' ||
      item.getAttribute('aria-selected') === 'true' ||
      item.getAttribute('aria-pressed') === 'true' ||
      item.getAttribute('aria-current') === 'true'
    ) {
      return true;
    }
    const cls = item.classList;
    if (
      cls &&
      (cls.contains('selected') ||
        cls.contains('is-selected') ||
        cls.contains('active') ||
        cls.contains('is-active') ||
        cls.contains('checked') ||
        cls.contains('is-checked') ||
        cls.contains('mdc-list-item--selected') ||
        cls.contains('mat-mdc-option-active'))
    ) {
      return true;
    }
    const icons = item.querySelectorAll(
      'mat-icon[fonticon="check"],mat-icon[data-mat-icon-name="check"],mat-icon[fonticon="done"],mat-icon[data-mat-icon-name="done"],[data-test-id*="check"],.check-icon,.selected-icon,mat-icon,.google-symbols'
    );
    for (const icon of icons) {
      if (!lockVisible(icon) || getComputedStyle(icon).opacity === '0') continue;
      if (
        icon.matches(
          '[fonticon="check"],[data-mat-icon-name="check"],[fonticon="done"],[data-mat-icon-name="done"],[data-test-id*="check"],.check-icon,.selected-icon'
        )
      ) {
        return true;
      }
      const txt = String(icon.textContent || '').trim().toLowerCase();
      if (txt === 'check' || txt === 'done' || txt === 'check_circle') return true;
    }
    return false;
  }
  function selectedTools(box) {
    if (!box) return [];
    const active = [...box.querySelectorAll(lockChips)].filter(lockVisible);
    const tool = picker(box, 'tool');
    if (tool?.matches('[aria-pressed="true"],[data-tool-name]')) active.push(tool);
    return active;
  }

  let lastLockDiagnostic = '';
  let lastNotifyDiagnostic = '';

  // 模型目录按账号缓存；探测只展开菜单，不选择模型、不改动锁定目标。
  const catalogKey='gmh_model_choices_v1_'+currentSlot;
  let catalogBusy=null,catalogWatch=null,catalogExpiry=null;
  // 永久排除「自动 / Auto」，不允许纳入预设或下拉候选。
  const DISALLOWED_AUTO_MODEL_RE = /^(?:自动|自動|auto|automatic)(?:\s*[\(（][^）)]*[\)）])?$/i;
  function isDisallowedAutoModel(name) {
    return DISALLOWED_AUTO_MODEL_RE.test(lockLabel(name));
  }
  function cleanCatalog(values){
    const unique=new Map();
    for(const text of Array.isArray(values)?values:[]){
      const value=lockLabel(text);
      if(!value||isDisallowedAutoModel(value)||/^(?:check|done|expand_more|more_vert|radio_button_checked|help|反馈|设置|帮助|升级|upgrade|learn more|manage|订阅|了解)/i.test(value))continue;
      if(!unique.has(lockKey(value)))unique.set(lockKey(value),value);
    }
    return [...unique.values()].slice(0,20);
  }
  function catalogNames(panel){
    return cleanCatalog(getOwnMenuItems(panel).filter(n=>!isSubmenuEntry(n)&&!n.closest('a,[role=link]')).map(n=>{
      const names=lockNames(n);
      const primary=lockLabel(n.dataset.modelName||n.querySelector('.model-name')?.textContent);
      const alias=names.find(v=>/^(Neon|Helium|Fast|Thinking|Pro|快速|思考|专业版)$/i.test(v));
      const codeName=names.find(v=>/^[A-Z][A-Za-z0-9._-]{1,22}$/.test(v));
      return primary||alias||codeName||names[0];
    }));
  }
  function catalogTiers(panel){
    return ['低','中','高'].filter(tier=>getOwnMenuItems(panel).some(n=>matchesThinkingOption(n,tier)));
  }
  function fillCatalog(control,target){
    if(!control)return;
    const cache=readGmJson(catalogKey,{});
    const names=cleanCatalog(cache?.models);
    const opts=['',...names].map((label)=>({
      value:label,
      label:label||(names.length?(translate('uiCustomModel')):(translate('uiNoListTypeManually'))),
    }));
    const selected=names.find(n=>lockKey(n)===lockKey(target||''))||'';
    if(typeof control.setOptions==='function') control.setOptions(opts,selected);
    const tiers=cleanCatalog(cache?.levels);
    control.title=tiers.length?(translate('uiLevelsFound')+ ' · ')+tiers.map(displayTier).join(' / '):(translate('uiPageModels'));
  }
  function storeCatalog(models,levels){
    const old=readGmJson(catalogKey,{});
    const next={models:cleanCatalog(models?.length?models:old?.models),levels:cleanCatalog(levels?.length?levels:old?.levels)};
    if(!next.models.length||JSON.stringify(old)===JSON.stringify(next))return;
    writeGmJson(catalogKey,next);
    for(const el of popoverBodyEl?.querySelectorAll('.gmh-model-select')||[]){
      const preset=el.dataset.preset==='high'?preferences.highTarget:preferences.chatTarget;
      fillCatalog(el,preset?.model||'');
    }
  }
  let manualTierClickHandler = null;
  function stopCatalogWatch(){
    catalogWatch?.disconnect();catalogWatch=null;clearTimeout(catalogExpiry);catalogExpiry=null;
    if(manualTierClickHandler){
      document.removeEventListener('click',manualTierClickHandler,true);
      manualTierClickHandler=null;
    }
  }
  function observeManualPicker(trigger){
    stopCatalogWatch();
    let main=null, lastSub=null;
    const previous=new Set(getVisibleMenuPanels());
    const read=()=>{
      const menus=getVisibleMenuPanels().filter(p=>!previous.has(p));
      if(main&&!menus.includes(main)){stopCatalogWatch();return}
      if(!menus.length)return;
      if(!main){
        const id=trigger.getAttribute('aria-controls');
        main=menus.find(p=>p.id===id||getOwnMenuItems(p).some(isThinkingSubmenuTrigger))||
          (menus.length===1&&getOwnMenuItems(menus[0]).some(n=>matchesModelItem(n,readCollapsedModelState(trigger).model))?menus[0]:null);
      }
      if(!main)return;
      const sub=menus.find(p=>p!==main&&catalogTiers(p).length);
      if(sub)lastSub=sub;
      storeCatalog(catalogNames(main),sub?catalogTiers(sub):[]);
    };
    manualTierClickHandler=e=>{
      if(!e.isTrusted||ownLockClick||!lastSub?.isConnected)return;
      const item=e.target?.closest?.('[role="menuitem"],[role="menuitemradio"],[role="option"],button');
      if(!item||!lastSub.contains(item))return;
      const tier=extractTierFromText(item.innerText||item.textContent||'');
      const curModel=readCollapsedModelState(trigger).model||lastObservedModel.model;
      if(curModel&&tier){
        rememberObservedModel({model:curModel,thinking:tier});
        setTimeout(()=>{if(!inputDisposed)syncChatLock()},0);
      }
    };
    document.addEventListener('click',manualTierClickHandler,true);
    catalogWatch=new MutationObserver(read);
    catalogWatch.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['aria-expanded','aria-hidden']});
    catalogExpiry=setTimeout(stopCatalogWatch,15000);
  }
  function catalogInteraction(e){
    if(ownLockClick||!e.isTrusted)return;
    const shortcut=e.type==='keydown'&&(e.ctrlKey||e.metaKey)&&e.shiftKey&&e.key?.toLowerCase()==='m';
    if(!catalogBusy&&!shortcut&&e.type!=='pointerdown')return;
    if(!catalogBusy&&!shortcut&&!e.target.closest?.(lockPickers.model))return;
    const trigger=picker(currentInputContainer,'model');
    if(catalogBusy){
      catalogBusy.cancel=true;
      catalogBusy.manual=!!(shortcut||trigger?.contains(e.target)||e.target.closest?.(MENU_ANY_SEL));
      revealCatalog();
    }
    if(trigger&&(shortcut||(e.type==='pointerdown'&&trigger.contains(e.target))))observeManualPicker(trigger);
  }
  function revealCatalog(){
    for(const panel of catalogBusy?.owned||[])panel.removeAttribute('data-gmh-scanning');
  }
  function catalogSafe(box) {
    return box?.isConnected && !inputDisposed && document.visibilityState==='visible' &&
      !lockJob && !catalogBusy && !voiceSession && !isGeneratingResponse(box) && !getVisibleMenuPanels().length;
  }
  async function scanCatalog(){
    const box=currentInputContainer;
    if(!catalogSafe(box))return (translate('uiSwitchManuallyOrWait'));
    const trigger=picker(box,'model');
    if(!lockEnabled(trigger)||trigger.getAttribute('aria-expanded')==='true')return (translate('uiModelButtonUnavailable'));
    stopCatalogWatch();
    const before=new Set(getVisibleMenuPanels()),focus=shadowRootRef?.activeElement||document.activeElement;
    const job=catalogBusy={force:true,box,signature:JSON.stringify(preferences.chatTarget),cancel:false,manual:false};
    // 仅遮罩、读取和关闭由当前切换器或其思考等级入口打开的菜单。
    const owned=job.owned=new Set();
    let first=null,entry=null;
    function belongs(panel,button){
      const ids=button.getAttribute('aria-controls')||button.getAttribute('aria-owns');
      if(ids)return ids.split(/\s+/).some(id=>{
        const linked=document.getElementById(id);
        return linked&&(panel===linked||linked.contains(panel)||panel.contains(linked));
      });
      if(button!==trigger)return catalogTiers(panel).length>=2;
      const items=getOwnMenuItems(panel);
      const current=readCollapsedModelState(trigger).model;
      return items.some(isThinkingSubmenuTrigger)||items.some(n=>n.matches('[data-model-name]'))||
        (current&&items.length>=2&&items.some(n=>matchesModelItem(n,current)));
    }
    const mask=()=>{
      if(job.cancel)return;
      for(const panel of getVisibleMenuPanels()){
        if(before.has(panel)||owned.has(panel))continue;
        if(!first&&belongs(panel,trigger))first=panel;
        else if(!entry||!belongs(panel,entry))continue;
        owned.add(panel);
        panel.setAttribute('data-gmh-scanning','1');
      }
    };
    const observer=new MutationObserver(mask);
    observer.observe(document.body,{childList:true,subtree:true});
    try{
      lockClick(trigger);mask();await lockWait(180);
      if(job.cancel||box!==currentInputContainer)return (translate('uiScanStopped'));
      mask();
      if(!first)return (translate('uiNoMenuTypeManually'));
      const models=catalogNames(first);
      entry=getOwnMenuItems(first).find(isThinkingSubmenuTrigger);
      const sub=entry?(await openSubmenuPanel(job,first,entry)).panel:null;
      if(job.cancel||box!==currentInputContainer)return (translate('uiScanStopped'));
      mask();
      const levels=catalogTiers(owned.has(sub)?sub:null);
      if(!models.length)return (translate('uiNoAvailableModels'));
      storeCatalog(models,levels);
      return (translate('uiModelsFound')+' ')+models.length+(levels.length?' · '+levels.map(displayTier).join(' / '):'');
    }catch(_){return (translate('uiScanIncompleteTypeManually'))}
    finally{
      try{await dismissOpenedMenus(job,before,trigger)}
      finally{
        observer.disconnect();revealCatalog();catalogBusy=null;
      syncChatLock();
        if(!job.cancel&&focus?.isConnected&&focus!==document.body)focus.focus({preventScroll:true});
      }
    }
  }
  function stopCatalog(){
    stopCatalogWatch();
    if(catalogBusy){catalogBusy.cancel=true;revealCatalog()}
  }

  // 录制和触发共用物理按键名，组合键按固定顺序保存，不记录输入内容。
  function normalizeLockShortcut(value, fallback = DEFAULT_PREFERENCES.lockShortcut){
    const parts=typeof value==='string'?value.split('+'):[];
    const key=parts.pop()||'';
    const modifiers=['Ctrl','Alt','Shift','Meta'].filter(m=>parts.includes(m));
    if(!modifiers.length || modifiers.length!==parts.length ||
       !/^[A-Z0-9][A-Za-z0-9]{0,23}$/.test(key) ||
       /^(?:Shift|Control|Alt|Meta|Escape|Unidentified|Process|Dead)$/.test(key) ||
       (modifiers.join('')==='Shift' && !/^F(?:[1-9]|1[0-2])$/.test(key)))return fallback;
    return [...modifiers,key].join('+');
  }
  function eventLockShortcut(event){
    if(event.isComposing || event.keyCode===229 || event.getModifierState?.('AltGraph'))return '';
    const raw=event.code || (event.key===' '?'Space':event.key?.length===1?event.key.toUpperCase():event.key);
    if(!raw || /^(?:Alt|Ctrl|Control|Shift|Meta)(?:Left|Right)?$/.test(raw))return '';
    const key=raw.replace(/^(?:Key(?=[A-Z]$)|Digit(?=[0-9]$))/,'');
    const combo=[event.ctrlKey&&'Ctrl',event.altKey&&'Alt',event.shiftKey&&'Shift',event.metaKey&&'Meta',key]
      .filter(Boolean).join('+');
    return normalizeLockShortcut(combo,'')===combo?combo:'';
  }
  const lockDescription=()=> (translate('uiEitherPresetIsValid')+' · ')+preferences.lockShortcut+(' → '+translate('uiMainModel')+' · ')+preferences.highShortcut+(' → '+translate('uiHighReasoning'));
  function buildShortcutRow(labelText, prefKey, otherPrefKey, defaultKey, onCommit){
    const row=createElement('div','gmh-pref-row gmh-shortcut');
    const value=createElement('output','',preferences[prefKey]);
    const record=createElement('button','gmh-text-btn',(translate('uiRecordShortcut')));
    const reset=createElement('button','gmh-text-btn',(translate('uiRestoreDefaults')));
    record.type=reset.type='button';
    record.dataset.action='record-shortcut';
    record.dataset.preset=prefKey;
    reset.dataset.action='reset-shortcut';
    reset.dataset.preset=prefKey;
    const idle=()=>{
      record.setAttribute('aria-pressed','false');
      record.textContent=(translate('uiRecordShortcut'));
      value.textContent=preferences[prefKey];
    };
    const commit=combo=>{
      if(combo===preferences[otherPrefKey]){
        value.textContent=(translate('uiShortcutAlreadyUsedPickAnother'));
        return;
      }
      preferences[prefKey]=combo;
      idle();
      onCommit?.();
      savePreferences();syncChatLock();
    };
    idle();
    record.onclick=()=>{
      if(record.getAttribute('aria-pressed')==='true'){idle();return}
      record.focus({preventScroll:true});
      record.setAttribute('aria-pressed','true');
      record.textContent=(translate('uiCancelRecording'));
      value.textContent=(translate('uiPressKeysEscCancels'));
    };
    record.onblur=idle;
    record.onkeydown=event=>{
      if(record.getAttribute('aria-pressed')!=='true'||event.isComposing||event.keyCode===229)return;
      if(event.key==='Tab'&&!event.ctrlKey&&!event.altKey&&!event.metaKey)return;
      event.preventDefault();event.stopPropagation();
      if(event.key==='Escape'){idle();return}
      const combo=eventLockShortcut(event);
      if(combo&&!event.repeat)commit(combo);
      else if(!event.repeat)value.textContent=('Alt / Ctrl / Meta + '+translate('uiKey')+' | Shift + F1–F12');
    };
    reset.onclick=()=>commit(defaultKey);
    row.append(createElement('span','gmh-pref-title',labelText),value,record,reset);
    return row;
  }

  function renderLockSettings(group, toggle) {
    const row=toggle('lockNewChat',(translate('uiCheckAndSwitchTwoPresets')),lockDescription());
    const glowRow=toggle('highGlowEnabled',(translate('uiStarsForHighReasoning')),(translate('uiTurningOffKeepsPurpleAnd')));
    const refreshDesc=()=>{
      row.querySelector('.gmh-pref-desc').textContent=lockDescription();
    };
    const drawAllCards=[];

    function buildPresetCard(presetKey, cssMod, titleText, shortcutPref, otherShortcutPref, defaultKey) {
      const targetKey = presetKey === 'high' ? 'highTarget' : 'chatTarget';
      const getTarget = () => preferences[targetKey];
      const setTarget = (val) => { preferences[targetKey] = cleanLock(val); };

      const card = createElement('section', 'gmh-preset-card ' + cssMod);
      card.setAttribute('data-preset-card', presetKey);
      card.append(createElement('div', 'gmh-preset-card-title', titleText));

      const shortcutRow = buildShortcutRow((translate('uiShortcut')), shortcutPref, otherShortcutPref, defaultKey, refreshDesc);

      const modelRow = createElement('div', 'gmh-pref-row');
      const modelInput = createElement('input', 'gmh-slot-input gmh-lock-model-input');
      modelInput.type = 'text';
      modelInput.placeholder = presetKey === 'high' ? (translate('uiLeaveBlankForOneModel')) : ('Neon / Helium');
      modelInput.setAttribute('data-role', 'lock-model-input');
      modelInput.setAttribute('data-preset', presetKey);
      modelInput.setAttribute('aria-label', titleText + (translate('uiModelName')));
      const choose = createCustomDropdown({
        className: 'gmh-model-select',
        ariaLabel: titleText + (translate('uiPageModels')),
        dataset: { preset: presetKey },
        options: [],
        value: '',
        onChange: (val) => {
          if (!val) { modelInput.focus(); modelInput.select(); return; }
          modelInput.value = val;
          commitModelInput();
        },
      });
      const scan = createElement('button', 'gmh-model-scan');
      scan.type = 'button'; scan.title = (translate('uiRescan')); scan.setAttribute('aria-label', scan.title);
      scan.append(createIconSvg('refresh', 16));
      modelRow.append(createElement('span', 'gmh-pref-title', (translate('uiModel'))), choose, scan, modelInput);

      const thinkRow = createElement('div', 'gmh-pref-row');
      const thinkSeg = createElement('div', 'gmh-seg-ctrl gmh-think-seg');
      thinkSeg.setAttribute('role', 'group');
      thinkSeg.setAttribute('aria-label', titleText + (translate('uiReasoningLevel')));
      const thinkButtons = [];
      for (const [tierVal, labelText, tierKey] of [
        ['', (translate('uiUnlocked')), 'none'],
        ['低', (translate('uiLow')), 'low'],
        ['中', (translate('uiMedium')), 'mid'],
        ['高', (translate('uiHigh')), 'high'],
      ]) {
        const btn = createElement('button', '', labelText);
        btn.type = 'button';
        btn.setAttribute('data-lock-thinking', tierVal);
        btn.setAttribute('data-tier', tierKey);
        thinkSeg.appendChild(btn);
        thinkButtons.push({ btn, tierVal });
      }
      thinkRow.append(createElement('span', 'gmh-pref-title', (translate('uiReasoningLevel'))), thinkSeg);

      const line = createElement('div', 'gmh-pref-row gmh-lock-actions');
      const summary = createElement('small', 'gmh-pref-desc');
      summary.setAttribute('role', 'status');
      summary.setAttribute('data-role', 'lock-status');
      summary.setAttribute('data-preset', presetKey);

      const capture = createElement('button', 'gmh-mini-btn gmh-preview-btn', (translate('uiUseCurrent')));
      capture.type = 'button';
      capture.setAttribute('data-action', 'lock-capture');
      capture.setAttribute('data-preset', presetKey);

      const testRun = createElement('button', 'gmh-mini-btn gmh-preview-btn', (translate('uiTestNow')));
      testRun.type = 'button';
      testRun.setAttribute('data-action', 'lock-test-run');
      testRun.setAttribute('data-preset', presetKey);

      const clear = createElement('button', 'gmh-mini-btn gmh-preview-btn', (translate('uiClear')));
      clear.type = 'button';
      clear.setAttribute('data-action', 'lock-clear');
      clear.setAttribute('data-preset', presetKey);

      function draw(customStatus) {
        const target = getTarget();
        fillCatalog(choose, target.model);
        if (modelInput.value !== (target.model || '') && !customStatus?.includes((translate('uiCannotLock')))) {
          modelInput.value = target.model || '';
        }
        for (const { btn, tierVal } of thinkButtons) {
          const active = (target.thinking || '') === tierVal;
          btn.classList.toggle('is-active', active);
          btn.setAttribute('aria-pressed', String(active));
        }
        const desc = formatLockTargetText(target);
        summary.textContent = customStatus || (desc ? (translate('uiSet')+ ' · ') + desc : (translate('uiNotSet')));
        clear.disabled = !hasLockTarget(target);
        testRun.disabled = !hasLockTarget(target);
      }

      const commitModelInput = () => {
        const raw = modelInput.value;
        if (isDisallowedAutoModel(raw)) {
          modelInput.value = getTarget().model || '';
          draw((translate('uiChooseASpecificModelAuto')));
          return;
        }
        const cur = getTarget();
        setTarget({ ...cur, model: raw, thinking: cur.thinking });
        savePreferences();
        draw();
        syncChatLock();
      };
      scan.onclick = async () => {
        scan.disabled = true; summary.textContent = (translate('uiReadingModelMenu'));
        try {
          const msg = await scanCatalog();
          for (const fn of drawAllCards) fn();
          draw(msg);
        } finally { scan.disabled = false; }
      };
      modelInput.addEventListener('change', commitModelInput);
      modelInput.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') { event.preventDefault(); commitModelInput(); }
      });
      for (const { btn, tierVal } of thinkButtons) {
        btn.addEventListener('click', () => {
          const cur = getTarget();
          if ((cur.thinking || '') === tierVal) return;
          setTarget({ ...cur, thinking: tierVal });
          savePreferences();
          draw();
          syncChatLock();
        });
      }
      capture.addEventListener('click', () => {
        const btn = picker(currentInputContainer, 'model');
        const state = readCollapsedModelState(btn);
        if (!state.model) { draw((translate('uiModelButtonMissing'))); return; }
        if (isDisallowedAutoModel(state.model)) {
          draw((translate('uiChooseASpecificModelAuto')));
          return;
        }
        const cur = getTarget();
        const nextThinking = state.thinking || cur.thinking || '';
        const capturedTools = currentInputContainer
          ? selectedTools(currentInputContainer).map((n) => lockNames(n)[0]).filter(Boolean)
          : [];
        setTarget({ model: state.model, thinking: nextThinking, tools: capturedTools });
        savePreferences();
        draw((translate('uiCaptured')+ ' · ') + formatLockTargetText(getTarget()));
        syncChatLock();
      });
      testRun.addEventListener('click', async () => {
        if (!hasLockTarget(getTarget())) { draw((translate('uiSetAModelFirst'))); return; }
        testRun.disabled = true; summary.textContent = (translate('uiTestingSwitch'));
        try {
          const res = await runChatLockAlignment({ force: true, preset: presetKey });
          draw(res.ok ? (translate('uiTestPassed')+ ' · ') + (res.detail || formatLockTargetText(getTarget())) : (translate('uiTestIncomplete')+ ' · ') + (res.reason || (translate('uiUnknownCause'))));
        } finally {
          testRun.disabled = !hasLockTarget(getTarget());
        }
      });
      clear.addEventListener('click', () => {
        setTarget(null);
        lastModelError = '';
        savePreferences();
        draw((translate('uiCleared')));
        syncChatLock();
      });

      drawAllCards.push(draw);
      draw();
      line.append(summary, capture, testRun, clear);
      card.append(shortcutRow, modelRow, thinkRow, line);
      return card;
    }

    const normalCard = buildPresetCard('normal', 'is-normal', (translate('uiPreset')+' 1 · '+translate('uiMainModel')), 'lockShortcut', 'highShortcut', DEFAULT_PREFERENCES.lockShortcut);
    const highCard = buildPresetCard('high', 'is-high', (translate('uiPreset')+' 2 · '+translate('uiHighReasoning')), 'highShortcut', 'lockShortcut', DEFAULT_PREFERENCES.highShortcut);
    group.append(row, normalCard, highCard, glowRow);
  }

  // 仅由快捷键和试跑按钮启动对齐。路由与模型变化只更新提示。
  let lockPath = '';
  let lockJob=null, ownLockClick=false, watchedModel=null, modelObserver=null;
  function resetLockRoute(){
    if(lockPath===location.pathname)return;
    lockPath=location.pathname;
    if(lockJob)lockJob.cancel=true;
  }
  function withOwnLockAction(fn) {
    ownLockClick = true;

    try {
      return fn();
    } finally {
      ownLockClick = false;
    }
  }
  function takeOverLock(event) {
    if (!lockJob || ownLockClick || !event.isTrusted || event.composedPath().includes(hostElement)) return;
    if (event.type==='keydown' && (event.key==='Escape'||((event.ctrlKey||event.metaKey)&&event.shiftKey&&/^m$/i.test(event.key))) ||
        event.type==='input' && currentInputContainer?.contains(event.target) ||
        (event.type==='pointerdown'||event.type==='click') && event.target.closest?.(MENU_ANY_SEL+','+lockPickers.model+','+lockPickers.tool+','+lockChips)) {
      lockJob.manual=true;
      lockJob.cancel=true;
    }
  }
  function lockAlive(job) {
    const curTarget = job.targetKey === 'highTarget' ? preferences.highTarget : preferences.chatTarget;
    return !job.cancel && !inputDisposed && job.box?.isConnected &&
      (!job.path || job.path===location.pathname) && job.signature===JSON.stringify(curTarget);
  }
  function lockClick(el) {
    withOwnLockAction(() => {
      el.click();
    });
  }
  const lockWait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  function getVisibleMenuPanels() {
    const corePanels = [...document.querySelectorAll(MENU_CORE_SEL)].filter(
      (el) => lockVisible(el) && el.querySelector(lockItems)
    );
    const bareOverlays = [...document.querySelectorAll('.cdk-overlay-pane')].filter(
      (el) =>
        lockVisible(el) &&
        el.querySelector(lockItems) &&
        !el.querySelector(MENU_CORE_SEL)
    );
    return [...new Set([...corePanels, ...bareOverlays])];
  }
  function getOwnMenuItems(panel) {
    if (!panel) return [];
    const items = [...panel.querySelectorAll(lockItems)].filter(lockEnabled);
    if (!panel.matches(MENU_CORE_SEL)) return items;
    return items.filter((item) => item.closest(MENU_CORE_SEL) === panel);
  }
  async function dismissOpenedMenus(job, preExistingPanels, trigger) {
    if (job.manual) return;
    for (let round = 0; round < 2; round++) {
      const openNew = getVisibleMenuPanels().filter(p=>!preExistingPanels.has(p)&&(!job.owned||job.owned.has(p)));
      if(job.owned&&!openNew.length)return;
      const expanded = trigger?.isConnected && trigger.getAttribute('aria-expanded') === 'true';
      if (!openNew.length && !expanded) return;
      const topPanel = openNew[openNew.length - 1] || null;
      const keyTarget =
        (topPanel && getOwnMenuItems(topPanel)[0]) || topPanel || trigger || document.body;
      withOwnLockAction(() => {
        keyTarget.dispatchEvent(
          new KeyboardEvent('keydown', {
            key: 'Escape',
            code: 'Escape',
            keyCode: 27,
            bubbles: true,
            cancelable: true,
          })
        );
      });
      await lockWait(90);
    }
    const stillOpen = getVisibleMenuPanels().filter((p) => !preExistingPanels.has(p)&&(!job.owned||job.owned.has(p)));
    if (
      !job.manual &&
      stillOpen.length > 0 &&
      trigger?.isConnected &&
      trigger.getAttribute('aria-expanded') === 'true'
    ) {
      lockClick(trigger);
    }
  }
  function openWithArrow(subEntry){
    withOwnLockAction(() => {
      if (typeof subEntry.focus === 'function') subEntry.focus();
      subEntry.dispatchEvent(
        new KeyboardEvent('keydown', {
          key: 'ArrowRight',
          code: 'ArrowRight',
          keyCode: 39,
          bubbles: true,
          cancelable: true,
        })
      );
    });
  }
  async function openSubmenuPanel(job, level1Panel, subEntry) {
    const beforeSub = new Set(getVisibleMenuPanels());
    const findSubPanel = () => {
      const ctrlId =
        subEntry.getAttribute('aria-controls') || subEntry.getAttribute('aria-owns') || '';
      const controlled = ctrlId ? document.getElementById(ctrlId) : null;
      const added = getVisibleMenuPanels().filter(
        (p) => !beforeSub.has(p) && p !== level1Panel && (!job.owned||job.owned.has(p))
      );
      if (controlled) {
        const hit = added.find((p) => p === controlled || p.contains(controlled));
        if (hit) return hit;
        if (lockVisible(controlled) && controlled !== level1Panel && controlled.querySelector(lockItems)) {
          return controlled;
        }
      }
      return added[added.length - 1] || null;
    };

    // 1) hover (pointerenter / mouseenter / mouseover) + 180ms
    withOwnLockAction(() => {
      const PtrEvt = typeof PointerEvent === 'function' ? PointerEvent : MouseEvent;
      subEntry.dispatchEvent(new PtrEvt('pointerenter', { bubbles: false, cancelable: true }));
      subEntry.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false, cancelable: true }));
      subEntry.dispatchEvent(new MouseEvent('mouseover', { bubbles: true, cancelable: true }));
    });
    await lockWait(180);
    if (!lockAlive(job)) return { panel: null, level1Closed: false };
    let panel = findSubPanel();
    if (panel) return { panel, level1Closed: false };

    // 2) click() + 180ms
    lockClick(subEntry);
    await lockWait(180);
    if (!lockAlive(job)) return { panel: null, level1Closed: false };
    panel = findSubPanel();
    if (panel) return { panel, level1Closed: false };
    if (!lockVisible(level1Panel)) return { panel: null, level1Closed: true };

    // 3) focus() + ArrowRight + 180ms
    openWithArrow(subEntry);
    await lockWait(180);
    if (!lockAlive(job)) return { panel: null, level1Closed: false };
    return { panel: findSubPanel(), level1Closed: false };
  }

  // 等待连续两次读到相同的就绪节点，避免点击 Angular 正在替换的旧菜单。
  async function stableLockNode(job, read) {
    let last = null;
    for (let i = 0; i < 10; i++) {
      await lockWait(100);
      if (!lockAlive(job)) return null;
      const node = read();
      if (node && node === last && lockEnabled(node)) return node;
      last = node;
    }
    return null;
  }
  async function alignModelAndThinking(job, targetModel, targetThinking, verifyOnly = false) {
    const trigger = picker(job.box, 'model');
    if (!trigger) return { ok: false, reason: (translate('uiModelButtonMissing')) };
    if (!lockEnabled(trigger)) return { ok: false, reason: (translate('uiModelButtonUnavailable')) };

    const collapsed = readCollapsedModelState(trigger);
    const modelAlreadyOk =
      !targetModel ||
      (collapsed.model && lockKey(collapsed.model) === lockKey(targetModel)) ||
      matchesLock(trigger, targetModel);
    const thinkingAlreadyOk =
      !targetThinking || (collapsed.thinking && collapsed.thinking === targetThinking);

    if (modelAlreadyOk && thinkingAlreadyOk && (!job.force || verifyOnly)) {
      return {
        ok: true,
        detail: [targetModel, targetThinking ? (translate('uiReasoningLevel')+' · ') + displayTier(targetThinking) : '']
          .filter(Boolean)
          .join(' + '),
      };
    }

    const initialPanels = new Set(getVisibleMenuPanels());
    const openLevel1 = async () => {
      const curTrigger = picker(job.box, 'model') || trigger;
      if (!curTrigger || !lockEnabled(curTrigger)) return null;
      const before = new Set(getVisibleMenuPanels());
      if (curTrigger.getAttribute('aria-expanded') !== 'true') {
        lockClick(curTrigger);
        await lockWait(200);
      } else {
        const existingNew = getVisibleMenuPanels().filter((p) => !initialPanels.has(p));
        if (existingNew.length) return existingNew[0];
        lockClick(curTrigger);
        await lockWait(120);
        if (!lockAlive(job) || !lockEnabled(curTrigger)) return null;
        lockClick(curTrigger);
        await lockWait(200);
      }
      const ctrlId = curTrigger.getAttribute('aria-controls') || '';
      const controlled = ctrlId ? document.getElementById(ctrlId) : null;
      const added = getVisibleMenuPanels().filter((p) => !before.has(p));
      if (controlled) {
        const hit = added.find((p) => p === controlled || p.contains(controlled));
        if (hit) return hit;
      }
      return added[added.length - 1] || getVisibleMenuPanels().find((p) => !initialPanels.has(p)) || null;
    };

    try {
      let level1 = await openLevel1();
      if (!lockAlive(job)) return { ok: false, reason: (translate('uiCancelledOrUserTookOver')) };
      if (!level1) return { ok: false, reason: (translate('uiModelMenuDidNotOpen')) };

      if (targetModel) {
        const modelCandidates = getOwnMenuItems(level1).filter(
          (n) =>
            !isSubmenuEntry(n) &&
            !n.closest('a,[role="link"],button.send-button') &&
            !n.querySelector('[data-mat-icon-name="send"]') &&
            matchesModelItem(n, targetModel)
        );
        if (!modelCandidates.length) {
          return { ok: false, reason: (translate('uiModelMissing')+ ' «') + targetModel + '»' };
        }
        const modelItem = modelCandidates[0];
        const isCurrentModel =
          isMenuItemSelected(modelItem) ||
          (collapsed.model && lockKey(collapsed.model) === lockKey(targetModel));
        if (!isCurrentModel) {
          if (verifyOnly) return {ok:false, reason:(translate('uiModelNotAppliedYet'))};
          lockClick(modelItem);
          const stable = await stableLockNode(job, () => {
            const button = picker(job.box, 'model');
            return button && (lockKey(readCollapsedModelState(button).model) === lockKey(targetModel) ||
              matchesLock(button, targetModel)) ? button : null;
          });
          if (!stable) return {ok:false, reason:(translate('uiModelSwitchPending'))};
        }
      }

      if (targetThinking) {
        if (!lockAlive(job)) return { ok: false, reason: (translate('uiCancelledOrUserTookOver')) };
        if (!lockVisible(level1)) {
          level1 = await openLevel1();
          if (!lockAlive(job)) return { ok: false, reason: (translate('uiCancelledOrUserTookOver')) };
          if (!level1) return { ok: false, reason: (translate('uiCannotReopenModelMenu')) };
        }
        let subEntry = await stableLockNode(job, () =>
          getOwnMenuItems(level1).find(isThinkingSubmenuTrigger));
        if (!subEntry) {
          return { ok: false, reason: (translate('uiReasoningMenuMissing')) };
        }
        let subResult = await openSubmenuPanel(job, level1, subEntry);
        if (!subResult.panel && subResult.level1Closed && lockAlive(job)) {
          level1 = await openLevel1();
          if (level1) {
            subEntry = await stableLockNode(job, () =>
              getOwnMenuItems(level1).find(isThinkingSubmenuTrigger));
            if (subEntry) {
              openWithArrow(subEntry);
              await lockWait(180);
              const addedRetry = getVisibleMenuPanels().filter(
                (p) => !initialPanels.has(p) && p !== level1
              );
              subResult = { panel: addedRetry[addedRetry.length - 1] || null, level1Closed: false };
            }
          }
        }
        if (!lockAlive(job)) return { ok: false, reason: (translate('uiCancelledOrUserTookOver')) };
        const level2 = subResult.panel;
        if (!level2) return { ok: false, reason: (translate('uiCannotOpenReasoningSubmenu')) };

        const tierItem = await stableLockNode(job, () =>
          getOwnMenuItems(level2).find(n => matchesThinkingOption(n, targetThinking)));
        if (!tierItem) {
          return { ok: false, reason: (translate('uiLevelMissing')+ ' «') + displayTier(targetThinking) + '»' };
        }
        if (!isMenuItemSelected(tierItem)) {
          if (verifyOnly) return {ok:false,reason:(translate('uiLevelNotAppliedYet'))};
          lockClick(tierItem);
          await lockWait(260);
          if (!lockAlive(job)) return {ok:false,reason:(translate('uiSwitchStopped'))};
          // 折叠按钮省略默认档位时，重新展开只读核对勾选，禁止再次点选。
          if (!lockVisible(level2) || !isMenuItemSelected(tierItem)) {
            await dismissOpenedMenus(job, initialPanels, picker(job.box,'model') || trigger);
            if (!lockAlive(job)) return {ok:false,reason:(translate('uiSwitchStopped'))};
            return await alignModelAndThinking(job,targetModel,targetThinking,true);
          }
        }
      }

      return {
        ok: true,
        detail: [targetModel, targetThinking ? (translate('uiReasoningLevel')+' · ') + displayTier(targetThinking) : '']
          .filter(Boolean)
          .join(' + '),
      };
    } finally {
      await dismissOpenedMenus(job, initialPanels, picker(job.box, 'model') || trigger);
    }
  }

  async function alignToolChoice(job, name) {
    const box = job.box;
    for (let attempt = 0; attempt < 2; attempt++) {
      if (attempt) await lockWait(220);
      if (!lockAlive(job)) return { ok: false, reason: (translate('uiCancelledOrUserTookOver')) };
      if (selectedTools(box).some((el) => matchesLock(el, name))) return { ok: true };
      const trigger = picker(box, 'tool');
      if (!lockEnabled(trigger)) continue;
      const initialPanels = new Set(getVisibleMenuPanels());
      let panel = null;
      try {
        lockClick(trigger);
        await lockWait(200);
        const added = getVisibleMenuPanels().filter((p) => !initialPanels.has(p));
        const controlled = document.getElementById(trigger.getAttribute('aria-controls') || '');
        panel =
          added.find((p) => controlled && (p === controlled || p.contains(controlled))) ||
          added[added.length - 1] ||
          null;
        if (!lockAlive(job)) return { ok: false, reason: (translate('uiCancelledOrUserTookOver')) };
        if (!panel) continue;
        const items = getOwnMenuItems(panel).filter(
          (n) =>
            matchesLock(n, name) &&
            !isSubmenuEntry(n) &&
            !n.closest('a,[role="link"],button.send-button')
        );
        if (!items.length) continue;
        const option = items[0];
        if (!isMenuItemSelected(option)) {
          lockClick(option);
          await lockWait(180);
        }
        return { ok: true };
      } finally {
        await dismissOpenedMenus(job, initialPanels, trigger);
      }
    }
    return { ok: false, reason: (translate('uiToolUnavailable')+ ' «') + name + '»' };
  }

  let lastModelError='',markedPicker=null,accountIssue='';
  function verifyAccountEntry(){
    try{
      const k='gmh:expected-slot', saved=sessionStorage.getItem(k);
      if(!saved)return;
      sessionStorage.removeItem(k);
      const target=JSON.parse(saved);
      accountIssue=Date.now()-target.at<60000&&canonicalSlot(target.slot)!==canonicalSlot(currentSlot)?(translate('uiWrongAccountCheckTheCurrent')):'';
    }catch{}
  }
  async function runChatLockAlignment(options={}){
    const route=location.pathname;
    const result=await alignOnDemand(options);
    if(route===location.pathname){
      lastModelError=result.ok?'':result.reason||(translate('uiSwitchIncomplete'));
      syncChatLock();
    }
    return result;
  }
  async function alignOnDemand({ force = false, preset = 'normal' } = {}) {
    if(catalogBusy)return {ok:false,reason:(translate('uiScanningTestLater'))};
    resetLockRoute();
    const box = currentInputContainer;
    const targetKey = preset === 'high' ? 'highTarget' : 'chatTarget';
    const target = preferences[targetKey];
    if (!hasLockTarget(target)) return { ok: false, reason: (translate('uiNotSet')+ ' · ') + (preset === 'high' ? (translate('uiHighReasoning')) : (translate('uiMainModel'))) + (' · '+translate('uiPreset')) };
    if (!box?.isConnected) return { ok: false, reason: (translate('uiChatInputMissing')) };

    if (!force || lockJob) return {ok:false,reason:(translate('uiSwitchManuallyOrWait'))};

    const job = (lockJob = {
      box,
      path: lockPath,
      targetKey,
      signature: JSON.stringify(target),
      force,
      cancel: false,
      manual: false,
    });
    try {
      if (!lockAlive(job)) return { ok: false, reason: (translate('uiChatUnavailableOrUserTook')) };


      const doneParts = [];
      if (target.model || target.thinking) {
        const modelRes = await alignModelAndThinking(job, target.model, target.thinking);
        if (!modelRes.ok) return modelRes;
        if (target.model) rememberObservedModel({ model: target.model, thinking: target.thinking || '' });
        if (modelRes.detail) doneParts.push(modelRes.detail);
      }
      for (const tool of target.tools || []) {
        if (!lockAlive(job)) return {ok:false,reason:(translate('uiSwitchStopped'))};
        const toolRes = await alignToolChoice(job, tool);
        if (!toolRes.ok) return toolRes;
        doneParts.push(tool);
      }
      return { ok: true, detail: doneParts.join(' · ') };
    } catch (_) {
      return { ok: false, reason: (translate('uiPageChangedSwitchInterrupted')) };
    } finally {
      if (lockJob === job) lockJob = null;
      syncChatLock();
    }
  }

  function matchesPresetState(state, target, { requireExplicitThinking = false } = {}) {
    if (!hasLockTarget(target) || !state?.model || !target.model) return false;
    if (lockKey(state.model) !== lockKey(target.model)) return false;
    if (target.thinking) {
      if (requireExplicitThinking) return state.thinking === target.thinking;
      if (state.thinking && state.thinking !== target.thinking) return false;
    }
    return true;
  }
  function clearHighTierMarkers(root) {
    root?.querySelectorAll?.('[data-gmh-high-tier]').forEach(el => el.removeAttribute('data-gmh-high-tier'));
  }
  function markHighTierLeaf(trigger, active) {
    clearHighTierMarkers(trigger);
    if (!active || !trigger) return;
    const leaves = [...trigger.querySelectorAll('span,strong,b,small,em,div')]
      .filter(el => (!el.children || el.children.length === 0) && !el.closest('svg,mat-icon,[aria-hidden="true"]'));
    for (const leaf of leaves) {
      const t = (leaf.textContent || '').trim();
      if (/^(?:高|high|高思考|extra\s*high|pro\s*高)$/i.test(t)) {
        leaf.setAttribute('data-gmh-high-tier', '1');
      }
    }
  }

  let lastSyncedModelSig = '';
  function syncChatLock(){
    resetLockRoute();
    const box=currentInputContainer;
    const hasNormal=hasLockTarget(preferences.chatTarget);
    const hasHigh=hasLockTarget(preferences.highTarget) && !!preferences.highTarget.model;
    const liveTrigger=!inputDisposed && box?.isConnected ? picker(box,'model') : null;
    const trigger=preferences.lockNewChat && (hasNormal || hasHigh) ? liveTrigger : null;
    if (watchedModel!==liveTrigger) {
      modelObserver?.disconnect();
      watchedModel=liveTrigger;
      if(liveTrigger){
        modelObserver ??= new MutationObserver(syncChatLock);
        modelObserver.observe(liveTrigger,{childList:true,subtree:true,characterData:true,attributes:true,
          attributeFilter:['data-model-name','aria-label','title']});
      }
    }
    const state=readCollapsedModelState(liveTrigger);
    if(state.model)rememberObservedModel(state);
    const nextSig=lockKey(state.model)+'|'+(state.thinking||'');
    if(nextSig!==lastSyncedModelSig){
      lastSyncedModelSig=nextSig;
      refreshBarBurnEstimates();
    }
    if(markedPicker!==liveTrigger){
      markedPicker?.removeAttribute('data-gmh-lock-alert');
      markedPicker?.removeAttribute('data-gmh-tier-tone');
      markedPicker?.removeAttribute('data-gmh-high-starlight');
      clearHighTierMarkers(markedPicker);
    }
    markedPicker=liveTrigger;
    const isAutoModel=isDisallowedAutoModel(state.model);
    const matchedNormal=hasNormal && !isAutoModel && matchesPresetState(state, preferences.chatTarget);
    const matchedHigh=hasHigh && !isAutoModel && matchesPresetState(state, preferences.highTarget);
    const mismatch=!!trigger && !!state.model && (isAutoModel || (!matchedNormal && !matchedHigh));
    if(!trigger || (state.model && !mismatch))lastModelError='';
    // 统一语义配色（仅作用于模型按钮本身，底栏五小时进度条保持清爽原样）。
    const tierTone=(!mismatch && !lastModelError && !isAutoModel)
      ? (state.thinking==='低'?'low':state.thinking==='中'?'mid':state.thinking==='高'?'high':'')
      : '';
    const highVisualActive=tierTone==='high' && preferences.highGlowEnabled!==false &&
      (!preferences.highTarget.model || lockKey(state.model)===lockKey(preferences.highTarget.model));
    liveTrigger?.toggleAttribute('data-gmh-lock-alert',mismatch||!!lastModelError);
    if(tierTone)liveTrigger?.setAttribute('data-gmh-tier-tone',tierTone);
    else liveTrigger?.removeAttribute('data-gmh-tier-tone');
    if(highVisualActive)liveTrigger.setAttribute('data-gmh-high-starlight','1');
    else liveTrigger?.removeAttribute('data-gmh-high-starlight');
    markHighTierLeaf(liveTrigger,tierTone==='high');
    if(!btnAccounts)return;
    btnAccounts.toggleAttribute('data-switch-error',!!(accountIssue||lastModelError));
    btnAccounts.toggleAttribute('data-model-mismatch',mismatch);
    const issue=accountIssue||lastModelError;
    const hint=(issue?' · '+issue:mismatch?(' · '+translate('uiModelOutsidePresets')):'')+(mismatch||lastModelError?(' · '+translate('uiSwitchWith')+ ' · ')+preferences.lockShortcut+' / '+preferences.highShortcut+(''):'');
    btnAccounts.title=(translate('uiAccountsLimits')+' (')+VERSION+')'+hint;
    btnAccounts.setAttribute('aria-label',(translate('uiAccountsLimits'))+hint);
  }

  function syncSendShortcut(){
    document.removeEventListener('keydown',onComposerEnter,true);
    if(!inputDisposed && preferences.ctrlEnterSend===true)
      document.addEventListener('keydown',onComposerEnter,true);
  }

  function onComposerEnter(event){
    if(handlingEnter || !preferences.ctrlEnterSend || event.key!=='Enter' || event.defaultPrevented ||
       !event.cancelable || event.isComposing || event.keyCode===229 || event.shiftKey || event.altKey) return;
    const box=currentInputContainer, target=event.target;
    if(!box?.isConnected || !(target instanceof HTMLElement) || !box.contains(target) ||
       !target.isContentEditable || target.closest('input,textarea,[role="searchbox"],[role="dialog"],[role="menu"],[role="listbox"]')) return;
    const editor=target.closest('[contenteditable="true"]');
    if(!editor || !box.contains(editor) || !editor.contains(document.activeElement) ||
       !editor.closest('rich-textarea,input-area-v2,.text-input-field,.input-area-container')) return;
    const visible=el=>el.getClientRects().length>0 && getComputedStyle(el).visibility==='visible' &&
      !el.closest('[hidden],[inert],[aria-hidden="true"]');
    if(editor.closest('[aria-expanded="true"],[aria-activedescendant]:not([aria-activedescendant=""])') ||
       Array.from(document.querySelectorAll('[role="listbox"],[role="menu"],[role="tree"],.ql-mention-list-container,.mat-mdc-autocomplete-panel,[class*="mention-suggestion"],[class*="slash-command"],[class*="mention-menu"],[data-test-id*="mention-list"],[data-test-id*="slash-menu"]')).some(visible)) return;

    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
    handlingEnter=true;
    try {
      if(event.ctrlKey || event.metaKey){
        if(event.repeat || wasGenerating || isGeneratingResponse(box)) return;
        const buttons=Array.from(box.querySelectorAll('button')).filter(b=>
          (b.matches('.send-button,[data-test-id="send-button"]') ||
           b.querySelector('mat-icon[data-mat-icon-name="send"]') ||
           /^(send( message| prompt)?|发送(消息|提示)?|傳送(訊息)?|enviar( mensaje)?|envoyer|senden|送信|보내기|отправить)$/i.test((b.getAttribute('aria-label')||'').trim())) &&
          !b.matches(':disabled,[aria-disabled="true"]') && !b.closest('[role="dialog"],[role="menu"]') &&
          visible(b) && getComputedStyle(b).pointerEvents!=='none');
        if(buttons.length===1) buttons[0].click();
        return;
      }
      // Use the focused editor's native editing operation. Never redispatch Enter to Gemini.
      const selection=document.getSelection();
      if(selection?.rangeCount===1 && editor.contains(selection.anchorNode) && editor.contains(selection.focusNode))
        document.execCommand('insertLineBreak',false);
    } finally {handlingEnter=false}
  }

  // 某些生成态会隐藏选择器。提交意图只暂存标签，仍以实际生成作为确认。
  function captureSubmittedModel(event){
    const box=currentInputContainer, target=event.composedPath()?.[0];
    if(!box?.contains(target)||!(target instanceof Element)||wasGenerating)return;
    if(event.type==='keydown'){
      if(event.key!=='Enter'||event.shiftKey||event.altKey||event.isComposing||event.keyCode===229||
        event.defaultPrevented||!target.closest('rich-textarea [contenteditable=true]'))return;
    }else{
      const button=target.closest('button');
      if(!button||button.matches(':disabled,[aria-disabled=true]')||
        !(button.matches('.send-button,[data-test-id="send-button"]')||
          button.querySelector('mat-icon[data-mat-icon-name="send"]')))return;
    }
    const model=readCollapsedModelState(picker(box,'model'));
    if(model.model){
      rememberObservedModel(model);
      const thinking=model.thinking||(lockKey(model.model)===lockKey(lastObservedModel.model)?lastObservedModel.thinking:'');
      const at=Date.now();
      submittedModel={model:model.model,thinking,box,at};
      writeActiveTurn(currentSlot,model.model,thinking,'submitting',at);
    }
  }

  function handleGlobalKeyDown(event) {
    captureSubmittedModel(event);
    const origin=event.composedPath?.()[0];
    if(origin===hostElement?.shadowRoot?.activeElement && origin?.matches?.('[data-action="record-shortcut"][aria-pressed="true"]')){
      // 在页面的快捷键监听之前完成录制，不把本次按键传给编辑器。
      origin.onkeydown(event);
      return;
    }
    if((event.ctrlKey||event.metaKey||event.altKey||event.shiftKey) &&
       !event.defaultPrevented && preferences.lockNewChat &&
       !event.composedPath().includes(hostElement) && currentInputContainer?.isConnected){
      const combo=eventLockShortcut(event);
      if(combo && combo===preferences.lockShortcut && hasLockTarget(preferences.chatTarget)){
        event.preventDefault();
        if(!event.repeat && !lockJob && !catalogBusy) void runChatLockAlignment({force:true,preset:'normal'});
        return;
      }
      if(combo && combo===preferences.highShortcut && hasLockTarget(preferences.highTarget)){
        event.preventDefault();
        if(!event.repeat && !lockJob && !catalogBusy) void runChatLockAlignment({force:true,preset:'high'});
        return;
      }
    }
    if(event.key!=='Escape'||!isPopoverOpen||(catalogBusy&&!event.isTrusted))return;
    if(activeDropdown){
      event.preventDefault();
      closeActiveDropdown(true);
      return;
    }
    const trigger=activeTriggerBtn;
    closePopover();
    if(trigger?.isConnected)trigger.focus({preventScroll:true});
  }

  // 模块八：页面容器观察、SPA 路由监听、生命周期清理与启动

  const STOP_BUTTON_SELECTOR =
    'button[aria-label*="Stop" i], button[aria-label*="Detener" i], button[aria-label*="停止" i], button[aria-label*="停止生成" i], button[aria-label*="중지" i], button[aria-label*="Arrêter" i], button[aria-label*="Stoppen" i], button[aria-label*="Interromper" i], button[aria-label*="Parar" i], button[aria-label*="Остановить" i], button[data-test-id="stop-button"], button.stop';
  let currentInputContainer = null;
  let currentSizeRef = null;
  let inputObserver = null;
  let routeObserver = null;
  let bootObserver = null;
  let widthResizeObserver = null;
  let usageScrapeTimer = null;
  let countdownIntervalTimer = null;
  let periodicRefreshTimer = null;
  let initialFetchTimer = null;
  let bgScrapeIntervalTimer = null;
  const GENERATION_REBUILD_HOLD_MS = 900;
  let wasGenerating = false;
  let generationHoldTimer = null;
  let lastAutoResetFetchAt = 0;
  let lastDoneNotifyAt = 0;
  let hasUnreadTitleBadge = false;
  let titleObserver = null;
  let titleGuardTimer = null;
  let isUpdatingTitle = false;
  let voiceCanvas=null,voiceNative=null,voiceAnchor=null,voiceFrame=null,voiceGeometry="";
  let voiceGlowFadeTimer = null;
  let voiceGlowPreviewTimer = null;
  let voiceGlowPreviewActive = false;
  let lastMountedPath = location.pathname;
  let reconcileQueued = false;

  const LINK_INTERCEPT_EVENTS = [
    'mouseover',
    'focusin',
    'pointerdown',
    'click',
    'auxclick',
    'contextmenu',
  ];

  function isBlankAppRoute(path) {
    return /^\/(?:u\/\d+\/)?app\/?$/.test(path || '');
  }
  function isChatAppRoute(path) {
    return /^\/(?:u\/\d+\/)?app\/[^/]+/.test(path || '');
  }
  function isNewChatSpawnTransition(prevPath, nextPath) {
    return prevPath === nextPath || (isBlankAppRoute(prevPath) && isChatAppRoute(nextPath));
  }

  /** 判断当前标签页是否处于后台或失焦状态（前台聚焦时返回 false，确保零打扰） */
  function isTabInBackground() {
    if (document.hidden || document.visibilityState !== 'visible') return true;
    if (typeof document.hasFocus === 'function') return !document.hasFocus();
    return false;
  }

  /** 确保后台未读期间标题前缀「✓ 」不被框架动态刷新冲掉 */
  function enforceUnreadTitlePrefix() {
    if (!hasUnreadTitleBadge) return;
    if (!isTabInBackground()) {
      clearUnreadCompletionTitle();
      return;
    }
    try {
      const rawTitle = typeof document.title === 'string' ? document.title : '';
      if (!rawTitle) return;
      if (!rawTitle.startsWith(TITLE_DONE_PREFIX)) {
        isUpdatingTitle = true;
        try {
          document.title = TITLE_DONE_PREFIX + rawTitle;
        } finally {
          isUpdatingTitle = false;
        }
      }
    } catch (_) {
      // 忽略只读 title 环境
    }
  }

  /** 在后台完成回复时给标签标题前置轻标记并挂起监听，切回即刻清除 */
  function markUnreadCompletionTitle() {
    hasUnreadTitleBadge = true;
    enforceUnreadTitlePrefix();
    if (!titleObserver && typeof MutationObserver === 'function') {
      const obsRoot = document.head || document.querySelector('title') || document.documentElement;
      if (obsRoot) {
        try {
          titleObserver = new MutationObserver(() => {
            if (!isUpdatingTitle && hasUnreadTitleBadge) enforceUnreadTitlePrefix();
          });
          titleObserver.observe(obsRoot, {
            childList: true,
            subtree: true,
            characterData: true,
          });
        } catch (_) {
          titleObserver = null;
        }
      }
    }
    if (titleGuardTimer === null) {
      titleGuardTimer = setInterval(enforceUnreadTitlePrefix, 1000);
    }
  }

  function stopTitleWatch(){
    if (titleObserver) { titleObserver.disconnect(); titleObserver = null; }
    if (titleGuardTimer !== null) {
      clearInterval(titleGuardTimer);
      titleGuardTimer = null;
    }
  }

  /** 用户回到当前标签页（visible 且 focused）时断开观察器并干净移除标题完成标记 */
  function clearUnreadCompletionTitle() {
    stopTitleWatch();
    const curTitle = typeof document.title === 'string' ? document.title : '';
    if (!hasUnreadTitleBadge && !curTitle.startsWith(TITLE_DONE_PREFIX)) return;
    hasUnreadTitleBadge = false;
    try {
      let nextTitle = curTitle;
      while (nextTitle.startsWith(TITLE_DONE_PREFIX)) {
        nextTitle = nextTitle.slice(TITLE_DONE_PREFIX.length);
      }
      if (nextTitle !== curTitle) {
        isUpdatingTitle = true;
        try {
          document.title = nextTitle;
        } finally {
          isUpdatingTitle = false;
        }
      }
    } catch (_) {
      // 忽略异常
    }
  }

  function handleTabForegroundCheck() {
    if (!isTabInBackground()) clearUnreadCompletionTitle();
  }

  /** 仅在用户主动勾选开关或点击「测试通知」时请求浏览器通知权限，严禁冷启动弹窗 */
  async function requestNotificationPermissionOnGesture() {
    if (typeof Notification !== 'function') return 'unsupported';
    if (Notification.permission !== 'default') return Notification.permission;
    if (typeof Notification.requestPermission !== 'function') return Notification.permission;
    try {
      const result = Notification.requestPermission();
      if (result && typeof result.then === 'function') return await result;
      return result || Notification.permission;
    } catch (_) {
      return Notification.permission;
    }
  }

  /**
   * 统一系统通知派发：优先 GM_notification（同步抛错与 Promise 拒绝均兜底），
   * 失败或不可用时自动降级浏览器原生 Notification，并返回直白中文诊断信息。
   */
  async function dispatchSystemNotification({ title, text, isUserGesture = false }) {
    const focusCurrentTab = () => {
      clearUnreadCompletionTitle();
      try {
        window.focus();
      } catch (_) {
        // 忽略宿主限制
      }
    };

    let gmError = '';
    if (typeof GM_notification === 'function') {
      try {
        const handle = GM_notification({
          title,
          text,
          timeout: 6000,
          silent: false,
          highlight: true,
          onclick: focusCurrentTab,
        });
        if (handle === false) {
          gmError = (translate('uiExtensionAlertFailed'));
        } else if (handle && typeof handle.then === 'function') {
          await handle;
        }
        if (!gmError) {
          return {
            ok: true,
            channel: 'gm',
            message: (translate('uiSentViaExtension')),
          };
        }
      } catch (err) {
        gmError = (translate('uiExtensionAlertFailed')) + String((err && err.message) || err || (translate('uiUnknownError')));
      }
    } else {
      gmError = (translate('uiExtensionAlertsUnavailable'));
    }

    if (typeof Notification !== 'function') {
      return {
        ok: false,
        channel: 'none',
        message: (translate('uiNotificationFailed')+ ' · ') + gmError + (' · '+translate('uiBrowserNotificationsUnsupported')),
      };
    }

    if (isUserGesture && Notification.permission === 'default') {
      await requestNotificationPermissionOnGesture();
    }

    if (Notification.permission === 'granted') {
      try {
        const notice = new Notification(title, { body: text, silent: false });
        notice.onclick = () => {
          focusCurrentTab();
          try {
            if (typeof notice.close === 'function') notice.close();
          } catch (_) {
            // 忽略异常
          }
        };
        setTimeout(() => {
          try {
            if (typeof notice.close === 'function') notice.close();
          } catch (_) {
            // 忽略异常
          }
        }, 6000);
        return {
          ok: true,
          channel: 'web',
          message: (translate('uiSentViaBrowser')+' (') + gmError + ')',
        };
      } catch (err) {
        return {
          ok: false,
          channel: 'none',
          message:
            (translate('uiNotificationFailed')+ ' · ') +
            gmError +
            (' · '+translate('uiBrowserError')+ ' · ') +
            String((err && err.message) || err || (translate('uiUnknownError'))),
        };
      }
    }

    if (Notification.permission === 'denied') {
      return {
        ok: false,
        channel: 'none',
        message: (translate('uiNotificationFailed')+ ' · ') + gmError + (' · '+translate('uiBlockedByBrowser')),
      };
    }

    return {
      ok: false,
      channel: 'none',
      message: (translate('uiNotificationFailed')+ ' · ') + gmError + (' · '+translate('uiClickTestNotificationToGrant')),
    };
  }

  /** 后台回复完成提醒：仅在开关启用且当前标签页处于后台/非聚焦状态时触发打钩与系统通知。 */
  function notifyBackgroundResponseComplete() {
    if (preferences.notifyOnDone === false || !isTopWindow || isBgTab) return;
    if (!isTabInBackground()) return;

    const nowMs = Date.now();
    if (nowMs - lastDoneNotifyAt < DONE_NOTIFY_COOLDOWN_MS) return;
    lastDoneNotifyAt = nowMs;

    markUnreadCompletionTitle();

    const slotForName = SLOT_PATTERN.test(currentSlot) ? currentSlot : 'u0';
    const identity = resolveSlotIdentity(slotForName);
    void dispatchSystemNotification({
      title: (translate('uiGeminiReplyReady')),
      text: identity.displayName + (' · '+translate('uiClickToView')),
      isUserGesture: false,
    });
  }

  /**
   * 从 Google 跳转中转链接（如 https://www.google.com/url?q=...）中提取真实目标 URL。
   * 安全边界：严格仅放行 http: 与 https: 协议，拒绝 javascript:/data:/file: 等非安全协议。
   */
  function extractDirectExternalUrl(rawHref) {
    if (!rawHref) return null;
    try {
      const outerUrl = new URL(rawHref, location.origin);
      const isGoogleRedirectHost =
        /^(?:www\.|encrypted\.)?google\.(?:com|[a-z]{2,3}(?:\.[a-z]{2})?)$/i.test(
          outerUrl.hostname
        );
      if (!isGoogleRedirectHost || !/^\/url\/?$/i.test(outerUrl.pathname)) return null;

      const rawTarget = outerUrl.searchParams.get('q') || outerUrl.searchParams.get('url');
      if (!rawTarget) return null;

      const targetUrl = new URL(rawTarget);
      if (targetUrl.protocol !== 'http:' && targetUrl.protocol !== 'https:') return null;
      return targetUrl.href;
    } catch (_) {
      return null;
    }
  }

  /** 捕获阶段无感还原外部链接中转壳（支持悬停预览、右键复制链接、左键与中键直达，不改任何排版样式）。 */
  function handleExternalLinkClean(event) {
    if (preferences.cleanExternalLinks === false) return;
    const path = typeof event.composedPath === 'function' ? event.composedPath() : [];
    if (hostElement && path.includes(hostElement)) return;

    let anchor = path.find((node) => node && node.nodeType === 1 && node.tagName === 'A') || null;
    if (!anchor && event.target && event.target.closest) {
      anchor = event.target.closest('a[href]');
    }
    if (!anchor) return;

    const rawHref =
      anchor.getAttribute('href') ||
      anchor.href ||
      anchor.getAttribute('data-saferedirecturl') ||
      '';
    if (!rawHref) return;

    const directUrl = extractDirectExternalUrl(rawHref);
    if (directUrl) {
      anchor.href = directUrl;
      anchor.setAttribute('href', directUrl);
      anchor.removeAttribute('onmousedown');
      anchor.removeAttribute('ping');
      anchor.removeAttribute('data-saferedirecturl');
      if (!anchor.getAttribute('rel')) {
        anchor.setAttribute('rel', 'noopener noreferrer');
      }
      return;
    }

    // 对回复正文中已直连但仍挂有 onmousedown/ping/data-saferedirecturl 追踪属性的安全 http(s) 外链做无感清理
    if (
      anchor.hasAttribute &&
      (anchor.hasAttribute('onmousedown') ||
        anchor.hasAttribute('ping') ||
        anchor.hasAttribute('data-saferedirecturl'))
    ) {
      try {
        const parsed = new URL(rawHref, location.origin);
        if (
          (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
          parsed.hostname !== location.hostname &&
          !/accounts\.google\.com$/i.test(parsed.hostname)
        ) {
          anchor.removeAttribute('onmousedown');
          anchor.removeAttribute('ping');
          anchor.removeAttribute('data-saferedirecturl');
        }
      } catch (_) {
        // 忽略非法 href
      }
    }
  }

  /** 注入极简页面级样式，隐藏底部免责声明并定义 Google Pro 流体语音光效 */
  function injectPageStyle() {
    if (document.getElementById('gmh-page-style')) return;
    const style = document.createElement('style');
    style.id = 'gmh-page-style';
    style.textContent = `
      hallucination-disclaimer { display: none !important; }
      html[data-gmh-input-pro="1"] [data-gmh-input-surface="1"] {
        background-color:rgba(14,16,20,.66) !important;
        -webkit-backdrop-filter:var(--gmh-input-backdrop, blur(28px) saturate(1.12)) !important;
        backdrop-filter:var(--gmh-input-backdrop, blur(28px) saturate(1.12)) !important;
        background-image:radial-gradient(ellipse var(--gmh-glow-rx, 84%) var(--gmh-glow-ry, 74%) at 50% 108%,
          rgba(var(--gmh-glow-rgb, 66, 133, 244), var(--gmh-glow-alpha, .24)) 0%,
          rgba(var(--gmh-glow-rgb, 66, 133, 244), var(--gmh-glow-mid-alpha, .10)) var(--gmh-glow-mid-stop, 45%),
          transparent var(--gmh-glow-stop, 87%)),
          linear-gradient(180deg,rgba(255,255,255,.04),transparent 34%) !important;
        border:1px solid rgba(255,255,255,.095) !important;
        box-shadow:inset 0 1px 1px rgba(255,255,255,.075),inset 0 -1px var(--gmh-glow-rim-blur, 8px) rgba(var(--gmh-glow-rim-rgb, 114, 173, 255), .14) !important;
      }
      html[data-gmh-input-pro="1"][data-gmh-input-pro-scheme="light"] [data-gmh-input-backdrop-clear="1"] {
        background-color:transparent !important;
        background-image:none !important;
      }
      html[data-gmh-input-pro="1"][data-gmh-input-pro-scheme="light"] [data-gmh-input-backdrop-clear="1"]::before,
      html[data-gmh-input-pro="1"][data-gmh-input-pro-scheme="light"] [data-gmh-input-backdrop-clear="1"]::after {
        opacity:0 !important;
      }
      html[data-gmh-input-pro="1"][data-gmh-input-pro-scheme="light"] [data-gmh-input-surface="1"] {
        background-color:rgba(255,255,255,.58) !important;
        border-color:rgba(15,23,42,.12) !important;
        box-shadow:inset 0 1px 1px #FFFFFF,inset 0 -1px var(--gmh-glow-rim-blur,8px) rgba(var(--gmh-glow-rgb,66,133,244),.14) !important;
      }
      html[data-gmh-input-pro="1"][data-gmh-input-pro-scheme="light"] [data-gmh-input-surface="1"] [data-gmh-input-clear="1"] {
        background-color:transparent !important;
        background-image:none !important;
      }
      html[data-gmh-input-pro="1"][data-gmh-input-pro-scheme="light"] [data-gmh-input-surface="1"] :is(.send-button-container,.stop-button-container) {
        background-color:transparent !important;
        box-shadow:none !important;
      }
      html[data-gmh-input-pro="1"][data-gmh-input-pro-scheme="light"] [data-gmh-input-surface="1"] :is(button.stop,button.stop-button,button[data-test-id="stop-button"],button.send-button,button[data-test-id="send-button"],button[aria-label*="Stop" i],button[aria-label*="停止"],button:has(.stop-icon)):not([data-gmh-high-starlight="1"]):not([data-gmh-tier-tone]) {
        background-color:rgba(255,255,255,.74) !important;
        border:1px solid rgba(15,23,42,.10) !important;
        box-shadow:inset 0 1px 1px #FFFFFF,0 1px 4px rgba(15,23,42,.06) !important;
        color:#1F2328 !important;
      }
      html[data-gmh-input-pro="1"][data-gmh-input-pro-scheme="light"] [data-gmh-input-surface="1"] :is(button.stop,button.stop-button,button[data-test-id="stop-button"],button.send-button,button[data-test-id="send-button"],button[aria-label*="Stop" i],button[aria-label*="停止"],button:has(.stop-icon)):not([data-gmh-high-starlight="1"]):not([data-gmh-tier-tone]):hover {
        background-color:#FFFFFF !important;
        border-color:rgba(var(--gmh-glow-rgb,66,133,244),.30) !important;
        box-shadow:0 2px 8px rgba(var(--gmh-glow-rgb,66,133,244),.14) !important;
      }
      html[data-gmh-input-pro="1"] [data-gmh-input-surface="1"] > [data-gmh-input-clear="1"] {
        background-color:transparent !important;
      }
      [data-gmh-scanning="1"] {opacity:0 !important;transition:none !important}
      [data-gmh-lock-alert] {
        background-color:rgba(234,67,53,.22)!important;
        box-shadow:inset 0 0 0 1.5px rgba(234,67,53,.9)!important;
      }
      /* 思考等级统一语义配色：低=绿、中=蓝、高=紫（仅作用于模型按钮本身）。 */
      [data-gmh-tier-tone="low"] {
        background-color:rgba(52,168,83,.16)!important;
        border:1px solid rgba(52,168,83,.52)!important;
        color:#86efac!important;
      }
      [data-gmh-tier-tone="mid"] {
        background-color:rgba(66,133,244,.16)!important;
        border:1px solid rgba(66,133,244,.52)!important;
        color:#93c5fd!important;
      }
      [data-gmh-tier-tone="high"] {
        background-color:rgba(168,85,247,.18)!important;
        border:1px solid rgba(168,85,247,.56)!important;
        color:#f8faff!important;
      }
      [data-gmh-tier-tone="high"] [data-gmh-high-tier="1"] {
        color:#c084fc !important;
        text-shadow:0 0 8px rgba(168,85,247,.68) !important;
        font-weight:600 !important;
      }
      /* 浅色模式下非星光低/中/高档使用清亮透爽配色，并覆盖内部后代文字色。 */
      html[data-gmh-page-scheme="light"] [data-gmh-tier-tone="low"],
      html[data-gmh-page-scheme="light"] [data-gmh-tier-tone="low"] * {
        color:#188038 !important;
      }
      html[data-gmh-page-scheme="light"] [data-gmh-tier-tone="low"] {
        background-color:#E6F4EA !important;
        border:1px solid rgba(24,128,56,.34) !important;
      }
      html[data-gmh-page-scheme="light"] [data-gmh-tier-tone="mid"],
      html[data-gmh-page-scheme="light"] [data-gmh-tier-tone="mid"] * {
        color:#1A73E8 !important;
      }
      html[data-gmh-page-scheme="light"] [data-gmh-tier-tone="mid"] {
        background-color:#E8F0FE !important;
        border:1px solid rgba(26,115,232,.36) !important;
      }
      html[data-gmh-page-scheme="light"] [data-gmh-tier-tone="high"]:not([data-gmh-high-starlight="1"]),
      html[data-gmh-page-scheme="light"] [data-gmh-tier-tone="high"]:not([data-gmh-high-starlight="1"]) * {
        color:#7C3AED !important;
      }
      html[data-gmh-page-scheme="light"] [data-gmh-tier-tone="high"]:not([data-gmh-high-starlight="1"]) {
        background-color:#F3E8FF !important;
        border:1px solid rgba(124,58,237,.36) !important;
      }
      /* 高思考模型专属蓝紫星光外观（关闭 highGlowEnabled 时退回纯紫色语义）。 */
      [data-gmh-high-starlight="1"] {
        background-color:#131029 !important;
        background-image:
          radial-gradient(1.1px 1.1px at 14% 28%, rgba(233,213,255,.92) 0%, transparent 100%),
          radial-gradient(1px 1px at 31% 72%, rgba(196,181,253,.82) 0%, transparent 100%),
          radial-gradient(1.3px 1.3px at 54% 22%, rgba(224,231,255,.9) 0%, transparent 100%),
          radial-gradient(1px 1px at 74% 68%, rgba(192,132,252,.85) 0%, transparent 100%),
          radial-gradient(1.1px 1.1px at 88% 30%, rgba(245,243,255,.88) 0%, transparent 100%),
          radial-gradient(ellipse 85% 95% at 82% 110%, rgba(168,85,247,.38) 0%, transparent 66%),
          linear-gradient(125deg, rgba(23,37,84,.94) 0%, rgba(46,16,101,.92) 56%, rgba(88,28,135,.88) 100%) !important;
        border:1px solid rgba(167,139,250,.56) !important;
        box-shadow:
          inset 0 1px 1px rgba(255,255,255,.22),
          inset 0 -1px 6px rgba(168,85,247,.42),
          0 0 12px rgba(124,58,237,.24) !important;
        color:#f8faff !important;
      }
      /* 无论浅色/暗色页，星光按钮内部非高档后代一律保持亮白，高档字保持电光亮紫。 */
      [data-gmh-high-starlight="1"],
      [data-gmh-high-starlight="1"] :not([data-gmh-high-tier="1"]) {
        color:#f8faff !important;
      }
      [data-gmh-high-starlight="1"] :is(svg,mat-icon) {
        color:rgba(248,250,255,.92) !important;
        fill:currentColor;
      }
      [data-gmh-high-starlight="1"] [data-gmh-high-tier="1"] {
        color:#d8b4fe !important;
        text-shadow:0 0 8px rgba(168,85,247,.72) !important;
        font-weight:600 !important;
      }
      [data-gmh-native-wave-hidden="1"] { opacity:0 !important;visibility:hidden !important;transition:none !important; }
      body > canvas.gmh-voice-wave {
        position:fixed;pointer-events:none !important;z-index:90;display:block;
        margin:0;padding:0;border:0;background:transparent;transition:opacity 120ms ease-out;
      }
      html[data-gmh-privacy-guard="1"] :is(a[href*="SignOutOptions"],button[aria-label*="Google" i],a[aria-label*="Google" i],button[data-testid*="account" i]) {
        position:relative !important;
      }
      html[data-gmh-privacy-guard="1"] :is(a[href*="SignOutOptions"],button[aria-label*="Google" i],a[aria-label*="Google" i],button[data-testid*="account" i]) img {
        opacity:0 !important;
        visibility:hidden !important;
      }
      html[data-gmh-privacy-guard="1"] :is(a[href*="SignOutOptions"],button[aria-label*="Google" i],a[aria-label*="Google" i],button[data-testid*="account" i])::after {
        content:"G" !important;
        position:absolute !important;
        inset:2px !important;
        border-radius:50% !important;
        background:#3C4043 !important;
        color:#FFFFFF !important;
        display:grid !important;
        place-items:center !important;
        font:600 13px/1 system-ui,sans-serif !important;
        pointer-events:none !important;
        z-index:2 !important;
      }
      html[data-gmh-privacy-guard="1"] :is(bard-sidenav .conversation-title,side-navigation-content .conversation-title,conversations-list a,bard-sidenav a[href*="/app/"],[data-test-id="conversation"]) {
        filter:blur(6px) !important;
        user-select:none !important;
        opacity:0.55 !important;
      }
      @media (prefers-reduced-motion: reduce) {body > canvas.gmh-voice-wave {transition:none}}
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  // 仅通过 DOM 状态判断语音录音态，绝不申请或调用任何麦克风权限。
  const VOICE_ACTIVE_LABEL_RE =
    /停止录音|停止錄音|结束录音|結束錄音|完成录音|取消录音|正在录音|正在聆听|正在聽取|语音输入中|stop\s*(?:recording|listening|dictation|voice|mic)\b|finish\s*recording|cancel\s*recording|detener grabación|dejar de escuchar|cancelar grabación|escuchando/i;
  const VOICE_STOP_RESPONSE_RE = /停止生成|停止回答|stop\s*(?:generating|response)/i;
  // 录音只观察页面信号。点击前快照用于识别之后出现的波形，常驻图标不算开麦。
  const micSelector='.speech_dictation_mic_button,speech-dictation-mic-button,button[aria-label*="dictado" i],button[aria-label*="entrada de voz" i],[data-test-id*="mic-button"],button[aria-label*="麦克风"],button[aria-label*="麥克風"],button[aria-label*="Microphone" i],button[aria-label*="dictat" i],button[aria-label*="语音输入"]';
  const skipVoice='#gmh-chat-usage,.gmh-voice-wave,button,[role=button],a,mat-icon,figure,pre,code,[role=progressbar],.file-preview,.attachment-preview,[data-test-id*="attachment" i],[hidden]';
  let voiceSession=null,voicePoints=[],voiceLastTime=0,voiceSample=null,voiceReadBlocked=false;
  // 笔记本与普通聊天可能同时保留输入区，优先使用当前可见且带语音控件的容器。
  function visibleComposer(){
    const boxes=[...document.querySelectorAll('input-container,input-area-v2,.input-area-container')];
    let best=null,rank=-1;
    for(const node of boxes){
      if(!voiceVisible(node)||node.closest('[inert],[aria-hidden=true]'))continue;
      const r=node.getBoundingClientRect();
      if(r.width<60||r.bottom<0||r.top>=innerHeight)continue;
      const score=(node.matches('input-container')?2:0)+(node.contains(document.activeElement)?8:0)+
        (voiceVisible(node.querySelector(micSelector))?4:0)+(voiceVisible(editorStrip(node))?3:0);
      if(score>rank){rank=score;best=node}
    }
    return best;
  }
  function voiceBoxReady(){
    const box=currentInputContainer;
    return box?.isConnected && voiceVisible(box) && !box.closest('[aria-hidden=true],[inert]') ? box : visibleComposer();
  }
  function voiceVisible(el){
    if(!el?.isConnected||!el.getClientRects().length||el.closest('[hidden],#gmh-chat-usage'))return false;
    if(el===voiceNative||hiddenNativeWaves.has(el))return true;
    const style=getComputedStyle(el);
    return style.visibility==='visible'&&style.opacity!=='0';
  }
  function isVoiceRecordingActive(box){
    if(!box?.isConnected)return false;
    const nodes=box.querySelectorAll('button,[role=button],.speech_dictation_mic_button,speech-dictation-mic-button,[data-recording],[data-listening],[data-state],.recording,.listening,.is-recording,.is-listening,.dictating,.recording-indicator,.listening-indicator');
    for(const n of [box,...nodes]){
      const hint=[n.getAttribute('aria-label'),n.title,n.getAttribute('data-tooltip'),n.getAttribute('aria-description')].join(' ');
      if(VOICE_STOP_RESPONSE_RE.test(hint)||n.closest('#gmh-chat-usage,.stop-response-button,[data-test-id*="stop-response"]')||!voiceVisible(n))continue;
      if(VOICE_ACTIVE_LABEL_RE.test(hint))return true;
      if(n.matches('button.stop,.stop-button,[data-test-id="stop-button"],.send-button'))continue;
      if(n.matches('[data-recording=true],[data-listening=true],[data-state=recording],[data-state=listening],.recording,.listening,.is-recording,.is-listening,.dictating,.recording-indicator,.listening-indicator'))return true;
      if((n.closest(micSelector)||n.querySelector('[data-mat-icon-name=mic],[fonticon=mic]'))&&n.matches('[aria-pressed=true],[data-state=active],.mic-active,.active-mic'))return true;
    }
    return false;
  }
  function sessionWarm(){return voiceSession?.probe!=null}
  const hiddenNativeWaves = new Set();
  function isVoiceBarContainer(node, graphic) {
    if (graphic) return true;
    const directBars = [...node.children].slice(0, 16).filter(n => {
      const b = n.getBoundingClientRect();
      return b.width > 0 && b.width <= 12 && b.height >= 2;
    }).length;
    if (directBars >= 3) return true;
    // 兼容笔记本/新版 Gemini 在波形外多包一层 flex 容器的原生白竖条。
    if (node.children.length === 1) {
      const inner = node.children[0];
      const innerBars = [...inner.children].slice(0, 16).filter(n => {
        const b = n.getBoundingClientRect();
        return b.width > 0 && b.width <= 12 && b.height >= 2;
      }).length;
      if (innerBars >= 3) return true;
    }
    return false;
  }
  function voiceCandidates(box){
    const bounds=box.getBoundingClientRect(),found=[];
    const outer=box.closest?.('input-container,input-area-v2,.input-area-container,form');
    const scopes=[box,outer,...document.querySelectorAll('.cdk-overlay-pane,[popover],[role=dialog]')].filter(Boolean);
    const seen=new Set();
    const recordingNow=isVoiceRecordingActive(box);
    for(const root of scopes){
      if(root!==box&&root!==outer&&(box.contains(root)||root.closest('#gmh-chat-usage')))continue;
      for(const node of root.querySelectorAll('canvas,svg,div,span,speech-dictation-waveform,audio-visualizer,waveform,speech-waveform,voice-waveform,dictation-waveform,[class*="wave" i],[class*="visualiz" i],[class*="equalizer" i],[class*="dictation-bar" i],[class*="audio-bar" i],[class*="voice-bar" i]')){
        if(seen.has(node)||(!node.children.length&&node.matches("div,span"))||node.querySelector("button,[role=button],textarea,input,[contenteditable]"))continue;
        seen.add(node);
        const graphic=node.matches('canvas,svg');
        const named=/wave|visualiz|dictation|speech|equalizer|audio-bar|voice-bar|声波|波形/i.test((node.closest('speech-dictation-waveform,dictation-waveform,speech-waveform,audio-visualizer')?'wave ':'')+node.localName+' '+(node.getAttribute('class')||'')+' '+(node.getAttribute('data-test-id')||'')+' '+(node.id||''));
        // 显式命名的波形容器或开麦时出现在输入区内的多竖条容器均放行（绝不隐藏真实按钮或输入框）。
        if(node.closest(skipVoice) && !(named && !node.closest('#gmh-chat-usage,.gmh-voice-wave,button,[role=button],a')))continue;
        if(!named&&node.closest('.speech_dictation_mic_button')&&node.matches('svg')&&node.getBoundingClientRect().width<48)continue;
        if(!graphic&&node.children.length<3&&!named)continue;
        if(!voiceVisible(node))continue;
        const r=node.getBoundingClientRect();
        if(r.height<2||r.height>145||r.width<8)continue;
        if(r.width<2.2*r.height&&!named&&!((sessionWarm()||recordingNow)&&(node.localName==='canvas'||node.children.length>=3)))continue;
        const outside=!box.contains(node)&&!(outer&&outer.contains(node));
        if(outside&&(r.right<bounds.left||r.left>bounds.right||r.top>bounds.bottom+76||r.bottom<bounds.top-76||r.width>bounds.width+30))continue;
        if(node.closest('[contenteditable=true]')&&!named&&!recordingNow)continue;
        const bars=!graphic&&isVoiceBarContainer(node,false);
        if(!graphic&&!bars&&!(named&&node.querySelector('rect,line,path,div,span')))continue;
        found.push({node,named,score:(named?5:0)+(bars?6:node.localName==='canvas'?5:3)+(outside?0:1)});
      }
    }
    return found;
  }
  function nativeVoiceStrip(box,session){
    let best=null,rank=-1;
    for(const {node,named,score} of voiceCandidates(box)){
      const fresh=session.before&&!session.before.has(node);
      if(!fresh&&(!session.explicit||(!named&&session.before&&node!==voiceNative&&score<6)))continue;
      const weight=score+(fresh?12:0)+(node.matches('canvas')?4:0);
      if(weight>rank){best=node;rank=weight}
    }
    return best;
  }
  function stopProbe(){
    if(voiceSession?.probe!=null)cancelAnimationFrame(voiceSession.probe);
    if(voiceSession)voiceSession.probe=null;
  }
  function endVoiceSession(){
    if(!voiceSession)return;
    stopProbe();
    voiceSession.observer.disconnect();
    clearTimeout(voiceSession.timer);clearTimeout(voiceSession.idleTimer);
    voiceSession=null;
  }
  function startVoiceSession(box,explicit){
    endVoiceSession();
    const before=explicit?null:new WeakSet(voiceCandidates(box).map(v=>v.node));
    const session=voiceSession={box,explicit,before,points:[]};
    const until=performance.now()+1500;
    function probe(){
      if(session!==voiceSession)return;
      if(performance.now()>=until){stopProbe();return}
      syncVoiceRecordingGlow(box);
      if(session===voiceSession&&!voiceNative)session.probe=requestAnimationFrame(probe);
    }
    session.probe=requestAnimationFrame(probe);
    session.observer=new MutationObserver(records=>{
      if(session!==voiceSession||voiceNative||sessionWarm())return;
      if(records.some(r=>!box.contains(r.target)&&!r.target.closest?.('#gmh-chat-usage,.gmh-voice-wave')))
        syncVoiceRecordingGlow(box);
    });
    session.observer.observe(document.body,{childList:true,subtree:true});
    if(!explicit)session.timer=setTimeout(()=>{
      if(voiceSession===session&&!session.explicit&&!voiceNative)endVoiceSession();
    },4500);
  }
  let stoppingMic=null;
  function voiceMicClick(event){
    const box=voiceBoxReady(),el=event.target;
    if(!preferences.voiceFluidGlow||!box?.contains(el)||!(el instanceof Element)||!el.closest(micSelector))return;
    if(event.type==='pointerdown'&&(event.button!==0||event.isPrimary===false))return;
    // 同一次按压的 click 不得重置快照，也不能把已挂载的波形误当成停止信号。
    const mic=el.closest(micSelector);
    if(event.type==='pointerdown')stoppingMic=voiceNative||isVoiceRecordingActive(box)?mic:null;
    else if(stoppingMic===mic&&event.detail>0){stoppingMic=null;endVoiceSession();fadeVoiceWave();return}
    if(voiceSession||isVoiceRecordingActive(box))return;
    startVoiceSession(box,false);
  }
  // 横向坐标和高度成对保存。空列也保留位置，禁止把相隔的两个峰拼在一起。
  const waveUnit=x=>Math.max(0,Math.min(1,x));
  function voiceMode(node){
    return !node?'none':node.localName==='canvas'?'canvas':node.localName==='svg'?'svg':'dom';
  }
  // 每个输出列取四个子列的亮核。用全图中位数估计底色，避免把雾化边缘算作竖条。
  const columns=Array.from({length:48},(_,i)=>({x:(i+.5)/48,h:0}));
  const luma=new Uint8Array(192*32),hist=new Uint16Array(256);
  function canvasProfile(node){
    if(voiceReadBlocked||!node.width||!node.height)return [];
    const cols=48,rows=32,width=cols*4;
    try{
      if(!voiceSample){
        const c=document.createElement('canvas');c.width=width;c.height=rows;
        voiceSample=c.getContext('2d',{willReadFrequently:true});
      }
      const g=voiceSample;
      g.clearRect(0,0,width,rows);g.drawImage(node,0,0,width,rows);
      const data=g.getImageData(0,0,width,rows).data;
      hist.fill(0);
      for(let j=0;j<luma.length;j++){
        const i=j*4;
        const v=Math.round((data[i]*.213+data[i+1]*.715+data[i+2]*.072)*data[i+3]/255);
        luma[j]=v;hist[v]++;
      }
      let median=0,total=0;
      while(median<255&&(total+=hist[median])<luma.length/2)median++;
      const threshold=median+Math.max(28,(255-median)*.22);
      for(let i=0;i<cols;i++){
        let span=0;
        for(let x=i*4;x<i*4+4;x++){
          let first=rows,last=-1,lit=0;
          for(let y=0;y<rows;y++){
            if(luma[y*width+x]<threshold)continue;
            first=Math.min(first,y);last=y;lit++;
          }
          if(lit>=3&&lit>=(last-first+1)*.52)span=Math.max(span,last-first+1);
        }
        columns[i].h=waveUnit((span-2)/(rows-2));
      }
      return columns;
    }catch(_){voiceSample=null;voiceReadBlocked=true;return []}
  }
  function pathProfile(path,box){
    const len=path.getTotalLength(),matrix=path.getScreenCTM();
    if(!len||!matrix)return [];
    const a=columns;for(const col of a)col.h=0;
    for(let i=0;i<=240;i++){
      const p=path.getPointAtLength(len*i/240).matrixTransform(matrix);
      const k=Math.min(47,Math.floor(waveUnit((p.x-box.left)/box.width)*48));
      a[k].h=Math.max(a[k].h,waveUnit(Math.abs((p.y-box.top)/box.height-.5)*2));
    }
    return a;
  }
  function voiceProfile(node, points=[]){
    if(!node)return [];
    if(node.localName==='canvas')return canvasProfile(node);
    const box=node.getBoundingClientRect();
    if(!box.width||!box.height)return [];
    try{
      const svg=node.localName==='svg';
      const cached=node===voiceNative&&voiceSession;
      const bars=cached?.bars||[...node.querySelectorAll(svg?'rect,line,path,polyline':'div,span')].filter(n=>
        !n.closest('defs,clipPath,mask')&&(svg||!n.querySelector('div,span')));
      if(cached&&cached.box.contains(node))cached.bars=bars;
      if(bars.length===1&&bars[0].matches('path,polyline'))return pathProfile(bars[0],box);
      let count=0;
      for(const bar of bars){
        // 计算后的包围盒已包含 CSS 缩放和 SVG 坐标变换，不能再乘一次 scaleY。
        const r=bar.getBoundingClientRect();
        if((!svg&&(!r.width||r.width>12))||r.right<box.left||r.left>box.right)continue;
        const point=points[count++]??={};
        point.x=waveUnit((r.left+r.width/2-box.left)/box.width);
        point.h=waveUnit(r.height/box.height);
      }
      points.length=count;return points.sort((a,b)=>a.x-b.x);
    }catch(_){return []}
  }
  const beats=[[.025,.32,.88],[.76,.69,.58],[1.49,.47,1],[2.45,.62,.86]];
  function previewProfile(t){
    const sec=Math.max(0,t-previewStart)*.001;
    for(const col of columns){
      const x=col.x;
      let h=0;
      for(const [onset,center,weight] of beats){
        const age=sec-onset;
        h+=weight*Math.exp(-Math.pow(age/(age<0 ? .045:.115),2)-Math.pow((x-center)/.058,2));
      }
      col.h=waveUnit(h);
    }
    return columns;
  }
  function smoothProfile(raw,dt){
    const same=voicePoints.length===raw.length;
    const rise=1-Math.exp(-dt/18),fall=1-Math.exp(-dt/88);
    voicePoints.length=raw.length;
    for(let i=0;i<raw.length;i++){
      const {x,h}=raw[i],p=voicePoints[i]??={};
      const last=same&&Math.abs(p.x-x)<.02?p.h:0;
      const next=last+(h-last)*(h>last?rise:fall);
      p.x=x;p.h=next<.003?0:next;
    }
    return voicePoints;
  }
  function inspectVoice(){
    const rect=voiceNative?.getBoundingClientRect();
    return Object.freeze({active:!!voiceSession?.explicit||!!voiceNative,armed:!!voiceSession,
      preview:voiceGlowPreviewActive,node:voiceNative?.localName||null,width:Math.round(rect?.width||0),
      height:Math.round(rect?.height||0),mode:voiceNative?voiceMode(voiceNative):voiceGlowPreviewActive?'preview':'none',
      samples:voicePoints.length,unreadable:voiceReadBlocked,animating:voiceFrame!==null});
  }
  function editorStrip(box){
    return [...box.querySelectorAll('rich-textarea [contenteditable=true],.ql-editor,[role=textbox],textarea,[contenteditable=true],rich-textarea')]
      .filter(n=>voiceVisible(n)&&n.getBoundingClientRect().width>=54)
      .sort((a,b)=>Number(b.matches('[contenteditable=true],textarea'))-Number(a.matches('[contenteditable=true],textarea')))[0];
  }
  // 空间平滑只做一次；按实际横坐标插值，三组水面共用同一局部包络。
  let localHeights=new Float32Array(72);
  function voiceEnvelope(points,steps,env){
    if(!points.length)return env.fill(0);
    if(localHeights.length<points.length)localHeights=new Float32Array(points.length);
    const heights=localHeights;
    for(let i=0;i<points.length;i++){
      const h=points[i].h;
      const local=.2*(points[i-1]?.h??h)+.6*h+.2*(points[i+1]?.h??h);
      heights[i]=waveUnit((local-.055)/.945);
    }
    let j=0;
    for(let i=1;i<steps;i++){
      const u=i/steps;
      while(j+1<points.length&&points[j+1].x<u)j++;
      const next=Math.min(j+1,points.length-1);
      const ratio=waveUnit((u-points[j].x)/Math.max(.00001,points[next].x-points[j].x));
      const edge=Math.sin(Math.PI*.5*Math.min(1,Math.min(u,1-u)/.135))**1.6;
      env[i]=(heights[j]+(heights[next]-heights[j])*ratio)*edge;
    }
    return env;
  }
  // 三组独立水面。以 1/60 秒为时间单位，每个标准帧积分三个固定子步。
  const WATER_N=72;
  const waterEdge=Float32Array.from({length:WATER_N},(_,i)=>{
    const a=waveUnit(Math.min(i,WATER_N-1-i)/((WATER_N-1)*.12));
    return a*a*(3-2*a);
  });
  function newWater(){
    const layer=(k,tension,damping,strength,phase,speed)=>({
      k,tension,damping,strength,phase,speed,y:new Float32Array(WATER_N),v:new Float32Array(WATER_N)
    });
    return {env:new Float32Array(WATER_N),heights:[0,1,2].map(()=>new Float32Array(WATER_N)),layers:[layer(.46,.057,.961,.59,2.1,3.8),layer(.82,.086,.951,1,.48,5.3),
      layer(1.09,.12,.945,.66,4.3,-6.8)],prior:new Float32Array(WATER_N),clock:0,remainder:0};
  }
  let water=null,previewStart=0;
  function stepWater(layer){
    const {y,v,k,tension,damping}=layer;
    // 先更新所有速度再移动质点，保证左右传播完全对称。
    for(let i=1;i<WATER_N-1;i++){
      const a=k*(y[i-1]+y[i+1]-2*y[i])-tension*y[i];
      v[i]=(v[i]+a/3)*damping*(.72+.28*waterEdge[i]);
    }
    for(let i=1;i<WATER_N-1;i++)y[i]=(y[i]+v[i]/3)*(.93+.07*waterEdge[i]);
  }
  function advanceWater(state,points,elapsed){
    state.remainder+=Math.min(50,elapsed)*.18;
    const steps=Math.floor(state.remainder+1e-6);
    if(!steps)return;
    state.remainder-=steps;
    state.clock+=steps/180;
    const profile=voiceEnvelope(points,WATER_N-1,state.env);
    for(let i=1;i<WATER_N-1;i++){
      const level=profile[i];
      const spike=Math.max(0,level-state.prior[i])*2.8;
      state.prior[i]=level;
      if(level<.006)continue;
      const gain=Math.pow(level,.65)*1.45;
      for(const layer of state.layers){
        const angle=i*.31+layer.phase+state.clock*layer.speed;
        const impulse=layer.strength*(.36*spike+.019*gain*steps)*Math.sin(angle);
        for(let j=-2;j<=2;j++){
          const idx=i+j;
          if(idx>0&&idx<WATER_N-1)
            layer.v[idx]+=impulse*(j===0 ? .46:Math.abs(j)===1 ? .22:.05)*waterEdge[idx];
        }
      }
    }
    for(let sub=0;sub<steps;sub++)for(const layer of state.layers)stepWater(layer);
  }
  function drawVoiceRibbons(ctx,w,h,points,dt,dpr){
    if(!water)water=newWater();
    advanceWater(water,points,dt);
    const mid=h/2,dx=w/(WATER_N-1);
    ctx.globalCompositeOperation='screen';ctx.lineCap='round';ctx.lineJoin='round';
    if(water.w!==w){water.w=w;water.brushes=new Map()}
    function ink(color){
      if(water.brushes.has(color))return water.brushes.get(color);
      const g=ctx.createLinearGradient(0,0,w,0);
      g.addColorStop(0,'transparent');g.addColorStop(.12,color);
      g.addColorStop(.88,color);g.addColorStop(1,'transparent');
      water.brushes.set(color,g);return g;
    }
    const heights=water.heights;
    let crest=0,peak=0;
    for(let k=0;k<3;k++){
      const scale=k===1 ? .42:k===0 ? .35:.31;
      const y=water.layers[k].y,out=heights[k];
      for(let i=0;i<WATER_N;i++){
        out[i]=waterEdge[i]*scale*Math.tanh(y[i]*1.24);
        peak=Math.max(peak,Math.abs(out[i]));
        if(k===1)crest=Math.max(crest,Math.abs(out[i]));
      }
    }
    if(peak*h<.28){
      ctx.beginPath();ctx.moveTo(0,mid);ctx.lineTo(w,mid);
      ctx.strokeStyle=ink('#6C8CFF');ctx.shadowColor='#4285F4';ctx.shadowBlur=dpr;
      ctx.globalAlpha=.6;ctx.lineWidth=1;ctx.stroke();return;
    }
    function ribbon(values,color,alpha,width,fill,blur){
      const brush=ink(color);
      ctx.beginPath();ctx.moveTo(0,mid);
      for(let i=1;i<WATER_N-1;i++){
        ctx.quadraticCurveTo(i*dx,mid+h*values[i],(i+.5)*dx,mid+h*(values[i]+values[i+1])*.5);
      }
      ctx.lineTo(w,mid);
      // fill 隐式闭合到中线，stroke 只勾勒开放的水脊，避免多余底边。
      if(fill){ctx.shadowBlur=0;ctx.globalAlpha=fill;ctx.fillStyle=brush;ctx.fill()}
      ctx.globalAlpha=alpha;ctx.strokeStyle=brush;ctx.lineWidth=width;
      ctx.shadowColor=color;ctx.shadowBlur=blur*dpr;ctx.stroke();
    }
    ribbon(heights[0],'#9B8CFF',.50,2,.14,3.4);
    ribbon(heights[1],'#4285F4',.85,2.2,.22,2.7);
    ribbon(heights[2],'#6C8CFF',.68,1.6,0,1.9);
    if(crest>.035)ribbon(heights[1],'rgba(238,244,255,0.94)',.94*waveUnit((crest-.035)/.31),1.1,0,1);
  }
  function paintVoiceWave(t){
    const c=voiceCanvas,anchor=voiceAnchor;
    if(!c||!voiceVisible(anchor))return false;
    const rect=anchor.getBoundingClientRect();
    const w=rect.width,h=voiceNative?rect.height:Math.min(rect.height,40,w/4);
    if(w<1||h<1)return false;
    const x=rect.left,y=rect.top+(rect.height-h)/2;
    const dpr=Math.min(devicePixelRatio||1,2);
    const geometry=[x,y,w,h,dpr].join('/');
    if(geometry!==voiceGeometry){
      voiceGeometry=geometry;
      Object.assign(c.style,{left:x+'px',top:y+'px',width:w+'px',height:h+'px'});
      const cw=Math.max(1,Math.round(w*dpr)),ch=Math.max(1,Math.round(h*dpr));
      if(c.width!==cw||c.height!==ch){c.width=cw;c.height=ch}
    }
    const ctx=c.getContext('2d');
    if(!ctx)return false;
    ctx.setTransform(c.width/w,0,0,c.height/h,0,0);
    ctx.clearRect(0,0,w,h);
    const dt=voiceLastTime?Math.max(1,Math.min(80,t-voiceLastTime)):55;
    voiceLastTime=t;
    const raw=voiceNative?voiceProfile(voiceNative,voiceSession.points):voiceGlowPreviewActive?previewProfile(t):[];
    drawVoiceRibbons(ctx,w,h,smoothProfile(raw,dt),dt,dpr);
    return true;
  }
  function stopWaveFrame(){
    if(voiceFrame!==null)cancelAnimationFrame(voiceFrame);
    voiceFrame=null;
  }
  // 同一轮转写重绘复用叠层与水面状态。等待新节点时不再对旧几何位置重新采样。
  function hideNativeWaveNode(node) {
    if (!node || hiddenNativeWaves.has(node)) return;
    node.setAttribute('data-gmh-native-wave-hidden', '1');
    hiddenNativeWaves.add(node);
  }
  function adoptVoiceStrip(node, box){
    if (box) {
      for (const cand of voiceCandidates(box)) {
        if (cand.node === node || cand.named || (isVoiceRecordingActive(box) && cand.score >= 6)) {
          hideNativeWaveNode(cand.node);
        }
      }
    }
    hideNativeWaveNode(node);
    if(node===voiceNative)return;
    voiceNative=voiceAnchor=node;
    voiceSession.bars=null;
    voiceSession.lostAt=null;
    voiceReadBlocked=false;voiceSample=null;
    stopProbe();
  }
  function waveFrame(time){
    voiceFrame=null;
    if(voiceNative){
      const session=voiceSession;
      if(!session||!session.box.isConnected||!preferences.voiceFluidGlow){
        endVoiceSession();fadeVoiceWave();return;
      }
      const ok=voiceVisible(voiceNative)&&voiceNative.getBoundingClientRect().height>=2;
      if(!ok){
        const live=isVoiceRecordingActive(session.box);
        if(stoppingMic||session.explicit&&!live&&session.box.querySelector(micSelector)?.matches('[aria-pressed=false]')){
          endVoiceSession();fadeVoiceWave();return;
        }
        if(!ok){
          session.lostAt??=time;
          const next=nativeVoiceStrip(session.box,session);
          if(next && next!==voiceNative)adoptVoiceStrip(next,session.box);
          else if(time-session.lostAt<280){
            voiceFrame=requestAnimationFrame(waveFrame);return;
          }else{
            endVoiceSession();fadeVoiceWave();return;
          }
        }
      }
      session.lostAt=null;
    }
    try{
      if(paintVoiceWave(time)){voiceFrame=requestAnimationFrame(waveFrame);return}
    }catch(_){ /* 渲染失败时立即交还原生波形 */ }
    cleanupVoiceGlowDom();
  }
  function restoreNativeVoice(){
    for (const el of hiddenNativeWaves) {
      el?.removeAttribute('data-gmh-native-wave-hidden');
    }
    hiddenNativeWaves.clear();
    voiceNative?.removeAttribute('data-gmh-native-wave-hidden');
    voiceNative=null;
  }
  function cleanupVoiceGlowDom(){
    stopWaveFrame();clearTimeout(voiceGlowFadeTimer);voiceGlowFadeTimer=null;
    restoreNativeVoice();voiceCanvas?.remove();
    voiceCanvas=voiceAnchor=voiceSample=null;voiceGeometry='';
    water=null;voicePoints=[];voiceLastTime=0;voiceReadBlocked=false;
  }
  function fadeVoiceWave(){
    if(!voiceCanvas||voiceGlowFadeTimer!==null)return;
    stopWaveFrame();restoreNativeVoice();
    voiceCanvas.style.opacity='0';
    voiceGlowFadeTimer=setTimeout(cleanupVoiceGlowDom,135);
  }
  function syncVoiceRecordingGlow(box=voiceBoxReady()){
    if(voiceSession&&voiceSession.box!==box)endVoiceSession();
    if(!box?.isConnected||(!voiceGlowPreviewActive&&!preferences.voiceFluidGlow)){
      endVoiceSession();if(voiceCanvas)cleanupVoiceGlowDom();return;
    }
    const active=preferences.voiceFluidGlow&&isVoiceRecordingActive(box);
    if(!active&&!voiceSession&&!voiceGlowPreviewActive&&!voiceCanvas&&!stoppingMic&&preferences.voiceFluidGlow &&
       box.querySelector(micSelector) && box.querySelector('canvas,[class*="waveform" i],audio-visualizer')){
      const wave=voiceCandidates(box).find(({named,node})=>named&&box.contains(node)&&
        !node.closest('[contenteditable=true]') && node.getBoundingClientRect().width>=3*node.getBoundingClientRect().height);
      if(wave && wave.node.closest("speech-dictation-mic-button,.speech_dictation_mic_button,speech-waveform,dictation-waveform,speech-dictation-waveform")){
        startVoiceSession(box,false);
        voiceSession.before.delete(wave.node);
      }
    }
    if(active){
      if(!voiceSession)startVoiceSession(box,true);
      voiceSession.explicit=true;
    }
    if(voiceSession&&voiceNative&&voiceCanvas?.isConnected&&voiceGlowFadeTimer===null){
      const session=voiceSession;
      if(session.explicit&&!active){
        const idle=box.querySelector(micSelector);
        if(stoppingMic || idle?.matches('[aria-pressed=false]') || idle?.querySelector('[aria-pressed=false]')){
          endVoiceSession();fadeVoiceWave();return;
        }
        session.idleSince??=performance.now();
        if(!session.idleTimer)session.idleTimer=setTimeout(()=>{
          if(voiceSession===session){session.idleTimer=null;syncVoiceRecordingGlow(session.box)}
        },240);
        if(performance.now()-session.idleSince>=220){endVoiceSession();fadeVoiceWave();return}
      }else session.idleSince=null;
      if(!voiceVisible(voiceNative)||voiceNative.getBoundingClientRect().height<2){
        const next=nativeVoiceStrip(box,session);
        if(next)adoptVoiceStrip(next,box);
      } else {
        // 持续同步隐藏同轮转写重绘时新挂载的原生白竖条。
        for(const cand of voiceCandidates(box)){
          if(cand.named||(active&&cand.score>=6))hideNativeWaveNode(cand.node);
        }
      }
      return;
    }
    if(voiceSession?.explicit&&!active)endVoiceSession();
    const native=voiceSession?nativeVoiceStrip(box,voiceSession):null;
    const anchor=native||(voiceGlowPreviewActive?editorStrip(box):null);
    if(!anchor){fadeVoiceWave();return}
    if(voiceAnchor===anchor&&voiceCanvas?.isConnected&&voiceGlowFadeTimer===null)return;
    cleanupVoiceGlowDom();
    if(native)adoptVoiceStrip(native,box);
    else voiceAnchor=anchor;
    voiceCanvas=document.createElement('canvas');
    voiceCanvas.className='gmh-voice-wave';voiceCanvas.setAttribute('aria-hidden','true');
    document.body.append(voiceCanvas);
    waveFrame(performance.now());

  }
  function previewVoiceFluidGlow(durationMs=3500){
    const box=voiceBoxReady();
    if(!box||!editorStrip(box)||voiceNative){
      setPopoverNotice(voiceNative?(translate('uiFinishRecordingBeforePreviewing')):(translate('uiChatInputMissing')));return false;
    }
    setPopoverNotice('');
    clearTimeout(voiceGlowPreviewTimer);
    previewStart=performance.now();
    if(!voiceNative){water=null;voicePoints=[];voiceLastTime=0}
    voiceGlowPreviewActive=true;
    syncVoiceRecordingGlow(box);
    if(!voiceCanvas||voiceGlowFadeTimer!==null){voiceGlowPreviewActive=false;setPopoverNotice((translate('uiNoVisibleWaveformOrEditor')));return false}
    voiceGlowPreviewTimer=setTimeout(()=>{
      voiceGlowPreviewTimer=null;voiceGlowPreviewActive=false;
      syncVoiceRecordingGlow(voiceBoxReady());
    },durationMs);
    return true;
  }

  /** 判断输入区域当前是否处于生成回复状态 */
  function isGeneratingResponse(scope) {
    const root = scope && scope.isConnected ? scope : document;
    return [...root.querySelectorAll(STOP_BUTTON_SELECTOR)].some(button=>
      !button.closest(micSelector) && !VOICE_ACTIVE_LABEL_RE.test(button.getAttribute('aria-label')||''));
  }

  /** 查找用于等宽对齐的输入框参考节点 */
  function findWidthReference(inputContainer) {
    return (
      inputContainer.querySelector(
        'input-area-v2 fieldset, input-area-v2 .text-input-field, input-area-v2 .input-area-container'
      ) ||
      inputContainer.querySelector('input-area-v2, .input-area-container, fieldset, .text-input-field') ||
      inputContainer
    );
  }

  let markedSurface=null, clearedNodes=new Set(), backdropClearedNodes=new Set(), surfaceWatcher=null, surfaceFrame=0;
  let inputDisposed=false;
  const inputScheme=window.matchMedia('(prefers-color-scheme: dark)');
  const surfaceSelector='fieldset,.text-input-field,.input-area-container,input-area-v2';
  function resetInputSurface(keepWatching=false){
    if(!keepWatching) surfaceWatcher?.disconnect();
    cancelAnimationFrame(surfaceFrame);
    surfaceFrame=0;
    if(!keepWatching) inputScheme.removeEventListener('change',queueInputSurface);
    delete document.documentElement.dataset.gmhInputPro;
    delete document.documentElement.dataset.gmhInputProScheme;
    if(markedSurface) delete markedSurface.dataset.gmhInputSurface;
    for(const n of clearedNodes) delete n.dataset.gmhInputClear;
    for(const n of backdropClearedNodes) delete n.dataset.gmhInputBackdropClear;
    markedSurface=null;
    clearedNodes=new Set();
    backdropClearedNodes=new Set();
    const proVarsStyle=document.getElementById('gmh-pro-vars');
    if(proVarsStyle && proVarsStyle.textContent!=='') proVarsStyle.textContent='';
  }
  function queueInputSurface(){
    if(!surfaceFrame && !inputDisposed) surfaceFrame=requestAnimationFrame(()=>{surfaceFrame=0;syncInputSurface()});
  }
  // 仅读取原生背景的亮度，避免用已染色的输入面板反推页面主题。
  function inputPaint(node){
    const value=getComputedStyle(node).backgroundColor;
    if(!/^rgba?\(/.test(value)) return null;
    const [r,g,b,a=1]=value.match(/[0-9.]+/g).map(Number);
    return {alpha:a,dark:.2126*r+.7152*g+.0722*b<120};
  }
  function detectActualPageScheme(box){
    for(let n=box||document.body;n;n=n.parentElement){
      const paint=inputPaint(n);
      if(paint?.alpha>=.55)return paint.dark?'dark':'light';
    }
    const scheme=getComputedStyle(box||document.body||document.documentElement).colorScheme;
    return scheme==='light'||scheme==='dark'?scheme:inputScheme.matches?'dark':'light';
  }
  function syncInputSurface(){
    const box=currentInputContainer;
    const scheme=detectActualPageScheme(box?.isConnected?box:null);
    if(document.documentElement.dataset.gmhPageScheme!==scheme){
      document.documentElement.dataset.gmhPageScheme=scheme;
    }
    if(hostElement && hostElement.dataset.pageScheme!==scheme){
      hostElement.dataset.pageScheme=scheme;
      syncChartAppearance();
    }
    if(inputDisposed || !box?.isConnected || /\/usage(?:\/|$)/.test(location.pathname)){
      resetInputSurface();
      return;
    }
    const ref=findWidthReference(box);
    const editor=Array.from(box.querySelectorAll('rich-textarea [contenteditable="true"],textarea,[contenteditable="true"]'))
      .find(el=>el.getClientRects().length && !el.closest('[role="dialog"],[role="menu"]'));
    const candidates=[...new Set([ref,...box.querySelectorAll(surfaceSelector)])]
      .filter(el=>el!==box && el.matches(surfaceSelector) && (!editor || el.contains(editor)));
    candidates.sort((a,b)=>a===b?0:a.contains(b)?-1:b.contains(a)?1:0);
    surfaceWatcher?.disconnect();
    surfaceWatcher??=new MutationObserver(records=>{
      if(records.some(r=>r.type==='attributes' || [...r.addedNodes,...r.removedNodes].some(n=>
        n.nodeType===1 && (n.matches(surfaceSelector) || n.querySelector(surfaceSelector))))) queueInputSurface();
    });
    const themeAttrs=['class','style','data-theme','data-color-scheme','color-scheme'];
    for(let n=box;n;n=n.parentElement) surfaceWatcher.observe(n,{attributes:true,attributeFilter:themeAttrs});
    const observed=new Set([box,...candidates]);
    for(let n=editor?.parentElement;n && n!==box;n=n.parentElement) observed.add(n);
    for(const n of observed) surfaceWatcher.observe(n,{attributes:true,attributeFilter:themeAttrs,childList:true});
    inputScheme.removeEventListener('change',queueInputSurface);
    inputScheme.addEventListener('change',queueInputSurface);
    if(preferences.capsuleTheme!=='proglow' || preferences.syncInputPro===false){
      resetInputSurface(true);
      return;
    }
    const surface=candidates.find(n=>{
      const css=getComputedStyle(n), rect=n.getBoundingClientRect(), paint=inputPaint(n);
      return rect.width>=120 && rect.height>=32 && css.visibility==='visible' &&
        Math.min(...[css.borderTopLeftRadius,css.borderTopRightRadius,css.borderBottomLeftRadius,css.borderBottomRightRadius].map(parseFloat))>=16 &&
        (paint?.alpha>=.45 || n===markedSurface || clearedNodes.has(n));
    });
    if(!surface){resetInputSurface(true);return}
    const rect=surface.getBoundingClientRect();
    const nextCleared=new Set();
    const nextBackdrop=new Set();
    const isExcludedControl=el=>el.matches('button,a,select,input,[role="dialog"],[role="menu"],[data-gmh-tier-tone],[data-gmh-high-starlight="1"]');
    for(const child of surface.children){
      if(!child.matches(surfaceSelector) || !child.contains(editor) || child.isContentEditable) continue;
      const paint=inputPaint(child), r=child.getBoundingClientRect();
      if((paint?.alpha>=.95 || clearedNodes.has(child)) && getComputedStyle(child).backgroundImage==='none' &&
         r.width>=rect.width*.9 && r.height>=rect.height*.8 && Math.abs(r.bottom-rect.bottom)<=6){
        nextCleared.add(child);
        break;
      }
    }
    if(scheme==='light'){
      // 清除 surface -> editor 路径与内部覆盖大面积实心白底的多层嵌套白壳。
      for(let n=editor?.parentElement;n && n!==surface;n=n.parentElement){
        if(n.nodeType!==1 || isExcludedControl(n) || n.isContentEditable) continue;
        const paint=inputPaint(n);
        if(clearedNodes.has(n) || (paint && paint.alpha>=.85 && !paint.dark)) nextCleared.add(n);
      }
      for(const el of surface.querySelectorAll('*')){
        if(el===editor || isExcludedControl(el) || el.isContentEditable || el.closest('button,[role="dialog"],[role="menu"],[data-gmh-tier-tone],[data-gmh-high-starlight="1"]')) continue;
        const paint=inputPaint(el);
        if(!clearedNodes.has(el) && !(paint && paint.alpha>=.85 && !paint.dark)) continue;
        const r=el.getBoundingClientRect();
        if(r.width>=rect.width*.5 && r.height>=rect.height*.45) nextCleared.add(el);
      }
      // 清除 box（input-container）及外层/同级白渐变遮罩壳（保留 surface 与控件本身）。
      const addBackdrop=el=>{
        if(!el || el.nodeType!==1 || el===surface || el===document.body || el===document.documentElement) return;
        if(isExcludedControl(el) || el.closest('[role="dialog"],[role="menu"]') || el.contains(hostElement) && el!==box) return;
        nextBackdrop.add(el);
      };
      addBackdrop(box);
      for(let n=surface.parentElement;n && n!==box && n!==document.body && n!==document.documentElement;n=n.parentElement){
        addBackdrop(n);
      }
      const gradScope=box.parentElement && box.parentElement!==document.body ? box.parentElement : box;
      for(const el of gradScope.querySelectorAll('.input-gradient, input-container, [class*="gradient" i], [class*="backdrop" i]')){
        if(el===surface || surface.contains(el) || el.contains(surface)) {
          if(el===box) addBackdrop(el);
          continue;
        }
        const cs=getComputedStyle(el), paint=inputPaint(el);
        if(backdropClearedNodes.has(el) || el.matches('.input-gradient,input-container') ||
           /gradient\(/i.test(cs.backgroundImage) || (paint && paint.alpha>=.45 && !paint.dark)){
          addBackdrop(el);
        }
      }
      for(const el of box.querySelectorAll('*')){
        if(el===surface || surface.contains(el) || el.contains(surface) || el.closest('#gmh-chat-usage')) continue;
        if(isExcludedControl(el)) continue;
        const cs=getComputedStyle(el), paint=inputPaint(el);
        if(backdropClearedNodes.has(el) || el.matches('.input-gradient') ||
           /gradient\(/i.test(cs.backgroundImage) || (paint && paint.alpha>=.45 && !paint.dark)){
          addBackdrop(el);
        }
      }
    }
    if(document.documentElement.dataset.gmhInputProScheme!==scheme)
      document.documentElement.dataset.gmhInputProScheme=scheme;
    const sameSet=(a,b)=>a.size===b.size && [...a].every(x=>b.has(x));
    if(surface===markedSurface && sameSet(clearedNodes,nextCleared) && sameSet(backdropClearedNodes,nextBackdrop) &&
       document.documentElement.dataset.gmhInputPro==='1'){
      applyProGlowVars();
      return;
    }
    if(markedSurface && markedSurface!==surface) delete markedSurface.dataset.gmhInputSurface;
    for(const old of clearedNodes) if(!nextCleared.has(old)) delete old.dataset.gmhInputClear;
    for(const n of nextCleared) n.dataset.gmhInputClear='1';
    for(const old of backdropClearedNodes) if(!nextBackdrop.has(old)) delete old.dataset.gmhInputBackdropClear;
    for(const n of nextBackdrop) n.dataset.gmhInputBackdropClear='1';
    surface.dataset.gmhInputSurface='1';
    markedSurface=surface;
    clearedNodes=nextCleared;
    backdropClearedNodes=nextBackdrop;
    document.documentElement.dataset.gmhInputPro='1';
    applyProGlowVars();
  }

  /** 同步组件宽度以贴合输入框 */
  function syncWidgetWidth() {
    if (!hostElement || !currentSizeRef || !currentSizeRef.isConnected) return;
    const width = Math.round(currentSizeRef.getBoundingClientRect().width);
    hostElement.style.width = width >= 240 ? width + 'px' : '100%';
    if (isPopoverOpen) positionPopover();
  }

  /** 断开当前输入框的生成监听与宽度观察（新建对话路由跳转时可暂留生成态） */
  function detachInputWatchers(preserveGeneration = false) {
    markedPicker?.removeAttribute('data-gmh-lock-alert');markedPicker=null;
    stoppingMic=null;cancelAnimationFrame(voiceCheck);voiceCheck=0;
    resetInputSurface();
    endVoiceSession();
    clearTimeout(voiceGlowPreviewTimer);voiceGlowPreviewTimer=null;voiceGlowPreviewActive=false;
    cleanupVoiceGlowDom();
    inputObserver?.disconnect();inputObserver=null;
    modelObserver?.disconnect();watchedModel=null;
    widthResizeObserver?.disconnect();widthResizeObserver=null;
    currentInputContainer = null;
    currentSizeRef = null;
    if (preserveGeneration && wasGenerating) {
      observeGeneration(false, { allowHold: true });
    } else {
      clearGenerationHoldTimer();
      wasGenerating = false;
      generatingTurn=null;
    }
  }

  let voiceCheck=0;
  function queueVoiceCheck(){
    if(voiceCheck||sessionWarm())return;
    voiceCheck=requestAnimationFrame(()=>{voiceCheck=0;syncVoiceRecordingGlow()});
  }

  /** 观察停止按钮生成态转换及语音录音 DOM 状态变化 */
  function attachInputObserver(container, preserveGeneration = false) {
    inputObserver?.disconnect();
    cancelAnimationFrame(voiceCheck);voiceCheck=0;
    const nowGenerating = isGeneratingResponse(container);
    if (nowGenerating) {
      observeGeneration(true);
    } else if (preserveGeneration && wasGenerating) {
      observeGeneration(false, { allowHold: true });
    } else {
      observeGeneration(false);
    }
    const observer = new MutationObserver(records => {
      if (inputObserver !== observer) return;
      if(voiceNative&&records.every(r=>r.target!==voiceNative&&voiceNative.contains(r.target))){
        if(voiceSession&&records.some(r=>r.type==='childList'))voiceSession.bars=null;
        return;
      }
      if(voiceSession&&records.some(r=>r.type==='childList'))voiceSession.bars=null;
      if (!container.isConnected) {
        scheduleReconcile();
        return;
      }
      // 竖条的逐帧高度变化由采样器直接读取，不触发整框扫描。
      if(records.every(r=>r.attributeName==='style'||r.attributeName==='opacity')){
        if(!voiceNative&&voiceSession)queueVoiceCheck();
        return;
      }
      if(preferences.lockNewChat && !watchedModel?.isConnected) syncChatLock();
      const generatingNow = isGeneratingResponse(container);
      if (generatingNow) {
        observeGeneration(true);
      } else if (generationHoldTimer === null) {
        observeGeneration(false);
      }
      queueVoiceCheck();
    });
    inputObserver = observer;
    inputObserver.observe(container, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: [
        'aria-label',
        'aria-pressed',
        'title',
        'class',
        'disabled',
        'hidden',
        'data-state',
        'data-recording',
        'style','opacity','data-listening', 'data-mat-icon-name', 'fonticon', 'aria-hidden',
      ],
    });
  }

  /** 仅观察页面主容器的直接子节点变化（零流式输出性能开销） */
  function attachRouteObservers() {
    if (routeObserver) routeObserver.disconnect();
    const targets = [
      document.querySelector('div.content-container'),
      document.querySelector('chat-window'),
      document.querySelector('div.chat-container'),
    ].filter(Boolean);

    if (!targets.length) return false;
    routeObserver = new MutationObserver(() => {checkChatPath();scheduleReconcile()});
    for (const target of targets) {
      routeObserver.observe(target, { childList: true });
    }
    return true;
  }

  /** 在 /usage 页面启用定时 DOM 采集 */
  function syncUsageScrapeTimer() {
    const onUsagePage =
      location.pathname === usagePath || location.pathname.startsWith(usagePath + '/');
    if (onUsagePage && !usageScrapeTimer) {
      scrapeUsagePage();
      usageScrapeTimer = setInterval(() => {
        if (location.pathname === usagePath || location.pathname.startsWith(usagePath + '/')) {
          scrapeUsagePage();
        } else {
          syncUsageScrapeTimer();
        }
      }, USAGE_PAGE_SCRAPE_MS);
    } else if (!onUsagePage && usageScrapeTimer) {
      clearInterval(usageScrapeTimer);
      usageScrapeTimer = null;
    }
  }

  /** 通过 requestAnimationFrame 合并挂载校验 */
  function scheduleReconcile() {
    if (inputDisposed || reconcileQueued) return;
    reconcileQueued = true;
    requestAnimationFrame(() => {
      reconcileQueued = false;
      reconcileMount();
    });
  }

  /** 核心挂载协调器：确保双胶囊挂载在当前输入框下、保持新对话生成态连续性并在切对话时关闭浮层 */
  function reconcileMount() {
    if (inputDisposed || !isTopWindow || isBgTab) return;
    const prevPath = lastMountedPath;
    const pathChanged = location.pathname !== prevPath;
    const preserveGen = isNewChatSpawnTransition(prevPath, location.pathname);
    if (pathChanged) {
      lastModelError=accountIssue='';verifyAccountEntry();
      lastMountedPath = location.pathname;
      closePopover();
      if (!preserveGen) {
        clearGenerationHoldTimer();
        wasGenerating = false;
        generatingTurn=null;
      }
    }

    injectPageStyle();
    syncUsageScrapeTimer();

    if (location.pathname === usagePath || location.pathname.startsWith(usagePath + '/')) {
      if (hostElement && hostElement.isConnected) hostElement.remove();
      detachInputWatchers(false);
      attachRouteObservers();
      return;
    }

    const inputContainer = visibleComposer();
    if (!inputContainer) {
      if (hostElement && hostElement.isConnected) hostElement.remove();
      detachInputWatchers(preserveGen);
      attachRouteObservers();
      if (!bootObserver) {
        bootObserver = new MutationObserver(() => {
          if (document.querySelector('input-container,input-area-v2,.input-area-container')) {
            bootObserver.disconnect();
            bootObserver = null;
            scheduleReconcile();
          }
        });
        bootObserver.observe(document.body, { childList:true,subtree:true,attributes:true,attributeFilter:['hidden','aria-hidden'] });
      }
      return;
    }

    if (bootObserver) { bootObserver.disconnect(); bootObserver = null; }
    attachRouteObservers();
    ensureWidgetBuilt();

    const disclaimer = inputContainer.querySelector(':scope > hallucination-disclaimer');
    const needsInsert =
      !hostElement.isConnected ||
      hostElement.parentElement !== inputContainer ||
      (disclaimer && hostElement.nextElementSibling !== disclaimer);
    if (needsInsert) {
      if (disclaimer) inputContainer.insertBefore(hostElement, disclaimer);
      else inputContainer.appendChild(hostElement);
      logInfo('mounted usage bar inside input-container');
    }

    if (currentInputContainer !== inputContainer) {
      closePopover();
      currentInputContainer = inputContainer;
      attachInputObserver(inputContainer, preserveGen);
    }

    syncChatLock();
    syncInputSurface();
    syncVoiceRecordingGlow(inputContainer);

    const sizeRef = findWidthReference(inputContainer);
    if (currentSizeRef !== sizeRef) {
      if (widthResizeObserver) widthResizeObserver.disconnect();
      currentSizeRef = sizeRef;
      if (typeof ResizeObserver === 'function') {
        widthResizeObserver = new ResizeObserver(syncWidgetWidth);
        widthResizeObserver.observe(currentSizeRef);
      }
    }

    syncWidgetWidth();
    renderBar(false);
    saveCurrentProfile();
  }

  /** 导航事件处理函数引用（便于卸载移除） */
  let routeTimer=null, routeWatch=null, observedPath='';
  // 沙盒可能看不到页面主世界的 history 改写，空闲检查只比较路径。
  function checkChatPath() {
    if (observedPath !== location.pathname) handleNavigationChange();
    else if(!inputDisposed&&!isBgTab&&location.pathname!==usagePath&&
      (!currentInputContainer?.isConnected||!hostElement?.isConnected||currentInputContainer.closest('[hidden],[inert],[aria-hidden=true]'))&&
      document.querySelector('input-container,input-area-v2,.input-area-container'))scheduleReconcile();
  }
  function handleNavigationChange() {
    if(inputDisposed)return;
    observedPath = location.pathname;
    clearTimeout(routeTimer);
    stopCatalog();
    resetLockRoute();
    if(/\/usage(?:\/|$)/.test(location.pathname)) resetInputSurface();
    closePopover();
    scheduleReconcile();
    routeTimer=setTimeout(reconcileMount,350);
  }

  function handleStorageEvent(event) {
    if (event.key !== LOCAL_STORAGE_KEY || !event.newValue) return;
    try {
      const parsed = JSON.parse(event.newValue);
      applyRemoteState(parsed, parsed.source || 'tab');
    } catch (_) {
      // 忽略解析异常
    }
  }

  function handleVisibilityChange() {
    if (document.visibilityState !== 'visible') return;
    handleTabForegroundCheck();
    syncChatLock();
    renderBar(false);
    if (needsResetRefresh() && Date.now() - lastAutoResetFetchAt > RESET_REFRESH_COOLDOWN_MS) {
      lastAutoResetFetchAt = Date.now();
      refreshUsage(false, 'reset');
    } else {
      refreshUsage(false, 'visibility');
    }
  }

  /** 挂载 SPA 路由拦截（pushState / replaceState / popstate）与外链去中转 */
  function installNavigationHooks() {
    window.addEventListener('popstate', handleNavigationChange);
    window.addEventListener('hashchange', handleNavigationChange);
    observedPath = location.pathname;
    routeWatch = setInterval(checkChatPath, 650);
    window.addEventListener('focus', handleTabForegroundCheck);
    for (const methodName of ['pushState', 'replaceState']) {
      try {
        const originalFn = history[methodName];
        if (typeof originalFn === 'function') {
          history[methodName] = function (...args) {
            const result = originalFn.apply(this, args);
            handleNavigationChange();
            return result;
          };
        }
      } catch (_) {
        // 忽略只读 history 情况
      }
    }

    for (const eventName of LINK_INTERCEPT_EVENTS) {
      document.addEventListener(eventName, handleExternalLinkClean, true);
    }
  }

  /** 页面离开时统一断开观察器、清理定时器并注销 GM 监听，防止内存泄漏 */
  let languageObserver;
  function refreshLanguage(){
    usageState.lang=detectLang();
    if(!hostElement)return;
    hostElement.lang=usageState.lang;
    for(const [btn,key] of [[popoverRefreshBtn,'uiRefreshVisibleAccounts'],[shadowRootRef.querySelector('[data-action="close-popover"]'),'uiClose']]){
      if(!btn || btn.hasAttribute('data-refresh-error'))continue;
      btn.title=translate(key);
      btn.setAttribute('aria-label',btn.title);
    }
    renderBar(false);
    syncChatLock();
    syncPopoverHeaderState();
    if(isPopoverOpen){
      renderUnifiedPanel(true);
      positionPopover();
    }
  }
  function followLanguage(){
    if(preferences.language==='auto' && hostElement?.lang!==detectLang())refreshLanguage();
  }

  function cleanupLifecycle() {
    languageObserver?.disconnect();
    window.removeEventListener('languagechange',followLanguage);
    window.removeEventListener('popstate',followLanguage);
    stopCatalog();
    for(const type of ['pointerdown','click'])document.removeEventListener(type,voiceMicClick,true);
    for(const type of ['pointerdown','keydown','beforeinput'])document.removeEventListener(type,catalogInteraction,true);
    inputDisposed=true;
    clearTimeout(routeTimer);
    for(const type of ['pointerdown','keydown','click','input'])document.removeEventListener(type,takeOverLock,true);
    syncSendShortcut();
    closePopover();
    clearPostSendTimers();
    clearGenerationHoldTimer();
    stopTitleWatch();
    detachInputWatchers(false);

    if (routeObserver) { routeObserver.disconnect(); routeObserver = null; }
    if (bootObserver) { bootObserver.disconnect(); bootObserver = null; }
    if (usageScrapeTimer) { clearInterval(usageScrapeTimer); usageScrapeTimer = null; }
    if (countdownIntervalTimer) { clearInterval(countdownIntervalTimer); countdownIntervalTimer = null; }
    if (periodicRefreshTimer) { clearInterval(periodicRefreshTimer); periodicRefreshTimer = null; }
    if (initialFetchTimer) {
      clearTimeout(initialFetchTimer);
      initialFetchTimer = null;
    }
    if (bgScrapeIntervalTimer) { clearInterval(bgScrapeIntervalTimer); bgScrapeIntervalTimer = null; }

    for (const meter of meterMap.values()) stopInlineDelta(meter);
    clearTimeout(refreshSelfCheck);
    for (const [btn, timerId] of [...refreshRippleTimers.entries()]) {
      clearTimeout(timerId);
      refreshRippleTimers.delete(btn);
    }
    for (const key of [...gmListenerIds.keys()]) unregisterGmListener(key);

    document.removeEventListener('pointerdown', handleDocumentPointerDown, true);
    for (const eventName of LINK_INTERCEPT_EVENTS) {
      document.removeEventListener(eventName, handleExternalLinkClean, true);
    }
    document.removeEventListener('visibilitychange', handleVisibilityChange);
    window.removeEventListener('focus', handleTabForegroundCheck);
    window.removeEventListener('keydown', handleGlobalKeyDown, true);
    document.removeEventListener('click',captureSubmittedModel,true);
    window.removeEventListener('resize', closePopover);
    window.removeEventListener('popstate', handleNavigationChange);
    window.removeEventListener('hashchange', handleNavigationChange);
    clearInterval(routeWatch);
    modelObserver?.disconnect();
    window.removeEventListener('storage', handleStorageEvent);
    if (window.visualViewport) {
      window.visualViewport.removeEventListener('resize', closePopover);
    }
  }

  // ---------------------------- 启动流程 -----------------------------------
  if (isBgTab) {
    const runBgScrape = () => {
      let attempts = 0;
      bgScrapeIntervalTimer = setInterval(() => {
        attempts += 1;
        if (scrapeUsagePage()) {
          clearInterval(bgScrapeIntervalTimer);
          bgScrapeIntervalTimer = null;
          setTimeout(() => {
            try {
              window.close();
            } catch (_) {
              // 忽略无法自动关闭情况
            }
          }, 250);
        } else if (attempts > 45) {
          clearInterval(bgScrapeIntervalTimer);
          bgScrapeIntervalTimer = null;
          try {
            window.close();
          } catch (_) {
            // 忽略异常
          }
        }
      }, 400);
    };
    if (document.body) runBgScrape();
    else window.addEventListener('DOMContentLoaded', runBgScrape, { once: true });
  } else {
    const startMainPage = () => {
      for(const type of ['pointerdown','click'])document.addEventListener(type,voiceMicClick,true);
      for(const type of ['pointerdown','keydown','beforeinput'])document.addEventListener(type,catalogInteraction,true);
      for(const type of ['pointerdown','keydown','click','input'])document.addEventListener(type,takeOverLock,true);
      languageObserver=new MutationObserver(followLanguage);
      languageObserver.observe(document.documentElement,{attributes:true,attributeFilter:['lang']});
      window.addEventListener('languagechange',followLanguage);
      window.addEventListener('popstate',followLanguage);
      syncSendShortcut();
      injectPageStyle();
      applyPrivacyGuardState();

      // 启动时优先合并 GM 存储中的跨标签最新状态
      const storedLatest = readGmJson(GM_STORAGE_KEY, null);
      if (storedLatest) applyRemoteState(storedLatest, 'localStorage');
    seedUsageHistory(currentSlot,usageState);

      // 注册跨标签偏好与槽位监听
      registerGmListener(PREFERENCES_KEY, (_key, _oldVal, _newVal, remote) => {
        if (!remote) return;
        const oldLanguage=preferences.language;
        const oldMode=preferences.displayMode;
        preferences = loadPreferences();
        syncSendShortcut();
        if(!preferences.voiceFluidGlow){clearTimeout(voiceGlowPreviewTimer);voiceGlowPreviewTimer=null;voiceGlowPreviewActive=false}
        syncVoiceRecordingGlow();
        syncChatLock();
        if(oldMode!==preferences.displayMode) syncDisplayMode();
        applyHostCapsuleTheme();
        syncAccountPoolWatchers();
        if(oldLanguage!==preferences.language){refreshLanguage();return;}
        renderBar(false);
        if (isPopoverOpen && isManageMode) {
          const activeEl = shadowRootRef?.activeElement;
          const typing = activeEl && /^(INPUT|SELECT|TEXTAREA)$/.test(activeEl.tagName || '');
          if (!typing) renderInlineManageView(true);
        else {
          const output=popoverBodyEl.querySelector('.gmh-shortcut output');
          const desc=popoverBodyEl.querySelector('[data-pref="lockNewChat"]')?.closest('.gmh-pref-row')?.querySelector('.gmh-pref-desc');
          if(output)output.textContent=preferences.lockShortcut;
          if(desc)desc.textContent=lockDescription();
        }
          syncPopoverHeaderState();
        }
      });
      syncAccountPoolWatchers();
      window.addEventListener('storage', handleStorageEvent);
      window.addEventListener('pagehide', cleanupLifecycle, { once: true });

      reconcileMount();
      installNavigationHooks();

      initialFetchTimer = setTimeout(() => {
        initialFetchTimer = null;
        const missingReset = needsResetRefresh();
        const isStale =
          !usageState.at || Date.now() - usageState.at > REFRESH_INTERVAL_MIN * 60 * 1000;
        if (document.visibilityState === 'visible' && (isStale || missingReset)) {
          refreshUsage(false, missingReset?'reset':'startup');
        }
      }, INITIAL_FETCH_DELAY_MS);

      countdownIntervalTimer = setInterval(() => {
        if (document.visibilityState !== 'visible' || usageState.cur == null) return;
        renderBar(false);
        const now = Date.now();
        const resetPassed =
          (Number.isFinite(usageState.curResetAt) && usageState.curResetAt <= now) ||
          (Number.isFinite(usageState.weekResetAt) && usageState.weekResetAt <= now);
        if (resetPassed && now - lastAutoResetFetchAt > RESET_REFRESH_COOLDOWN_MS) {
          lastAutoResetFetchAt = now;
          refreshUsage(false, 'reset');
        }
      }, COUNTDOWN_TICK_MS);

      periodicRefreshTimer = setInterval(() => {
        if (document.visibilityState === 'visible') refreshUsage(false, 'interval');
      }, REFRESH_INTERVAL_MIN * 60 * 1000);

      document.addEventListener('visibilitychange', handleVisibilityChange);

    };

    if (document.body) startMainPage();
    else window.addEventListener('DOMContentLoaded', startMainPage, { once: true });
  }

  // 暴露最小调试预览接口（方便本地控制台验证三段轨内动效）
  try {
    window.__GMH_DEBUG = {
      version: VERSION,
      inspectVoice,
      testDelta,
      cleanAccountName,
      setPrivacyGuard,
      togglePrivacyGuard,
      get privacyGuard() {
        return privacyGuardEnabled;
      },
      readCollapsedModelState,
      rememberObservedModel,
      recordUsageHistory,
      writeActiveTurn,
      readActiveTurns,
      clearConsumedActiveTurns,
      setCompletedTurns(turns) {
        completedTurns = Array.isArray(turns) ? turns : [];
      },
      get lastObservedModel() {
        return { ...lastObservedModel };
      },
      setLastObservedModelAt(ts) {
        lastObservedModel.at = ts;
      },
      get state() {
        return { ...usageState };
      },
    };
  } catch (_) {
    // 忽略只读 window 异常
  }
})();
