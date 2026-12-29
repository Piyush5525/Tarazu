/* The whole app in real, hidden Chrome with its own empty profile and a made-up shop: node tests/app-browser.mjs [folder for screenshots]
   Clicks and fills the real screens. Not a phone test, and it says nothing about voice or the camera. */
import { check, eq, errors, main, open, outside, own } from './browser.mjs';

main(async () => {
  const a = await open();
  await a.run(`await until(()=>q('#l-id'),'login');q('#l-id').value='owner';q('#l-pass').value='MadeUp-Pass-123';q('#lform').requestSubmit();await until(()=>q('.drop1')||!document.body.classList.contains('locked'),'login done');q('#lform')?.requestSubmit();await until(()=>!document.body.classList.contains('locked')&&Book.name,'the book')`);
  eq('a new shop book starts empty', await a.run(`return [Shop.S.products.length,day().sales,Book.role]`), [0, 0, 'owner']);
  // stock by hand
  await a.run(`A.addstock();await form('#sf',{name:'Test tea 100 g',qty:'20',mrp:'50',price:'50',cost:'40',exp:'12/2027'});window.msg=await until(()=>q('#fe').textContent,'a question about the date')`);
  check('a date must be called expiry or best before', /expiry|best before/i.test(await a.run('return msg')), await a.run('return msg'));
  await a.run(`await form('#sf',{kind:'best_before'});await none();await stockIn({name:'Test soap',qty:'10',mrp:'30',price:'30',cost:'',kind:'none'});await stockIn({name:'Test oil 1 l',code:'8901234567890',qty:'5',mrp:'150',price:'140',cost:'120',exp:'01/2028',kind:'expiry'})`);
  eq('three products are on the shelf', await a.run(`return Shop.stock().map(x=>[x.p.name,x.left]).sort()`), [['Test oil 1 l', 5], ['Test soap', 10], ['Test tea 100 g', 20]]);
  // selling
  await a.run(`await bill([['Test tea 100 g',3]],'Cash');await bill([['Test tea 100 g',1],['Test soap',2]],'Udhaar','Test Customer');await bill([['Test oil 1 l',1]],'UPI')`);
  eq('sales are counted, cash, UPI and udhaar', await a.run(`return [day().sales,day().bills,Shop.S.people.map(u=>[u.name,u.due])]`), [40000, 3, [['Test Customer', 11000]]]);
  await a.run(`A.bill();for(let i=0;i<4;i++)put(pid('Test oil 1 l'),14000)`); eq('no more than the shelf holds can be put on a bill', await a.run(`const r=put(pid('Test oil 1 l'),14000);const n=st.cart[0].qty;st.cart=[];document.querySelectorAll('dialog.dlg').forEach(d=>d.done());return [!!r,n]`), [false, 4]);
  // repaid, came back, cancelled
  await a.run(`A.paid(Shop.S.people[0].id);await form('#pd',{n:'50',way:'cash'});await until(()=>Shop.S.people[0].due===6000,'the repayment');await none()`); check('udhaar paid back lowers what is due', true);
  await a.run(`const b=Shop.bills(Shop.today()).find(b=>billTotal(b)===15000);A.giveback(b.id);await form('#gb',{n0:'1',s0:'1',way:'cash'});await until(()=>day().sales===35000,'the return');await none()`);
  eq('goods that came back are taken off today and are on the shelf again', await a.run(`return [day().sales,Shop.left(pid('Test tea 100 g'))]`), [35000, 17]);
  await a.run(`const b=Shop.bills(Shop.today()).find(b=>billTotal(b)===14000);A.show(b.id);const x=await act('reverse:'+b.id);x.click();await until(()=>day().sales===21000,'the cancel');await none()`);
  eq('a cancelled bill gives its stock back', await a.run(`return [day().sales,Shop.left(pid('Test oil 1 l'))]`), [21000, 5]);
  // correcting and order details
  await a.run(`A.correct(pid('Test soap'));await form('#of',{n:'1',why:'damaged'});await until(()=>Shop.left(pid('Test soap'))===7,'the write-off');await none();A.order(pid('Test tea 100 g'));await form('#od',{leadDays:'3',caseSize:'12'});await until(()=>Shop.product(pid('Test tea 100 g')).leadDays===3,'the order details');await none()`);
  eq('damaged goods and order details are saved', await a.run(`const p=Shop.product(pid('Test tea 100 g'));return [Shop.left(pid('Test soap')),p.leadDays,p.caseSize]`), [7, 3, 12]);
  // Excel
  const csv = `take(new TextEncoder().encode('Product,Qty,Price,Best before\\nTest rice 1 kg,12,80,04/2027\\nTest salt 1 kg,9,25,05/2027').buffer,'test.csv')`;
  await a.run(`A.import();await until(()=>q('#drop'),'the import window');await ${csv};await until(()=>q('[data-act=commit]:not([disabled])'),'the rows');`); await a.shot('import');
  eq('the import table calls the date best before', await a.run(`return [/Best before/.test(q('.imt thead').textContent),/Expiry/.test(q('.imt').textContent)]`), [true, false]);
  await a.run(`await act('commit');await until(()=>Shop.S.products.length===5,'the import')`);
  eq('an Excel sheet is saved, with its dates as best before', await a.run(`const l=Shop.stock().filter(x=>/rice|salt/.test(x.p.name)).map(x=>[x.p.name,x.left,x.nextKind]);document.querySelectorAll('dialog.dlg').forEach(d=>d.done());return l.sort()`), [['Test rice 1 kg', 12, 'best_before'], ['Test salt 1 kg', 9, 'best_before']]);
  eq('the next sheet does not take over the last sheet\'s kind of date', await a.run(`A.import();await until(()=>q('#drop'),'the import window');await take(new TextEncoder().encode('Product,Qty,Price,Expiry\\nTest x,1,80,04/2027').buffer,'b.csv');const next=()=>until(()=>q('.imt thead')||(q('[data-act=rows]')?.click(),null),'the rows');const one=await next();const r=[/Expiry date/.test(one.textContent)];document.querySelectorAll('dialog.dlg').forEach(d=>d.done());A.import();await until(()=>q('#drop'),'the import window');await take(new TextEncoder().encode('Product,Qty,Price,Expiry or best before\\nTest y,1,80,04/2027').buffer,'c.csv');await next();r.push(q('[data-act=commit]').disabled,!!q('[data-act="dkind:expiry"]'));document.querySelectorAll('dialog.dlg').forEach(d=>d.done());return r`), [true, true, true]);
  // Tara and the reports count the same as the screens
  const before = await a.run('return tzCount()'); await a.run(`A.tara()`); await a.shot('tara-start');
  const answers = {}; for (const t of ['How much did I sell today?', 'आज कितनी बिक्री हुई?', 'aaj kitni sale hui', 'What is running low?', 'What sold most this week?', 'What expires soon?', 'udhaar kitna hai', 'aaj ka profit', 'test soap kitna bacha hai', 'add five packets', 'what is the weather', 'क्या कम है?', 'सबसे ज़्यादा क्या बिका?', 'क्या एक्सपायर होने वाला है?', 'which bills today', 'what should I order']) { answers[t] = await a.run(`return asked(${JSON.stringify(t)})`); console.log(`  "${t}" -> ${answers[t]}`); }
  await a.shot('tara');
  for (const t of ['How much did I sell today?', 'आज कितनी बिक्री हुई?', 'aaj kitni sale hui']) check(`Tara says 210 for: ${t}`, /210\b/.test(answers[t]), answers[t]);
  check('Tara says what is due', /60\b/.test(answers['udhaar kitna hai']), answers['udhaar kitna hai']); check('Tara says what is left', /\b7\b/.test(answers['test soap kitna bacha hai']), answers['test soap kitna bacha hai']);
  eq('Tara changed nothing in the ledger', await a.run('return tzCount()'), before);
  await a.run(`A.go('overview');await until(()=>st.page==='overview','overview');TARA.ask('open stock');await until(()=>st.page==='stock','the stock screen')`); check('"open stock" opens the screen', true);
  await a.run(`TARA.close();A.go('reports');await until(()=>q('#rnet'),'the report')`); eq('the report shows the same net sale as the screens', await a.run(`return +q('#rnet').dataset.paise`), 21000); await a.shot('reports');
  check('the owner sees the known cost', await a.run(`return Shop.S.batches.some(b=>b.cost===4000)`)); check('the owner sees profit', await a.run(`return /Profit/.test(q('#rep').innerText)`));
  await a.run(`A.go('overview');await until(()=>st.page==='overview','overview')`); await a.shot('overview'); await a.run(`A.go('stock')`); await a.shot('stock');
  // helper
  await a.run(`A.go('more-account');await act('role:helper');await until(()=>Book.role==='helper','the helper');await until(()=>TARA.v.msgs.length===0,'a cleared chat')`);
  const no = await a.run(`return asked('aaj ka profit')`); check('Tara does not tell a helper the profit', !/\d/.test(no), no); console.log('  helper asks profit -> ' + no);
  await a.run(`TARA.close();A.go('reports');await until(()=>q('#rnet'),'the report')`); eq('a helper sees no profit, cost, print or file', await a.run(`return [/profit|cost/i.test(q('#rep').innerText),!!q('[data-act=rcsv]'),!!q('[data-act=rprint]'),(await Book.csv('week','this')).ok,[...Shop.S.batches,...[...Shop.S.bills.values()].flat().flatMap(b=>b.lines)].some(x=>x.cost!=null||x.costSum!=null)]`), [false, false, false, false, false]); await a.shot('helper-reports');
  await a.run(`const b=Shop.bills(Shop.today()).find(b=>!b.reversed);A.show(b.id);await until(()=>q('dialog.dlg'),'the bill')`); check('a helper has no button to cancel a bill', await a.run(`return !q('[data-act^="reverse:"]')`));
  eq('and the ledger refuses it too', await a.run(`const b=Shop.bills(Shop.today()).find(b=>!b.reversed);try{await Book.cancel(Book.newId(),b.id);return 'saved'}catch(e){return e.code}`), 'NOT_ALLOWED'); await a.run(`document.querySelectorAll('dialog.dlg').forEach(d=>d.done())`);
  await a.run(`await bill([['Test soap',1]],'Cash');A.go('more-account');await act('role:owner');await until(()=>Book.role==='owner','the owner')`); eq('a helper can sell', await a.run('return day().sales'), 24000);
  // second window, reload
  // a stand-in for the browser's speech recogniser: this tests what her window does with words, not a microphone
  const b = await open(`window.heard=[];window.SpeechRecognition=class{static available(o){heard.push(o);return Promise.resolve(localStorage.tzTest||'available')}start(){heard.push(this.processLocally);setTimeout(()=>this.onstart(),30);setTimeout(()=>{this.onresult({resultIndex:0,results:[Object.assign([{transcript:'aaj kitni sale hui'}],{isFinal:true})]})},200)}abort(){}};SpeechRecognition.prototype.processLocally=false;`); eq('a second window has the same book', await b.run(`await until(()=>Book.name&&!document.body.classList.contains('locked'),'the book');return [day().sales,Shop.S.products.length]`), [24000, 5]);
  await b.run(`A.tara();TARA.mic();await until(()=>q('#tq').value==='aaj kitni sale hui'&&!q('#tq').readOnly,'the heard words')`); eq('heard words wait in the box, and only on-device speech is asked for', await b.run(`return [TARA.v.msgs.length,heard.every(h=>h===true||h.processLocally===true),heard.length]`), [0, true, 2]);
  await b.run(`q('#tf').requestSubmit();await until(()=>TARA.v.msgs.length===2,'the answer')`); check('after Send she answers', /240\b/.test(await b.run('return TARA.v.msgs[1].t'))); eq('without speech on this device the mic stays off', await b.run(`TARA.fresh();heard.length=0;localStorage.tzTest='unavailable';TARA.mic();await until(()=>q('#tn').textContent,'a message');return [heard.filter(h=>h===true).length,/type your question/.test(q('#tn').textContent)]`), [0, true]); await b.run(`delete localStorage.tzTest;TARA.close()`);
  await b.run(`await bill([['Test soap',1]],'UPI')`); eq('a sale in one window shows in the other', await a.run(`await until(()=>day().sales===27000,'the other sale');return day().sales`), 27000);
  await a.load(); eq('everything is still there after a reload', await a.run(`await until(()=>Book.name&&!document.body.classList.contains('locked'),'the book');return [day().sales,Shop.S.products.length,Shop.S.people[0].due,Shop.left(pid('Test soap'))]`), [27000, 5, 6000, 5]);
  // every word in the menu stays inside its own button, at any window size
  const tight = []; for (const w of [1920, 1600, 1536, 1440, 1366, 1331, 1330, 1280, 1100, 1001, 1000, 768, 390, 360]) { await a.view(w, 844); await a.run(`await new Promise(r=>setTimeout(r,60))`); tight.push(...await a.run(`const m=q('#menu').getBoundingClientRect();return [...document.querySelectorAll('#menu a')].flatMap(x=>{const b=x.getBoundingClientRect(),k=[...x.children].map(c=>c.getBoundingClientRect()).filter(c=>c.width),l=Math.min(...k.map(c=>c.left))-b.left,r=b.right-Math.max(...k.map(c=>c.right)),t=x.querySelector('span');return l<3||r<3||t.scrollWidth>t.clientWidth+1&&getComputedStyle(t).display!=='inline'||b.right>m.right+1||b.left<m.left-1||m.right>innerWidth?[[innerWidth,x.textContent,Math.round(l),Math.round(r)]]:[]})`)); }
  eq('no word in the menu is cut or covered', tight, []);
  // phone-sized window
  await a.view(390, 844); for (const s of ['overview', 'stock', 'sell', 'analytics', 'reports', 'more-udhaar']) { await a.run(`A.go('${s}');await new Promise(r=>setTimeout(r,250))`); if (s === 'reports') await a.run(`await until(()=>q('#rnet'),'the report')`); const w = await a.run('return document.documentElement.scrollWidth-innerWidth'); check(`${s} fits a narrow window`, w <= 0, w); await a.shot('narrow-' + s); }
  await a.run(`A.tara();await asked('How much did I sell today?')`); await a.shot('narrow-tara'); await a.run('TARA.close()');
  await a.run(`await act('me').catch(()=>{});A.logout();await until(()=>document.body.classList.contains('locked'),'the login')`).catch(() => a.run('A.logout()')); eq('logging out empties the screens and the chat', await a.run(`await until(()=>Shop.S.products.length===0,'an empty screen');return [Shop.S.bills.size,TARA.v.msgs.length]`), [0, 0]);
  eq('no request went to another address', own(), []); eq('no errors on the page', errors, []); if (outside.length) console.log('NOTE Chrome itself asked for: ' + [...new Set(outside)].join(', '));
});
