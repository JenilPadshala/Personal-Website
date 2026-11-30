import { localStore, loadLibrary } from './storage.js';
import { initializeTheme } from './theme.js';
import { config } from './config.js';
const $ = selector => document.querySelector(selector);
const icons = {
 lock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
 unlock:'<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 7.5-2M12 15v2"/>',
 eye:'<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
 sparkles:'<path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3Zm7-1v4m-2-2h4"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
 star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-3-5.6 3 1.1-6.2L3 9.6l6.2-.9L12 3Z"/>',
 map:'<path d="m3 5 6-2 6 3 6-2v15l-6 2-6-3-6 2V5Zm6-2v15m6-12v15"/>',
 notebook:'<rect x="5" y="3" width="15" height="18" rx="2"/><path d="M8 3v18M3 7h4m-4 5h4m-4 5h4m5-10h5m-5 4h5"/>',
 code:'<path d="m8 8-4 4 4 4m8-8 4 4-4 4m-3-11-2 14"/>',
 upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 15v5a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-5"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/>',
 folder:'<path d="M3 7V5a2 2 0 0 1 2-2h5l2 3h7a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7Z"/>',
 document:'<path d="M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Zm0 0v6h6M8 13h8m-8 4h5"/>',
 download:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4a1 1 0 0 0 1 1h14a1 1 0 0 0 1-1v-4"/>',
 close:'<path d="m6 6 12 12M6 18 18 6"/>',info:'<circle cx="12" cy="12" r="9"/><path d="M12 11v6m0-10v.01"/>',trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>'
};
const icon = name => `<svg viewBox="0 0 24 24" aria-hidden="true">${icons[name] || icons.document}</svg>`;
document.querySelectorAll('[data-icon]').forEach(el => el.innerHTML = icon(el.dataset.icon));
const escapeHTML = value => String(value).replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const storage = {get(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; } }, set(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch { toast('Your browser could not save this preference.'); } }};
let files = [], collection = 'all', type = 'all', toastTimer, pendingRemoval = null, lastRemoval = null;
let libraryVersion = 0;
initializeTheme();
let stars = new Set(storage.get('vault-stars', []));
const labels = {all:'All files', starred:'Starred', roadmaps:'Roadmaps', notes:'Notes & ideas', playground:'HTML playground', uploads:'Local uploads', notion:'Notion pages'};
function toast(message, undo = false) { $('#toast-message').textContent = message; $('#undo-delete').hidden = !undo; $('#toast').hidden = false; clearTimeout(toastTimer); if (!undo) toastTimer = setTimeout(() => $('#toast').hidden = true, 4000); }
function setUnlocked(unlocked) {
  $('#gate').hidden = unlocked; $('#app').hidden = !unlocked;
  try { if (unlocked) sessionStorage.setItem('vault-unlocked', 'yes'); else sessionStorage.removeItem('vault-unlocked'); } catch {}
  if (unlocked) { $('#search').focus({preventScroll:true}); } else { $('#password').value = ''; $('#password').focus({preventScroll:true}); }
}
$('#unlock-form').addEventListener('submit', event => {event.preventDefault(); if ($('#password').value === config.password) { $('#login-error').textContent = ''; setUnlocked(true); } else { $('#login-error').textContent = 'Not quite. Try again — or take a little hint.'; $('#password').setAttribute('aria-invalid','true'); $('#password').select(); }});
$('#password').addEventListener('input', () => { $('#password').removeAttribute('aria-invalid'); $('#login-error').textContent = ''; });
$('#password').setAttribute('aria-describedby','login-error');
$('#hint-button').onclick = () => { $('#hint').textContent = config.hint; $('#hint').hidden = !$('#hint').hidden; $('#hint-button').setAttribute('aria-expanded', String(!$('#hint').hidden)); };
$('#toggle-password').onclick = () => { const show = $('#password').type === 'password'; $('#password').type = show ? 'text' : 'password'; $('#toggle-password').setAttribute('aria-label', show ? 'Hide password' : 'Show password'); };
$('#lock-button').onclick = $('#mobile-lock').onclick = () => setUnlocked(false);
try { if (sessionStorage.getItem('vault-unlocked') === 'yes') setUnlocked(true); } catch {}
function render() {
 const query = $('#search').value.trim().toLowerCase();
 let visible = files.filter(file => (collection === 'all' || (collection === 'starred' ? stars.has(file.id) : file.collection === collection)) && (type === 'all' || file.type === type) && `${file.title} ${file.description} ${file.name} ${file.collection}`.toLowerCase().includes(query));
 const order = $('#sort').value;
 if (order !== 'default') visible.sort((a,b) => a.title.localeCompare(b.title) * (order === 'za' ? -1 : 1));
 else { const rank = {roadmaps:0,notes:1,playground:2,notion:3,uploads:4}; visible.sort((a,b) => (rank[a.collection] ?? 4) - (rank[b.collection] ?? 4)); }
 $('#file-count').textContent = visible.length; $('#nav-count').textContent = files.length; $('#library-total').textContent = `${files.length} items`;
 $('#library-title').firstChild.textContent = collection === 'all' ? 'Your library ' : `${labels[collection] || collection} `;
 $('#breadcrumb-current').textContent = labels[collection] || collection;
 $('#library-description').textContent = collection === 'uploads' ? 'Saved on this browser. Add to content/ to take them everywhere.' : collection === 'notion' ? 'Published pages, saved here. Each opens in a new tab.' : collection === 'starred' ? 'The things you keep coming back to.' : 'A home for roadmaps, notes, and little experiments.';
 $('#empty-state').hidden = visible.length > 0;
 $('#file-grid').innerHTML = visible.map(file => `<article class="file-card"><a class="card-open" href="${escapeHTML(file.type === 'notion' ? file.url : `/view/?id=${encodeURIComponent(file.id)}`)}" target="_blank" rel="noopener noreferrer" aria-label="Open ${escapeHTML(file.title)} in a new tab"><span class="file-icon ${file.type}">${icon(file.type === 'notion' ? 'notebook' : file.type === 'html' ? 'code' : 'document')}</span><h3 title="${escapeHTML(file.title)}">${escapeHTML(file.title)}</h3><p>${escapeHTML(file.description)}</p></a><button class="star-button ${stars.has(file.id) ? 'starred' : ''}" data-star="${escapeHTML(file.id)}" aria-label="${stars.has(file.id) ? 'Unstar' : 'Star'} ${escapeHTML(file.title)}" aria-pressed="${stars.has(file.id)}">${icon('star')}</button><button class="delete-button" data-delete="${escapeHTML(file.id)}" aria-label="Remove ${escapeHTML(file.title)} from collection" title="Remove from collection">${icon('trash')}</button><div class="card-footer"><span class="file-badge ${file.type}">${file.type === 'md' ? 'MARKDOWN' : file.type.toUpperCase()}</span><span class="card-collection">${icon('folder')}${escapeHTML(labels[file.collection] || file.collection)}</span></div></article>`).join('');
 document.querySelectorAll('[data-filter]').forEach(button => {const active = button.dataset.filter === collection; button.classList.toggle('active',active); button.setAttribute('aria-current',active ? 'page' : 'false');});
}
$('#file-grid').onclick = event => {const remove = event.target.closest('[data-delete]'); if (remove) { showRemoval(remove.dataset.delete); return; } const star = event.target.closest('[data-star]'); if (star) { const id = star.dataset.star; stars.has(id) ? stars.delete(id) : stars.add(id); storage.set('vault-stars',[...stars]); render(); const next = [...document.querySelectorAll('[data-star]')].find(el => el.dataset.star === id); next?.focus(); return; }};
document.querySelectorAll('[data-filter]').forEach(button => button.onclick = () => { collection = button.dataset.filter; render(); });
document.querySelectorAll('[data-type]').forEach(button => button.onclick = () => {type = button.dataset.type; document.querySelectorAll('[data-type]').forEach(el => {const active = el === button; el.classList.toggle('active',active); el.setAttribute('aria-pressed',active);}); render();});
$('#search').addEventListener('input',render); $('#sort').onchange = render;
$('#reset-filters').onclick = () => {collection = 'all'; $('#search').value = ''; document.querySelector('[data-type="all"]').click();};

