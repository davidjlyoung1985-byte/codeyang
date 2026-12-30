# -*- coding: utf-8 -*-
"""生成《狭义相对论推导过程》PDF 到桌面。"""
import os
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (SimpleDocTemplate, Paragraph, Spacer,
                                HRFlowable, KeepTogether)

FONTS = r"C:\Windows\Fonts"
pdfmetrics.registerFont(TTFont("Song", os.path.join(FONTS, "simsun.ttc"), subfontIndex=0))
pdfmetrics.registerFont(TTFont("Hei", os.path.join(FONTS, "simhei.ttf")))
# 关键：注册字体族。否则 <b> 会退回到 Helvetica-Bold，
# 而 Helvetica-Bold 没有中文与 γ/β/√ 等字形，加粗行会整段"消失"。
pdfmetrics.registerFontFamily("Song", normal="Song", bold="Hei",
                             italic="Song", boldItalic="Hei")
pdfmetrics.registerFontFamily("Hei", normal="Hei", bold="Hei",
                             italic="Hei", boldItalic="Hei")

title = ParagraphStyle("title", fontName="Hei", fontSize=22, leading=30,
                       alignment=TA_CENTER, spaceAfter=6)
sub = ParagraphStyle("sub", fontName="Song", fontSize=10.5, leading=16,
                     alignment=TA_CENTER, textColor="#555555")
h = ParagraphStyle("h", fontName="Hei", fontSize=14, leading=22,
                   spaceBefore=14, spaceAfter=6, textColor="#123a6b")
body = ParagraphStyle("body", fontName="Song", fontSize=11, leading=19,
                      firstLineIndent=22, alignment=TA_LEFT, spaceAfter=4)
plain = ParagraphStyle("plain", fontName="Song", fontSize=11, leading=19, spaceAfter=4)
fml = ParagraphStyle("fml", fontName="Song", fontSize=12, leading=20,
                     alignment=TA_CENTER, spaceBefore=4, spaceAfter=4,
                     textColor="#000000")
note = ParagraphStyle("note", fontName="Song", fontSize=10, leading=16,
                      leftIndent=22, textColor="#444444", spaceAfter=4)

def P(t, s=body):
    return Paragraph(t, s)

F = lambda t: P(t, fml)

story = []
story += [
    P("狭义相对论推导过程", title),
    P("Special Relativity — 从两条基本假设到 E = mc<super>2</super>", sub),
    Spacer(1, 6),
    HRFlowable(width="100%", thickness=0.8, color="#123a6b"),
]

# 一、基本假设
story += [
    P("一、两条基本假设（A. Einstein, 1905）", h),
    P("1. <b>相对性原理</b>：一切物理定律在所有惯性参考系中具有相同的形式，不存在特殊的“绝对静止”参考系。", plain),
    P("2. <b>光速不变原理</b>：真空中光速 c 与光源的运动状态、与观察者的运动状态均无关，在所有惯性系中都是同一个常数 c。", plain),
    P("这两条假设直接冲突于伽利略变换下的速度合成（u′ = u - v），因此必须重建时空变换关系。", body),
]

