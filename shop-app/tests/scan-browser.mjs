/* The scanner in the app, in real, hidden Chrome with a made-up shop: node tests/scan-browser.mjs [folder for screenshots]
   The camera is a drawn picture of a clean barcode. So this tests the steps after a reading, and that the reader works in the app.
   It says nothing about real packets, light, blur or a phone. */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';
import { check, eq, errors, main, open, own } from './browser.mjs';
const need = createRequire(new URL('../../package.json', import.meta.url)), { prepareZXingModule, writeBarcode } = await import(pathToFileURL(need.resolve('zxing-wasm/writer')));
await prepareZXingModule({ overrides: { wasmBinary: readFileSync(need.resolve('zxing-wasm/writer/zxing_writer.wasm')) }, fireImmediately: true });
const bars = async (code, format = 'EAN13') => { const { symbol: s } = await writeBarcode(code, { format, scale: 1 }); return { w: s.width, h: s.height, d: [...s.data] }; };
const A = '8909081007224', B = '4006381333931', CAN = '90162602', CAMERA = `
window.pics=${JSON.stringify({ A: await bars(A), B: await bars(B), CAN: await bars(CAN, 'EAN8') })};window.shown=[];
const c0=document.createElement('canvas');c0.width=1280;c0.height=720;const g0=c0.getContext('2d');let t0=0;
setInterval(()=>{g0.fillStyle='#b8b8b8';g0.fillRect(0,0,1280,720);shown.forEach((n,i)=>{const p=pics[n],k=shown.length>1?3:5,o=document.createElement('canvas');o.width=p.w;o.height=p.h;const x=o.getContext('2d'),m=x.createImageData(p.w,p.h);p.d.forEach((v,j)=>{m.data.set([v,v,v,255],j*4)});x.putImageData(m,0,0);g0.imageSmoothingEnabled=false;const w=p.w*k,h=p.h*k,X=shown.length>1?90+i*620:640-w/2,Y=360-h/2;g0.fillStyle='#fff';g0.fillRect(X-60,Y-30,w+120,h+60);g0.drawImage(o,X,Y,w,h)});g0.fillStyle=t0++%2?'#777':'#888';g0.fillRect(0,0,8,8)},40);
navigator.mediaDevices.getUserMedia=async()=>{window.asked=(window.asked||0)+1;return c0.captureStream(25)};
window.side=()=>q('#side').innerText.replace(/\\s+/g,' ');window.sayIs=()=>q('#say').textContent;window.cart=()=>st.cart.map(c=>[Shop.product(c.pid).name,c.price,c.qty]);
window.type=async t=>{A.typecode();await form('#cf',{code:t}).catch(async()=>{q('#cc').value=t;q('#cf').requestSubmit()})};window.sees2=(t,ms)=>until(()=>side().includes(t),'the card "'+t+'", got: '+side().slice(0,200),ms);
window.pickName=async n=>{const i=await until(()=>q('#pq'),'the search box');i.value=n;i.dispatchEvent(new Event('input'));const b=await until(()=>q('#pl [data-act]'),'the item');b.click()};window.tickAll=()=>document.querySelectorAll('#side .tickl input').forEach(x=>x.checked=true);`;

