# CampusHub · 双端共存校园聚合软件设计文档

## 1. 设计思路与核心原则

CampusHub 旨在解决大学生日常信息分散、工具割裂的问题，将**高频校园生活服务**、**沉浸式轻量娱乐**与**考试任务管理**整合进一套**网页端（Web / PWA）与手机端（Android / iOS App）共存**的项目中。

### 1.1 核心设计原则

* **一套核心代码，双端自适应呈现**：采用 Web 优先（Web-first）的前端工程，桌面端提供侧边栏 + Bento 多列看板的宽屏网页体验，手机端通过 Capacitor 封装为原生 App，自动切换为底部四 Tab 导航与单列卡片流。
* **数据联动闭环，拒绝信息孤岛**：
  * **学习通作业 -> 任务清单**：生活板块抓取的超星学习通截止作业自动汇入第三板块的任务清单，统一管理完成状态。
  * **校历 -> 个人课表**：将校历中的法定节假日与调休补课规则直接映射到对应周次的课表视图中。
  * **课表/天气 -> 首页预警**：结合次日早八课表与天气预报，在首页生成带伞或提前出门提示。
* **壳源分离与合规解耦**：娱乐板块的音乐与书籍模块仅提供播放器与阅读器“外壳”，不内置任何版权音视频或盗版书源，支持用户导入本地文件或挂载个人自建服务（如 Navidrome、OPDS）。
* **本地优先（Local-First）与轻量云同步**：客户端利用 IndexedDB 缓存课表、任务与倒计时，保证弱网/离线可用；通过轻量后端代理解决浏览器跨域（CORS）与双端数据同步问题。

---

## 2. 项目目录结构（Monorepo 单仓架构）

```text
campus-hub/
├── apps/
│   ├── web/                          # React + TypeScript + Vite 前端核心（同时作为网页版源码）
│   │   ├── public/                   # PWA manifest、应用图标
│   │   ├── src/
│   │   │   ├── api/                  # 后端接口封装与 TanStack Query hooks
│   │   │   ├── components/           # 通用 UI 组件（弹窗、Toast、迷你播放条）
│   │   │   ├── pages/
│   │   │   │   ├── HomeDashboard.tsx # 今日概览聚合首页
│   │   │   │   ├── LifeModule.tsx    # 生活板块（作业、课表、校历、快递、天气）
│   │   │   │   ├── EntModule.tsx     # 娱乐板块（Folia 简版音乐、书籍阅读器）
│   │   │   │   └── TasksExams.tsx    # 第三板块（考试倒计时、统一任务清单）
│   │   │   ├── platform/             # 平台适配层（自动区分 Web 与 Capacitor App）
│   │   │   │   ├── storage.ts        # IndexedDB / SQLite 适配
│   │   │   │   ├── smsParser.ts      # 快递取件短信正则提取（双端共用）
│   │   │   │   └── mediaControl.ts   # MediaSession API / 原生锁屏控制适配
│   │   │   └── store/                # 全局状态管理（播放状态、用户信息）
│   │   └── package.json
│   └── server/                       # 轻量后端服务（FastAPI 或 Node.js）
│       ├── app/
│       │   ├── models/               # 数据库 ORM 模型（用户、课表、作业、快递、考试、任务）
│       │   ├── routers/              # RESTful API 路由
│       │   ├── services/
│       │   │   ├── xuexitong.py      # 学习通模拟登录与作业抓取代理
│       │   │   ├── weather.py        # 第三方天气接口聚合与缓存
│       │   │   └── sms_parser.py     # 服务端快递短信解析备份
│       │   └── main.py
│       └── Dockerfile
├── android/                          # Capacitor 生成的 Android 原生工程
├── ios/                              # Capacitor 生成的 iOS 原生工程
└── capacitor.config.ts               # 双端同步与原生构建配置
```

---

## 3. 功能需求清单

### 3.1 今日概览（聚合首页）

