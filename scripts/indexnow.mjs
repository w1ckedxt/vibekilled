// Manual release task. Do not send minute-by-minute status changes.
import { randomBytes } from 'node:crypto';
import { mkdir,readFile,writeFile } from 'node:fs/promises';
import { strict as assert } from 'node:assert';
import { origin, serviceUrl } from '../shared/services.ts';
import { services } from '../shared/model.ts';

const directory=new URL('../.local/',import.meta.url);
const file=new URL('indexnow.json',directory);
const mode=process.argv[2];
if(mode==='--init'){
  await mkdir(directory,{recursive:true,mode:0o700});
  await writeFile(file,JSON.stringify({INDEXNOW_KEY:randomBytes(20).toString('hex')})+'\n',{mode:0o600,flag:'wx'});
  console.log('Created the local IndexNow proof for the next authorised Wrangler deployment.');
}else if(mode==='--check'||mode==='--submit'){
  const {INDEXNOW_KEY:key}=JSON.parse(await readFile(file,'utf8'));
  assert.ok(/^[0-9a-f]{40}$/.test(key));
  const options={redirect:'error',signal:AbortSignal.timeout(25000)};
  const proof=await fetch(origin+'/'+key+'.txt',options);
  assert.ok(proof.status===200&&(await proof.text()).trim()===key,'Check the live IndexNow key file');
  const xml=await (await fetch(origin+'/sitemap.xml',options)).text();
  const urlList=[...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]);
  assert.deepEqual(urlList,[origin+'/',...services.map(serviceUrl),origin+'/developers']);
  for(const url of urlList){
    const r=await fetch(url,options);
    assert.ok(r.ok && !r.headers.get('x-robots-tag')?.includes('noindex') &&
      (await r.text()).includes('rel="canonical" href="'+url+'"'),url);
  }
  console.log('Ownership proof and',urlList.length,'live canonical pages verified');
  if(mode==='--submit'){
    const r=await fetch('https://api.indexnow.org/indexnow',{...options,method:'POST',
      headers:{'content-type':'application/json; charset=utf-8'},
      body:JSON.stringify({host:new URL(origin).hostname,key,urlList})});
    console.log('IndexNow response',r.status);
    await r.body?.cancel();
    assert.ok([200,202].includes(r.status),'IndexNow did not accept the URL submission');
  }
}else throw Error('Run with --init, --check or --submit');
