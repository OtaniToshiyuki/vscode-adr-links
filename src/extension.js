// ADRの先頭に `scope: apps/foo/src/features/bar`(または `<!-- scope: ... -->`)と書くと、
// そのファイル・ディレクトリ配下のファイルの先頭とステータスバーに、そのADRへのリンクが出る。
// ADR側にも、scopeのファイル・ディレクトリへのリンクが出る。複数あるときはカンマ区切り(scope: a, b)。
const vscode = require('vscode');

const ADR_GLOB = '**/adr/*.md';
const EXCLUDE = '**/node_modules/**';

// ADRの先頭10行にある `scope: a, b` または `<!-- scope: a, b -->`(GitHubで表にならない)の行を探す
const SCOPE_LINE = /^(?:<!--\s*)?scope:(.*?)(?:-->)?\s*$/;
const findScopeLine = (text) => text.split(/\r?\n/).slice(0, 10).findIndex((l) => SCOPE_LINE.test(l));

// ADRから scope(ワークスペースからの相対パス)を取り出す
function parseScopes(text) {
  const i = findScopeLine(text);
  return i < 0
    ? []
    : SCOPE_LINE.exec(text.split(/\r?\n/)[i])[1]
        .split(',')
        .map((s) => s.trim().replace(/\/$/, ''))
        .filter(Boolean);
}

// ponytail: 毎回ADRを全部読む。ADRが数百件になったら、キャッシュしてファイル監視で更新する
async function findAdrs(filePath) {
  // マルチルートでは、ファイルが複数のフォルダに属する(root と apps/foo 等)。どのフォルダ基準の相対パスでも一致すれば該当とする
  const rels = (vscode.workspace.workspaceFolders ?? [])
    .filter((f) => filePath.startsWith(`${f.uri.fsPath}/`))
    .map((f) => filePath.slice(f.uri.fsPath.length + 1));
  const uris = [...new Map((await vscode.workspace.findFiles(ADR_GLOB, EXCLUDE)).map((u) => [u.fsPath, u])).values()];
  const found = [];
  for (const uri of uris) {
    const text = Buffer.from(await vscode.workspace.fs.readFile(uri)).toString('utf8');
    if (parseScopes(text).some((scope) => rels.some((rel) => rel === scope || rel.startsWith(`${scope}/`)))) found.push(uri);
  }
  return found;
}

function activate(context) {
  const item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 0);
  item.command = 'adrLinks.open';
  let current = [];

  async function refresh() {
    const editor = vscode.window.activeTextEditor;
    current = editor?.document.uri.scheme === 'file' ? await findAdrs(editor.document.uri.fsPath) : [];
    if (current.length === 0) return item.hide();
    item.text = `$(book) ADR${current.length > 1 ? ` (${current.length})` : ''}`;
    item.tooltip = current.map((u) => vscode.workspace.asRelativePath(u)).join('\n');
    item.show();
  }

  async function open() {
    const picked =
      current.length > 1
        ? await vscode.window.showQuickPick(
            current.map((uri) => ({ label: vscode.workspace.asRelativePath(uri), uri })),
            { placeHolder: '開くADR' },
          )
        : current[0] && { uri: current[0] };
    if (picked) await vscode.window.showTextDocument(picked.uri);
    else if (current.length === 0) vscode.window.showInformationMessage('このファイルに関係するADRはありません');
  }

  // CodeLens: 関係するADRへのリンクを先頭行の上に、ADR側では各scopeへのリンクをscopeの行の上に出す
  const lenses = {
    async provideCodeLenses(doc) {
      // このファイルがADRなら、scope の行の上に、各scopeへのリンクを出す
      const root = vscode.workspace.getWorkspaceFolder(doc.uri)?.uri;
      const scopeLine = findScopeLine(doc.getText());
      const scopeLenses =
        root && scopeLine >= 0 && /\/adr\/[^/]+\.md$/.test(doc.uri.path)
          ? await Promise.all(
              parseScopes(doc.getText()).map(async (scope) => {
                const uri = vscode.Uri.joinPath(root, scope);
                // ファイルなら開く。ディレクトリ(存在しない場合も)ならエクスプローラーで選択する
                const stat = await vscode.workspace.fs.stat(uri).then(
                  (s) => s,
                  () => null,
                );
                const isFile = stat?.type === vscode.FileType.File;
                return new vscode.CodeLens(new vscode.Range(scopeLine, 0, scopeLine, 0), {
                  title: `${isFile ? '📄' : '📂'} ${scope}`,
                  command: isFile ? 'vscode.open' : 'revealInExplorer',
                  arguments: [uri],
                });
              }),
            )
          : [];
      const adrs = doc.uri.scheme === 'file' ? await findAdrs(doc.uri.fsPath) : [];
      return scopeLenses.concat(adrs.map(
        (uri) =>
          new vscode.CodeLens(new vscode.Range(0, 0, 0, 0), {
            title: `📖 ADR: ${uri.path.split('/').pop().replace(/\.md$/, '')}`,
            tooltip: vscode.workspace.asRelativePath(uri),
            command: 'vscode.open',
            arguments: [uri],
          }),
      ));
    },
  };

  context.subscriptions.push(
    item,
    vscode.languages.registerCodeLensProvider({ scheme: 'file' }, lenses),
    vscode.commands.registerCommand('adrLinks.open', open),
    vscode.window.onDidChangeActiveTextEditor(() => void refresh()),
  );
  void refresh();
}

module.exports = { activate, deactivate: () => {} };
