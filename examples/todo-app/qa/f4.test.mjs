// F4 自动化测试：筛选（全部/未完成/已完成）+ 剩余计数器（含 F1~F3 回归）
// 纪律：每次改数据前先切到 all 视图，避免在过滤视图下按 nth 索引操作引发竞态。
import { chromium } from 'file:///C:/Program%20Files/nodejs/node_modules/playwright/index.mjs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const pageUrl = pathToFileURL(path.resolve(__dirname, '..', 'index.html')).href;
const shotDir = path.resolve(__dirname, 'screenshots');

let passed = 0, failed = 0; const results = [];
function check(n, c, d = '') {
  if (c) { passed++; results.push('  PASS  ' + n); }
  else { failed++; results.push('  FAIL  ' + n + (d ? ' -> ' + d : '')); }
}

const browser = await chromium.launch();
const page = await browser.newPage();
const consoleErrors = [], pageErrors = [];
page.on('console', m => { if (m.type() === 'error') consoleErrors.push(m.text()); });
page.on('pageerror', e => pageErrors.push(e.message));
await page.goto(pageUrl);
// F5 已合入：清空 localStorage 残留，保证 F4 从干净状态开始
await page.evaluate(() => localStorage.clear());
await page.reload();

const texts = () => page.locator('.todo-item__text').allTextContents();
const count = () => page.locator('#count').textContent();
const btn = (f) => page.locator('.filter-btn[data-filter="' + f + '"]');
const activeFilter = () => page.locator('.filter-btn--active').getAttribute('data-filter');

async function setDoneByText(t, want) {
  await btn('all').click();
  const idx = (await texts()).indexOf(t);
  const cb = page.locator('.todo-item').nth(idx).locator('.todo-item__check');
  if ((await cb.isChecked()) !== want) await cb.click();
}
async function delByText(t) {
  await btn('all').click();
  const idx = (await texts()).indexOf(t);
  await page.locator('.todo-item').nth(idx).locator('.todo-item__del').click();
}

// 1. 三个筛选控件存在
check('有3个筛选按钮', await page.locator('.filter-btn').count() === 3);
check('默认高亮 全部', await activeFilter() === 'all');
check('空列表计数器为空文案', (await count()) === '');

// 准备 5 条，完成 a, c
for (const t of ['a', 'b', 'c', 'd', 'e']) { await page.fill('#todo-input', t); await page.press('#todo-input', 'Enter'); }
await setDoneByText('a', true);
await setDoneByText('c', true);

// 5. 计数器：剩余 3 (b,d,e)
check('计数器显示 剩余 3 项未完成', (await count()) === '剩余 3 项未完成', await count());
check('[全部] 显示 5 条', await page.locator('.todo-item').count() === 5);

// 2. 未完成视图
await btn('active').click();
check('[未完成] 高亮切到 active', await activeFilter() === 'active');
check('[未完成] 只显示 3 条', await page.locator('.todo-item').count() === 3);
check('[未完成] 内容为 b,d,e', JSON.stringify(await texts()) === JSON.stringify(['b', 'd', 'e']));
check('[未完成] 切换筛选后计数器不变（剩余3）', (await count()) === '剩余 3 项未完成');
check('[高亮唯一] 仅一个 --active', await page.locator('.filter-btn--active').count() === 1);
check('[aria] active 按钮 aria-pressed=true', await btn('active').getAttribute('aria-pressed') === 'true');
check('[aria] all 按钮 aria-pressed=false', await btn('all').getAttribute('aria-pressed') === 'false');
await page.screenshot({ path: path.join(shotDir, 'f4-01-active.png') });

// 已完成视图
await btn('done').click();
check('[已完成] 高亮切到 done', await activeFilter() === 'done');
check('[已完成] 只显示 2 条', await page.locator('.todo-item').count() === 2);
check('[已完成] 内容为 a,c', JSON.stringify(await texts()) === JSON.stringify(['a', 'c']));
await page.screenshot({ path: path.join(shotDir, 'f4-02-done.png') });

// 4. 切回全部不丢数据
await btn('all').click();
check('[全部] 切回后仍 5 条（数据未丢）', await page.locator('.todo-item').count() === 5);
check('[全部] 顺序为 a,b,c,d,e', JSON.stringify(await texts()) === JSON.stringify(['a', 'b', 'c', 'd', 'e']));

