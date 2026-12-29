/* Two devices and the real backend, in real, hidden Chrome with made-up entries: node tests/sync-browser.mjs [folder for screenshots]   Not a phone test. */
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { appServer } from '../backend/src/server.mjs';
import { api, check, eq, errors, main, open, own } from './browser.mjs';
const data = mkdtempSync(join(tmpdir(), 'tarazu-sync-')), backend = await appServer({ data }), on = (q, r) => backend.emit('request', q, r), off = (q, r) => { r.writeHead(503); r.end(); }; api.answer = on; process.on('exit', () => rmSync(data, { recursive: true, force: true }));
const login = `await until(()=>q('#l-id'),'login');q('#l-id').value='owner';q('#l-pass').value='MadeUp-Pass-123';q('#lform').requestSubmit();await until(()=>q('.drop1')||!document.body.classList.contains('locked'),'login done');q('#lform')?.requestSubmit();await until(()=>!document.body.classList.contains('locked')&&Book.name,'the book');`;
const there = () => readFileSync(join(data, 'shop-1.jsonl'), 'utf8');

main(async () => {
  const a = await open(); await a.run(login + `await stockIn({name:'Test soap',qty:'10',mrp:'30',price:'30',cost:'20',kind:'none'});await until(()=>Book.sync.state==='on','the computer')`);
  await a.run(`await new Promise(r=>setTimeout(r,300));await Book.sync.now()`); check('stock typed on the screen is on the computer', there().includes('Test soap'));
  const b = await open('', [390, 844], 'localhost'); await b.run(login); eq('a second device opens the same book', await b.run(`return [Shop.S.products.map(p=>p.name),Shop.left(pid('Test soap'))]`), [['Test soap'], 10]);
  await b.run(`await bill([['Test soap',2]],'Cash')`); eq('its sale shows on the first by itself', await a.run(`Book.sync.now();await until(()=>day().sales===6000,'the sale',9000);return Shop.left(pid('Test soap'))`), 8);
  check('Tara counts it too', /60\b/.test(await a.run(`return asked('How much did I sell today?')`))); await a.run('TARA.close()');
  await a.run(`await Book.sync.now();A.go('more-phones');await until(()=>q('#syncs'),'the page')`); check('More says that both are linked', /Connected\. Everything/.test(await a.run(`return q('#syncs').textContent`)) && (await a.run(`return q('#main').innerText`)).includes('Last seen')); await a.shot('sync-on');
  api.answer = off; await b.run(`await bill([['Test soap',1]],'UPI');await Book.sync.now();A.go('more-phones');await until(()=>/Not connected\\. 1 entry is/.test(q('#syncs')?.textContent),'the message')`); check('without the computer the sale is saved and the screen says so', true); await b.shot('sync-off');
  eq('the narrow window still fits', await b.run('return document.documentElement.scrollWidth-innerWidth<=0'), true);
  api.answer = on; await b.run(`await until(()=>/^Connected\\./.test(q('#syncs')?.textContent),'the computer again',12000)`); eq('it goes over later, once', await a.run(`Book.sync.now();await until(()=>day().sales===9000,'the other sale',9000);return [day().sales,Shop.left(pid('Test soap'))]`), [9000, 7]);
  await a.load(); eq('the same after a reload', await a.run(`await until(()=>Book.name&&!document.body.classList.contains('locked'),'the book');return day().sales`), 9000);
  eq('a login without a shop name gives the stand-in name', await a.run('return Book.name'), 'Demo Store');
  await a.run(`localStorage.setItem('tz-shop',JSON.stringify({shop:'Kumar "K" Store',id:'owner'}));localStorage.setItem('tz-in','1')`); await a.load(); eq('the name from the form replaces it', await a.run(`await until(()=>Book.name&&!document.body.classList.contains('locked'),'the book');return [Book.name,q('#mn').textContent]`), ['Kumar "K" Store', 'Kumar "K" Store']);
  await a.run(`A.go('more-shop');const i=await until(()=>q('#shopn'),'the name');window.was=i.value;i.value='Kumar General Store';await act('shopsave');await until(()=>q('#mn').textContent==='Kumar General Store','the new name')`); eq('Shop details shows it and changes it', await a.run('return [was,Book.name]'), ['Kumar "K" Store', 'Kumar General Store']); await a.shot('shop-name');
  eq('the other device follows', await b.run(`Book.sync.now();await until(()=>q('#mn').textContent==='Kumar General Store','the new name',9000);return Book.name`), 'Kumar General Store');
  eq('a name typed later does not replace a real one', await b.run(`await Book.open('owner','Something else');return Book.name`), 'Kumar General Store');
  eq('no request went to another address', own(), []); eq('no errors on the page', errors, []);
});
