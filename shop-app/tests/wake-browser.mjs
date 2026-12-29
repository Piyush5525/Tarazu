/* "Hello Tara" by itself after login, in real, hidden Chrome: node tests/wake-browser.mjs
   A computer-made clip plays as the microphone. Not a test with people, a shop or a phone.
   TARA_EAR: the folder with the browser files. TARA_SOUND: the folder with the clips. */
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
const at = p => fileURLToPath(new URL('../' + p, import.meta.url)), ear = process.env.TARA_EAR ??= at('frontend/ear'), clip = join(process.env.TARA_SOUND ?? at('backend/tests/sound'), 'hello-tara-english.wav');
if (!existsSync(join(ear, 'wake.json')) || !existsSync(clip)) { console.log('SKIPPED, nothing was tested: the "Hello Tara" files or clips are not here. Set TARA_EAR and TARA_SOUND.'); process.exit(0); }
process.env.CHROME_FLAGS = ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--use-file-for-fake-audio-capture=' + clip].join('|');
const { check, eq, errors, main, open, own } = await import('./browser.mjs'), sleep = ms => new Promise(r => setTimeout(r, ms));
const track = `const g=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);window.mics=[];navigator.mediaDevices.getUserMedia=async o=>{const s=await g(o);if(o.audio)mics.push(...s.getAudioTracks());return s};window.live=()=>mics.filter(t=>t.readyState==='live').length;`;
const inside = `await until(()=>Book.name&&!document.body.classList.contains('locked'),'the book');`;

main(async () => {
  const a = await open(track); await sleep(500); eq('before login the microphone is not used', await a.run('return mics.length'), 0);
  await a.run(`q('#l-id').value='owner';q('#l-pass').value='MadeUp-Pass-123';q('#lform').requestSubmit();await until(()=>q('.drop1')||!document.body.classList.contains('locked'),'login done');q('#lform')?.requestSubmit();${inside}`);
  check('after login she listens without any switch', await a.run(`return !!await until(()=>TARA.v.wake,'listening',20000)`)); check('the clip "Hello Tara" opens her window', await a.run(`return !!await until(()=>!q('#chat').hidden&&TARA.v.msgs[0]?.t==='Hello, I am listening','her window',20000)`));
  eq('the switch shows on', await a.run(`return q('#tw').getAttribute('aria-checked')`), 'true');
  eq('the switch stops the microphone', await a.run(`TARA.wake();await new Promise(r=>setTimeout(r,300));return [TARA.v.wake,live(),q('#tw').getAttribute('aria-checked')]`), [false, 0, 'false']);
  // a reload with no tap at all, as after pressing F5
  await a.run(`localStorage.setItem('tz-in','1')`); await a.cmd('Page.reload'); const look = async js => (await a.cmd('Runtime.evaluate', { expression: js, returnByValue: true })).result?.result?.value; let on = false; for (let i = 0; i < 60 && !on; i++) { await sleep(150); on = await look(`typeof TARA!=='undefined'&&(TARA.v.wake||TARA.ear.ctx?.state==='suspended')`); }
  const held = !(await look('TARA.v.wake')); console.log('NOTE after a reload Chrome ' + (held ? 'waits for the first tap' : 'listens at once')); if (held) { eq('the hint asks for a tap', await look(`document.querySelector('#hint').hidden`), false); for (const type of ['mousePressed', 'mouseReleased']) await a.cmd('Input.dispatchMouseEvent', { type, x: 640, y: 160, button: 'left', clickCount: 1 }); }
  check('opened again, she is on again', await a.run(`return !!await until(()=>TARA.v.wake,'listening',15000)`));
  await a.run('A.logout()'); eq('logging out stops the microphone', await a.run(`await new Promise(r=>setTimeout(r,600));return [TARA.v.wake,live()]`), [false, 0]);
  await a.load(); await a.run(`document.body.classList.remove('locked');TARA.auto();A.logout();await new Promise(r=>setTimeout(r,4000))`); eq('logging out while she gets ready leaves no microphone on', await a.run('return [TARA.v.wake,TARA.v.loading,live()]'), [false, false, 0]);
  eq('no request went to another address', own(), []); eq('no errors on the page', errors, []);
});
