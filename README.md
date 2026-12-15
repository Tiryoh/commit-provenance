# commit-provenance

AI 支援を受けたコミットに付ける `Assisted-by` トレーラーの規則と、その書式を検査する pre-commit / prek 用フックを配布するリポジトリ。

| ファイル | 内容 |
|---|---|
| [`commit-provenance.md`](commit-provenance.md) | `Assisted-by` の書式と、記録する情報・記録しない情報の規則（正本） |
| [`scripts/check-commit-provenance.mjs`](scripts/check-commit-provenance.mjs) | 書式の検査スクリプト。依存パッケージはなく、Node.js だけで動く |
| [`.pre-commit-hooks.yaml`](.pre-commit-hooks.yaml) | 他のリポジトリから参照するフックの定義 |

## 記録する目的

後で見直すべきコミットを、ハーネスとモデルで機械的に抽出できるようにする。
詳しい背景は [`commit-provenance.md` の「目的」](commit-provenance.md#目的)を参照。

```console
# コミットごとのハーネスとモデルを一覧表示する
git log --format='%h %(trailers:key=Assisted-by,valueonly,separator=%x2C )'

# 特定のモデルで作ったコミットを抽出する
git log --format='%h %s' --grep='^Assisted-by: .* model=anthropic/claude-opus-5-5$'
```

## 導入手順

各リポジトリの `.pre-commit-config.yaml` に次を追加する。

```yaml
default_install_hook_types:
  - commit-msg

repos:
  - repo: https://github.com/Tiryoh/commit-provenance
    rev: v0.1.0
    hooks:
      - id: commit-provenance-check
```

`rev` には使うタグを指定する。
すでに他のフックを使っているリポジトリでは、`default_install_hook_types` に既存のフック種別（`pre-commit` など）も並べて残す。

設定を追加した後、`prek install`（pre-commit を使う場合は `pre-commit install`）を実行する。
`default_install_hook_types` を設定しない場合は、`--hook-type commit-msg` を付けてインストールする。

## Squash merge で来歴を残す

PR の全コミットの `Assisted-by` を集め、完全一致する行を1行にまとめて、PR 本文の末尾に貼る。
本文とトレーラーブロックの間には空行を入れる。
PR 作成時に初めて使ったモデルなど、コミットにない行も追加できる。
行がないコミットはエラーにしない。

```text
ログ出力を整理しました。

Assisted-by: harness=opencode/2.2.5 model=opencode/deepseek-v4.1-flash-free
Assisted-by: harness=claude-code/2.0.1 model=anthropic/claude-sonnet-4-5
```

### GitHub Actions

利用先の `.github/workflows/provenance.yml` に次を置く。
`<SHA>` はこの Action を含む、公開済みで内容を確認したコミットの完全な SHA に置き換える。

```yaml
name: PR provenance
on:
  pull_request_target:
    types: [opened, reopened, synchronize, edited, closed]
permissions:
  pull-requests: read
  contents: read
jobs:
  provenance:
    runs-on: ubuntu-latest
    steps:
      - uses: Tiryoh/commit-provenance@<SHA>
        with:
          warn-disclosure: 'true'
```

`pull_request_target` はベース側のワークフローを使う。PR 側のコードの checkout・実行や、本文のシェルへの展開はしないこと。
Action はイベントの本文と GitHub API の読み取りだけを使い、PR の編集やコメントは行わない。
マージ前は100件ずつコミットを取得する。REST API の上限（250件）超過、件数不足、head 不一致、通信失敗は検査失敗とし、部分的な結果を合格にしない。
`warn-disclosure`（既定は無効）は `## AI Disclosure` 内の `- [x] I used AI tools to help create this PR`（未チェックなら `[ ]`）または見出し直後の `Yes` / `No` と PR の来歴の有無が矛盾するときだけ警告する。

Squash merge の既定メッセージには PR タイトルと説明を選び、確定前にトレーラーを確認する。
マージ済みの `closed` では、その時点の PR 本文末尾の全行（PR だけの追加分を含む）が `merge_commit_sha` の実コミット末尾に残ったか検査する。
これは事後検査で、マージを取り消したり修正したりはしない。
マージ方式は自動判別しないため、squash 以外も使う場合は `closed` を外し、必要なときだけ次の CLI で検査する。

### ローカル検査（Node.js 24、依存パッケージ不要）

検査先のリポジトリで、PR 本文を `pr.md` に保存して実行する。
未記載の行はエラー出力からコピーできる。書式や重複のエラーは先に直す。

```sh
check=/path/to/commit-provenance/scripts/check-pr-provenance.mjs
node "$check" --body pr.md --range main..HEAD --warn-disclosure

# マージ後は実際の squash コミットを指定する
git show -s --format=%B "$SQUASH_SHA" > squash.txt &&
  node "$check" --body pr.md --merged-message squash.txt
```

終了コードは成功が `0`、来歴の不一致が `1`、読み取り失敗や空の範囲などが `2`。
このリポジトリのテストは `node --test` で実行できる。

## TODO

- `prepare-commit-msg` フックで、エージェントの環境変数（`AI_AGENT`、`CLAUDECODE`、`CURSOR_AGENT` など）からハーネスを判定し、`Assisted-by` 行を自動で付与する。各ハーネスが実際に設定する環境変数を確認してから実装する。