# 二、洛伦兹变换
story += [
    P("二、洛伦兹变换的推导", h),
    P("设惯性系 S′ 相对 S 以速度 v 沿 x 轴正方向匀速运动，t = t′ = 0 时两系原点重合，x 轴与 x′ 轴共线，y、z 方向与运动方向垂直。", body),
    P("(1) 变换必须是线性的", plain),
    P("时空是均匀的（各点等价、各时刻等价），所以变换不能含 x、t 的非线性项，只能设为线性形式：", body),
    F("x′ = a<sub>11</sub>x + a<sub>12</sub>t&#160;&#160;&#160;&#160;x = b<sub>11</sub>x′ + b<sub>12</sub>t′"),
    P("(2) 利用相对性原理：变换与逆变换形式相同，只是 v → -v", plain),
    P("由于 S 相对 S′ 的速度是 -v，两个方向的变换系数相同，因此可以写为：", body),
    F("x′ = γ(x - v t)&#160;&#160;&#160;&#160;……(1)"),
    F("x = γ(x′ + v t′)&#160;&#160;&#160;&#160;……(2)"),
    F("y′ = y,&#160;&#160;z′ = z"),
    P("其中 γ 为待定因子，由 v 决定（v = 0 时 γ = 1）。垂直方向不受运动影响，保持不变。", note),
    P("(3) 由光速不变原理定出 γ", plain),
    P("考虑 t = t′ = 0 时从原点发出的一束光沿 x 轴传播。在 S 中它的轨迹是 x = ct，在 S′ 中它的轨迹是 x′ = ct′（两系中光速都是 c）。", body),
    P("把 x = ct 代入 (1)：", plain),
    F("c t′ = γ(c t - v t) = γ t (c - v)&#160;&#160;→&#160;&#160;t′ = γ t (1 - β)"),
    P("把 x′ = ct′ 代入 (2)：", plain),
    F("c t = γ(c t′ + v t′) = γ t′ (c + v)"),
    P("两式相乘，消去 t、t′：", plain),
    F("c<super>2</super> t t′ = γ<super>2</super> t t′ (c<super>2</super> - v<super>2</super>)"),
    F("→&#160;&#160;γ<super>2</super> = c<super>2</super> / (c<super>2</super> - v<super>2</super>) = 1 / (1 - β<super>2</super>)"),
    F("<b>γ = 1 / √(1 - β<super>2</super>)</b>,&#160;&#160;&#160;β = v / c"),
    P("(4) 求出时间变换式", plain),
    P("由 (1) 得 x′/γ = x - vt，代入 (2) 消去 x′：", body),
    F("x = γ( x/γ - v t + v t′ )→&#160;t′ = γ( t - v x / c<super>2</super> )"),
    P("这里用到 1/γ - γ = -γ β<super>2</super> 与 β<super>2</super>/v = v/c<super>2</super>。", note),
    P("(5) 最终结果（洛伦兹变换）", plain),
    F("x′ = γ (x - v t)"),
    F("y′ = y,&#160;&#160;z′ = z"),
    F("t′ = γ (t - v x / c<super>2</super>)"),
    F("γ = 1 / √(1 - v<super>2</super>/c<super>2</super>)"),
    P("逆变换只需把 v 换为 -v：", plain),
    F("x = γ (x′ + v t′),&#160;&#160;t = γ (t′ + v x′ / c<super>2</super>)"),
    P("(6) 低速极限检验", plain),
    P("当 v << c 时 β → 0，γ → 1 + β<super>2</super>/2 + … → 1，且 v x / c<super>2</super> → 0，于是 x′ ≈ x - vt、t′ ≈ t —— 退化回伽利略变换。经典力学是相对论的低速近似。", body),
]

# 三、速度变换
story += [
    P("三、速度变换公式", h),
    P("对洛伦兹变换取微分：", plain),
    F("dx′ = γ(dx - v dt),&#160;&#160;dt′ = γ(dt - v dx / c<super>2</super>)"),
    P("两式相除，且 u<sub>x</sub> = dx/dt、u′<sub>x</sub> = dx′/dt′：", plain),
    F("u′<sub>x</sub> = (u<sub>x</sub> - v) / (1 - v u<sub>x</sub> / c<super>2</super>)"),
    F("u′<sub>y</sub> = u<sub>y</sub> / [ γ (1 - v u<sub>x</sub> / c<super>2</super>) ]"),
    F("u′<sub>z</sub> = u<sub>z</sub> / [ γ (1 - v u<sub>x</sub> / c<super>2</super>) ]"),
    P("自洽性检验：令 u<sub>x</sub> = c，得 u′<sub>x</sub> = (c - v)/(1 - v/c) = c，光速在所有惯性系中不变，与假设一致；且任何 |u| &lt; c 的物体无论怎样加速都得不到 u ≥ c。", body),
]

# 四、同时性的相对性
story += [
    P("四、同时性的相对性", h),
    P("对两事件用变换式作差：", plain),
    F("Δt′ = γ (Δt - v Δx / c<super>2</super>)"),
    P("在 S 中同时（Δt = 0）但地点不同（Δx ≠ 0）的两个事件，在 S′ 中 Δt′ = -γ v Δx / c<super>2</super> ≠ 0，即不再同时。“同时”是相对概念，不存在绝对的同时性。", body),
]

# 五、时间膨胀
story += [
    P("五、时间膨胀（动钟变慢）", h),
    P("设一只钟在 S′ 中静止，先后走时 Δt′（同一地点，Δx′ = 0），这段时间就是固有时间 Δτ。用逆变换计算它在 S 中对应的时长：", body),
    F("Δt = γ (Δt′ + v Δx′ / c<super>2</super>) = γ Δt′ = Δτ / √(1 - β<super>2</super>)"),
    F("Δt = γ Δτ ≥ Δτ"),
    P("结论：在一定参考系中运动的钟比静止的钟走得慢。γ 常被称为时间膨胀因子。", body),
]

