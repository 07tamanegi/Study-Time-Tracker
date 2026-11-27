# Study-Time-Tracker

Google Sheets, Google Apps Scriptを利用した勉強時間管理システムのAPIです

## 機能
- 勉強時間の開始・記録
- 科目・内容・教材名の記録
- 日別・月別・科目別勉強時間の集計
- 目標時間と達成率の管理
- 連続勉強日数の確認

## 使用技術
- Google Sheets
- Google Apps Script
- (iPhoneショートカット)

## セットアップ
1. 新しくGoogleスプレッドシートを作成します
2. 拡張機能→Apps Scriptから作成してcode.gsを貼り付けます
3. setup()を実行して初期設定します
4. GASのプロジェクトの設定→スクリプトプロパティにプロパティ：API_TOKEN,値：(十分に長い任意のランダム文字列)を設定します
5. Webアプリとしてデプロイします(種類：ウェブアプリ、アクセスできるユーザー：全員)
6. iPhoneショートカットで使う場合は[iphone-shortcuts.md](docs/iphone-shortcuts.md)を参照してください

## API
リクエストはJSON形式のPOSTで送信します
```
{
  "token": "YOUR_API_TOKEN",
  "action": "today"
}
```
利用可能なアクション：
- start:勉強開始
- stop:勉強終了
- today:今日の勉強時間を取得
- monthly:今月の勉強時間を取得
- subjects:科目別集計を取得
- active:進行中の勉強記録を取得
- update:記録を編集
- delete:記録を削除

## 注意事項
- setup()は初回セットアップ用です。再実行すると既存の記録・設定が削除されます
- **APIトークンは公開しないでください**

## License
MIT License
