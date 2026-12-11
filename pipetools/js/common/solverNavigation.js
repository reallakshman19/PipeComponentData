export function renderSolverLinks(label, items) {
  return `<nav class="solver-links" aria-label="${label}">${items.map(([id, text]) => solverLink(id, text)).join('')}</nav>`;
}

export function solverLink(id, text, className = '') {
  return `<a class="${className}" href="#${id}" data-solver-target="${id}">${text}</a>`;
}

export function focusSolverTarget(root, id) {
  const target = root?.querySelector(`#${CSS.escape(id)}`);
  if (!target) return;
  for (let disclosure = target.closest('details'); disclosure; disclosure = disclosure.parentElement?.closest('details')) {
    disclosure.open = true;
  }
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'start' });
}

export function bindSolverLinks(root, stage = root) {
  for (const link of root.querySelectorAll('[data-solver-target]')) {
    link.addEventListener('click', event => {
      event.preventDefault();
      focusSolverTarget(stage, link.dataset.solverTarget);
    });
  }
}

export function revealNewEditor(root) {
  const type = root.dataset.newSolverEditor;
  if (!type) return;
  delete root.dataset.newSolverEditor;
  const editor = Array.from(root.querySelectorAll(`details[${type}]`)).at(-1);
  if (!editor) return;
  editor.open = true;
  const summary = editor.querySelector('summary');
  summary?.focus({ preventScroll: true });
  summary?.scrollIntoView({ block: 'nearest' });
}
