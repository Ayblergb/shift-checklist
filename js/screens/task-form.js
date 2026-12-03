// Screen 08 · Add or edit task popup (spec rules R08.1–R08.5)
import { S, put } from '../db.js';
import { getClient, getTask, activeCategories, activeTasks } from '../model.js';
import { toast, confirmDiscard } from '../ui.js';
import { uid } from '../util.js';
import { sentence } from '../notegen.js';

const MAX_TASKS = 50;
const PRON = { he: 'his', she: 'her', they: 'their' };

export default (props, ctx) => {
  const { $h, $f7route, $f7, $el, $update, $onMounted } = ctx;
  const clientId = $f7route.params.id;
  const q = $f7route.query || {};
  const editing = q.taskId ? getTask(q.taskId) : null;
  const client = getClient(clientId);
  const cats = activeCategories(clientId);

  const f = editing
    ? { name: editing.name, categoryId: editing.categoryId, who: !!editing.asks.who, prompts: !!editing.asks.prompts, time: !!editing.asks.time, phrase: editing.notePhrase || '', phraseEdited: !!editing.phraseEdited, noun: editing.noteNoun || editing.name, nounEdited: !!editing.nounEdited, newCat: '' }
    : { name: '', categoryId: q.cat || (cats[0] && cats[0].id) || '', who: true, prompts: true, time: true, phrase: '', phraseEdited: false, noun: '', nounEdited: false, newCat: cats.length ? '' : 'General' };
  const initial = JSON.stringify(f);
  const dirty = () => JSON.stringify(f) !== initial;

  const autoPhrase = () => (f.name.trim() ? `completed ${f.name.trim()}` : '');
  const phrase = () => (f.phraseEdited ? f.phrase : autoPhrase());
  const noun = () => (f.nounEdited ? f.noun : f.name.trim());
  const atLimit = !editing && activeTasks(clientId).length >= MAX_TASKS;
  const duplicate = () => {
    const n = f.name.trim().toLowerCase();
    return n && S.tasks.some((t) => !t.deleted && t.clientId === clientId && t.categoryId === f.categoryId && t.name.toLowerCase() === n && (!editing || t.id !== editing.id));
  };
  const ok = () => f.name.trim().length > 0 && phrase().trim().length > 0 && !atLimit && (f.categoryId || f.newCat.trim());

  let popup = null;
  $onMounted(() => { popup = $f7.popup.get($el.value); });
  const close = () => { if (popup) popup.close(); else $f7.popup.close(); };
  const cancel = async () => { if (dirty() && !(await confirmDiscard())) return; close(); };

  const save = async () => {
    if (!ok()) return;
    let categoryId = f.categoryId;
    if (!categoryId) {
      categoryId = uid();
      await put('categories', { id: categoryId, clientId, name: f.newCat.trim().slice(0, 40), order: 0, deleted: false });
    }
    const data = {
      name: f.name.trim().slice(0, 40),
      categoryId,
      asks: { who: f.who, prompts: f.prompts, time: f.time },
      notePhrase: phrase().trim().slice(0, 60),
      phraseEdited: f.phraseEdited,
      noteNoun: (noun().trim() || f.name.trim()).slice(0, 60),
      nounEdited: f.nounEdited,
    };
    if (editing) {
      const moved = editing.categoryId !== categoryId;
      const order = moved ? nextOrder(categoryId) : editing.order;
      await put('tasks', { ...editing, ...data, order });
      toast('Task saved');
    } else {
      await put('tasks', { id: uid(), clientId, ...data, order: nextOrder(categoryId), deleted: false });
      toast('Task added');
    }
    close();
  };
  function nextOrder(catId) {
    const all = S.tasks.filter((t) => t.clientId === clientId);
    const inCat = all.filter((t) => t.categoryId === catId);
    if (inCat.length) return Math.max(...inCat.map((t) => t.order ?? 0)) + 0.5;
    return all.length ? Math.max(...all.map((t) => t.order ?? 0)) + 1 : 0;
  }

  const onName = (e) => { f.name = e.target.value; $update(); };
  const onPhrase = (e) => { f.phrase = e.target.value; f.phraseEdited = true; $update(); };
  const onNoun = (e) => { f.noun = e.target.value; f.nounEdited = true; $update(); };
  const onCat = (e) => { f.categoryId = e.target.value; $update(); };
  const onNewCat = (e) => { f.newCat = e.target.value; $update(); };
  const tog = (k) => () => { f[k] = !f[k]; $update(); };
  const resetPhrase = () => { f.phraseEdited = false; f.phrase = ''; f.nounEdited = false; f.noun = ''; $update(); };

  return () => {
    const first = client ? client.firstName : 'They';
    const ph = phrase();
    const nn = noun() || 'This task';
    const prevDone = ph ? sentence(first, { noun: nn, phrase: ph, entry: { outcome: 'done', who: f.who ? 'independent' : null, prompts: 0 } }, false) : '';
    const prevNot = sentence(first, { noun: nn, phrase: ph, entry: { outcome: 'not_done', reason: '' } }, false);
    const catName = (cats.find((c) => c.id === f.categoryId) || {}).name || '';
    const pron = PRON[(client && client.pronoun) || 'they'];

    return $h`
<div class="popup task-form">
  <div class="view">
    <div class="page">
      <div class="navbar">
        <div class="navbar-bg"></div>
        <div class="navbar-inner">
          <div class="left"><a class="link" @click=${cancel}>Cancel</a></div>
          <div class="title">${editing ? 'Edit Task' : 'New Task'}</div>
          <div class="right"><a class="link ${ok() ? '' : 'disabled'}" style="font-weight:600" @click=${save}>${editing ? 'Save' : 'Add'}</a></div>
        </div>
      </div>
      <div class="page-content">
        ${atLimit ? $h`<div class="banner warn"><div>${first} already has ${MAX_TASKS} tasks, the most a client can have. Delete one to add another.</div></div>` : ''}
        <div class="list list-strong inset list-dividers" style="margin-top:20px">
          <ul>
            <li class="item-content item-input item-input-inline">
              <div class="item-inner">
                <div class="item-title item-label">Name</div>
                <div class="item-input-wrap"><input type="text" maxlength="40" placeholder="e.g. Take medication" value=${f.name} @input=${onName} autocomplete="off" /></div>
              </div>
            </li>
            ${cats.length ? $h`
              <li class="item-content inline-pick">
                <div class="item-inner">
                  <div class="item-title">Category</div>
                  <div class="item-after val">${catName} ›</div>
                </div>
                <select @change=${onCat} aria-label="Category">
                  ${cats.map((c) => $h`<option value=${c.id} selected=${c.id === f.categoryId}>${c.name}</option>`)}
                </select>
              </li>` : $h`
              <li class="item-content item-input item-input-inline">
                <div class="item-inner">
                  <div class="item-title item-label">Category</div>
                  <div class="item-input-wrap"><input type="text" maxlength="40" value=${f.newCat} @input=${onNewCat} placeholder="New category" /></div>
                </div>
              </li>`}
          </ul>
        </div>
        ${duplicate() ? $h`<div class="hint warn">There's already a task with this name in ${catName}.</div>` : ''}

        <div class="block-title">What to record</div>
        <div class="list list-strong inset list-dividers">
          <ul>
            ${[['who', 'Who did it'], ['prompts', 'Number of prompts'], ['time', 'Time done']].map(([k, l]) => $h`
              <li class="item-content">
                <div class="item-inner">
                  <div class="item-title">${l}</div>
                  <div class="item-after">
                    <label class="toggle"><input type="checkbox" checked=${f[k]} @change=${tog(k)} aria-label=${l} /><span class="toggle-icon"></span></label>
                  </div>
                </div>
              </li>`)}
          </ul>
        </div>
        <div class="footnote" style="padding-top:0">Every task can be marked Done or Not done. These switches add the extra questions.</div>

        <div class="block-title">In the case note</div>
        <div class="list list-strong inset list-dividers">
          <ul>
            <li class="item-content item-input">
              <div class="item-inner">
                <div class="item-title item-label">After “${first}”</div>
                <div class="item-input-wrap"><input type="text" maxlength="60" placeholder=${`e.g. brushed ${pron} teeth`} value=${ph} @input=${onPhrase} autocomplete="off" /></div>
              </div>
            </li>
            <li class="item-content item-input">
              <div class="item-inner">
                <div class="item-title item-label">When not done, or done by the worker</div>
                <div class="item-input-wrap"><input type="text" maxlength="60" placeholder="e.g. Brushing teeth" value=${noun()} @input=${onNoun} autocomplete="off" /></div>
              </div>
            </li>
          </ul>
        </div>
        <div class="preview" aria-live="polite">
          <small>Preview</small>
          ${prevDone || `${first} …`}<br />${prevNot}
        </div>
        <div class="footnote">Write it in the past tense, as it reads after the client's name.${f.phraseEdited || f.nounEdited ? $h`<span> <a class="link" @click=${resetPhrase}>Reset to automatic</a></span>` : ''}</div>
        <div style="height:32px"></div>
      </div>
    </div>
  </div>
</div>`;
  };
};