| 功能点 | 优先级 | 需求描述 |
| :--- | :--- | :--- |
| 学期与放假状态栏 | MVP | 自动计算当前教学周（如第 13 周），展示距离最近节假日的倒计时与放假天数 |
| 置顶考试倒计时卡 | MVP | 高亮展示最近或置顶的一场考试剩余天数、开考时间及考场座位备注 |
| 今日课表速览 | MVP | 展示当天课程名称、节次、时间与教室，支持识别校历调休规则 |
| 临近 DDL 与待办 | MVP | 聚合 72 小时内到期的学习通作业与个人任务，支持直接勾选完成 |
| 待取快递快捷卡 | MVP | 显示未取快递数量与取件码，支持一键标记“已取件”并实时归档 |
| 天气与早八提醒 | MVP | 展示实时温度与天气状态，当次日早八有课且遇雨雪/降温时展示出行提示 |

### 3.2 第一板块：生活板块

| 子模块 | 优先级 | 需求描述 |
| :--- | :--- | :--- |
| 学习通作业同步 | MVP | 支持绑定/触发同步学习通未交作业，按紧急程度排序并同步至任务清单 |
| 个人课表查询 | MVP | 支持周一至周日切换、单双周识别，支持 `.ics` 标准日历或教务导出文件导入 |
| 校历与调休映射 | MVP | 展示学期重要节点、放假天数，并将“某周六按周三课表补课”等规则映射到课表 |
| 快递取件码汇总 | 进阶 | 支持粘贴短信一键正则提取（手机端可扩展短信/剪贴板监听），按驿站分组展示取件码 |
| 实时与未来天气 | MVP | 展示当前温湿度、风力及未来 3–7 天天气预测 |

### 3.3 第二板块：娱乐板块

