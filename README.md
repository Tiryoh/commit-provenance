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

## TODO

- `prepare-commit-msg` フックで、エージェントの環境変数（`AI_AGENT`、`CLAUDECODE`、`CURSOR_AGENT` など）からハーネスを判定し、`Assisted-by` 行を自動で付与する。各ハーネスが実際に設定する環境変数を確認してから実装する。
