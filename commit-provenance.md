# コミットの AI 来歴表記

AI 支援を受けて作成したコミットには、使用したハーネス（Claude Code、Codex、opencode などのツール）とモデルを `Assisted-by` トレーラーとして記録する。
書式と、記録する情報・記録しない情報は、このファイルで定める。

## 目的

後で見直すべきコミットを、ハーネスとモデルで機械的に抽出できるようにする。

ハーネスもモデルも、新しい版が出るたびに改善されていく。
同じモデルでも、組み合わせるハーネスによって成果が出たり出なかったりする。
どの版とどの組み合わせで作ったかをコミットごとに残しておけば、ある版の弱点や組み合わせの相性が後で分かったときに、該当するコミットだけを抽出して見直せる。
識別子に表示名ではなく一意で安定した値を使い、不明な値も `unknown` として残すのは、この抽出のためである。

ほかに、次の用途にも使える。

- 同じ変更を別のハーネスやモデルで再現・検証するときの前提情報にする。
- `Co-authored-by` の有無にかかわらず、ハーネスやモデルの関与を残す。

## 基本フォーマット

```text
Assisted-by: harness=<harness-id>/<version> model=<provider>/<model-id>
```

- キー名は `Assisted-by` で固定し、大文字小文字を区別する。
- コロンの直後には半角スペースを1つだけ置く。
- `harness`、`model` の順に並べ、間を半角スペース1つで区切る。
- 行頭から書く。インデントした行はコミットメッセージの本文として扱われ、検査されない。
- 表示名や絵文字は使わず、一意で安定した識別子を指定する。

### フィールド

| フィールド   | 内容                 | 規則                                                     | 例                                                        |
| ------------ | -------------------- | -------------------------------------------------------- | --------------------------------------------------------- |
| `harness-id` | ハーネスの識別子     | 小文字ケバブケース                                       | `opencode`, `claude-code`, `codex`                        |
| `version`    | ハーネスのバージョン | 数字で始まるバージョン。`v` 接頭辞可。不明なら `unknown` | `2.2.5`, `v0.9.1`, `unknown`                              |
| `provider`   | モデルの提供元       | 小文字ケバブケース                                       | `opencode`, `anthropic`, `openai`                         |
| `model-id`   | モデルの識別子       | 英数字で始まり、空白と `=` を含まない                    | `deepseek-v4.1-flash-free`, `anthropic/claude-sonnet-4.5` |

`model-id` には記号（`/`、`.`、`:`、`+`、`#`、`@`、`-`、`_`）を含められる。
`model=` の値は、最初の `/` だけを提供元との区切りとして扱う。
そのため、プロバイダ側の識別子に `/` が含まれていても、そのまま書ける。

### 記載例

```text
Assisted-by: harness=opencode/2.2.5 model=opencode/deepseek-v4.1-flash-free
```

```text
Assisted-by: harness=opencode/2.2.5 model=openrouter/anthropic/claude-sonnet-4.5
```

バージョンやモデル名が分からない場合も行を省略せず、`unknown` と書く。

```text
Assisted-by: harness=opencode/unknown model=unknown/unknown
```

## 複数のハーネスやモデルが関与した場合

- 1行に1つのハーネスと1つのモデルを書く。
- 複数のハーネスやモデルを使った場合は、組み合わせごとに行を分けて並べる。
- すでにある行は変更せず、新しく関与したハーネスやモデルの行を末尾に追記する。
- 内容が完全に一致する行は重複して書かない。
- サブエージェントが別のモデルを使った場合は、そのモデルも独立した行として追記する。

```text
Assisted-by: harness=opencode/2.2.5 model=opencode/deepseek-v4.1-flash-free
Assisted-by: harness=claude-code/2.0.1 model=anthropic/claude-sonnet-4-5
```

同じハーネスの中でモデルを切り替えた場合も、行を分ける。

```text
Assisted-by: harness=opencode/2.2.5 model=opencode/deepseek-v4.1-flash-free
Assisted-by: harness=opencode/2.2.5 model=opencode/gpt-5.6-luna
```

## Co-authored-by と Signed-off-by の扱い

AI について `Co-authored-by` を付けるかどうかは、各ハーネスの判断に任せる。
他のツールが自動で付けた行も、削除しなくてよい。
`Co-authored-by` を付けた場合も、`Assisted-by` は記録する。

`Signed-off-by`（DCO など）は、この規則の対象外とする。

## 記録しない情報

次の情報はコミットメッセージに含めない。

- プロンプト本文、セッション ID、チャットの会話ログ
- 利用者の氏名、入力内容、リポジトリ外のファイルパス
- API キー、アクセストークン、各種認証情報

## 書式の検査

`commit-msg` フックで書式を検査し、書式が合わないコミットは作成されない。
導入手順は [README の「導入手順」](README.md#導入手順)を参照する。

`post-commit` など、コミット作成後に動くフックではコミットを止められない。
検査を別のフックに移すときは、コミット作成前に動くものを選ぶ。

### 既存コミットの検査

検査したいリポジトリの中で、clone したこのリポジトリのスクリプトを実行する。
`--range` を省略すると `HEAD` だけを検査する。

```console
node /path/to/commit-provenance/scripts/check-commit-provenance.mjs --range main..HEAD
```

### 検査しないこと

- **`Assisted-by` の有無**：人間だけで作成したコミットを通すため、行がなくてもエラーにしない。
- **値の正しさ**：書かれたハーネスやモデルが実際に使ったものと一致するかは検査しない。

## 各リポジトリからの参照

`Assisted-by` は Git トレーラーなので、ハーネスを問わず同じ書式で書ける。

各リポジトリのハーネス向け設定ファイル（`CLAUDE.md`、`AGENTS.md` など）には、規則の全文を転記せず、このファイルへの参照を1行だけ書く。

```md
コミットの来歴表記は https://github.com/Tiryoh/commit-provenance/blob/main/commit-provenance.md に従う。
```
