# Revimo 詳細仕様書

## 目次

1. [プロジェクト概要](#1-プロジェクト概要)
2. [技術スタック](#2-技術スタック)
3. [アーキテクチャ](#3-アーキテクチャ)
4. [Firestoreスキーマ](#4-firestoreスキーマ)
5. [認証・権限](#5-認証権限)
6. [画面仕様](#6-画面仕様)
   - 6.1 [ログイン画面](#61-ログイン画面)
   - 6.2 [Generate Replyタブ](#62-generate-replyタブ)
   - 6.3 [Inboxタブ](#63-inboxタブ)
   - 6.4 [Statisticsタブ](#64-statisticsタブ)
   - 6.5 [Settingsタブ](#65-settingsタブ)
7. [LLM連携仕様](#7-llm連携仕様)
8. [外部API連携](#8-外部api連携)
9. [重複チェック仕様](#9-重複チェック仕様)
10. [Firestoreインデックス](#10-firestoreインデックス)
11. [セキュリティルール](#11-セキュリティルール)
12. [エラーハンドリング](#12-エラーハンドリング)

---

## 1. プロジェクト概要

### UI言語

**全UI・ラベル・エラーメッセージ・トースト通知はすべて英語で実装する。**
ユーザーはベトナム人スタッフであるが、業務上英語を使用しており、英語UIを前提とする。日本語表記は一切使用しない。






| ロール | 人数 | 用途 |
|---|---|---|
| Manager | 1人 | 返信文の承認・差し戻し、設定管理 |
| Staff | 2〜3人 | 口コミ入力・返信文生成・承認申請・投稿 |



### 承認ワークフロー

```
[Staff]
1. 口コミ入力・LLM生成
2. staffReplyを修正
3. staffName入力（毎回必須）
4. feedback（good/bad）入力（必須）
5. 承認申請 → Firestoreに初回登録 / status: pending

[Manager]
6. Inbox確認
7. OK → status: approved
   NG → status: rejected + managerFeedback

[Staff / Manager]
8. approved → プラットフォームで返信 → status: done
   rejected → finalReply修正 → status: done（再承認不要）
```

### ステータス遷移

```
pending → approved → done
pending → rejected → done
```

- draft保存なし（Submit for Approval押下時に初めてFirestoreに登録）
- rejected後の再承認不要

---

## 2. 技術スタック

| 項目 | 技術 |
|---|---|
| フレームワーク | Next.js（TypeScript） |
| データベース | Firebase Firestore（asia-southeast1） |
| 認証 | Firebase Authentication（Email/Password） |
| LLM | OpenAI Responses API（gpt-5.4、prompt_cache_key によるキャッシュ） |
| 翻訳 | Google Cloud Translation API v2 |
| ホスティング | Vercel（Hobby→Pro） |
| グラフ | recharts |

---

## 3. アーキテクチャ

### ディレクトリ構成（主要部分）

```
/app
  /login                  ログイン画面
  /(app)                  認証済みユーザー向けレイアウト（route group）
    layout.tsx            共通ヘッダー・ナビゲーション・認証ガード
    /inbox                Inboxタブ
    /generate             Generate Replyタブ
    /statistics           Statisticsタブ
    /settings             Settingsタブ
  page.tsx                / → /inbox リダイレクト
/components
  /tabs
    GenerateTab.tsx
    InboxTab.tsx
    StatisticsTab.tsx
    SettingsTab.tsx
  /ui                     共通UIコンポーネント
/contexts
  AuthContext.tsx          認証状態管理
  InboxBadgeContext.tsx    Inboxバッジ数共有
/lib
  firebase.ts             Firebase初期化
  openai.ts               OpenAI API呼び出し
  translate.ts            Google Translate API呼び出し
  hash.ts                 SHA-256ハッシュ生成
/types
  index.ts                型定義
```

### データフロー

```
[ブラウザ]
  ↓ 口コミ入力
[Next.js API Route /api/generate]
  ↓ プロンプト組み立て（ホテル情報はクライアントから受け取る）
[OpenAI Responses API]（prompt_cache_key によるキャッシュ）
  ↓ 生成文返却
[ブラウザ] → Staff修正 → Submit for Approval押下
  ↓
[Next.js API Route /api/submit]
  ↓ 重複チェック → 翻訳 → Firestore初回書き込み（status: pending）
[Firestore]
```

---

## 4. Firestoreスキーマ

### hotels/{hotelId}

| フィールド | 型 | 必須 | 説明 |
|---|---|---|---|
| nameEn | string | required | ホテル名（英語） |
| nameJa | string | required | ホテル名（日本語） |
| address | string | required | 住所 |
| features | array\<string\> | required | 特徴リスト（プロンプト固定部分） |
| hotelFacts | array\<string\> | optional | ホテル補足情報（プロンプト固定部分） |
| replyRule | string | required | 返信ルール（プロンプト固定部分） |
| replyExample | string | required | 返信文例・英語（プロンプト固定部分） |
| replyExampleJa | string | required | 返信文例・日本語（プロンプト固定部分） |
| createdAt | timestamp | required | - |
| updatedAt | timestamp | required | - |

### reviews/{reviewId}

#### 口コミメタ

| フィールド | 型 | 必須 | 説明 |
|---|---|---|---|
| ota | string | required | "Booking.com"\|"Agoda"\|"Expedia"\|"Trip.com"\|"Google Map"\|"Other" |
| reviewDate | timestamp | required | 投稿日 |
| isInhouse | boolean | optional | Expedia限定。inhouseレビュー（ratingなし） |
| guestName | string | optional | 投稿者（顧客）名 |
| nationality | string | optional | 国籍 |
| roomType | string | optional | 部屋タイプ |
| nights | number | optional | 宿泊数 |
| rating | number | optional | 10点満点統一。isInhouse=trueの場合は不要 |

#### 口コミ内容

| フィールド | 型 | 必須 | 説明 |
|---|---|---|---|
| reviewText | string | required | 口コミ原文 |
| reviewTextHash | string | required | SHA-256(reviewText.trim().toLowerCase()) |
| reviewTextLang | string | optional | 自動検出言語コード（"ja"、"en"、"ko"など） |
| reviewTextEn | string | optional | 英語訳。原文が英語の場合はreviewTextをそのままコピー |

#### 返信文（3バージョン）

| フィールド | 型 | 必須 | 説明 |
|---|---|---|---|
| generatedReply | string | optional | LLM生成文 |
| staffReply | string | optional | Staff修正後 |
| finalReply | string | optional | rejected後の最終修正版 |

#### 承認フロー

| フィールド | 型 | 必須 | 説明 |
|---|---|---|---|
| status | string | required | "pending"\|"approved"\|"rejected"\|"done" |
| staffName | string | required | 入力したスタッフ名（テキスト） |
| managerId | string | optional | 承認したManagerのUID |
| managerFeedback | string | optional | NG理由 |
| submittedAt | timestamp | optional | 承認申請日時 |
| managerActionAt | timestamp | optional | approve/rejectした日時 |
| doneAt | timestamp | optional | 返信完了時 |
| approvalResult | string | optional | "approved"\|"rejected"。doneになっても上書きしない |

#### LLMフィードバック

| フィールド | 型 | 必須 | 説明 |
|---|---|---|---|
| feedback | string | optional | "good"\|"bad" |
| feedbackComment | string | optional | badの場合の理由 |

#### メタデータ

| フィールド | 型 | 必須 | 説明 |
|---|---|---|---|
| createdAt | timestamp | required | Firestore登録日時（Submit for Approval時） |
| updatedAt | timestamp | required | - |

### users/{uid}

| フィールド | 型 | 必須 | 説明 |
|---|---|---|---|
| displayName | string | required | 表示名 |
| role | string | required | "manager"\|"staff" |
| hotelId | string | required | 主担当ホテルのid。managerも必須（型統一） |
| createdAt | timestamp | required | - |
| updatedAt | timestamp | required | - |

---

## 5. 認証・権限

### Firebase Authentication

- Email/Passwordログイン
- アカウント作成はFirebaseコンソールで管理者が手動作成（アプリ内の新規登録UIなし）
- ログイン後、`/users/{uid}` からrole・hotelIdを取得してContextに保持

### 権限マトリクス

| 機能 | staff | manager |
|---|---|---|
| Generate Reply（自ホテルのみ） | ○ | - |
| Generate Reply（全ホテル） | - | ○ |
| Inbox表示（自ホテルのみ） | ○ | - |
| Inbox表示（全ホテル） | - | ○ |
| Approve/Reject | - | ○ |
| Mark as Done | ○ | ○ |
| Statistics閲覧 | ○ | ○ |
| Settings編集 | - | ○ |

### ルーティング

- 未ログイン → `/login` にリダイレクト
- ログイン済みの `/login` アクセス → `/inbox` にリダイレクト
- `/` → `/inbox` にリダイレクト（Next.js server redirect）
- 各タブは独立したパス（`/inbox`、`/generate`、`/statistics`、`/settings`）
- ナビゲーションは `Link` コンポーネントによるクライアントサイド遷移

---

## 6. 画面仕様

### 6.1 ログイン画面

**URL**: `/login`

**フォーム要素**
- Email（input type="email"、required）
- Password（input type="password"、required）
- Sign Inボタン

**バリデーション**
- 未入力項目がある場合はボタンdisabled

**処理フロー**
1. Firebase AuthのsignInWithEmailAndPasswordを呼び出し
2. 成功 → `/inbox` にリダイレクト
3. 失敗 → "Incorrect email or password." を表示

---

### 6.2 Generate Replyタブ

**URL**: `/generate`

#### レイアウト

左右2カラム構成。

- 左カラム：Review Input
- 右カラム：Reply & Submission

#### 左カラム：Review Input

**必須項目**

| 項目 | 要素 | バリデーション |
|---|---|---|
| Hotel | ボタン選択（manager: 全ホテル / staff: 主担当ホテルのみ） | required |
| OTA / Platform | select | required。選択肢: Booking.com / Agoda / Expedia / Trip.com / Google Map / Other |
| Review Date | input type="date" | required |
| Rating | range slider（0〜10、0.1刻み）+ 数値表示 | isInhouse=falseの場合required |
| Review Text | textarea | optional |

**Inhouse Reviewチェックボックス**
- OTAが"Expedia"のときのみ表示
- チェック時：Ratingスライダーを非表示、isInhouse=trueとして扱う

**返信言語の決定**

reviewText・nationality の有無に応じて以下の3ケースで返信言語を決定する。

| ケース | 条件 | 返信言語の決定方法 |
|---|---|---|
| 1 | reviewText あり | reviewText の文字コード（ひらがな・カタカナ・ハングル等）から簡易検出 |
| 2 | reviewText なし + nationality あり | nationality が JP / JAPAN / JAPANESE（大文字小文字無視）→ Japanese、それ以外 → English |
| 3 | reviewText なし + nationality なし | Generate Replyボタン上に "Please select a reply language" セレクターを表示し、スタッフが English / Japanese を手動選択 |

- ケース1では "Auto-detected: Japanese" のように画面に表示する
- ケース3でスタッフが未選択の場合、Generate Replyボタンは disabled のまま

**オプション項目（OPTIONALセパレーター以下）**

| 項目 | 要素 |
|---|---|
| Guest Name | input text |
| Nationality | input text |
| Room Type | input text |
| Nights | input number（min=1） |

**Generate Replyボタン**
- 活性条件：hotel選択済み AND OTA選択済み AND reviewDate入力済み AND 生成中でない AND Booking.com no-textでない AND（ケース3の場合は返信言語選択済み）
- 非活性時はグレー表示

**Booking.com no-textフロー（OTA = "Booking.com" かつ reviewText が空の場合）**

> Booking.com のOTA仕様として、テキストなし（評価のみ）の口コミには返信投稿ができないため、このフローを設ける。
- Generate Replyボタンは表示しない
- 「Booking.com reviews without text cannot be replied to.」メッセージを表示
- Your Name 入力欄を表示（必須）
- 「Register for Statistics」ボタンを表示
  - 活性条件：staffName入力済み AND hotel選択済み AND reviewDate入力済み
  - 押下時：翻訳・承認フローをスキップし status: "done" で即時登録（統計データとしてのみ記録）
- 右カラム（Reply & Submission）は非表示

#### 右カラム：Reply & Submission

※ Booking.com no-textフロー時は非表示。

**Generated by AI（読み取り専用）**
- グレー背景で表示
- 生成中はスピナー表示

**Your Reply（編集可能）**
- 青枠のtextarea
- 生成文をデフォルト値として表示、自由に編集可能

**AI Reply Quality（必須）**
- Good / Bad ボタン
- Bad選択時："What was wrong?" テキストエリアを表示（required）
- 未完了時："Required to submit" 警告表示

**Your Name（必須）**
- 毎回入力
- 未入力時は赤枠表示

**Submit for Approvalボタン**
- 活性条件：staffReply入力済み AND staffName入力済み AND hotel選択済み AND feedbackComplete
- 押下後即disabled化（連打防止）
- ローディングスピナー表示
- Firestore書き込み完了 or エラーまで再押下不可

#### Submit処理フロー

```
1. ボタンをdisabledに変更
2. 重複チェック（→ 9. 重複チェック仕様 参照）
3. 重複警告が出た場合：
   - "This review may already be registered. Continue anyway?" を表示
   - Cancel → ボタンをenabledに戻す
   - Continue → 4へ
4. Google Translate APIで翻訳（reviewTextが空の場合はスキップ）
   - reviewTextLang を検出
   - reviewTextEn を生成（enの場合はreviewTextをそのままコピー）
5. Firestoreにドキュメントを初回作成
   - status: "pending"
   - submittedAt: serverTimestamp()
   - createdAt / updatedAt: serverTimestamp()
6. 成功 → フォームをリセット、"Submitted for approval." トースト表示
7. 失敗 → "Failed to submit. Please try again." トースト表示、ボタンをenabledに戻す
```

---

### 6.3 Inboxタブ

**URL**: `/inbox`

#### 表示対象

| ロール | 表示範囲 |
|---|---|
| staff | 自分のhotelIdに一致するレビューのみ |
| manager | 全ホテルのレビュー |

#### セクション構成（表示順）

1. **Action Needed**（status: approved または rejected）
   - 赤いセクションヘッダー
   - 優先表示
2. **Pending Approval**（status: pending）
   - 黄色のセクションヘッダー
3. **Show completed**（トグル表示）
   - 表示条件：status: "done" AND createdAt が直近1週間以内
   - approvalResultの値によらず表示（approved・rejectedどちらも）

タブバッジ：staffは Action Needed の件数、managerは Pending Approval の件数を表示

#### カード表示仕様

**ヘッダー行（常時表示）**
- ホテル名タグ
- OTAタグ
- RatingBadge（色分け：8.1+緑 / 7.1-8.0黄 / 7.0以下赤）
- 国籍
- @guestName
- StatusBadge
- 投稿日

**本文（常時表示）**
- reviewTextEn（英語訳）をデフォルト表示
- "Show original" トグルで reviewText（原文）に切り替え可能

**Staff reply**
- staffName（括弧表示）付き

**Copy replyボタン**
- status: approvedのときのみ表示
- クリップボードにstaffReplyをコピー
- クリックしてもカード展開をトリガーしない（stopPropagation）

**Manager feedback**（status: rejectedのとき表示）

#### カード操作

- カード全体クリック → 展開/折りたたみ
- 長押し（300ms以上） → 展開をトリガーしない（テキスト選択を妨げない）
- 展開エリア内クリック → stopPropagation（カード折りたたみを防止）

#### 展開時アクション

**Manager（status: pending時）**
- Rejection reason textareaを表示（必須、未入力時はRejectボタンdisabled）
- Approveボタン → status: "approved"、approvalResult: "approved"、managerActionAt: serverTimestamp()、managerId: 自分のUID
- Rejectボタン → status: "rejected"、approvalResult: "rejected"、managerActionAt: serverTimestamp()、managerId: 自分のUID、managerFeedback: 入力値

**Staff / Manager（status: approved時）**
- "Post the reply on the platform, then mark as done." メッセージ
- Mark as Doneボタン → status: "done"、doneAt: serverTimestamp()

**Staff / Manager（status: rejected時）**
- Final Reply編集textarea（staffReplyをデフォルト値として表示）
- Mark as Doneボタン → status: "done"、finalReply: 入力値、doneAt: serverTimestamp()

---

### 6.4 Statisticsタブ

**URL**: `/statistics`

#### 週次グラフ（上部）

**ホテル選択**
- Hotel A / Hotel B ボタンで切り替え
- デフォルト：ログインユーザーのhotelId

**グラフ仕様（recharts ComposedChart）**
- 横軸：週（日曜始まり、MM/DD形式）
- 縦軸左：レビュー数（縦積み棒グラフ）
  - 赤：rating ≤ 7.0
  - 黄：rating 7.1〜8.0
  - 緑：rating 8.1+
- 縦軸右：平均rating（5.0〜10.0、紫の折れ線グラフ）
- データ範囲：投稿日が4ヶ月以内のレビュー
  - 集計開始は「今日の4ヶ月前を含む最初の日曜日」
- 集計対象：isInhouse=falseのレビューのみ
- マウスオーバーtoolipで各分布の件数と平均ratingを表示

#### Review List（下部）

**フィルター入力（2カラムグリッド）**

| 項目 | 要素 |
|---|---|
| Hotel | All / Hotel A / Hotel B ボタン |
| OTA | select（All + 各OTA） |
| Rating range | number input × 2（min/max） |
| Nationality | select（All + 選択肢） |
| Date from | input type="date" |
| Date to | input type="date" |

- フィルター条件変更だけでは検索を実行しない
- **Searchボタン押下時のみ**クエリを実行

**Searchボタン押下時の処理**

```
1. getAggregateFromServer(query, { total: count(), avgRating: average("rating") })
   → Total Reviews・Avg Rating を1読み取りで取得・表示
2. query + orderBy("reviewDate", "desc") + limit(10)
   → 最初の10件を取得・表示
3. isInhouse=falseのレビューのみ集計対象
```

**サマリー表示**（Searchボタン押下後に表示）
- Total Reviews（大きく表示）
- Avg Rating（大きく、色分け：8.1+緑 / 7.1-8.0黄 / 7.0以下赤）

**レビュー一覧**（Searchボタン押下後に表示）

各行の表示内容：
- RatingBadge + 投稿日
- ホテル名タグ・OTAタグ・国籍・@guestName
- reviewTextEn（英語訳）をデフォルト表示
- "Show original" トグルで reviewText（原文）に切り替え可能

**Load moreボタン**
- 残件数表示
- 押下時：startAfter(lastDoc) + limit(10) で次の10件取得
- 先に取得したサマリー（count/avgRating）は再取得しない

---

### 6.5 Settingsタブ

**URL**: `/settings`

#### アクセス権限

Managerのみ表示・編集可能。Staffがアクセスした場合は "You don't have permission to access this page." メッセージを表示。

#### ホテル選択

Hotel A / Hotel B ボタンで切り替え。設定内容はホテルごと独立。

#### Hotel Information

| 項目 | 要素 | バリデーション |
|---|---|---|
| Hotel Name (English) | input text | required |
| Hotel Name (Japanese) | input text | required |
| Address | input text | required |
| Key Features | 複数テキスト入力（追加・削除可能） | 1件以上required |

#### Reply Rules（textarea）

- ホテルごと独立
- プロンプトのLayer1としてキャッシュ対象

#### Example Replies（textarea）

- ホテルごと独立
- プロンプトのLayer1としてキャッシュ対象

#### Saveボタン

- 押下時にFirestoreの該当hotelsドキュメントを更新（updatedAt: serverTimestamp()）
- 成功 → "Saved!" 表示（1.5秒後に元のラベルに戻す）
- 失敗 → "Failed to save. Please try again." エラートースト表示

---

## 7. LLM連携仕様

### モデル

`gpt-5.4`（OpenAI Responses API）

### プロンプト構成

```
[developer role（キャッシュ対象）]
You are a hotel review reply assistant.

Hotel: {nameEn} / {nameJa}
Address: {address}
Features:
{features の箇条書き}

Hotel Facts:
{hotelFacts の箇条書き}（あれば）

Reply Rules:
{replyRule}

Example Replies (Japanese):
{replyExampleJa}

Example Replies (English):
{replyExample}

[user role（キャッシュ対象外）]
Please write your reply in {Japanese|English}.

OTA: {ota}
Review Date: {reviewDate}
Rating: {rating} / 10  ※ isInhouse=trueの場合は省略
Nationality: {nationality}（あれば）
Room Type: {roomType}（あれば）
Nights: {nights}（あれば）
Guest Name: {guestName}（あれば）
Review:
{reviewText}
```

### プロンプトキャッシング

- `prompt_cache_key: "{hotelId}-review-v1"` を指定
- `prompt_cache_retention: "24h"` を指定
- developer ロールの固定部分をキャッシュ対象とする（best-effort）
- reasoning: { effort: "low" }

### API呼び出し

- Next.js API Route `/api/generate` 経由
- クライアントからホテル情報を含むリクエストを受け取り、プロンプトを組み立て
- レスポンスはストリーミングなしのシンプルなcompletion

---

## 8. 外部API連携

### Google Cloud Translation API v2

**呼び出しタイミング**
- Submit for Approval押下時（Firestore初回書き込み直前）

**処理**
1. reviewTextの言語を自動検出 → reviewTextLangに保存
2. reviewTextLangが "en" の場合：翻訳スキップ、reviewTextEn = reviewText
3. それ以外：英語に翻訳 → reviewTextEnに保存

**API呼び出し先**
- Next.js API Route `/api/translate` 経由（APIキーをサーバーサイドで管理）

**料金目安**
- 月500,000文字まで無料
- 1日10件 × 200文字 × 30日 ≒ 60,000文字/月 → 無料枠内

---

## 9. 重複チェック仕様

### 目的

同じ口コミの二重登録を防ぎ、統計精度の維持・LLM API利用料金の削減を図る。

### 実行タイミング

- **Generate Replyボタン押下時**（LLM APIを叩く前）
- Booking.com no-textフローの **Register for Statisticsボタン押下時**

### 処理フロー

```
1. reviewTextHash = SHA-256(reviewText.trim().toLowerCase()) を生成
   （reviewTextが空の場合は hash("") を使用）
2. Firestoreクエリ（範囲クエリ）：
   where("hotelId", "==", {選択ホテルId})
   AND where("ota", "==", {入力ota})
   AND where("reviewDate", ">=", {入力日付のUTC 0:00})
   AND where("reviewDate", "<",  {翌日のUTC 0:00})
   → 同ホテル・同OTA・同暦日（UTC）のドキュメントのみ取得
3. 取得結果の中で以下をすべて満たすものがあるか確認：
   - reviewTextHash が一致する
   - フォームにguestNameが入力されている場合 → guestNameも一致する
   - フォームにnationalityが入力されている場合 → nationalityも一致する
4. 一致あり → 既存レビューの情報（OTA・日付・ゲスト名・国籍・口コミ本文）を
   ボタン直上に警告表示し、Cancel / Continue をスタッフが選択
5. 一致なし or Continue選択 → Generate / Register処理へ
```

### ハッシュ生成

ブラウザの `crypto.subtle`（Web Crypto API）を使用：

```typescript
const normalized = reviewText.trim().toLowerCase();
const data = new TextEncoder().encode(normalized);
const hashBuffer = await crypto.subtle.digest("SHA-256", data);
const hash = Array.from(new Uint8Array(hashBuffer))
  .map((b) => b.toString(16).padStart(2, "0"))
  .join("");
```

### reviewDateのクエリについて

equality（`==`）ではなく暦日範囲クエリ（`>= UTC 0:00` AND `< 翌日 UTC 0:00`）を使用する。
これはreviewDateフィールドの保存値が必ずしもUTC 0:00とは限らないため。

### 設計方針

- 完全ブロックはしない（誤検知時の運用を考慮）
- 警告表示のみで、スタッフが最終判断
- 既存レビューの情報を警告内に表示し、スタッフが目視で確認できるようにする

---

## 10. Firestoreインデックス

| インデックス | フィールド | 用途 |
|---|---|---|
| 複合 | hotelId ASC + ota ASC + reviewDate ASC | 重複チェック |
| 複合 | hotelId ASC + status ASC | Staff向けInbox |
| 複合 | hotelId ASC + status ASC + createdAt ASC | Show completed（staff） |
| 複合 | status ASC + createdAt ASC | Show completed（manager・全ホテル） |

---

## 11. セキュリティルール

### 基本方針

- 認証済みユーザーのみ全操作を許可（外部からのアクセスを遮断）
- role・hotelIdによる細かい制御はアプリ層で実施
- Firestoreルールはシンプルに「認証済みのみ」を基本とする

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /{document=**} {
      allow read, write: if request.auth != null;
    }
  }
}
```

> 将来的に必要に応じてrole別ルールを追加する。

---

## 12. エラーハンドリング

### トースト通知

| ケース | 種別 | メッセージ |
|---|---|---|
| Submit成功 | success | "Submitted for approval." |
| Submit失敗 | error | "Failed to submit. Please try again." |
| Approve成功 | success | "Approved." |
| Reject成功 | success | "Rejected." |
| Mark as Done成功 | success | "Marked as done." |
| Settings保存成功 | success | "Saved." |
| ネットワークエラー | error | "Network error. Please check your connection." |
| LLM生成失敗 | error | "Failed to generate reply. Please try again." |
| 翻訳失敗 | warning | "Translation failed. The review will be saved without English translation." |

### 翻訳失敗時の挙動

翻訳APIのエラーはSubmitをブロックしない。reviewTextEn = null のまま登録し、warningトーストを表示。

### LLM生成失敗時の挙動

Generate Replyボタンを再度押せる状態に戻す。生成中フラグをfalseに戻す。

### 連打防止

Submit for Approvalボタン：押下後即disabled。Firestore書き込み完了 or エラーまで再押下不可。
