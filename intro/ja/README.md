<p align="center">
  <img src="../../icon.png" alt="集中" width="128">
</p>

<h1 align="center">集中（Focus）</h1>

<p align="center">
  <a href="../zh/README.md">简体中文</a> · <a href="../zh-TW/README.md">繁體中文</a> · <a href="../../README.md">English</a> · <a href="README.md">日本語</a> · <a href="../pt/README.md">Português</a> · <a href="../es/README.md">Español</a>
</p>

[Backglance](https://github.com/Tomotsugu-dev/Backglance) 公式の集中プラグインです。Backglance の分類をもとに、作業時間を自動で計り、休憩を知らせ、毎日の目標を見守ります。

<div align="center">
  <table>
    <tr>
      <td align="center">
        <img src="today.png" alt="今日" width="360"><br/>
        <sub><b>今日</b> · いま何をしているか、休憩まであとどれくらいか、1 分ごとに何を使ったか</sub>
      </td>
      <td align="center">
        <img src="review.png" alt="振り返り" width="360"><br/>
        <sub><b>振り返り</b> · 今月、目標を達成した日</sub>
      </td>
    </tr>
  </table>
</div>

<p align="center">
  <img src="island.png" alt="アイランド" width="600"><br/>
  <sub><b>アイランド</b> · いま使っているウィンドウの分類と、休憩までの時間</sub>
</p>
<p align="center">
  <img src="island-open.png" alt="展開したアイランド" width="600"><br/>
  <sub><b>展開</b> · 今日の目標、1 分ごとに使ったもの、脱線の回数。その場で一時停止もできます</sub>
</p>

## 機能

- **作業リズム**：稼働日に初めて作業の分類に切り替えると計測が始まり、45 分たつと 15 分の休憩を知らせます。あと 5 分続けることも、休憩をやめることもできます。
- **作業した時間だけ数える**：パソコンから離れた時間、スリープ中、Backglance を閉じていた時間は数えません。
- **脱線の通知**：5 分続けて脱線すると知らせ、計測を止めます。
- **毎日の目標**：たとえば仕事は最低 6 時間、娯楽は最大 2 時間。達成したときや超えたときに知らせます。
- **月間カレンダー**：今月の稼働日ごとに目標を達成したかが一目でわかります。
- **アイランド対応**：オンにすると、ウィンドウを最小化するか閉じたときに、タイマーを Backglance のアイランドに表示します。

## インストール

Backglance 0.10.0 以降が必要です。Backglance の「設定 → プラグイン」で「Focus」を探して、インストールしてください。

## アイコンのライセンス

ページの分類アイコン（[ui/icons.js](../../ui/icons.js)）は [Lucide](https://lucide.dev)（lucide-react 1.14.0）のもので、Backglance のメイン画面と同じセットです。

- Lucide は ISC ライセンスです。
- その一部のアイコン（Code、Check など）は [Feather](https://feathericons.com) に由来し、MIT ライセンスです。

両方のライセンスの全文は [LICENSE-lucide.txt](../../LICENSE-lucide.txt) にあり、プラグインのパッケージにも同梱しています。
