<p align="center">
  <img src="icon.png" alt="Focus" width="128">
</p>

<h1 align="center">Focus</h1>

<p align="center">
  <a href="intro/zh/README.md">简体中文</a> · <a href="intro/zh-TW/README.md">繁體中文</a> · <a href="README.md">English</a> · <a href="intro/ja/README.md">日本語</a> · <a href="intro/pt/README.md">Português</a> · <a href="intro/es/README.md">Español</a>
</p>

The official focus plugin for [Backglance](https://github.com/Tomotsugu-dev/Backglance). Based on your Backglance categories, it times your work automatically, reminds you to take breaks, and keeps an eye on your daily goals.

<div align="center">
  <table>
    <tr>
      <td align="center">
        <img src="intro/en/today.png" alt="Today" width="360"><br/>
        <sub><b>Today</b> · What you're doing, how long until the break, and what each minute went to</sub>
      </td>
      <td align="center">
        <img src="intro/en/review.png" alt="History" width="360"><br/>
        <sub><b>History</b> · Which days this month met your goals</sub>
      </td>
    </tr>
  </table>
</div>

<p align="center">
  <img src="intro/en/island.png" alt="The island" width="600"><br/>
  <sub><b>Island</b> · The category of the window in use, and the time until the break</sub>
</p>
<p align="center">
  <img src="intro/en/island-open.png" alt="The island, expanded" width="600"><br/>
  <sub><b>Expanded</b> · Today's goal, what each minute went to, and how often you went off task. You can pause right there</sub>
</p>

## Features

- **Work rhythm**: On a workday, the timer starts when you first switch to a work category. After 45 minutes, it reminds you to take a 15-minute break. You can work 5 more minutes, or skip the break.
- **Only real work counts**: Time away from the computer, asleep, or with Backglance closed is not counted.
- **Off-task alert**: After 5 minutes off task in a row, you get a reminder and the timer pauses.
- **Daily goals**: For example, at least 6 hours of Work and at most 2 hours of Entertainment. You get a reminder when you reach or exceed a goal.
- **Monthly calendar**: See at a glance whether you met your goals on each workday this month.
- **Island support**: When turned on, the timer shows on Backglance's island while the window is minimized or closed.

## Installation

Requires Backglance 0.10.0 or later. In Backglance, go to **Settings → Plugins**, find **Focus**, and install it.

## Icon licenses

The category icons on the page ([ui/icons.js](ui/icons.js)) come from [Lucide](https://lucide.dev) (lucide-react 1.14.0), the same set as in Backglance's main window.

- Lucide is under the ISC license.
- Some of its icons (such as Code and Check) come from [Feather](https://feathericons.com), under the MIT license.

The full text of both licenses is in [LICENSE-lucide.txt](LICENSE-lucide.txt), which is also included in the plugin package.
