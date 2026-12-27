# 模型说明书 · 3D 拆解台

给出套件名、商品编号或说明书链接，使用 `$model-kit-lab` 制作中文交互式三维拆解页。创建模型或修正外观、材质、机构时，技能要求 AI 主动联网查找同版说明书与素组实拍，打开原图核实，再按证据调整模型。

[下载技能包](https://github.com/gouf370/model-kit-lab/releases/latest/download/model-kit-lab.zip) · [查看技能说明](./skills/model-kit-lab/SKILL.md) · [阅读光之结晶体案例](./skills/model-kit-lab/references/case-4491.md)

## 使用方法

1. 从 [Releases](https://github.com/gouf370/model-kit-lab/releases/latest) 下载 [model-kit-lab.zip](https://github.com/gouf370/model-kit-lab/releases/latest/download/model-kit-lab.zip)。如需手动解压，也可下载内容相同的 [model-kit-lab.tar.gz](https://github.com/gouf370/model-kit-lab/releases/latest/download/model-kit-lab.tar.gz)。
2. 在支持导入技能的客户端中，选择从电脑上传技能，直接选择这个 ZIP。GitHub 的 **Code → Download ZIP** 会打包整个仓库，不能直接作为技能包导入。
3. 在有联网检索与代码执行能力的对话里调用 `$model-kit-lab`。需要更新已有页面时，一并提供可访问的项目或源码。

**新建模型**

> 用 $model-kit-lab 根据 https://manual.bandai-hobby.net/menus/detail/4491 制作可逐件拆装的 3D 页面。请用同版素组正、侧、背面和局部实拍校准比例、白甲分件与结晶的生长方向、疏密、透光和反光效果。

**修正局部**

> 用 $model-kit-lab 复核当前模型的天线。请查清固定件和可动件的区别，对照闭合、半开和展开状态，检查转轴、白色外面、金色内面与接缝，保留其他部件和页面功能。

## 案例展示

下图是 MG 1/100 独角兽高达（光之结晶体）的三维模型校准结果。第一排为天线合拢后的四个视角，第二排展示展开、半合拢、分件与线框。

![光之结晶体头部天线的多视角校准渲染](./skills/model-kit-lab/assets/case/after.jpg)

[案例复盘](./skills/model-kit-lab/references/case-4491.md)记录了如何排除其他版本、按部位校准结晶，以及用同模零件资料补充闭合细节。照片估算值与实测尺寸分开标注。技能包包含通用模板和案例说明，完整机体工程及第三方原图不在包内。

## 源码与验证

| 路径 | 用途 |
| --- | --- |
| [SKILL.md](./skills/model-kit-lab/SKILL.md) | 调用条件、建模流程与交付要求 |
| [资料检索](./skills/model-kit-lab/references/research.md) | 多语言检索、版本核查、实拍取证和来源记录 |
| [实现与验收](./skills/model-kit-lab/references/build.md) | 几何、材质、拆装、机构和交互测试 |
| [scripts](./skills/model-kit-lab/scripts/) | 说明书检索、图页提取、证据核查和项目创建脚本 |
| [assets/viewer](./skills/model-kit-lab/assets/viewer/) | Three.js 拆解台模板 |

在仓库根目录使用 Python 3.9+、Node.js 22.12+ 和 npm 可试运行模板。

```sh
python3 skills/model-kit-lab/scripts/scaffold.py demo --id DEMO --name "三维拆解台练习件"
cd demo
npm ci
npm run offline
```

打开 `demo/artifacts/viewer.html` 可查看离线练习件。正式交付前要替换练习几何和元数据，执行 `npm run check`，再核对实拍、碰撞和实际交互。发布检查会拦截尚未替换的练习件。
