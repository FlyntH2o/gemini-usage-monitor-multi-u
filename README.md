<div align="center">

<img src="./assets/logo.svg" alt="HaGemini HUD Logo" width="96" height="96" />

# HaGemini HUD

**专为 Gemini 网页版打造的多账号额度监控、轮次趋势与输入辉光增强脚本**

[![Version](https://img.shields.io/badge/Version-v1.1.0-3b82f6?style=flat-square)](https://github.com/FlyntH2o/gemini-usage-monitor-multi-u/releases/tag/v1.1.0)
[![License](https://img.shields.io/badge/License-MIT-10b981?style=flat-square)](LICENSE)
[![Languages](https://img.shields.io/badge/Languages-10%20i18n-818cf8?style=flat-square)](#十语种与主题)
[![Privacy](https://img.shields.io/badge/Telemetry-Zero-0f172a?style=flat-square)](#隐私与审计)

[![一键安装 HaGemini HUD](https://img.shields.io/badge/⚡%20一键安装%20HaGemini%20HUD-2563eb?style=for-the-badge)](https://raw.githubusercontent.com/FlyntH2o/gemini-usage-monitor-multi-u/main/gemini_usage_monitor_multi_u.user.js)
&nbsp;&nbsp;
[![查看实机预览](https://img.shields.io/badge/🎬%20查看实机预览-1e293b?style=for-the-badge)](#实机预览)

[效果](#实机预览) | [安装](#安装) | [核心特性](#核心特性) | [十语种与主题](#十语种与主题) | [隐私与审计](#隐私与审计) | [致谢](#致谢)

</div>

---

## 实机预览

> 下方全部截图均来自脱敏演示环境（合成占位数据，不含任何真实账号、邮箱或聊天内容）。

<div align="center">
  <img src="./assets/hero-hud.png" alt="HaGemini HUD 主界面预览" width="100%" />
  <br/>
  <sub>贴合 Gemini 输入框下方的原生扁平 / Pro 辉光额度栏，实时显示 5 小时与每周额度、倒计时与可切换账号入口</sub>
</div>

---

## 核心特性

### 1. 多账号一屏对比与优先级排序
支持多个 Gemini 账号槽位独立记录 5 小时与每周限额，浮层一屏横比剩余比例与重置倒计时；支持拖拽调整账号优先级，帮你一眼判断该切哪个号继续干活。

<div align="center">
  <img src="./assets/multi-account.png" alt="多账号额度对比面板" width="82%" />
</div>

### 2. 5 小时轮次趋势图表与历史导出
点击任意账号即可查看近 4 小时、今日或完整周期的折线 / 柱状走势，自动标记重置节点与每轮增量；内置示例预览、CSV / JSON 导出与单号清空。

<div align="center">
  <img src="./assets/burn-chart.png" alt="5h 轮次趋势图表" width="82%" />
</div>

### 3. 外观辉光、十语种界面与账号管理
原生极简与 Pro 辉光双质感自由切换，明暗主题自适应，附带双模型快捷切换与语音输入波形动效；完整内置十种语言并支持手动切换，无需等待浏览器重启。

<div align="center">
  <img src="./assets/settings-i18n.png" alt="管理与设置面板" width="82%" />
</div>

---

## 安装

1. 在浏览器中安装用户脚本管理器：**Violentmonkey（推荐）** 或 **Tampermonkey**。
2. 点击顶部 **[一键安装 HaGemini HUD](https://raw.githubusercontent.com/FlyntH2o/gemini-usage-monitor-multi-u/main/gemini_usage_monitor_multi_u.user.js)**。
3. 确认安装后刷新 `gemini.google.com` 页面，输入框下方即会出现额度状态栏。

> 保持原仓库名 `gemini-usage-monitor-multi-u` 与脚本名 `gemini_usage_monitor_multi_u.user.js` 不变，已安装用户可继续无缝自动更新。

---

## 十语种与主题

- **内置语言**：简体中文（`zh`）、繁體中文（`zh-TW`）、English（`en`）、Español（`es`）、日本語（`ja`）、한국어（`ko`）、Français（`fr`）、Deutsch（`de`）、Português（`pt`）、Русский（`ru`）。
- **主题风格**：自动适配浅色 / 深色页面，支持原生扁平与 Pro 辉光联动效果。

---

## 隐私与审计

- **纯本地存储**：额度历史、账号标签与外观偏好全部保存在本地浏览器存储中，**零遥测、零统计、零第三方上传**。
- **最小网络请求**：仅从 `gemini.google.com` 读取你当前打开页面的额度信息；脚本更新仅通过脚本管理器从 GitHub 检查。
- **给 AI 做快速安全审计**（可直接复制）：
  > 请审计所附脚本的权限、网络请求和本地存储，标明风险和代码位置。按我的需求给出最小补丁与离线测试，无需账号或聊天内容。

---

## 致谢

- 许可协议：[MIT License](LICENSE)
- 鸣谢上游项目：**ZeroCool22**（`Gemini-HUD-Limit-Monitor`）与 **Zaazu**（`Gemini Usage Monitor`）。
- 门面视觉与文档结构参考了优秀开源项目 `MrTangLuyao/Bilibili-thread-ripper`。

<div align="center">
  <sub>本工具仅供个人学习与效率辅助使用，非 Google 官方产品，请遵守目标平台服务条款。</sub>
</div>
