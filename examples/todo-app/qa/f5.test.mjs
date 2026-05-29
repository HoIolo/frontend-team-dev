// F5 自动化测试：localStorage 持久化 + 容错（含回归）
// 关键手法：用 addInitScript 在页面脚本执行前预置 localStorage，验证 load() 容错。
import { chromium } from 'file:///C:/Program%20Files/nodejs/node_modules/playwright/index.mjs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pageUrl = pathToFileURL(path.resolve(__dirname, '..', 'index.html')).href;
const shotDir = path.resolve(__dirname, 'screenshots');
const KEY = 'todo-app:todos';

let passed = 0, failed = 0; const results = [];
function check(n, c, d = '') {
  if (c) { passed++; results.push('  PASS  ' + n); }
  else { failed++; results.push('  FAIL  ' + n + (d ? ' -> ' + d : '')); }
}

const browser = await chromium.launch();

// 工具：用给定的预置 storage 打开一个干净 context，返回 { ctx, page, errors, warns }
async function openWith(preset /* string|null */) {
  const ctx = await browser.newContext();
  const errors = [], warns = [];
  // 仅当显式给定预置字符串时才注册 initScript。
  // 注意：addInitScript 对该 context 的每次导航（含 reload）都会执行，
  // 因此 null/干净场景绝不能注册"清空"脚本——否则 reload 会把数据冲掉，
  // 误伤"刷新恢复"测试。新建 context 的 localStorage 本就为空，无需清空。
  if (typeof preset === 'string') {
    await ctx.addInitScript((args) => {
      try { localStorage.setItem(args.key, args.preset); } catch (e) {}
    }, { key: KEY, preset });
  }
  const page = await ctx.newPage();
  page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); if (m.type() === 'warning') warns.push(m.text()); });
  page.on('pageerror', e => errors.push('PAGEERROR:' + e.message));
  await page.goto(pageUrl);
  return { ctx, page, errors, warns };
}

