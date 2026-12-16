import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import ts from 'typescript';

// Kiểm tra dựa trên AST để không nhầm comment với mã hay dịch nguyên văn SRS trong comment.
const findings = [];
async function walk(dir) {
  for (const item of await readdir(dir, {withFileTypes:true})) {
    const file = path.join(dir,item.name);
    if (item.isDirectory()) await walk(file);
    else if (/\.(ts|tsx)$/.test(item.name)) await audit(file);
  }
}
function add(file, line, rule, text) { findings.push({file,line,rule,text:text.trim().slice(0,100)}); }
async function audit(file) {
  const text = await readFile(file,'utf8');
  const lines = text.split(/\r?\n/);
  const test = /(?:\.test\.|\.spec\.|\/test\/)/.test(file);
  const mock = file.includes('/mocks/');
  const i18n = file.includes('/shared/i18n/');
  if (lines.length > 301) add(file, 1, 'max-lines', `${lines.length-1} dòng (tối đa 300)`);
  lines.forEach((line,i)=>{
    if (/\b(?:TODO|FIXME)\b/.test(line)) add(file,i+1,'todo',line);
    if (/@ts-ignore\b/.test(line) && !/@ts-ignore\s*(?:--|:)\s*\S/.test(line)) add(file,i+1,'ts-ignore',line);
  });
  const source = ts.createSourceFile(file,text,ts.ScriptTarget.Latest,true,file.endsWith('.tsx')?ts.ScriptKind.TSX:ts.ScriptKind.TS);
  function report(node,rule) { const line=source.getLineAndCharacterOfPosition(node.getStart(source)).line+1;add(file,line,rule,lines[line-1]??''); }
  function visit(node) {
    if (node.kind===ts.SyntaxKind.AnyKeyword) report(node,'any');
    if (ts.isPropertyAccessExpression(node) && ts.isIdentifier(node.expression) && node.expression.text==='console') report(node,'console');
    if (ts.isNewExpression(node) && ts.isIdentifier(node.expression) && node.expression.text==='Date' && !/\/shared\/lib\/(datetime|format)\.ts$/.test(file)) report(node,'date');
    if (ts.isPropertyAccessExpression(node) && (/^toLocale/.test(node.name.text) || node.getText(source)==='Intl.DateTimeFormat') && !/\/shared\/lib\/(datetime|format)\.ts$/.test(file)) report(node,'date');
    if (ts.isBinaryExpression(node) && [ts.SyntaxKind.EqualsEqualsEqualsToken,ts.SyntaxKind.ExclamationEqualsEqualsToken,ts.SyntaxKind.EqualsEqualsToken,ts.SyntaxKind.ExclamationEqualsToken].includes(node.operatorToken.kind) && /(?:^|\.)role$/.test(node.left.getText(source)) && !file.endsWith('/permissions.ts')) report(node,'role');
    if (!test && !mock && !i18n && (ts.isStringLiteral(node)||ts.isNoSubstitutionTemplateLiteral(node)||ts.isJsxText(node)) && /[À-ỹĐđ]/.test(node.text)) report(node,'hardcoded-vi');
    ts.forEachChild(node,visit);
  }
  visit(source);
}
await walk('src');
const counts = new Map();
for(const f of findings) counts.set(f.rule,(counts.get(f.rule)??0)+1);
for(const [rule,count] of [...counts].sort()) process.stdout.write(`${rule}: ${count}\n`);
for(const f of findings) process.stdout.write(`${f.file}:${f.line} [${f.rule}] ${f.text}\n`);
if(findings.length){process.stderr.write(`Audit thất bại: ${findings.length} phát hiện cần xử lý hoặc ngoại lệ có lý do.\n`);process.exitCode=1;} else process.stdout.write('Audit đạt.\n');
