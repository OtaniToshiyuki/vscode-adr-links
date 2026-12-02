# ADR Links

ADRの先頭に、対象のディレクトリを書く。

```md
---
scope: apps/mirarth-admin/src/features/stock-master-sets, apps/firebase/firestore/rules
---
```

そのディレクトリ配下のファイルを開くと、ステータスバーに「ADR」が出る。クリックで、関係するADRを開く(複数あれば選択)。
ADRは、`**/adr/*.md` から探す。

## 試す

1. この拡張機能のフォルダをVS Codeで開き、F5(拡張機能開発ホストが起動する)
2. 開発ホストで、ADRのあるリポジトリを開く

## 配る

```sh
npx @vscode/vsce package   # adr-links-0.0.1.vsix ができる
code --install-extension adr-links-0.0.1.vsix
```
