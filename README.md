# commit-provenance

AI 支援を受けたコミットに付ける `Assisted-by` トレーラーの規則と、その書式を検査する pre-commit / prek 用フックを配布するリポジトリ。

- 規則の正本：[`commit-provenance.md`](commit-provenance.md)
- 検査スクリプト：[`scripts/check-commit-provenance.mjs`](scripts/check-commit-provenance.mjs)（依存パッケージなし、Node.js のみ）

## 使い方

各リポジトリの `.pre-commit-config.yaml` に追加し、`prek install`（または `pre-commit install --hook-type commit-msg`）を実行する。

```yaml
default_install_hook_types:
  - commit-msg

repos:
  - repo: https://github.com/Tiryoh/commit-provenance
    rev: v0.1.0
    hooks:
      - id: commit-provenance-check
```

## 由来

非公開リポジトリの `commit-provenance.md` と `scripts/check-commit-provenance.mjs` から切り出した。

## TODO

- `prepare-commit-msg` フックで、エージェントの環境変数（`AI_AGENT`、`CLAUDECODE`、`CURSOR_AGENT` など）からハーネスを判定し、`Assisted-by` 行を自動で付与する。各ハーネスが実際に設定する環境変数を確認してから実装する。
