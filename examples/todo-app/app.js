// 待办事项 SPA —— F1 添加 + F2 完成切换 + F3 删除 + F4 筛选/计数 + F5 持久化
// 状态集中管理，渲染基于状态重绘；数据变更后写入 localStorage，启动时容错读取。
(function () {
  'use strict';

  /** @typedef {{ id: string, text: string, done: boolean }} Todo */
  /** @typedef {'all' | 'active' | 'done'} Filter */

  const STORAGE_KEY = 'todo-app:todos';

  /** @type {Todo[]} */
  let todos = [];

  /** @type {Filter} 当前筛选视图，仅影响显示、不改数据 */
  let currentFilter = 'all';

  // DOM 引用
  const form = document.getElementById('todo-form');
  const input = document.getElementById('todo-input');
  const list = document.getElementById('todo-list');
  const emptyHint = document.getElementById('empty-hint');
  const filters = document.getElementById('filters');
  const countEl = document.getElementById('count');

  // 生成唯一 id（时间戳 + 随机，足够前端单机使用）
  function genId() {
    return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  }

  // 把当前 todos 写入 localStorage。包 try/catch 兼顾隐私模式 / 配额超限等写入异常。
  function save() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(todos));
    } catch (err) {
      // 存储不可用不应阻断使用，内存中的 todos 仍可正常工作
      console.warn('待办保存失败，可能是存储不可用：', err);
    }
  }

  // 从 localStorage 读取并校验。损坏 / 缺失 / 格式非法一律回退空列表，绝不抛错。
  function load() {
    let raw;
    try {
      raw = localStorage.getItem(STORAGE_KEY);
    } catch (err) {
      console.warn('待办读取失败，可能是存储不可用：', err);
      return [];
    }
    if (!raw) return []; // 缺失：首次访问或被清空

    let parsed;
    try {
      parsed = JSON.parse(raw);
    } catch (err) {
      // 损坏：JSON 解析失败，回退空列表而非崩溃
      console.warn('待办数据已损坏，已回退为空列表：', err);
      return [];
    }
    if (!Array.isArray(parsed)) return []; // 顶层不是数组：格式非法

    // 逐项校验形状，过滤掉字段缺失 / 类型不对的脏数据
    return parsed
      .filter(
        (t) =>
          t &&
          typeof t === 'object' &&
          typeof t.id === 'string' &&
          typeof t.text === 'string' &&
          typeof t.done === 'boolean'
      )
      .map((t) => ({ id: t.id, text: t.text, done: t.done }));
  }

  // 新增一条待办；空内容（含纯空格）不予添加
  function addTodo(rawText) {
    const text = rawText.trim();
    if (!text) return false;
    todos.push({ id: genId(), text, done: false });
    save();
    return true;
  }

  // 切换指定待办的完成状态
  function toggleTodo(id) {
    const todo = todos.find((t) => t.id === id);
    if (todo) {
      todo.done = !todo.done;
      save();
    }
  }

  // 删除指定待办
  function removeTodo(id) {
    todos = todos.filter((t) => t.id !== id);
    save();
  }

  // 按当前筛选返回应显示的待办（不改动 todos 本身）
  function getVisibleTodos() {
    switch (currentFilter) {
      case 'active':
        return todos.filter((t) => !t.done);
      case 'done':
        return todos.filter((t) => t.done);
      default:
        return todos.slice();
    }
  }

  // 创建单条待办的 DOM 节点。用户输入一律走 textContent，杜绝 XSS。
  function createItemEl(todo) {
    const li = document.createElement('li');
    li.className = 'todo-item' + (todo.done ? ' todo-item--done' : '');
    li.dataset.id = todo.id;

    const checkbox = document.createElement('input');
    checkbox.type = 'checkbox';
    checkbox.className = 'todo-item__check';
    checkbox.checked = todo.done;
    checkbox.setAttribute('aria-label', '切换完成状态');

    const span = document.createElement('span');
    span.className = 'todo-item__text';
    span.textContent = todo.text; // 防 XSS：绝不拼 innerHTML

    const delBtn = document.createElement('button');
    delBtn.type = 'button';
    delBtn.className = 'todo-item__del';
    delBtn.textContent = '删除';
    delBtn.setAttribute('aria-label', '删除该待办');

    li.appendChild(checkbox);
    li.appendChild(span);
    li.appendChild(delBtn);
    return li;
  }

  // 同步筛选按钮的高亮与 aria-pressed
  function renderFilters() {
    filters.querySelectorAll('.filter-btn').forEach((btn) => {
      const active = btn.dataset.filter === currentFilter;
      btn.classList.toggle('filter-btn--active', active);
      btn.setAttribute('aria-pressed', String(active));
    });
  }

  // 更新计数文案：剩余未完成数（用 textContent，无 XSS 风险）
  function renderCount() {
    const remaining = todos.filter((t) => !t.done).length;
    countEl.textContent = todos.length === 0 ? '' : `剩余 ${remaining} 项未完成`;
  }

  // 空态文案：区分"完全没有待办"与"当前筛选下没有匹配项"
  function emptyMessage() {
    if (todos.length === 0) return '暂无待办，添加一条吧～';
    if (currentFilter === 'active') return '没有未完成的待办 🎉';
    if (currentFilter === 'done') return '还没有已完成的待办';
    return '';
  }

  // 基于当前状态 + 筛选重绘列表
  function render() {
    const visible = getVisibleTodos();

    list.replaceChildren();
    const frag = document.createDocumentFragment();
    visible.forEach((todo) => frag.appendChild(createItemEl(todo)));
    list.appendChild(frag);

    emptyHint.textContent = emptyMessage();
    emptyHint.classList.toggle('empty-hint--hidden', visible.length > 0);

    renderFilters();
    renderCount();
  }

  // 提交处理：按钮点击与回车都会触发 form 的 submit
  function handleSubmit(event) {
    event.preventDefault();
    if (addTodo(input.value)) {
      input.value = '';
      render();
    }
    input.focus();
  }

  // 列表交互（事件委托）：勾选 checkbox 切换完成状态
  function handleListChange(event) {
    const target = event.target;
    if (target.matches('.todo-item__check')) {
      const li = target.closest('.todo-item');
      if (li) {
        toggleTodo(li.dataset.id);
        render();
      }
    }
  }

  // 列表交互（事件委托）：点击删除按钮移除该项
  function handleListClick(event) {
    const target = event.target;
    if (target.matches('.todo-item__del')) {
      const li = target.closest('.todo-item');
      if (li) {
        removeTodo(li.dataset.id);
        render();
      }
    }
  }

  // 筛选交互（事件委托）：点击筛选按钮切换视图
  function handleFilterClick(event) {
    const btn = event.target.closest('.filter-btn');
    if (!btn || !filters.contains(btn)) return;
    const next = btn.dataset.filter;
    if (next && next !== currentFilter) {
      currentFilter = next;
      render();
    }
  }

  form.addEventListener('submit', handleSubmit);
  list.addEventListener('change', handleListChange);
  list.addEventListener('click', handleListClick);
  filters.addEventListener('click', handleFilterClick);

  // 启动：从 localStorage 恢复数据（含容错），再首次渲染
  todos = load();
  render();
})();
