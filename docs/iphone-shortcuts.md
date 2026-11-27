このドキュメントではiPhoneの「ショートカット」アプリからこのAPIを利用する方法を説明します

## 1.事前準備
以下を用意してください
- GASセットアップ済みのスプレッドシート
- デプロイ済みGAS WebアプリのURL
- APIトークン

## 2.基本設定
ショートカットからAPIを呼び出すには「URLの内容を取得」を使用します
| 項目 | 設定値 |
| ---- | ---- |
| URL | GAS WebアプリのURL |
| 方法 | POST |
| 本文を要求 | JSON |

| キー | テキスト |
| ---- | ---- |
| token | YOUR_API_TOKEN |
| action | (行動) |

ACTIONには以下が設定できます：
- start:勉強開始
- stop:勉強終了
- today:今日の勉強時間を取得
- monthly:今月の勉強時間を取得
- subjects:科目別集計を取得
- active:進行中の勉強記録を取得
- update:記録を編集
- delete:記録を削除

## 3.勉強開始
| キー | テキスト |
| ---- | ---- |
| token | YOUR_API_TOKEN |
| action | start |
| subject | (教科) |
| content | (勉強内容) |
| material | (教材名) |

「入力を要求」を使うと実行時に教科や勉強内容を入力できます

## 4.勉強終了
| キー | テキスト |
| ---- | ---- |
| token | YOUR_API_TOKEN |
| action | stop |

## 5.今日の勉強時間
| キー | テキスト |
| ---- | ---- |
| token | YOUR_API_TOKEN |
| action | today |

レスポンス例
```
{
  "success": true,
  "date": "2026-11-27",
  "totalMinutes": 120,
  "totalHours": 2,
  "streakDays": 5
}
```
「辞書を取得」、「辞書から値を取得」から各値を取り出すことができます

「結果を表示」などで表示することができます
