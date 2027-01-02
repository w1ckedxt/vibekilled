import { chromium } from 'playwright-core';
import { existsSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { person } from './runtime.mjs';

export async function inChrome(fn) {
  const temp=await mkdtemp(join(tmpdir(),'vibekilled-browser-'));
  const original=process.env.TMPDIR;
  process.env.TMPDIR=temp;
  let browser;
  try {
    const mac='/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    browser=await chromium.launch({
      headless:true,executablePath:process.env.CHROME_PATH || (existsSync(mac)?mac:undefined),
      args:['--mute-audio','--disk-cache-size=12582912','--disable-background-networking'],
    });
    await fn(browser);
  }finally{
    await browser?.close();
    if(original)process.env.TMPDIR=original;
    else delete process.env.TMPDIR;
    await rm(temp,{recursive:true,force:true});
  }
}

// The counts leave programs out, and a driven headless Chrome is one. A test that counts visits says it is a person.
export async function asPerson(browser,options) {
  const page=await browser.newPage({...options,userAgent:person});
  await page.addInitScript(()=>Object.defineProperty(Navigator.prototype,'webdriver',{get:()=>false}));
  return page;
}

export async function observe(page,errors) {
  page.setDefaultTimeout(12000);
  const logs={station:0,mp3:0};
  page.on('pageerror',e=>{errors.push(e.message);console.error('Page error',e.message);});
  page.on('console',msg=>{
    if(msg.type()==='error' && !msg.text().includes('401'))console.warn('Browser',msg.text().slice(0,170));
  });
  page.on('request',req=>{
    if(req.url().includes('/api/station'))logs.station++;
    if(req.url().includes('leonidaguesser.com/media/'))logs.mp3++;
  });
  await page.addInitScript(()=>{
    const Audio=window.Audio;
    window.testChannels=[];
    window.Audio=class extends Audio {
      constructor(...args){super(...args);window.testChannels.push(this);}
    };
  });
  return logs;
}
export async function checkRadio(page) {
  await page.waitForFunction(()=>window.testChannels.some(a=>a.src.startsWith('https://leonidaguesser.com/media/')
    && a.played.length && a.played.end(0)-a.played.start(0)>0.25 && !a.muted && !a.paused && a.volume>0 && a.readyState>=2),null,{timeout:20000})
    .catch(async e=>{
      console.warn('Player',await page.locator('#playing').textContent(),await page.evaluate(()=>window.testChannels.map(a=>[a.readyState,a.paused,a.error?.message])));
      throw e;
    });
  console.log('Playing',await page.locator('#playing').textContent());
}
export async function checkStopped(page){
  await page.waitForFunction(()=>window.testChannels.every(a=>a.paused && !a.hasAttribute('src')));
}
