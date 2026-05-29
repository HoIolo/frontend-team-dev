// 整体回归：F1~F5 端到端主流程 + 5 功能叠加无串扰验证
// 一条完整用户旅程贯穿：添加 → 完成 → 三视图筛选 → 删除 → 刷新恢复 → 计数器始终准确。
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
const ctx = await browser.newContext(); // 全新 context：localStorage 天然为空
const page = await ctx.newPage();
const errors = [], warns = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); if (m.type() === 'warning') warns.push(m.text()); });
page.on('pageerror', e => errors.push('PAGEERROR:' + e.message));
await page.goto(pageUrl);

const texts = () => page.locator('.todo-item__text').allTextContents();
const count = () => page.locator('#count').textContent();
const btn = (f) => page.locator('.filter-btn[data-filter="' + f + '"]');
const itemCount = () => page.locator('.todo-item').count();

// ===== 阶段1：初始空态（F1）=====
check('初始空态：列表为空', await itemCount() === 0);
check('初始空态：提示文案', (await page.locator('#empty-hint').textContent()) === '暂无待办，添加一条吧～');
check('初始空态：计数器为空', (await count()) === '');

// ===== 阶段2：添加多条（F1，含按钮+回车+XSS+特殊字符）=====
await page.fill('#todo-input', '买菜'); await page.click('.todo-form__btn');     // 按钮
await page.fill('#todo-input', '写代码'); await page.press('#todo-input', 'Enter'); // 回车
await page.fill('#todo-input', '   '); await page.press('#todo-input', 'Enter');    // 空格(不加)
await page.fill('#todo-input', '<img src=x onerror=alert(1)>'); await page.press('#todo-input', 'Enter'); // XSS
await page.fill('#todo-input', '健身 & 跑步'); await page.press('#todo-input', 'Enter'); // 特殊字符
check('添加后共 4 条（空格被拦）', await itemCount() === 4);
check('内容与顺序正确', JSON.stringify(await texts()) === JSON.stringify(['买菜','写代码','<img src=x onerror=alert(1)>','健身 & 跑步']));
check('XSS 项未注入 img', await page.locator('.todo-list img').count() === 0);
check('计数器 剩余 4 项', (await count()) === '剩余 4 项未完成');

// ===== 阶段3：完成几条（F2）=====
await page.locator('.todo-item').nth(0).locator('.todo-item__check').check(); // 买菜 done
await page.locator('.todo-item').nth(2).locator('.todo-item__check').check(); // XSS项 done
check('完成 2 条后计数器 剩余 2 项', (await count()) === '剩余 2 项未完成', await count());
check('买菜 有删除线 class', (await page.locator('.todo-item').nth(0).getAttribute('class')).includes('todo-item--done'));
const deco = await page.locator('.todo-item').nth(0).locator('.todo-item__text').evaluate(el => getComputedStyle(el).textDecorationLine);
check('买菜 删除线计算样式生效', deco.includes('line-through'), deco);
await page.screenshot({ path: path.join(shotDir, 'reg-01-all-mixed.png') });

// ===== 阶段4：三视图筛选（F4）=====
await btn('active').click();
check('[未完成视图] 显示 2 条', await itemCount() === 2);
check('[未完成视图] 内容为 写代码,健身&跑步', JSON.stringify(await texts()) === JSON.stringify(['写代码','健身 & 跑步']));
await btn('done').click();
check('[已完成视图] 显示 2 条', await itemCount() === 2);
check('[已完成视图] 内容为 买菜,XSS项', JSON.stringify(await texts()) === JSON.stringify(['买菜','<img src=x onerror=alert(1)>']));
check('[已完成视图] 计数器不受筛选影响（剩余2）', (await count()) === '剩余 2 项未完成');
await page.screenshot({ path: path.join(shotDir, 'reg-02-done-filter.png') });
await btn('all').click();
check('[切回全部] 数据未丢，仍 4 条', await itemCount() === 4);

// ===== 阶段5：跨功能叠加——在筛选视图下删除（F3+F4）=====
await btn('active').click(); // 未完成: 写代码, 健身&跑步
await page.locator('.todo-item').nth(0).locator('.todo-item__del').click(); // 删 写代码
check('[未完成视图删除] 剩 1 条', await itemCount() === 1);
check('[未完成视图删除] 剩 健身&跑步', JSON.stringify(await texts()) === JSON.stringify(['健身 & 跑步']));
check('[删除后] 计数器 剩余 1 项', (await count()) === '剩余 1 项未完成', await count());
await btn('all').click();
check('[切回全部] 删除生效，共 3 条', await itemCount() === 3);
check('[切回全部] 内容为 买菜,XSS项,健身&跑步', JSON.stringify(await texts()) === JSON.stringify(['买菜','<img src=x onerror=alert(1)>','健身 & 跑步']));