function showRemoval(id) {
 pendingRemoval = files.find(file => file.id === id);
 if (!pendingRemoval) return;
 $('#delete-error').textContent = '';
 const scope = pendingRemoval.type === 'notion'
  ? 'This removes the saved link from this browser’s library. The published Notion page is unchanged.'
  : pendingRemoval.local ? 'This removes the upload from this browser’s library.'
  : 'This hides the file from this browser’s library. The published file stays in your project; remove it from content/ and redeploy to delete it everywhere.';
 $('#delete-description').textContent = `Remove “${pendingRemoval.title}”? ${scope} You can undo this removal.`;
 $('#delete-dialog').showModal(); $('#cancel-delete').focus();
}
$('#close-delete').onclick = $('#cancel-delete').onclick = () => $('#delete-dialog').close();
$('#delete-dialog').addEventListener('close', () => { pendingRemoval = null; });
$('#confirm-delete').onclick = async () => {
 const file = pendingRemoval; if (!file) return;
 $('#confirm-delete').disabled = true;
 try {
  // Tombstones preserve uploaded data for Undo and hide deployed files locally.
  await localStore('put', file.local ? {...file, deleted:true} : {id:file.id, deleted:true});
  libraryVersion++;
  const starred = stars.has(file.id); stars.delete(file.id); storage.set('vault-stars',[...stars]);
  files = files.filter(item => item.id !== file.id);
  lastRemoval = {file, starred};
  $('#delete-dialog').close(); render(); $('#search').focus({preventScroll:true});
  toast('Removed from this browser’s library.', true);
 } catch { $('#delete-error').textContent = 'Could not remove this item. Please try again.'; }
 finally { $('#confirm-delete').disabled = false; }
};
$('#undo-delete').onclick = async () => {
 const removal = lastRemoval; if (!removal) return;
 $('#undo-delete').disabled = true;
 try {
  if (removal.file.local) await localStore('put',removal.file);
  else await localStore('delete',removal.file.id);
  libraryVersion++;
  if (removal.starred) { stars.add(removal.file.id); storage.set('vault-stars',[...stars]); }
  lastRemoval = null; await initialize(); toast('Item restored.');
 } catch { toast('Could not restore this item. Try Undo again.', true); }
 finally { $('#undo-delete').disabled = false; }
};

