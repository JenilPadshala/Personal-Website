import { marked } from 'marked';
import DOMPurify from 'dompurify';
import { loadLibrary } from './storage.js';
import { initializeTheme } from './theme.js';
import 'pdfjs-dist/web/pdf_viewer.css';
const $ = selector => document.querySelector(selector);
initializeTheme();
let currentFile, downloadURL;
function showError(message) {$('#document-status').hidden = false; $('#document-status').textContent = message;}
async function openDocument() {
 const id = new URL(location.href).searchParams.get('id');
 const {files,remoteError,localError} = await loadLibrary();
 currentFile = files.find(file => file.id === id);
 if (!currentFile) {$('#document-title').textContent = 'Document unavailable'; showError(remoteError ? 'The library could not load. Check your connection and reload.' : localError ? 'Browser storage is unavailable. Local uploads need the same browser and profile.' : 'This file could not be found. Local uploads are only available in the browser where you added them.'); return;}
 $('#document-title').textContent = currentFile.title; document.title = `${currentFile.title} — The Vault`;
 $('#document-meta').textContent = `${currentFile.type.toUpperCase()} / ${Math.max(1,Math.round(currentFile.size/1024))} KB / ${currentFile.local ? 'Saved in this browser' : 'Your personal library'}`;
 try {
  let blob;
  if (currentFile.local) blob = currentFile.blob || new Blob([currentFile.content],{type:currentFile.type === 'md' ? 'text/markdown' : 'text/html'});
  else {const response = await fetch(currentFile.url); if (!response.ok) throw new Error('The file could not be loaded. Check your connection and try again.'); blob = await response.blob();}
  downloadURL = URL.createObjectURL(blob); $('#viewer-download').disabled = false;
  $('#document-content').hidden = false; $('#document-status').hidden = true;
  if (currentFile.type === 'html') {
   $('#html-view').hidden = false;
   const html = await blob.text();
   // Resolve deployed HTML assets relative to the original file, without giving scripts access to the vault.
   if (!currentFile.local) {const doc = new DOMParser().parseFromString(html,'text/html'); const base = doc.createElement('base'); base.href = new URL(currentFile.url,location.origin).href; doc.head.prepend(base); $('#html-frame').srcdoc = '<!doctype html>'+doc.documentElement.outerHTML;}
   else $('#html-frame').srcdoc = html;
   $('#html-frame').title = currentFile.title;
  } else if (currentFile.type === 'md') {
   $('#markdown-view').hidden = false;
   const article = $('#markdown-content'); article.innerHTML = DOMPurify.sanitize(marked.parse(await blob.text()));
   article.querySelectorAll('a[href],img[src]').forEach(element => {
    const attr = element.tagName === 'A' ? 'href' : 'src'; const raw = element.getAttribute(attr);
    if (raw && !raw.startsWith('#') && !currentFile.local) {try {element.setAttribute(attr,new URL(raw,new URL(currentFile.url,location.origin)).href);} catch {}}
    if (element.tagName === 'A' && !raw?.startsWith('#')) {element.target='_blank'; element.rel='noopener noreferrer';}
   });
   article.querySelectorAll('h1,h2,h3').forEach((heading,index) => {
    heading.id = `section-${index}`;
    const link = document.createElement('a'); link.textContent = heading.textContent; link.href = `#${heading.id}`; link.className = heading.tagName === 'H3' ? 'toc-subheading' : ''; $('#toc-links').append(link);
   });
   if (!$('#toc-links').children.length) $('.document-toc h2').hidden = true;
  } else {
   $('#pdf-view').hidden = false;
   await openPDF(blob);
  }
 } catch(error) {showError(error.message || 'This document could not be opened. Try downloading the original file.');}
}
$('#viewer-download').onclick = () => {if (!downloadURL) return; const a = document.createElement('a'); a.href = downloadURL; a.download = currentFile.name; a.click();};
window.addEventListener('pagehide',() => {if (downloadURL) URL.revokeObjectURL(downloadURL);});
async function openPDF(blob) {
 const pdfjs = await import('pdfjs-dist');
 const {default:workerURL} = await import('pdfjs-dist/build/pdf.worker.min.mjs?url');
 pdfjs.GlobalWorkerOptions.workerSrc = workerURL;
 const loadingTask = pdfjs.getDocument({data:await blob.arrayBuffer(),useSystemFonts:true,isEvalSupported:false});
 loadingTask.onPassword = () => {loadingTask.destroy(); showError('This PDF needs a password. Download it and open it in your preferred PDF app.');};
 const pdf = await loadingTask.promise;
 let pageNumber=1, zoom=1, fit=true, renderSequence=0, renderTask, textLayer;
 $('#page-count').textContent = `of ${pdf.numPages}`; $('#page-number').max=String(pdf.numPages);
 async function renderPage() {
  const sequence=++renderSequence;
  if (renderTask) {renderTask.cancel(); try {await renderTask.promise;} catch {}}
  textLayer?.cancel();
  $('#pdf-message').textContent='Rendering page…';
  try {
   const page=await pdf.getPage(pageNumber);
   if (sequence!==renderSequence) return;
   const natural=page.getViewport({scale:1});
   if (fit) zoom=Math.min(2,Math.max(.2,($('#pdf-scroll').clientWidth-48)/natural.width));
   const viewport=page.getViewport({scale:zoom});
   const pixelRatio=Math.min(window.devicePixelRatio || 1,2);
   const canvas=$('#pdf-canvas'), sheet=$('#pdf-sheet');
   canvas.width=Math.floor(viewport.width*pixelRatio); canvas.height=Math.floor(viewport.height*pixelRatio);
   canvas.style.width=`${viewport.width}px`; canvas.style.height=`${viewport.height}px`;
   sheet.style.width=`${viewport.width}px`; sheet.style.height=`${viewport.height}px`;
   sheet.style.setProperty('--scale-factor',String(zoom)); sheet.style.setProperty('--total-scale-factor',String(zoom));
   $('#pdf-text').replaceChildren();
   renderTask=page.render({canvas,canvasContext:canvas.getContext('2d'),viewport,transform:pixelRatio===1 ? null : [pixelRatio,0,0,pixelRatio,0,0]});
   await renderTask.promise;
   if (sequence!==renderSequence) return;
   textLayer=new pdfjs.TextLayer({textContentSource:await page.getTextContent(),container:$('#pdf-text'),viewport});
   await textLayer.render();
   if (sequence!==renderSequence) return;
   $('#page-number').value=String(pageNumber); $('#zoom-level').textContent=`${Math.round(zoom*100)}%`;
   $('#previous-page').disabled=pageNumber===1; $('#next-page').disabled=pageNumber===pdf.numPages;
   canvas.setAttribute('aria-label',`Page ${pageNumber} of ${pdf.numPages}`);
   $('#pdf-message').textContent=`Page ${pageNumber} of ${pdf.numPages}`;
  } catch(error) {if (sequence===renderSequence && error.name!=='RenderingCancelledException') $('#pdf-message').textContent='Unable to render this page. Try downloading the original PDF.';}
 }
 function goTo(value) {if (!Number.isInteger(value) || value<1 || value>pdf.numPages) {$('#page-number').value=String(pageNumber); return;} pageNumber=value; $('#pdf-scroll').scrollTop=0; renderPage();}
 $('#previous-page').onclick=()=>goTo(pageNumber-1); $('#next-page').onclick=()=>goTo(pageNumber+1);
 $('#page-number').onchange=()=>goTo(Number($('#page-number').value));
 $('#zoom-in').onclick=()=>{fit=false;zoom=Math.min(3,zoom+.2);renderPage();};
 $('#zoom-out').onclick=()=>{fit=false;zoom=Math.max(.25,zoom-.2);renderPage();};
 $('#fit-page').onclick=()=>{fit=true;renderPage();};
 document.addEventListener('keydown',event=>{if (/INPUT|TEXTAREA|BUTTON/.test(document.activeElement.tagName)) return; if (event.key==='ArrowRight') {event.preventDefault();goTo(pageNumber+1);} if(event.key==='ArrowLeft'){event.preventDefault();goTo(pageNumber-1);}});
 let resizeTimer; window.addEventListener('resize',()=>{clearTimeout(resizeTimer);resizeTimer=setTimeout(()=>{if(fit)renderPage();},150);});
 await renderPage();
}
openDocument();