| 子模块 | 优先级 | 需求描述 |
| :--- | :--- | :--- |
| Folia 简版音乐播放器 | MVP | 借鉴 GitHub 开源项目 [Folia (folia-major)](https://github.com/chthollyphile/folia-major) 的全屏动态歌词与时间轴对齐思路，参考精简分支 [Folia-Plain](https://github.com/ithtelab/Folia-Plain) 去掉多余角色装饰，保留专辑模糊背景、实时滚动歌词（点击单句跳转）与跨页面悬浮迷你播放条 |
| 解耦音源管理 | MVP/进阶 | 一期支持本地音频导入与内置专注白噪音；二期支持挂载个人 Navidrome 曲库 |
| 轻量书籍阅读器 | 进阶 | 支持导入本地 EPUB/TXT/PDF 或对接个人 OPDS/Calibre 书库，提供纸张/护眼/夜间三种主题、字号调节与双端阅读进度同步 |

### 3.4 第三板块：任务与考试板块

| 子模块 | 优先级 | 需求描述 |
| :--- | :--- | :--- |
| 考试倒计时管理 | MVP | 支持新增、编辑、置顶考试（期末考、四六级、竞赛等），记录考场与座位号 |
| 统一任务清单 | MVP | 支持按“全部 / 学习通 / 个人”筛选，支持快速添加个人待办与勾选归档 |

---

## 4. 技术实现方案

### 4.1 技术选型

| 层级 | 推荐方案 | 选型理由 |
| :--- | :--- | :--- |
| 前端框架 | React + TypeScript + Tailwind CSS + Vite | 生态成熟，响应式排版效率高；可直接复用 Web Audio API 与 Canvas/CSS 动效实现 Folia 风格歌词 |
| 跨端封装 | Capacitor + PWA | 一套前端代码即可打包为 Android/iOS 原生 App（社区已有 [folia-android](https://github.com/Timingyyds/folia-android) 等 Capacitor 实践），同时支持桌面浏览器 PWA 安装 |
| 后端服务 | Python (FastAPI) 或 Node.js | 轻量易部署，适合承担学习通模拟登录爬虫、天气聚合缓存及双端数据同步 |
| 数据库 | PostgreSQL（生产）/ SQLite（轻量部署） | 关系型结构清晰，适合用户、课表、作业、任务之间的外键关联 |

### 4.2 平台差异化适配方案（Web vs. App）

| 能力项 | 网页端（Web / PWA） | 手机端（Capacitor App） |
| :--- | :--- | :--- |
| 快递取件码获取 | 提供“粘贴取件短信”输入框一键解析 | 通过原生插件监听剪贴板或读取取件短信（Android），共用同一套正则解析函数 |
| 离线缓存 | IndexedDB（Dexie.js） | SQLite 插件或 IndexedDB + 后端增量同步 |
| 后台音乐控制 | `Audio` + 浏览器 `MediaSession API` | Capacitor 媒体控制插件，支持锁屏切歌与通知栏控制 |
| 消息提醒 | 浏览器桌面通知（Web Notification） | 原生本地定时通知（Local Notifications），用于上课前与考试前提醒 |

### 4.3 核心数据库表结构

| 表名 | 关键字段 | 关联与设计要点 |
| :--- | :--- | :--- |
| `users` | `id`, `username`, `password_hash`, `school_code`, `term_start_date`, `xuexitong_cookie_enc`, `city_code` | `term_start_date` 用于推算当前教学周；第三方 Cookie 需加密存储 |
| `courses` | `id`, `user_id`, `course_name`, `teacher`, `location`, `weekday`, `start_section`, `end_section`, `weeks_json` | `weeks_json` 存周次数组，兼容单双周与停课 |
| `academic_events` | `id`, `user_id`, `event_date`, `event_type`, `title`, `makeup_weekday` | 校历放假与调休补课映射表 |
| `assignments` | `id`, `user_id`, `course_id`, `external_id`, `title`, `deadline`, `status` | `(user_id, external_id)` 建唯一索引防止重复同步 |
| `parcels` | `id`, `user_id`, `tracking_no`, `pickup_code`, `station_name`, `courier`, `status` | 允许 `tracking_no` 为空，按驿站分组展示 |
| `exams` | `id`, `user_id`, `course_id`, `title`, `category`, `exam_time`, `location`, `seat_no`, `is_pinned` | 支持关联校内课程或独立社会考试 |
| `tasks` | `id`, `user_id`, `assignment_id`, `title`, `due_at`, `priority`, `is_completed` | 通过可空外键 `assignment_id` 联动学习通作业 |

### 4.4 核心 API 接口规范（前缀 `/api/v1`）

| 所属模块 | 接口路径与方法 | 功能说明 |
| :--- | :--- | :--- |
| 聚合首页 | `GET /dashboard/today` | 一次返回今日课表（含调休判断）、临近 DDL、待取快递、置顶考试与当前天气 |
| 账号配置 | `POST /auth/login`、`PUT /me/term-config` | JWT 登录鉴权、更新开学日期与所在城市 |
| 课表校历 | `GET /courses`、`POST /courses/import`、`GET /academic-events` | 按周查询课表、导入 `.ics` 课表、获取放假与调休安排 |
| 学习通 | `GET /assignments`、`POST /assignments/sync` | 查询作业并触发后端代理抓取最新学习通作业，自动写入 `tasks` |
| 快递追踪 | `GET /parcels`、`POST /parcels/parse-sms`、`PATCH /parcels/{id}/pickup` | 短信正则解析入库与一键标记已取件 |
| 任务考试 | `GET/POST /exams`、`GET/POST/PATCH /tasks` | 考试倒计时管理与统一任务清单状态同步 |
| 天气服务 | `GET /weather` | 后端聚合第三方天气接口并做 30 分钟缓存，避免 Key 暴露 |

---

## 5. 分阶段开发路线

1. **Phase 1（MVP 骨架）**：搭建 React + Vite + FastAPI 仓库与数据库，跑通首页聚合、手动/ICS 课表导入、任务清单、考试倒计时与天气接口。
2. **Phase 2（娱乐内核）**：实现 Folia 简版全屏动态歌词播放器（支持本地音频与全局迷你播放条）及本地 EPUB/TXT 阅读器。
3. **Phase 3（自动化与原生打包）**：接入学习通抓取代理、校历调休映射与快递短信正则解析，使用 Capacitor 打包 Android/iOS 测试版。
4. **Phase 4（体验打磨）**：完善 PWA 离线体验、移动端锁屏播控、桌面小组件及 Navidrome/OPDS 远程曲库书库挂载。