main(async () => {
  const a = await open(CAMERA);
  await a.run(`await until(()=>q('#l-id'),'login');q('#l-id').value='owner';q('#l-pass').value='MadeUp-Pass-123';q('#lform').requestSubmit();await until(()=>q('.drop1')||!document.body.classList.contains('locked'),'login done');q('#lform')?.requestSubmit();await until(()=>!document.body.classList.contains('locked')&&Book.name,'the book');
    await Book.receive('s1',[{name:'Test chips 80 g',qty:5,price:2000,mrp:2000},{name:'Test biscuit 100 g',qty:5,price:1000},{name:'Test two prices',qty:3,price:3000}]);await Book.receive('s2',[{pid:pid('Test two prices'),qty:3,price:3500}])`);
  const n0 = await a.run('return tzCount()');
  // a camera that is slow, silent or interrupted
  await a.run(`A.go('scan');await until(()=>q('#side .cart'),'the scanner');window.camBtn=()=>{const b=q('#ask1 [data-act=camon]');return [b.textContent,b.disabled]};window.realCam=navigator.mediaDevices.getUserMedia;window.answers=[];navigator.mediaDevices.getUserMedia=()=>new Promise(r=>answers.push(r));await act('camon');await until(()=>answers.length===1,'the request')`);
  eq('while the camera starts, the button says so', await a.run('return camBtn()'), ['Starting the camera…', true]); await a.shot('scan-starting');
  await a.run(`await until(()=>/has not answered/.test(q('#cerr').textContent),'the message',12000)`); eq('no answer from the camera: it says so and can be tried again', await a.run('return camBtn()'), ['Try again', false]); await a.shot('scan-no-answer');
  await a.run(`await act('camon');await until(()=>answers.length===2,'a second request');window.lateOne=await realCam();answers[0](lateOne);answers[1](await realCam());await until(()=>q('#cam').classList.contains('on'),'the camera')`);
  eq('trying again starts the camera, and the first late answer is let go', await a.run(`return [q('#cerr').textContent,q('#ask1').hidden,sc.reader.isOpen,lateOne.getTracks().every(t=>t.readyState==='ended')]`), ['', true, true, true]);
  await a.run(`A.scanx();await until(()=>!q('.scan'),'closed');localStorage.removeItem('tz-cam');A.go('scan');await until(()=>q('#side .cart'),'the scanner');answers.length=0;await act('camon');await until(()=>answers.length===1,'the request');await type('${B}');await sees2('${B}');answers[0](await realCam());await until(()=>/did not start/.test(q('#cerr').textContent),'the message')`);
  eq('a barcode typed while the camera starts does not lock the camera', await a.run('return [camBtn(),sc.reader]'), [['Turn on camera', false], null]);
  await a.run(`navigator.mediaDevices.getUserMedia=realCam;A.skip();await act('camon');await until(()=>q('#cam').classList.contains('on'),'the camera');A.scanx();await until(()=>!q('.scan'),'closed')`);
  // selling
  await a.run(`A.go('scan');await until(()=>q('#side .cart'),'the scanner');shown=['A'];A.camon();await sees2('New barcode',9000)`);
  eq('a new barcode is read by the camera, and nothing is added or saved', await a.run(`return [side().includes('${A}'),st.cart.length,await tzCount(),!!q('#side [data-act^="yes"]')]`), [true, 0, n0, false]); await a.shot('scan-new');
  await a.run(`await pickName('chips');await sees2('You chose')`); eq('choosing an item adds nothing yet', await a.run('return st.cart.length'), 0); await a.shot('scan-ask');
  await a.run(`(await act('yes:2000'));document.querySelector('[data-act="yes:2000"]')?.click();await sees2('Remember this barcode?')`); eq('Yes puts one on the bill, also after a double tap, and saves nothing', await a.run('return [cart(),await tzCount()]'), [[['Test chips 80 g', 2000, 1]], n0]); await a.shot('scan-remember');
  await a.run(`await act('keep');await until(()=>/Tick every check/.test(q('#re')?.textContent),'the question to tick')`); eq('a barcode is not remembered before every check is ticked', await a.run('return tzCount()'), n0);
  await a.run(`tickAll();await act('keep');await until(()=>q('#side .cart'),'the bill')`); eq('then it is saved once, as confirmed by this person', await a.run(`return [await tzCount()-${n0},Shop.byCode('${A}')?.name]`), [1, 'Test chips 80 g']);
  await a.run('await new Promise(r=>setTimeout(r,2500))'); eq('a packet that stays in view is not offered again', await a.run(`return [cart()[0][2],!!q('#side .cart'),/Take this packet away/.test(sayIs())]`), [1, true, true]); await a.shot('scan-bill');
  await a.run(`shown=[];await until(()=>sayIs().startsWith('Hold one'),'an empty view',9000);shown=['A'];await sees2('Is it this item?',9000)`); eq('a known barcode still waits for a yes', await a.run('return cart()[0][2]'), 1);
  await a.run(`await act('yes:2000');await until(()=>q('#side .cart'),'the bill')`); eq('a second real scan of the same item counts', await a.run('return cart()[0][2]'), 2);
  await a.run(`shown=[];await until(()=>sayIs().startsWith('Hold one'),'an empty view',9000);shown=['A','B'];await sees2('Show one packet',9000)`); eq('two packets in view: none is chosen', await a.run('return cart()[0][2]'), 2); await a.shot('scan-two');
  await a.run(`shown=[];A.skip();await type('${A.slice(0, 12)}5');await sees2('Not a usable barcode')`); check('a wrong digit is refused', await a.run(`return side().includes('A digit is missing or wrong')`)); await a.run('A.skip()');
  // two prices
  await a.run(`await type('${B}');await sees2('${B}');await pickName('two prices');await sees2('Which price is on this packet?');await act('yes:3500');await sees2('Remember');A.skip()`); eq('two prices: the person says which', await a.run('return cart()'), [['Test chips 80 g', 2000, 2], ['Test two prices', 3500, 1]]); eq('"No, only this time" saves no barcode', await a.run(`return [await tzCount()-${n0},Shop.byCode('${B}')??null]`), [1, null]);
  // wrong item
  await a.run(`await type('${A}');await sees2('Is it this item?');await act('yes:2000');await act('wrong');await sees2('Wrong item?');(await act('unlink'));await act('unlink');await sees2('taken off an item earlier')`);
  eq('"wrong item": it comes off the bill and the barcode opens nothing', await a.run(`return [cart()[0][2],Shop.byCode('${A}')??null]`), [2, null]);
  await a.run(`await pickName('biscuit');await act('yes:1000');await sees2('Remember');tickAll();await act('keep');await until(()=>q('#side .cart'),'the bill')`); eq('the right item takes its place', await a.run(`return [cart().find(c=>c[0].includes('biscuit')),Shop.byCode('${A}').name]`), [['Test biscuit 100 g', 1000, 1], 'Test biscuit 100 g']);
  await a.run(`await act('pay:Cash');await act('finish');await until(()=>Shop.bills(Shop.today()).length===1,'the bill');await act('close')`); eq('the bill is saved with what was confirmed', await a.run(`return [day().sales,Shop.bills(Shop.today())[0].lines.map(l=>[l.name,l.qty]),given.size]`), [8500, [['Test chips 80 g', 2], ['Test two prices', 1], ['Test biscuit 100 g', 1]], 0]);
  // stock
  const n1 = await a.run('return tzCount()'); await a.run(`await until(()=>q('.scan'),'the scanner');A.smode('stock');shown=['CAN'];await sees2('A public list says',9000)`); eq('the public list only suggests a name', await a.run(`return [Shop.S.products.length,await tzCount(),side().includes('Red Bull')]`), [3, n1, true]); await a.shot('scan-public');
  await a.run(`await act('newitem');await until(()=>q('#rv'),'the form')`); eq('price, date and name start empty', await a.run(`const f=q('#rv').elements;return ['name','mrp','price','cost','exp','qty','kind'].map(k=>f[k].value)`), ['', '', '', '', '', '', '']); await a.shot('scan-stock');
  eq('every box in the form can be read', await a.run(`const lum=c=>{const [r,g,b]=c.match(/[\\d.]+/g).map(Number);return r*.3+g*.6+b*.1};return [...q('#rv').querySelectorAll('select')].filter(e=>{const c=getComputedStyle(e);return Math.abs(lum(c.color)-lum(c.backgroundColor))<120}).length`), 0);
  await a.run(`q('#lname').click();const nm=q('#rv').elements.name.value;await form('#rv',{mrp:'125',price:'120',exp:'08/2027',qty:'6'});await until(()=>/expiry or a best-before/.test(q('#re').textContent),'the date question');await form('#rv',{kind:'best_before'});await sees2('Remember this barcode?')`);
  eq('the stock is saved, the barcode not yet', await a.run(`const x=Shop.S.entries[0],b=Shop.S.batches.find(b=>b.id===x.batch);return [x.qty,b.price,b.mrp,b.cost,b.kind,b.exp,Shop.byCode('${CAN}')??null]`), [6, 12000, 12500, null, 'best_before', '2027-08', null]);
  await a.run(`tickAll();await act('keep');await until(()=>Shop.byCode('${CAN}'),'the link')`);
  await a.run(`shown=[];await until(()=>sayIs().startsWith('Hold one'),'an empty view',9000);shown=['CAN'];await sees2('Is it this item?',9000);await act('yes');await until(()=>q('#rv'),'the form')`); eq('scanned again for stock: known, but no old price or cost is filled in', await a.run(`const f=q('#rv').elements;return [!!f.namedItem('name'),f.mrp.value,f.price.value,f.cost.value]`), [false, '', '', '']); await a.run('shown=[];A.skip()');
  // a UPC-E, given to the app as the camera would
  const n3 = await a.run('return tzCount()'); await a.run(`A.smode('sell');offer({accepted:{text:'01234565',format:'UPCE'}});await sees2('01234565');await pickName('chips');await act('yes:2000');await until(()=>/Tick every check/.test(q('#re').textContent),'the short barcode question')`); eq('a short barcode is not used before the person compared it', await a.run('return st.cart.length'), 0);
  await a.run(`tickAll();await act('yes:2000');await sees2('Remember this barcode?');tickAll();q('#typed').value='01234566';await act('keep');await until(()=>/do not match/.test(q('#re').textContent),'the digits check')`); eq('wrong digits typed: not remembered', await a.run('return tzCount()'), n3); await a.run(`q('#typed').value='01234565';await act('keep');await until(()=>q('#side .cart'),'the bill')`); eq('right digits typed: remembered', await a.run(`return await tzCount()-${n3}`), 1);
  eq('leaving the last item off again', await a.run(`await act('wrong');await act('takeoff');return cart()`), []); await a.run(`A.smode('stock')`);
  // an item saved by hand, not confirmed
  await a.run(`await Book.receive('s3',[{name:'Test tea',code:'${B}',qty:2,price:500}]);await type('${B}');await sees2('Not confirmed yet')`); check('a barcode from a form or a sheet is only a suggestion', await a.run(`return side().includes('Is it this one?')&&!q('#side [data-act^="yes"]')`)); await a.run('A.skip()');
  // two phones disagree
  await a.run(`const old=Book.scan;Book.scan=function(e,w){return old.call(this,{...e,ScanSession:class extends e.ScanSession{constructor(o){const s=o.store;super({...o,store:{...s,eventsFor:async(shop,key)=>{const l=await s.eventsFor(shop,key),x=l.find(y=>y.type==='LINK');return x?[...l,{...x,eventId:'other-phone',parents:[],verificationStatus:'confirmed',productId:pid('Test chips 80 g'),product:{...x.product,name:'Test chips 80 g'}}]:l}}})}}},w)};A.scanx();await until(()=>!q('.scan'),'closed');A.go('scan');await until(()=>q('.scan'),'open');A.smode('sell');await type('${B}');await sees2('opens two items')`); eq('two phones disagree: both items are shown, none is chosen', await a.run(`return [[...document.querySelectorAll('#side [data-act^="pickit:"]')].map(b=>b.textContent).sort(),!!q('#side [data-act^="yes"]')]`), [['Test chips 80 g', 'Test tea'], false]);
  // helper
  await a.load(); await a.run(`await until(()=>Book.name&&!document.body.classList.contains('locked'),'the book');await A.role('helper');await until(()=>Book.role==='helper','helper');A.go('scan');await until(()=>q('.scan'),'open');A.smode('sell');await type('${A}');await sees2('Is it this item?')`);
  check('a helper has no button to take a barcode off', await a.run(`return !q('#side [data-act=unlink]')`)); const n2 = await a.run('return tzCount()');
  await a.run(`await act('other');await pickName('chips');await act('yes:2000');await until(()=>q('#side .cart'),'the bill')`); eq('a helper may choose another item for this scan, but not change the barcode', await a.run(`return [cart(),await tzCount(),Shop.byCode('${A}').name,/Only the owner/.test(q('#toast').textContent)]`), [[['Test chips 80 g', 2000, 1]], n2, 'Test biscuit 100 g', true]);
  // closing
  await a.run(`A.scanx();await until(()=>!q('.scan'),'closed')`); eq('closing the scanner keeps the unsaved bill and stops the camera', await a.run('return [st.cart.length,sc.reader]'), [1, null]);
  await a.view(390, 844); await a.run(`shown=['A'];A.go('scan');await until(()=>q('#side'),'the scanner');A.camon();await sees2('Is it this item?',9000)`); await a.shot('scan-narrow'); eq('the card fits a narrow window', await a.run(`return q('.scan').scrollWidth<=innerWidth`), true);
  eq('no request went to another address', own(), []); eq('no errors on the page', errors, []);
});