$('#add-files').onclick = () => {$('#upload-status').textContent = ''; $('#upload-dialog').showModal();};
$('#close-upload').onclick = () => $('#upload-dialog').close();
$('#add-notion').onclick = () => {
 $('#notion-form').reset(); $('#notion-error').textContent = '';
 $('#notion-dialog').showModal(); $('#notion-title').focus();
};
$('#close-notion').onclick = () => $('#notion-dialog').close();
$('#notion-form').addEventListener('submit', async event => {
 event.preventDefault();
 const title = $('#notion-title').value.trim();
 let url;
 try { url = new URL($('#notion-url').value.trim()); } catch { $('#notion-error').textContent = 'Enter a valid published page link.'; return; }
 if (!title) { $('#notion-error').textContent = 'Give your page a title.'; $('#notion-title').focus(); return; }
 if (url.protocol !== 'https:' || url.username || url.password) { $('#notion-error').textContent = 'Use an HTTPS link to your published Notion page.'; return; }
 $('#save-notion').disabled = true;
 try {
  const entry = {id:crypto.randomUUID(),title,name:title,description:url.hostname,type:'notion',collection:'notion',url:url.href,local:true};
  await localStore('put',entry);
  files = files.filter(file => file.id !== entry.id); files.unshift(entry);
  collection='notion'; $('#search').value=''; document.querySelector('[data-type="all"]').click();
  $('#notion-dialog').close(); toast('Notion page saved in this browser.');
 } catch { $('#notion-error').textContent = 'Could not save this page. Browser storage may be unavailable or full.'; }
 finally { $('#save-notion').disabled = false; }
});

