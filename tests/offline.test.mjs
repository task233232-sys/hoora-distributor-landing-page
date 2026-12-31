import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {Script} from 'node:vm';
import {offlinePage} from '../site/offline.js';

const read=path=>readFileSync(new URL('../site/'+path,import.meta.url),'utf8');
const content=()=>JSON.parse(read('content.js').split('window.HOORA = ')[1].trim().slice(0,-1));

test('offline download embeds assets and excludes hidden products and local capture',async()=>{
  const page=content();
  page.products[0].active=false;
  page.products[0].name='Hidden sample product';
  page.form.capture=true;
  page.hero.lead='Test </script><script>';
  const paths=new Set();
  const html=await offlinePage(page,read,path=>{
    const bytes=readFileSync(new URL('../site/'+path,import.meta.url));
    assert.ok(bytes.length>0);
    paths.add(path);
    return 'data:application/octet-stream;base64,'+bytes.toString('base64');
  });
  assert.ok(paths.has(page.hero.image) && paths.has(page.brand.logo));
  assert.ok(paths.has('assets/fonts/dm-sans.woff2'));
  assert.ok(page.products.filter(p=>p.active).every(p=>paths.has(p.image)));
  assert.ok(!html.includes('Hidden sample product'));
  assert.ok(!/<script src=|rel="stylesheet"|url\(assets\//.test(html));
  assert.equal(html.match(/<\/script>/g)?.length,1);
  const script=html.split('<script>')[1].split('</script>')[0];
  new Script(script);
  const exported=JSON.parse(script.split('\n')[0].slice('window.HOORA = '.length,-1));
  assert.equal(exported.hero.lead,page.hero.lead);
  assert.equal(exported.form.capture,false);
  assert.equal(page.form.capture,true);
});

test('invalid products stop export before files are read',async()=>{
  const page=content();
  page.products[0].min=0;
  await assert.rejects(offlinePage(page,()=>assert.fail('read invalid file')),/min/);
});
