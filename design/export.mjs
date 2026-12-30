// Package the landing page into one file for local review, without a web server.
// Run "node design/export.mjs" after changing anything in site/.
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
const site=new URL('../site/',import.meta.url);
const read=path=>readFileSync(new URL(path,site),'utf8');
const uri=path=>{
  const type=path.endsWith('woff2')?'font/woff2':path.endsWith('png')?'image/png':'image/jpeg';
  return 'data:'+type+';base64,'+readFileSync(new URL(path,site)).toString('base64');
};
const data={};
for(const name of readdirSync(new URL('assets/products/',site))){
  if(!/\.(jpg|png)$/.test(name)||name.startsWith('hoora-'))continue;
  data['products/'+name]=uri('assets/products/'+name);
}
for(const file of ['warehouse/01','warehouse/03','warehouse/04','warehouse/08','warehouse/10']){
  data[file]=uri('assets/'+file+'.jpg');
}
const js=read('app.js')
  .replace('assets/products/${p.id}.${p.ext}',"${embeddedMedia['products/'+p.id+'.'+p.ext]}")
  .replaceAll('assets/${url}.jpg','${embeddedMedia[url]}');
const html=read('index.html')
  .replace(/  <link rel="preload".*\n/g,'')
  .replace('<link rel="stylesheet" href="styles.css">',()=>'<style>'+read('styles.css')+'</style>')
  .replace(/assets\/[\w./-]+\.(?:png|jpg|woff2)/g,uri)
  .replace(/  <script src=.*\n/g,'')
  .replace('</body>',()=>'<script>const embeddedMedia='+JSON.stringify(data)+';\n'+read('catalogue.js')+'\n'+js+'</script></body>');
writeFileSync(new URL('../Hoora-Wholesale.html',import.meta.url),html);
