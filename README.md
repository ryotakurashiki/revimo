# ReplyAI

ホテルの口コミ返信文をAIで生成し、承認ワークフローで管理するWebアプリケーションです。

## 機能

### Generate Reply
口コミ情報（OTA・投稿日・評価・本文など）を入力してAIが返信文を生成します。スタッフが内容を確認・編集し、AIの品質評価（Good/Bad）と担当者名を入力して承認申請します。同一口コミの二重登録を防ぐ重複チェック機能付き。

### Inbox
承認ワークフローを管理します。

- **Staff**: 承認済み（approved）・差し戻し（rejected）の対応待ち一覧を確認し、返信をコピーしてプラットフォームに投稿後、Mark as Done で完了処理します。
- **Manager**: 承認申請（pending）の一覧を確認し、Approve / Reject（理由入力必須）を行います。

### Statistics
週次グラフ（評価分布・平均評価の推移）とレビュー一覧を表示します。ホテル・OTA・評価レンジ・国籍・期間でフィルタリングできます。

### Settings（Manager のみ）
ホテル情報（名称・住所・特徴・補足情報）、返信ルール、返信文例を編集します。これらはAIへのプロンプトに反映されます。

## 承認フロー

```
Staff: 口コミ入力 → AI生成 → 編集 → 承認申請（pending）
Manager: 確認 → Approve（approved）/ Reject（rejected）
Staff / Manager: プラットフォームに投稿 → Mark as Done（done）
※ rejected の場合は最終返信文を編集してそのまま Done（再承認不要）
```

## 技術スタック

| | |
|---|---|
| Framework | Next.js (TypeScript) |
| Database | Firebase Firestore (asia-southeast1) |
| Auth | Firebase Authentication (Email/Password) |
| LLM | OpenAI Responses API (gpt-5.4) |
| Translation | Google Cloud Translation API v2 |
| Hosting | Vercel |

## ローカル開発

```bash
# 環境変数を設定してから起動
set -a && source ~/path/to/replyai-dev.env && set +a && npm run dev
```

環境変数のテンプレートは `.env.local.example` を参照してください。

## 権限

| 機能 | Staff | Manager |
|---|---|---|
| Generate Reply | ○ | ○ |
| Inbox（自ホテル） | ○ | - |
| Inbox（全ホテル） | - | ○ |
| Approve / Reject | - | ○ |
| Mark as Done | ○ | ○ |
| Statistics | ○ | ○ |
| Settings | - | ○ |
