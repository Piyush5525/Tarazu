/* Tara's window: her name, and moving between screens. Her answers are tested in the Tarazu folder and in app-browser.mjs. */
const { openScreen, wakeRest, spoken } = require('../frontend/tara.js');
const A=require('node:assert');for(const [s,e] of [['hello tara',''],['Hello, Tara.',''],['हेलो तारा आज कितनी बिक्री हुई','आज कितनी बिक्री हुई'],['suno tara kya kam hai','kya kam hai'],['सुनो तारा',''],['hey Tara what is low',null],['hello target',null],['the tara',null],['hello there',null],['say hello to tara',null]])A.equal(wakeRest(s),e,s);
const go = q => openScreen(q, 'en')?.run ?? null;
for (const [q, run] of [['open stock', 'go:stock'], ['स्कैन खोलो', 'go:scan'], ['naya bill kholo', 'bill'], ['naya bill dikhao', 'bill'], ['stock dikhao', 'go:stock'], ['open the reports', 'go:reports'], ['udhaar kholo', 'go:more-udhaar'], ['open sales calendar', 'go:sell']]) A.equal(go(q), run, q);
for (const q of ['how much stock is left', 'aaj kitni sale hui', 'आज कितनी बिक्री हुई?', 'stock kitna hai', 'profit this month', 'add five packets', 'delete the last bill', 'report', 'milk', 'aaj ke saare bill dikhao', 'bill dikhao', 'आज के बिल दिखाओ']) A.equal(go(q), null, q); // questions go to the read-only assistant
A.equal(spoken('Sale: ₹5,739 from 46 bills. Milk 500 ml', 'en'), 'Sale: 5739 rupees from 46 bills. Milk 500 millilitre'); A.equal(spoken('₹60 बाकी', 'hi'), '60 रुपये बाकी');
const source = require('node:fs').readFileSync(require('node:path').join(__dirname, '../frontend/tara.js'), 'utf8'); A.ok(!/window\.claude|fetch\(['"`]|https?:/.test(source), 'nothing in her window may send anything out');
console.log('Tara: all passed');
