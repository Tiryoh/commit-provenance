# コミットの AI 来歴表記

AI 支援を受けて作成したコミットには、使用したツール（ハーネス）とモデルの情報を `Assisted-by` トレーラーとして記録する。
表記のルールはこのドキュメントを基準とする。

## 目的

後で見直すべきコミットを、ハーネスとモデルで機械的に抽出できるようにする。

ハーネスもモデルも、新しい版が出るたびに改善されていく。同じモデルでも、組み合わせるハーネスによって成果が変わる。どの版とどの組み合わせで作ったかをコミットごとに残しておけば、ある版の弱点や組み合わせの相性が後で分かったときに、該当するコミットだけを洗い出せる。識別子に表示名ではなく一意で安定した値を使い、不明な値も `unknown` として残すのは、この抽出を確実にするためである。

あわせて、次の用途にも使える。

- 同じ変更を別のハーネスやモデルで再現・検証するときの前提情報にする。
- `Co-authored-by` の有無に左右されずに、ツールやモデルの関与を残す。

## 基本フォーマット

```text
Assisted-by: harness=<harness-id>/<version> model=<provider>/<model-id>
```

- キー名は `Assisted-by` で固定し、大文字小文字を区別する。
- コロンの直後には半角スペースを1つだけ置く。
- `harness`、`model` の順に並べ、間を半角スペース1つで区切る。
- 必ず行頭から書く（インデントされた行はコミットメッセージの本文とみなされ、チェック対象外になる）。
- 表示名や絵文字は使わず、一意で安定した識別子を指定する。

### フィールド

| フィールド   | 内容                 | 規則                                                     | 例                                                        |
| ------------ | -------------------- | -------------------------------------------------------- | --------------------------------------------------------- |
| `harness-id` | ハーネスの識別子     | 小文字ケバブケース                                       | `opencode`, `claude-code`, `codex`                        |
| `version`    | ハーネスのバージョン | 数字で始まるバージョン。`v` 接頭辞可。不明なら `unknown` | `2.2.5`, `v0.9.1`, `unknown`                              |
| `provider`   | モデルの提供元       | 小文字ケバブケース                                       | `opencode`, `anthropic`, `openai`                         |
| `model-id`   | モデルの識別子       | 英数字で始まり、空白と `=` を含まない                    | `deepseek-v4.1-flash-free`, `anthropic/claude-sonnet-4.5` |

`model-id` には記号（`/`、`.`、`:`、`+`、`#`、`@`、`-`、`_`）を含められる。
プロバイダ側の識別子をそのまま指定できるよう、`model=` の値は最初の `/` だけを提供元（provider）との区切り文字として扱う。

### 記載例

```text
Assisted-by: harness=opencode/2.2.5 model=opencode/deepseek-v4.1-flash-free
```

```text
Assisted-by: harness=opencode/2.2.5 model=openrouter/anthropic/claude-sonnet-4.5
```

バージョンやモデル名が分からない場合でも行ごと省略せず、`unknown` として記録する。「不明である」という事実を残しておくことで、後からの調査や切り分けがしやすくなる。

```text
Assisted-by: harness=opencode/unknown model=unknown/unknown
```

## 複数のツールやモデルが関与した場合

- 1行につき「1ハーネス・1モデル」を記述する。
- 複数のハーネスやモデルを使った場合は、行を分けて必要な数だけ並べる。
- すでに記載されている行は変更せず、新しく関与したツールやモデルの行を末尾に追記する。
- 内容が完全に一致する行は重複して記録しない。
- サブエージェントが別のモデルを使用した場合は、そのモデルの情報も独立した行として追加する。

```text
Assisted-by: harness=opencode/2.2.5 model=opencode/deepseek-v4.1-flash-free
Assisted-by: harness=claude-code/2.0.1 model=anthropic/claude-sonnet-4-5
```

同じハーネス内でモデルを切り替えた場合も、行を分けて記録する。

```text
Assisted-by: harness=opencode/2.2.5 model=opencode/deepseek-v4.1-flash-free
Assisted-by: harness=opencode/2.2.5 model=opencode/gpt-5.6-luna
```

## Co-authored-by との使い分け

AI について `Co-authored-by` を付けるかどうかは、各エージェント（ハーネス）の判断に任せる。付けても付けなくてもよく、他のツールが自動で付与した行を削除する必要もない。
ただし `Co-authored-by` の有無にかかわらず、`Assisted-by` は記録する。GitHub の共著者機能はメールアドレスとアカウントの紐付けを前提としており、ハーネスやモデルの識別子を表現できないためである。

なお、DCO などで使われる `Signed-off-by` の扱いも従来どおり変更しない。

## 記録しない情報

プライバシー保護やセキュリティの観点から、以下の情報はコミットメッセージに含めない。

- プロンプト本文、セッション ID、チャットの会話ログ
- 利用者の氏名、入力内容、リポジトリ外のファイルパス
- API キー、アクセストークン、各種認証情報

ここでの来歴記録は、あくまで「どの実行環境やモデルで生成したか」を残すことにとどめる。

## フォーマットの検証

### コミット時の自動チェック

各リポジトリの `.pre-commit-config.yaml` に次を追加する。コミット作成時に `commit-msg` フックでフォーマットを検査し、形式が合っていない場合はコミットの作成を中断（ブロック）する。

```yaml
default_install_hook_types:
  - commit-msg

repos:
  - repo: https://github.com/Tiryoh/commit-provenance
    rev: v0.1.0
    hooks:
      - id: commit-provenance-check
```

```console
prek install
```

pre-commit を使う環境では `pre-commit install --hook-type commit-msg` を実行する。

※ コミット作成後に動作する `post-commit` や `post-rewrite` ではコミット自体の作成を防げないため、事前にブロックできる `commit-msg` フックを採用している。

### 既存コミットの確認

このリポジトリを clone した場所から、検査したいリポジトリの中で実行する。引数を省略すると、直前のコミット（`HEAD`）を検査する。

```console
node /path/to/commit-provenance/scripts/check-commit-provenance.mjs --range main..HEAD
```

### 検証対象外としていること

- **`Assisted-by` の有無**：人間だけで作成したコミットも受け入れるため、トレーラー行が存在しなくてもエラーにはならない。
- **値の真偽**：指定されたモデル名などが正確な自己申告であるかどうかまでは検証しない（ツール側に真偽を確かめる仕組みがないため）。

## 他のツール・ハーネスへの展開

`Assisted-by` は標準的な Git トレーラーの仕組みを利用しているため、特定のツールやハーネスに依存しない。

各リポジトリのハーネス向け設定ファイル（`CLAUDE.md` や `AGENTS.md` など）には、ルール全文を転記せず、このドキュメントへの参照を 1 行だけ記載する。あちこちに規約を複製すると更新時に食い違いが生まれやすいため、この文書を一元管理の基準とする。

```md
コミットの来歴表記は https://github.com/Tiryoh/commit-provenance/blob/main/commit-provenance.md に従う。
```
