export function node(tag, options = {}, children = []) {
  const element = document.createElement(tag);
  if (options.id) element.id = options.id;
  if (options.className) element.className = options.className;
  if (options.text !== undefined) element.textContent = options.text;
  if (options.title) element.title = options.title;
  for (const [name, value] of Object.entries(options.attrs || {})) {
    element.setAttribute(name, value);
  }
  element.append(...children);
  return element;
}

export function button(id, text, title = '') {
  return node('button', {
    id,
    text,
    title,
    attrs: { type: 'button' }
  });
}

export function labeled(label, control) {
  return node('label', { className: 'field', attrs: { for: control.id } }, [
    node('span', { className: 'field-label', text: label }),
    control
  ]);
}

export function region(id, title, children, className = 'card') {
  const titleId = id + '-label';
  return node('section', { id, className, attrs: { 'aria-labelledby': titleId } }, [
    node('h2', { id: titleId, text: title }),
    ...children
  ]);
}

export function select(id, options) {
  return node('select', { id }, options.map(([value, text]) =>
    node('option', { text, attrs: { value } })));
}

export function toolbar(...children) {
  return node('div', { className: 'toolbar' }, children);
}

export function note(id, text = '') {
  return node('p', { id, className: 'note', text });
}

export function list(id, className = 'result-list') {
  return node('ol', { id, className });
}

export function replaceList(element, values, toNode, emptyText) {
  if (values.length === 0) {
    element.replaceChildren(node('li', { className: 'empty', text: emptyText }));
    return;
  }
  const rows = document.createDocumentFragment();
  for (const [index, value] of values.entries()) rows.append(toNode(value, index));
  element.replaceChildren(rows);
}

export function ensure(id, root = document) {
  const element = root.querySelector('#' + id);
  if (!element) throw new Error('工作台控件不存在 ' + id);
  return element;
}

export function setPressed(element, value) {
  element.setAttribute('aria-pressed', String(value));
}

export function show(element, visible) {
  element.hidden = !visible;
}

export function sizeLabel(value, unit) {
  const number = Intl.NumberFormat('zh-Hans', { maximumFractionDigits: 1 }).format(value);
  return number + (unit ? ' ' + unit : '');
}

export function emptyAction(element, message) {
  element.textContent = message;
  return false;
}
