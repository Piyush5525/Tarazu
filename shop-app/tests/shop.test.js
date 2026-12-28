const S=require('../frontend/shop.js'),a=require('assert');S.seed();
const t=S.today(),y=S.add(t,-1);
for(const p of S.S.products)a(S.validCode(p.code),p.name+p.code);
a(S.validCode('4006381333931'));a(!S.validCode('4006381333932'));
// independent totals
const raw=(f,to)=>{let s=0,n=0;for(const [k,v] of S.S.bills)if(k>=f&&k<=to)for(const b of v)if(!b.reversed){n++;for(const l of b.lines)s+=l.qty*l.price}return[s,n]};
for(const [f,to] of [[S.add(t,-7),t],[S.add(t,-60),S.add(t,-31)]]){const r=S.range(f,to);a.deepEqual([r.sales,r.bills],raw(f,to));a.equal(Object.values(r.cats).reduce((x,y)=>x+y,0),r.sales);a.equal(Object.values(r.modes).reduce((x,y)=>x+y,0),r.sales)}
for(const ym of ['2026-02','2028-02','2026-12','2026-11']){const b=S.blocks(ym);console.log(ym,b.map(x=>x.label).join(' '));let m=S.blocks(ym).reduce((n,x)=>n+S.gap(x.from,x.to)+1,0);a.equal(m,S.lastDay(+ym.slice(0,4),+ym.slice(5)))}
a.equal(S.lastDone(),y);
// PDF example: 50 in at 20, cost 16, sell 5, one back
S.receive({name:'Test',code:'4006381333931',qty:50,price:2000,cost:1600,key:'k1'});a.equal(S.receive({name:'Test',code:'4006381333931',qty:50,price:2000,cost:1600,key:'k1'}),null);
const p=S.byCode('4006381333931');a.equal(S.left(p.id),50);
const b=S.sell([{pid:p.id,price:2000,qty:5}],'Cash');a.equal(S.left(p.id),45);a.equal(S.day(t).sales,10000);a.equal(S.day(t).profit,2000);a.equal(S.lastDone(),t);
a.throws(()=>S.sell([{pid:'p2',price:1000,qty:1},{pid:p.id,price:2000,qty:99}]));a.equal(S.left('p2'),6);
S.reverse(b);a(!S.reverse(b));a.equal(S.left(p.id),50);a.equal(S.lastDone(),y);

// same entry, different phones
a.equal(S.S.removed.length,1);const nb=S.day(y).bills;a(nb>0);const y0=S.day(y).sales,n1=S.left('p1'),rm=S.S.removed[0];a(S.putBack(rm.id));a.equal(S.day(y).sales,y0+2800);a.equal(S.left('p1'),n1-2);S.tidy();a.equal(S.S.removed.length,0);
const L=S.left('p3'),b1=S.sell([{pid:'p3',price:2000,qty:2}],'Cash',null,'Owner'),t1=S.day(t).sales;const b2=S.sell([{pid:'p3',price:2000,qty:2}],'Cash',null,'Helper 01');a(b2.reversed);a.equal(S.day(t).sales,t1);a.equal(S.left('p3'),L-2);
const b3=S.sell([{pid:'p3',price:2000,qty:2}],'Cash',null,'Helper 02');a(b3.reversed);const b4=S.sell([{pid:'p3',price:2000,qty:2}],'Cash',null,'Owner');a(!b4.reversed,'second real sale on one phone stays');
const b5=S.sell([{pid:'p3',price:2000,qty:2}],'UPI',null,'Helper 01');a(!b5.reversed,'other payment');
const q0=S.left('p4');S.receive({pid:'p4',qty:12,price:2000,exp:S.monthsOn(5),by:'Owner'});S.receive({pid:'p4',qty:12,price:2000,exp:S.monthsOn(5),by:'Helper 01'});a.equal(S.left('p4'),q0+12);const r0=S.S.removed[0];a.equal(r0.kind,'stock');S.putBack(r0.id);a.equal(S.left('p4'),q0+24);
// order does not matter
const {findSame}=require('../frontend/same-entry.js');const E=[['a','Owner',0],['b','H1',60e3],['c','H2',90e3],['d','Owner',100e3],['e','H1',400e3]].map(([id,device,at])=>({id,kind:'sale',device,at,mode:'Cash',lines:[{item:'x',qty:1,price:5}]}));
const norm=x=>JSON.stringify(findSame(x).sort((p,q)=>p.remove<q.remove?-1:1)),ref=norm([...E]);for(let i=0;i<50;i++)a.equal(norm([...E].sort(()=>Math.random()-.5)),ref);console.log('same',ref);
// four column sheet
const rows=[['Sharma Stores','','',''],['Product Name','Qty','Price','Expiry Date'],['  milk 500 ML ',40,28,S.add(t,4)],['Rice 1 kg','25 pcs','₹68',46900],['Rice 1 kg','25','68',46900],['',5,5,''],['Tea 250 g','',120,'11/2028'],['Sugar 1 kg',2.5,46,'11/2028'],['Bread 400 g',5,'abc',''],['Bath Soap 100 g',10,38,'see pack'],['Dish Bar 200 g',10,20,''],['','','','']];
const hr=S.headRow(rows);a.equal(hr,1);const m=S.guess(rows[hr]);a.deepEqual(m,{exp:3,price:2,qty:1,name:0});const c=S.check(rows.slice(2),m,4);console.log(c.map(x=>[x.row,x.name,x.qty,x.price,x.exp,x.state,x.why].join(' ')).join('\n'));
a.deepEqual(S.guess(['Sr No','Item','Purchase Price','MRP','Quantity','Exp. Dt']),{exp:5,price:3,qty:4,name:1});
for(const [v,e] of [['04/27','2027-04'],['31/04/2027',false],['Apr 2027','2027-04'],['5-Apr-27','2027-04-05'],['2027-04-05','2027-04-05'],['13/2027',false],[46500,'2027-04-23'],['',null],['soon',false]])a.equal(S.readDate(v),e,String(v));
a.equal(S.left('p18'),7);
console.log('all ok; yesterday',S.day(y).sales/100,S.day(y).bills,'dec',S.range(S.add(t,-30),y).sales/100,S.stock().filter(x=>x.low).map(x=>x.p.name),S.stock().filter(x=>x.soon).length)
