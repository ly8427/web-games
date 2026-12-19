# 🎮 小游戏合集

> 这个仓库里的小游戏，都来自家里小朋友的许愿：“想要一个这样的游戏！”
> 大人负责把愿望写成代码，小朋友负责出主意和试玩。
> 放在这里，是为了把这些一起做游戏的时光好好保存。如果恰好也被别的小朋友喜欢，那就赚到了 🙂
>
> The little games in this repo all started as wishes from the kid at home: "I want a game like this!"
> The grown-up turned those wishes into code; the kid came up with the ideas and play-tested every one.
> They live here so we can keep these game-making days together. And if some other kid happens to love them too — bonus! 🙂

纯网页小游戏合集。所有游戏**零外部依赖**（无 CDN、无构建工具、无外部图片/音频），下载后断网双击即玩。

🕹️ **在线直接玩：[https://ly8427.github.io/web-games/](https://ly8427.github.io/web-games/)** ——手机、平板、电脑浏览器打开即玩，无需下载安装。

## 怎么玩

- **在线玩（推荐）**：打开上面的链接，进选择页点卡片开始。
- 下载后离线玩：双击根目录 `index.html` 进入选择页，或直接打开任意 `games/<游戏名>/index.html`。

## 游戏列表

| 游戏 | 类型 | 说明 |
|---|---|---|
| [头头药水大作战](games/potion-master/index.html) | 2D 弹幕守关 | 化身方块脑袋，用隐身/尖刺/护盾撑过 5 波攻势 |
| [废弃城堡大冒险](games/castle/index.html) | 2D 横版闯关 | 古堡与金字塔两张地图各 10 关，带宠物夺王冠 |
| [时空小队大冒险](games/hero-squad/index.html) | 2D 横版动作 | 小晚控时间、小猫宝瞬移、百变捏人造型决定技能；六大世界 36 关、三档难度、9 种怪物与 6 场吞噬者 BOSS 战 |
| [单词跑酷](games/word-runner/index.html) | 2D 背单词竞速 | 拼对加速、拼错减速，4 档难度各 10 关；可创建自定义词库（批量导入/逐个添加），支持听音拼写（朗读单词来听写），单人闯关与双人同屏对决都能用 |
| [打萝卜](games/radish/index.html) | 点击休闲 | 打地鼠式手速挑战：5 个土坑随机冒萝卜，限时击杀全部 10 个即可过关；24 关血量 10→22、节奏逐关加快，残血萝卜保留血量重冒，可累计击杀 |
| [口算跑酷](games/math-runner/index.html) | 2D 口算竞速 | 算对就加速、超过目标时间才慢慢减速，闯关不会失败：6 个知识点各 10 关，每关换一种座驾（跑步 → 自行车 → 汽车 → … → 恐龙 → 太空飞船）和场景；另有逃离追赶、打怪兽两种玩法，自由练习、错题复习和给家长看的错因统计；思考时间可调成「从容」加长，除法和两位数乘两位数放在拓展题库里 |

## 目录结构

```
web-games/
├── index.html          # 入口：游戏选择页
├── games/
│   ├── potion-master/  # 头头药水大作战（单文件）
│   ├── castle/         # 废弃城堡大冒险（单文件 + README）
│   ├── hero-squad/     # 时空小队大冒险（单文件）
│   ├── word-runner/    # 单词跑酷（单文件）
│   ├── radish/         # 打萝卜（单文件 + 关卡配置 + 说明）
│   └── math-runner/    # 口算跑酷（单文件 + 出题自检脚本）
└── .gitignore
```

每个游戏一个自包含目录，互不依赖，无任何外部引用（无 CDN、无外链资源）。

## 添加新游戏

1. 在 `games/` 下新建目录，放入自包含的 `index.html`；
2. 打开根 `index.html`，在 `GAMES` 数组里加一条（标题/图标/简介/标签/路径）；
3. 完成。