// 6. 计数器随完成/取消实时更新
await setDoneByText('b', true);   // done: a,b,c ; 剩余 2 (d,e)
check('完成 b 后计数器 剩余 2 项', (await count()) === '剩余 2 项未完成', await count());
await setDoneByText('a', false);  // done: b,c ; 剩余 3 (a,d,e)
check('取消 a 后计数器 剩余 3 项', (await count()) === '剩余 3 项未完成', await count());

// 5/6. 筛选下删除未完成项 d → 剩余 2 (a,e)
await delByText('d');
check('删除未完成项 d 后计数器 剩余 2 项', (await count()) === '剩余 2 项未完成', await count());

// 跨筛选交互：active 视图勾选完成即时消失
await btn('active').click();
const activeBefore = await texts();   // [a, e]
check('[active视图]当前未完成为 a,e', JSON.stringify(activeBefore) === JSON.stringify(['a', 'e']));
const idxA = activeBefore.indexOf('a');
// 用 click 而非 check：active 视图下勾选完成会令该项立即从视图消失，
// .check() 会等待该元素 checked 稳定但元素已被移除而超时。
await page.locator('.todo-item').nth(idxA).locator('.todo-item__check').click();
check('[active视图]勾选完成后该项即时消失', JSON.stringify(await texts()) === JSON.stringify(['e']));
check('[active视图]勾完成后计数器 剩余 1 项', (await count()) === '剩余 1 项未完成', await count());
await btn('done').click();
check('[done视图]能看到刚完成的 a', (await texts()).includes('a'));

// done 视图取消完成即时消失，数据保留
const doneBefore = await page.locator('.todo-item').count();
const idxAinDone = (await texts()).indexOf('a');
// 同理用 click：done 视图下取消完成会令该项立即从视图消失
await page.locator('.todo-item').nth(idxAinDone).locator('.todo-item__check').click();
check('[done视图]取消完成后该项即时消失', await page.locator('.todo-item').count() === doneBefore - 1);
await btn('all').click();
check('[全部]取消完成的 a 数据仍在', (await texts()).includes('a'));

// 7. 全部完成 → active 空态文案
const all1 = await texts();
for (const t of all1) await setDoneByText(t, true);
await btn('active').click();
check('[未完成空]文案正确', (await page.locator('#empty-hint').textContent()) === '没有未完成的待办 🎉');
check('[未完成空]空态可见', await page.locator('#empty-hint').isVisible());
await btn('all').click();
check('全部完成后计数器 剩余 0 项', (await count()) === '剩余 0 项未完成', await count());

// done 空态文案
const all2 = await texts();
for (const t of all2) await setDoneByText(t, false);
await btn('done').click();
check('[已完成空]文案正确', (await page.locator('#empty-hint').textContent()) === '还没有已完成的待办');
check('[已完成空]计数器仍显示未完成数', (await count()).startsWith('剩余'));
await page.screenshot({ path: path.join(shotDir, 'f4-03-done-empty.png') });

// 全删空
await btn('all').click();
let left = await page.locator('.todo-item').count();
while (left > 0) { await page.locator('.todo-item').first().locator('.todo-item__del').click(); left = await page.locator('.todo-item').count(); }
check('删空后计数器为空', (await count()) === '', JSON.stringify(await count()));
check('删空后空态文案为初始文案', (await page.locator('#empty-hint').textContent()) === '暂无待办，添加一条吧～');

// F1~F3 回归
await page.fill('#todo-input', '<b>x</b>'); await page.press('#todo-input', 'Enter');
check('[回归]XSS 项纯文本', (await page.locator('.todo-item__text').last().textContent()) === '<b>x</b>');
check('[回归]XSS 未注入 b', await page.locator('.todo-item__text b').count() === 0);
await page.fill('#todo-input', '   '); await page.press('#todo-input', 'Enter');
check('[回归]纯空格不添加', await page.locator('.todo-item').count() === 1);
await page.locator('.todo-item').first().locator('.todo-item__check').check();
const deco = await page.locator('.todo-item__text').first().evaluate(el => getComputedStyle(el).textDecorationLine);
check('[回归]完成项删除线正常', deco.includes('line-through'), deco);

check('控制台无 error', consoleErrors.length === 0, consoleErrors.join(' | '));
check('无未捕获页面异常', pageErrors.length === 0, pageErrors.join(' | '));

await browser.close();
console.log('\n===== F4 自动化测试结果 =====');
console.log(results.join('\n'));
console.log('\n通过 ' + passed + ' / 失败 ' + failed);
process.exit(failed > 0 ? 1 : 0);
