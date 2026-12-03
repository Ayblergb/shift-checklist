// Screens 06 and 07 · Edit mode and Confirm delete (spec rules R06, R07)
import { S, put, putMany } from '../db.js';
import { getClient, activeCategories, tasksInCategory } from '../model.js';
import { useData, toast, confirmAction, promptText } from '../ui.js';
import { uid, clientName } from '../util.js';

export default (props, ctx) => {
  const { $h, $f7route, $f7router, $el } = ctx;
  useData(ctx);
  const clientId = $f7route.params.id;

  const done = () => $f7router.back();

  const addCategory = async () => {
    const name = await promptText('New category', 'For example: Morning routine, Meals, Community.', '', 'Add', 'Category name');
    if (!name) return;
    const cats = activeCategories(clientId);
    if (cats.some((c) => c.name.toLowerCase() === name.toLowerCase())) { toast('There\'s already a category with this name'); return; }
    await put('categories', { id: uid(), clientId, name: name.slice(0, 40), order: cats.length ? Math.max(...cats.map((c) => c.order)) + 1 : 0, deleted: false });
    toast('Category added');
  };

  const renameCategory = async (cat) => {
    const name = await promptText('Rename category', 'Past shift records keep the old name.', cat.name, 'Save');
    if (!name || name === cat.name) return;
    await put('categories', { ...cat, name: name.slice(0, 40) });
    toast('Category renamed');
  };

  const deleteCategory = async (cat) => {
    const tasks = tasksInCategory(cat.id);
    const label = tasks.length
      ? `Delete “${cat.name}” and its ${tasks.length === 1 ? '1 task' : `${tasks.length} tasks`}? Past shift records keep them.`
      : `Delete “${cat.name}”?`;
    const ok = await confirmAction({ label, button: 'Delete Category' });
    if (!ok) return;
    // Soft delete: hidden from setup and future shifts, kept in past entries and notes.
    await putMany('tasks', tasks.map((t) => ({ ...t, deleted: true })));
    await put('categories', { ...cat, deleted: true });
    toast('Category deleted');
  };

  const deleteTask = async (task) => {
    const ok = await confirmAction({ label: `Delete “${task.name}”? Past shift records keep it.`, button: 'Delete Task' });
    if (!ok) return;
    await put('tasks', { ...task, deleted: true });
    toast('Task deleted');
  };

  const editTask = (task) => $f7router.navigate(`/client/${clientId}/task-form/?taskId=${task.id}`);
  const addTask = (cat) => $f7router.navigate(`/client/${clientId}/task-form/?cat=${cat.id}`);
  const editClient = () => $f7router.navigate(`/add-client/?clientId=${clientId}`);

  // Dragging reorders tasks within and between categories (R06.1).
  const onSort = async () => {
    const ul = $el.value.find('.edit-list ul')[0];
    if (!ul) return;
    let catId = null;
    const changed = [];
    let order = 0;
    Array.from(ul.children).forEach((li) => {
      if (li.dataset.cat) { catId = li.dataset.cat; return; }
      if (li.dataset.task) {
        const t = S.tasks.find((x) => x.id === li.dataset.task);
        if (t && (t.categoryId !== catId || t.order !== order)) changed.push({ ...t, categoryId: catId, order });
        order++;
      }
    });
    if (changed.length) await putMany('tasks', changed);
    $f7router.refreshPage();
  };

  return () => {
    const client = getClient(clientId);
    if (!client) return $h`<div class="page"><div class="page-content"></div></div>`;
    const cats = activeCategories(clientId);
    const rows = [];
    cats.forEach((cat) => {
      const tasks = tasksInCategory(cat.id);
      rows.push($h`
        <li class="cat-row no-sorting" data-cat=${cat.id} key=${'c' + cat.id}>
          <div class="item-content">
            <div class="item-media"><a class="del-hit" @click=${() => deleteCategory(cat)} aria-label=${`Delete category ${cat.name}`}><span class="del-ctl">−</span></a></div>
            <div class="item-inner">
              <div class="item-title cat-name" @click=${() => renameCategory(cat)} role="button" aria-label=${`Rename ${cat.name}`}>${cat.name} ✎</div>
              <div class="item-after">${tasks.length}</div>
            </div>
          </div>
        </li>`);
      tasks.forEach((t) => rows.push($h`
        <li data-task=${t.id} key=${'t' + t.id}>
          <div class="item-content">
            <div class="item-media"><a class="del-hit" @click=${() => deleteTask(t)} aria-label=${`Delete ${t.name}`}><span class="del-ctl">−</span></a></div>
            <div class="item-inner"><div class="item-title" @click=${() => editTask(t)} role="button">${t.name}</div></div>
          </div>
          <div class="sortable-handler" aria-label="Drag to reorder"></div>
        </li>`));
      rows.push($h`
        <li class="no-sorting add-row" key=${'a' + cat.id}>
          <a class="item-content" @click=${() => addTask(cat)}>
            <div class="item-media"><span class="add-ctl">+</span></div>
            <div class="item-inner"><div class="item-title">Add task</div></div>
          </a>
        </li>`);
    });

    return $h`
<div class="page" data-name="edit-tasks">
  <div class="navbar navbar-large">
    <div class="navbar-bg"></div>
    <div class="navbar-inner">
      <div class="title">Edit tasks</div>
      <div class="right"><a class="link" style="font-weight:600" @click=${done}>Done</a></div>
      <div class="title-large"><div class="title-large-text">Edit tasks</div></div>
    </div>
  </div>
  <div class="page-content">
    <div class="list list-strong inset list-dividers" style="margin-top:8px">
      <ul><li><a class="item-link item-content" @click=${editClient}>
        <div class="item-inner"><div class="item-title">Client details</div><div class="item-after">${clientName(client)}</div></div>
      </a></li></ul>
    </div>

    ${cats.length ? $h`
      <div class="list list-strong inset list-dividers sortable sortable-enabled edit-list">
        <ul @sortable:sort=${onSort}>${rows}</ul>
      </div>` : $h`<div class="block"><p class="text-color-gray">No categories yet. Add one to start adding tasks.</p></div>`}

    <div class="list list-strong inset list-dividers" style="margin-top:20px">
      <ul><li><a class="item-content" @click=${addCategory}>
        <div class="item-media"><span class="add-ctl">+</span></div>
        <div class="item-inner"><div class="item-title tint">Add category…</div></div>
      </a></li></ul>
    </div>
    <div class="footnote">Drag the handle to reorder. Changes apply now to tasks not yet recorded today. Past records keep their old names.</div>
    <div style="height:24px"></div>
  </div>
</div>`;
  };
};
