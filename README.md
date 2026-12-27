# 模型说明书 · 3D 拆解台

给出套件名、商品编号或说明书链接，使用 `$model-kit-lab` 制作或修订可逐件拆装的中文三维模型。技能会先查清版本，再打开原厂说明书与同版实拍，按证据修正比例、外形、贴花和机构。

[技能说明](./skills/model-kit-lab/SKILL.md) · [精修流程](./skills/model-kit-lab/references/precision.md) · [古夫盾牌](./skills/model-kit-lab/references/case-840.md) · [光之结晶体](./skills/model-kit-lab/references/case-4491.md)

## 安装与更新

要使用 `main` 的当前标准，下载[仓库源码](https://github.com/gouf370/model-kit-lab/archive/refs/heads/main.zip)并解压。支持目录安装的客户端可直接使用 `skills/model-kit-lab/`。需要导入单个技能 ZIP 时，在仓库根目录用 Python 3.9 以上版本运行以下命令。

~~~sh
python3 tools/package_skill.py
~~~

脚本生成 `dist/model-kit-lab.zip` 和 `dist/model-kit-lab.tar.gz`，并逐文件比对解压内容。上传前一个 ZIP，或从后一个包中手动解压。不要把整个仓库 ZIP 当成技能包。已经导入过旧包的客户端需要重新导入或更新本地目录。

也可以从 [Releases](https://github.com/gouf370/model-kit-lab/releases) 选取带技能包附件的版本。标签只代表该次发布，可能早于主分支。仓库不保存生成的压缩包。

## 使用方法

在支持联网检索与代码执行的对话中调用 `$model-kit-lab`。更新已有模型时提供可以访问的工程或源码。

**新建模型**

> 用 $model-kit-lab 根据 https://manual.bandai-hobby.net/menus/detail/4491 制作可逐件拆装的 3D 页面。按同版素组正、侧、背面和局部实拍校准比例、白甲分件、晶束的方向与透光。

**提升精度与还原贴纸**

> 用 $model-kit-lab 对照同版实拍精修这款模型。检查开口、台阶和转折，按原纸和贴好后的照片重画图案与字体，给我同一机位的新旧对照。

**复核活动件**

> 用 $model-kit-lab 复核当前模型的天线。查清固定件和可动件，对照闭合、半开和展开状态，检查转轴、白色外面、金色内面与接缝，保留其他部件和页面功能。

## 默认精修标准

1. **先看裸件。** 锁住相机、姿态与灯光。先定轮廓和截面，再做开孔、内壁、台阶、接缝和窄倒角。转灯检查硬边和连续曲面。
2. **分开核对贴纸。** 从贴标图确认编号与承载零件，从随盒原纸读取文字与镂空，从同版贴后近照确定方向、位置与留白。主要字样重建笔画、衬线、字距和字腔，未能辨认的微小正文单独说明。
3. **复核成品。** 图案沿折面裁切，跨件的标记分别跟随所属件。检查无贴纸、说明书、实拍附加层和拆装状态。交付同机位对照、换角特写与未核实项。

| 窗框、内壁和倒角 | 正视字腔和笔画 | 斜看折脊与附加标记 |
| --- | --- | --- |
| ![练习件外壳和窗口](./skills/model-kit-lab/assets/case/precision-rim.png) | ![带镂空和字脚的 01](./skills/model-kit-lab/assets/case/precision-face.png) | ![斜视跨过折脊的红线和两个侧标](./skills/model-kit-lab/assets/case/precision-angle.png) |

上图来自通用练习件的[固定机位](./skills/model-kit-lab/references/cameras.json)。[古夫 Ver.2.0 案例](./skills/model-kit-lab/references/case-840.md)用一张随盒转印纸和一组装配近照讲解如何纠正盾牌徽记、两行字与观察口，并给出[可复查的原始读数](./skills/model-kit-lab/references/example-840.json)。案例的字形和比例只适用于该套件。

[光之结晶体案例](./skills/model-kit-lab/references/case-4491.md)记录如何排除其他版本、校准透明件和查清天线的闭合机构。第一排是合拢后的四个视角，第二排依次为展开、半合拢、分件和线框。

![光之结晶体头部天线的多视角校准渲染](./skills/model-kit-lab/assets/case/after.jpg)

## 源码与验证

| 路径 | 用途 |
| --- | --- |
| [SKILL.md](./skills/model-kit-lab/SKILL.md) | 触发条件、建模流程与交付要求 |
| [资料检索](./skills/model-kit-lab/references/research.md) | 多语言检索、版本核查、实拍和贴标证据记录 |
| [精修复核](./skills/model-kit-lab/references/precision.md) | 硬表面、曲面、标识、字形与验收 |
| [字形测量](./skills/model-kit-lab/references/precision.md#用可见像素复查字腔) | 可选的本地读图工具，用 Pillow 检查可见宽高、色块和字腔 |
| [实现与验收](./skills/model-kit-lab/references/build.md) | 模板接口、同机位复拍、机构和交互测试 |
| [scripts](./skills/model-kit-lab/scripts/) | 说明书检索、图页提取、证据核查和项目创建 |
| [assets/viewer](./skills/model-kit-lab/assets/viewer/) | Three.js 模板、矢量图案投影与测试 |

从仓库根目录验证记录和打包逻辑。`plan` 只产生草稿，`check` 不会自动上网或替人读图。

~~~sh
python3 -m unittest discover -s tests
python3 skills/model-kit-lab/scripts/research.py check skills/model-kit-lab/references/example-840.json --require-review
~~~

使用 Node.js 22.12 以上版本和 npm 试运行模板。以下命令使用未占用的 `demo` 目录。

~~~sh
python3 skills/model-kit-lab/scripts/scaffold.py demo --id DEMO --name "三维拆解台练习件"
cd demo
npm ci
npm test
npm run offline
npm run proof -- ../skills/model-kit-lab/references/cameras.json sample
~~~

打开 `demo/artifacts/viewer.html` 查看离线练习件，或查看 `demo/artifacts/proofs/sample/` 中的 PNG。正式建模需替换练习几何和元数据，配置本套件自己的机位。交付前执行 `npm run check`，再核对实拍、碰撞和实际交互。发布检查会拦截未替换的练习件。技能包不含完整机体工程和第三方原图。
