import {validate} from '/validate.js';
import {downloadPage} from './offline.js';
import {confirm, date, download, esc, icon, toast} from './ui.js';

const stamp = () => new Date().toISOString().slice(0,10);

export function renderHistory(root,ui) {
  const pane = document.createElement('section');
  pane.className = 'ops-page';
  root.replaceChildren(pane);
  const {history,updatedAt,publishedAt,published,draft} = ui.state;
  const pending = JSON.stringify(draft)!==JSON.stringify(published);
  pane.innerHTML = `
    <section class="card pad ops-intro">
      <div><h2>Current draft <span class="badge ${pending?'':'green'}">${pending?'Unpublished changes':'Up to date'}</span></h2>
      <p class="hint">${updatedAt?'Last saved '+esc(date(updatedAt)):'Your draft matches the original page.'}</p></div>
      <div class="toolbar"><button class="btn" data-preview>${icon('eye')} Preview draft</button>
        <button class="btn" data-discard ${pending?'':'disabled'}>Discard draft</button>
      </div>
    </section>
    <section class="card">
      <div class="card-title"><h2>Published versions</h2></div>
      <div class="ops-version"><div><b>${esc(date(publishedAt))}</b><small>Current local page</small></div>
        <a class="btn" href="/" target="_blank" rel="noopener">View page ${icon('link')}</a></div>
      ${history.map((item,i)=>`<div class="ops-version">
        <div><b>${esc(date(item.at))}</b><small>${i===0?'Previous version':(i+1)+' versions ago'}</small></div>
        <button class="btn" data-restore="${i}">${icon('history')} Restore to draft</button></div>`).join('')}
      <p class="hint ops-caption">Up to 10 earlier versions are kept on this computer. Restoring a version replaces the draft. Publish to update the local page.</p>
    </section>
    <section class="card pad ops-intro">
      <div><h2>Offline landing page</h2><p class="hint">Download the published page with photos and fonts in one HTML file. Enquiries stay in preview mode.</p></div>
      <button class="btn" data-offline>${icon('download')} Download HTML</button>
    </section>
    <section class="card pad ops-intro">
      <div><h2>Page backup</h2><p class="hint">The JSON file includes draft settings and product data. It references images by path and excludes image files and enquiries.</p></div>
      <div class="toolbar">
        <button class="btn" data-export>${icon('download')} Export JSON</button>
        <button class="btn" data-import>${icon('upload')} Import JSON</button>
        <input type="file" accept=".json,application/json" hidden>
      </div>
    </section>`;
  const get = selector => pane.querySelector(selector);
  get('[data-preview]').onclick = () => ui.preview();
  get('[data-offline]').onclick = async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try { await downloadPage() }
    catch (error) { toast(error.message,true) }
    finally { button.disabled = false }
  };
  get('[data-discard]').onclick = async () => {
    if (await confirm('Discard your draft?', 'All unpublished changes will be replaced with the current local page.', 'Discard draft')) await ui.version('discard',{});
  };
  pane.querySelectorAll('[data-restore]').forEach(button => button.onclick = async () => {
    const version = history[Number(button.dataset.restore)];
    if (await confirm('Restore this version?', 'Replace your draft with the version from '+date(version.at)+'? The published page stays unchanged.', 'Restore to draft')) {
      await ui.version('restore',{id:version.id});
    }
  });
  get('[data-export]').onclick = () => download('hoora-page-'+stamp()+'.json',JSON.stringify(draft,null,2)+'\n','application/json');
  const file = get('input');
  get('[data-import]').onclick = () => file.click();
  file.onchange = async () => {
    const selected = file.files[0];
    file.value = '';
    if (!selected) return;
    try {
      if (selected.size>4*1024*1024) throw new Error('Choose a page backup under 4 MB.');
      const incoming = JSON.parse((await selected.text()).replace(/^\uFEFF/,''));
      const errors = validate(incoming);
      if (errors.length) throw new Error(errors[0]);
      if (!pane.isConnected || !await confirm('Replace your draft?', 'Import '+incoming.products.length+' products and all page settings from '+selected.name+'? Images must already exist on this computer. The published page stays unchanged.', 'Import draft')) return;
      if (await ui.save(incoming) && pane.isConnected) renderHistory(root,ui);
    } catch (e) { toast(e instanceof SyntaxError?'Choose a valid Hoora JSON backup.':e.message,true) }
  };
}