// ===== 阶段6：持久化全链路——刷新恢复（F5），验证 F1~F4 状态全部保留 =====
const beforeReload = {
  texts: await texts(),
  count: await count(),
  doneClasses: await page.locator('.todo-item').evaluateAll(els => els.map(e => e.className.includes('todo-item--done'))),
};
await page.reload();
check('[刷新] 数据恢复 3 条', await itemCount() === 3);
check('[刷新] 内容顺序完全一致', JSON.stringify(await texts()) === JSON.stringify(beforeReload.texts));
check('[刷新] 完成态完全一致', JSON.stringify(await page.locator('.todo-item').evaluateAll(els => els.map(e => e.className.includes('todo-item--done')))) === JSON.stringify(beforeReload.doneClasses));
check('[刷新] 计数器一致（剩余1）', (await count()) === beforeReload.count);
check('[刷新] 买菜 checkbox 仍勾选', await page.locator('.todo-item').nth(0).locator('.todo-item__check').isChecked());
check('[刷新] XSS 项仍纯文本', (await page.locator('.todo-item').nth(1).locator('.todo-item__text').textContent()) === '<img src=x onerror=alert(1)>');
check('[刷新] XSS 项刷新后仍未注入 img', await page.locator('.todo-list img').count() === 0);
check('[刷新] 筛选状态重置为全部（合理，筛选态不持久）', await page.locator('.filter-btn--active').getAttribute('data-filter') === 'all');

// ===== 阶段7：刷新后继续操作，持久化继续生效（无串扰）=====
await page.fill('#todo-input', '刷新后新增'); await page.press('#todo-input', 'Enter');
check('刷新后可继续添加', await itemCount() === 4);
check('刷新后计数器 剩余 2 项', (await count()) === '剩余 2 项未完成', await count());
// 再刷一次确认新增也被持久化
await page.reload();
check('二次刷新：新增项也持久化（仍 4 条）', await itemCount() === 4);
check('二次刷新：内容含 刷新后新增', (await texts()).includes('刷新后新增'));

// ===== 阶段8：全部完成 → active 空态文案（F2+F4 叠加）=====
const allNow = await texts();
for (let i = 0; i < allNow.length; i++) {
  const cb = page.locator('.todo-item').nth(i).locator('.todo-item__check');
  if (!(await cb.isChecked())) await cb.check();
}
check('全部完成后计数器 剩余 0 项', (await count()) === '剩余 0 项未完成', await count());
await btn('active').click();
check('[未完成空] 文案正确', (await page.locator('#empty-hint').textContent()) === '没有未完成的待办 🎉');
await page.screenshot({ path: path.join(shotDir, 'reg-03-active-empty.png') });

// ===== 阶段9：全部删空 → 回到初始（F3+F5），并确认 localStorage 同步为空数组 =====
await btn('all').click();
let left = await itemCount();
while (left > 0) { await page.locator('.todo-item').first().locator('.todo-item__del').click(); left = await itemCount(); }
check('全删空：列表为空', await itemCount() === 0);
check('全删空：空态回到初始文案', (await page.locator('#empty-hint').textContent()) === '暂无待办，添加一条吧～');
check('全删空：计数器清空', (await count()) === '');
const finalStore = await page.evaluate(k => localStorage.getItem(k), KEY);
check('全删空：localStorage 同步为 []', finalStore === '[]', String(finalStore));
// 删空后刷新仍为空（持久化一致）
await page.reload();
check('删空后刷新仍为空', await itemCount() === 0);

// ===== 全局健康检查 =====
check('全程控制台无 error', errors.length === 0, errors.join(' | '));
check('全程无未捕获页面异常', errors.filter(e => e.startsWith('PAGEERROR')).length === 0);

// 响应式：移动视口下主结构不破版
await page.setViewportSize({ width: 375, height: 700 });
await page.fill('#todo-input', '移动端项'); await page.press('#todo-input', 'Enter');
check('[移动端] 添加正常', await itemCount() === 1);
const toolbarWraps = await page.locator('.toolbar').evaluate(el => el.scrollWidth <= el.clientWidth + 1);
check('[移动端] toolbar 不溢出', toolbarWraps);
await page.screenshot({ path: path.join(shotDir, 'reg-04-mobile.png') });

await browser.close();
console.log('\n===== 整体回归测试结果 =====');
console.log(results.join('\n'));
console.log('\n通过 ' + passed + ' / 失败 ' + failed);
if (warns.length) console.log('（提示：捕获到 ' + warns.length + ' 条 console.warn，属容错路径正常输出，非 error）');
process.exit(failed > 0 ? 1 : 0);