// ---------- 1. 写入时机 ----------
{
  const { ctx, page, errors } = await openWith(null);
  await page.fill('#todo-input', '任务1'); await page.press('#todo-input', 'Enter');
  let stored = JSON.parse(await page.evaluate(k => localStorage.getItem(k), KEY));
  check('添加后写入 localStorage（1条）', Array.isArray(stored) && stored.length === 1 && stored[0].text === '任务1', JSON.stringify(stored));
  check('写入项含 id/text/done', stored[0].id && stored[0].text === '任务1' && stored[0].done === false);

  // 切换完成后写入 done=true
  await page.locator('.todo-item').first().locator('.todo-item__check').check();
  stored = JSON.parse(await page.evaluate(k => localStorage.getItem(k), KEY));
  check('切换完成后写入 done=true', stored[0].done === true, JSON.stringify(stored));

  // 删除后写入空数组
  await page.locator('.todo-item').first().locator('.todo-item__del').click();
  stored = JSON.parse(await page.evaluate(k => localStorage.getItem(k), KEY));
  check('删除后写入空数组', Array.isArray(stored) && stored.length === 0, JSON.stringify(stored));
  check('[写入时机段] 控制台无 error', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------- 2. 刷新恢复 ----------
{
  const { ctx, page, errors } = await openWith(null);
  for (const t of ['甲','乙','丙']) { await page.fill('#todo-input', t); await page.press('#todo-input', 'Enter'); }
  await page.locator('.todo-item').nth(1).locator('.todo-item__check').check(); // 乙 完成
  await page.reload();
  check('刷新后恢复 3 条', await page.locator('.todo-item').count() === 3);
  check('刷新后顺序为 甲,乙,丙', JSON.stringify(await page.locator('.todo-item__text').allTextContents()) === JSON.stringify(['甲','乙','丙']));
  check('刷新后 乙 仍为完成态', (await page.locator('.todo-item').nth(1).getAttribute('class')).includes('todo-item--done'));
  check('刷新后 乙 checkbox 仍勾选', await page.locator('.todo-item').nth(1).locator('.todo-item__check').isChecked());
  check('刷新后计数器恢复 剩余 2 项', (await page.locator('#count').textContent()) === '剩余 2 项未完成');
  await page.screenshot({ path: path.join(shotDir, 'f5-01-restored.png') });
  check('[刷新恢复段] 控制台无 error', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------- 3. 容错：损坏 JSON ----------
{
  const { ctx, page, errors, warns } = await openWith('{ this is not valid json ]]]');
  check('[损坏JSON] 不崩溃、回退空列表', await page.locator('.todo-item').count() === 0);
  check('[损坏JSON] 显示初始空态文案', (await page.locator('#empty-hint').textContent()) === '暂无待办，添加一条吧～');
  check('[损坏JSON] 控制台无 error（容错用 warn 而非 error）', errors.length === 0, errors.join(' | '));
  await page.fill('#todo-input', '恢复后新增'); await page.press('#todo-input', 'Enter');
  check('[损坏JSON] 损坏后仍能添加并覆盖存储', await page.locator('.todo-item').count() === 1);
  await ctx.close();
}

// ---------- 4. 容错：顶层非数组 ----------
{
  const { ctx, page, errors } = await openWith('{"foo":"bar"}');
  check('[非数组] 回退空列表', await page.locator('.todo-item').count() === 0);
  check('[非数组] 控制台无 error', errors.length === 0, errors.join(' | '));
  await ctx.close();
}
{
  const { ctx, page, errors } = await openWith('42');
  check('[数字] 回退空列表', await page.locator('.todo-item').count() === 0);
  check('[数字] 控制台无 error', errors.length === 0, errors.join(' | '));
  await ctx.close();
}
{
  const { ctx, page } = await openWith('null');
  check('[null] 回退空列表', await page.locator('.todo-item').count() === 0);
  await ctx.close();
}

// ---------- 5. 容错：数组内含脏数据项，过滤保留合法项 ----------
{
  const dirty = JSON.stringify([
    { id: 'ok1', text: '合法项', done: false },          // 合法
    { id: 'ok2', text: '合法完成', done: true },          // 合法
    { id: 123, text: 'id非string', done: false },         // 脏：id 类型错
    { id: 'x', text: 42, done: false },                   // 脏：text 类型错
    { id: 'y', text: '缺done' },                          // 脏：缺 done
    { text: '缺id', done: false },                        // 脏：缺 id
    null,                                                  // 脏：null
    'string-item',                                         // 脏：非对象
    { id: 'ok3', text: '<b>xss</b>', done: false },        // 合法 + XSS 文本
  ]);
  const { ctx, page, errors } = await openWith(dirty);
  const txts = await page.locator('.todo-item__text').allTextContents();
  check('[脏数据] 只保留 3 条合法项', await page.locator('.todo-item').count() === 3, JSON.stringify(txts));
  check('[脏数据] 合法项内容正确', JSON.stringify(txts) === JSON.stringify(['合法项','合法完成','<b>xss</b>']));
  check('[脏数据] 完成态正确恢复（第2项 done）', (await page.locator('.todo-item').nth(1).getAttribute('class')).includes('todo-item--done'));
  check('[脏数据] XSS 文本按纯文本渲染', (await page.locator('.todo-item__text').last().textContent()) === '<b>xss</b>');
  check('[脏数据] XSS 未注入 b 元素', await page.locator('.todo-item__text b').count() === 0);
  check('[脏数据] 控制台无 error', errors.length === 0, errors.join(' | '));
  await page.screenshot({ path: path.join(shotDir, 'f5-02-dirty-filtered.png') });
  await ctx.close();
}

// ---------- 6. 重建对象：多余字段被剥离，存回后只剩 3 字段 ----------
{
  const extra = JSON.stringify([{ id: 'e1', text: '多余字段', done: false, evil: '<script>', extra: 1 }]);
  const { ctx, page } = await openWith(extra);
  // 触发一次 save（切换完成）后检查存储里不含多余字段
  await page.locator('.todo-item').first().locator('.todo-item__check').check();
  const stored = JSON.parse(await page.evaluate(k => localStorage.getItem(k), KEY));
  const keys = Object.keys(stored[0]).sort();
  check('[重建] 存回对象仅含 done/id/text 三字段', JSON.stringify(keys) === JSON.stringify(['done','id','text']), JSON.stringify(keys));
  check('[重建] evil/extra 字段已被剥离', !('evil' in stored[0]) && !('extra' in stored[0]));
  await ctx.close();
}

// ---------- 7. 缺失（首次访问）----------
{
  const { ctx, page, errors } = await openWith(null);
  check('[缺失] 首次访问空列表', await page.locator('.todo-item').count() === 0);
  check('[缺失] 初始空态文案', (await page.locator('#empty-hint').textContent()) === '暂无待办，添加一条吧～');
  check('[缺失] 控制台无 error', errors.length === 0, errors.join(' | '));
  await ctx.close();
}

// ---------- 8. 空字符串值 ----------
{
  const { ctx, page } = await openWith('');
  check('[空串] 回退空列表', await page.locator('.todo-item').count() === 0);
  await ctx.close();
}

await browser.close();
console.log('\n===== F5 自动化测试结果 =====');
console.log(results.join('\n'));
console.log('\n通过 ' + passed + ' / 失败 ' + failed);
process.exit(failed > 0 ? 1 : 0);