async function upload(selected) {
 let added = 0; const errors = [];
 $('#file-input').disabled = true;
 for (const file of selected) {
   if (!/\.(md|html?|pdf)$/i.test(file.name)) {errors.push(`${file.name}: use .md, .html, or .pdf files.`); continue;}
   if (file.size > 25 * 1024 * 1024) {errors.push(`${file.name}: exceeds 25 MB.`); continue;}
   try {
     const fileType = /\.md$/i.test(file.name) ? 'md' : /\.pdf$/i.test(file.name) ? 'pdf' : 'html';
     const content = fileType === 'pdf' ? null : await file.text();
     if (fileType === 'pdf' && !(await file.slice(0,1024).text()).includes('%PDF-')) {errors.push(`${file.name}: this does not look like a PDF.`); continue;}
     const doc = fileType === 'html' ? new DOMParser().parseFromString(content,'text/html') : null;
     const title = (fileType === 'md' ? content.match(/^#\s+(.+)$/m)?.[1] : doc?.title) || file.name.replace(/\.[^.]+$/,'').replace(/[-_]/g,' ');
     const description = fileType === 'md' ? content.split('\n').find(line => line.trim() && !/^[#>\-`*|\[]/.test(line)) : doc?.querySelector('meta[name="description"]')?.content;
     const entry = {id:crypto.randomUUID(),title,name:file.name,description:description || 'Something worth keeping. Saved in this browser.',type:fileType,size:file.size,collection:'uploads',local:true,content,blob:fileType === 'pdf' ? file : undefined};
     await localStore('put',entry); files.unshift(entry); added++;
   } catch {errors.push(`${file.name}: browser storage unavailable or full.`);}
 }
 $('#file-input').disabled = false; $('#file-input').value = '';
 if (added) { collection = 'uploads'; type = 'all'; $('#search').value = ''; document.querySelector('[data-type="all"]').click(); render(); }
 $('#upload-status').textContent = [added ? `${added} ${added === 1 ? 'file' : 'files'} saved in this browser.` : '', ...errors].filter(Boolean).join(' ');
 if (added && !errors.length) {$('#upload-dialog').close(); toast(`${added} ${added === 1 ? 'file' : 'files'} added to local uploads.`);}
}
$('#file-input').onchange = event => upload([...event.target.files]);
const drop = $('#drop-zone');
drop.addEventListener('dragover',event => {event.preventDefault(); drop.classList.add('dragging');});
drop.addEventListener('dragleave',() => drop.classList.remove('dragging'));
drop.addEventListener('drop',event => {event.preventDefault(); drop.classList.remove('dragging'); if (!$('#file-input').disabled) upload([...event.dataTransfer.files]);});
document.addEventListener('keydown', event => {if (event.key === '/' && !$('#app').hidden && !document.querySelector('dialog[open]') && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) {event.preventDefault(); $('#search').focus();}});
async function initialize() {
 const version = ++libraryVersion;
 const result = await loadLibrary();
 if (version !== libraryVersion) return;
 files = result.files;
 render();
 if (result.remoteError) $('#library-description').textContent = 'Could not load the library. Refresh the page to try again.';
 if (result.localError) toast('Local uploads are unavailable in this browser.');
}
window.addEventListener('focus', initialize);
initialize();
