# commit-provenance

AI 支援を受けたコミットに付ける `Assisted-by` トレーラーの規則と、その書式を検査する pre-commit / prek 用フックを配布するリポジトリ。

- 規則の正本：[`commit-provenance.md`](commit-provenance.md)
- 検査スクリプト：[`scripts/check-commit-provenance.mjs`](scripts/check-commit-provenance.mjs)（依存パッケージなし、Node.js のみ）

## 何のための仕組みか

AI が関わったコミットを、後から「どのハーネスとモデルで作ったか」で絞り込めるようにする。

ハーネスもモデルも、新しい版が出るたびに改善されていく。同じモデルでも、組み合わせるハーネスによって成果が出たり出なかったりする。ある版に弱点があった、ある組み合わせは相性が悪かった、と後で分かったときに、該当するコミットを `git log` で機械的に抽出して見直せる。

```console
# コミットごとのハーネスとモデルを一覧する
git log --format='%h %(trailers:key=Assisted-by,valueonly,separator=%x2C )'

# 特定のモデルで作ったコミットを抽出する
git log --format='%h %s' --grep='^Assisted-by: .* model=anthropic/claude-opus-5-5$'
```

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

## TODO

- `prepare-commit-msg` フックで、エージェントの環境変数（`AI_AGENT`、`CLAUDECODE`、`CURSOR_AGENT` など）からハーネスを判定し、`Assisted-by` 行を自動で付与する。各ハーネスが実際に設定する環境変数を確認してから実装する。