# 六、长度收缩
story += [
    P("六、长度收缩（动尺变短）", h),
    P("设一把尺静止在 S′ 中，固有长度为 L<sub>0</sub> = Δx′。要在 S 中测其长度，必须“同时”量出两端坐标（Δt = 0），由正变换取差：", body),
    F("Δx′ = γ (Δx - v Δt) = γ Δx"),
    F("L = Δx = L<sub>0</sub> / γ = L<sub>0</sub> √(1 - β<super>2</super>)"),
    P("结论：运动方向上的长度收缩，垂直方向（y、z）长度不变。", body),
]

# 七、动量与能量
story += [
    P("七、相对论动量与能量", h),
    P("要求动量守恒律在洛伦兹变换下保持相同形式，可推出动量的定义必须含 γ 因子：", plain),
    F("p = γ m<sub>0</sub> u,&#160;&#160;&#160;γ = 1 / √(1 - u<super>2</super>/c<super>2</super>)"),
    P("由动能定理 dE = F·dr = d(γ m<sub>0</sub> c<super>2</super>) 积分，得总能量：", plain),
    F("E = γ m<sub>0</sub> c<super>2</super> = m<sub>0</sub> c<super>2</super> + (γ - 1) m<sub>0</sub> c<super>2</super>"),
    P("其中静能 E<sub>0</sub> = m<sub>0</sub>c<super>2</super> 是物体静止时的能量，动能 T = (γ - 1)m<sub>0</sub>c<super>2</super>。", note),
    P("能量—动量关系：由 p = γm<sub>0</sub>u 与 E = γm<sub>0</sub>c<super>2</super> 消去 u，得", body),
    F("E<super>2</super> = p<super>2</super> c<super>2</super> + m<sub>0</sub><super>2</super> c<super>4</super>"),
    P("对低速情况展开：γ - 1 ≈ u<super>2</super>/(2c<super>2</super>)，于是 T ≈ ½ m<sub>0</sub> u<super>2</super>，回到牛顿力学。", body),
]

# 八、质能关系
story += [
    P("八、质能关系", h),
    F("E = m c<super>2</super>,&#160;&#160;&#160;m = γ m<sub>0</sub>"),
    P("质量与能量等价：物体的惯性质量随速度增大，静能也对应一份质量。核反应中质量亏损 Δm 释放的能量正是 ΔE = Δm c<super>2</super>。", body),
]

# 九、结论
story += [
    P("九、结果汇总", h),
    P("• 洛伦兹变换：x′ = γ(x - vt)、t′ = γ(t - vx/c<super>2</super>)、y′ = y、z′ = z", plain),
    P("• 光速不变：u = c → u′ = c（速度变换的直接结果）", plain),
    P("• 同时性相对、时间膨胀 Δt = γΔτ、长度收缩 L = L<sub>0</sub>/γ", plain),
    P("• 相对论速度、动量、能量：p = γm<sub>0</sub>u，E = γm<sub>0</sub>c<super>2</super>，E<super>2</super> = p<super>2</super>c<super>2</super> + m<sub>0</sub><super>2</super>c<super>4</super>", plain),
    P("• 全部结论只依赖两条基本假设与时空均匀性，无需任何额外假设；低速极限下自然回到经典力学，且理论被μ 子衰变寿命、粒子加速器等实验精确验证。", body),
]

doc = SimpleDocTemplate(
    os.path.join(os.environ["USERPROFILE"], "Desktop", "狭义相对论推导过程.pdf"),
    pagesize=A4,
    leftMargin=22 * mm, rightMargin=22 * mm,
    topMargin=20 * mm, bottomMargin=18 * mm,
    title="狭义相对论推导过程", author="CodeYang",
)


def footer(canvas_, doc_):
    canvas_.saveState()
    canvas_.setFont("Song", 9)
    canvas_.setFillColorRGB(0.4, 0.4, 0.4)
    canvas_.drawCentredString(A4[0] / 2, 12 * mm, "第 %d 页" % doc_.page)
    canvas_.restoreState()


doc.build(story, onFirstPage=footer, onLaterPages=footer)
print("OK ->", doc.filename)
