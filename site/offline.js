// Share the same offline build between the browser and CLI. Neither renders private drafts.
import {validate} from './validate.js';

export async function offlinePage(content,read,uri){
  const errors=validate(content);
  if(errors.length)throw new Error(errors[0]);
  const published=structuredClone(content);
  published.products=published.products.filter(product=>product.active);
  published.form.capture=false;
  const files=new Set([published.brand.logo,...published.products.map(p=>p.image)]);
  if(published.sections.hero)files.add(published.hero.image);
  if(published.sections.warehouse)published.warehouse.photos.forEach(p=>files.add(p.image));
  if(published.sections.media)published.media.items.forEach(p=>{if(p.image)files.add(p.image)});
  const [template,css,icons,bind,app]=await Promise.all(['index.html','styles.css','catalogue.js','bind.js','app.js'].map(read));
  const styles=[...css.matchAll(/url\((assets\/[\w./-]+)\)/g)].map(m=>m[1]);
  const assets=new Map();
  for(const path of new Set([...files,...styles])){
    if(!/^assets\/[\w-]+\/[\w-]+\.(?:woff2|png|jpe?g|webp)$/i.test(path))throw new Error('Unsupported file '+path);
    assets.set(path,await uri(path));
  }
  const embedded=Object.fromEntries([...files].map(path=>[path,assets.get(path)]));
  const json=value=>JSON.stringify(value).replaceAll('<','\\u003c');
  const js=['window.HOORA = '+json(published)+';','window.HOORA_FILES = '+json(embedded)+';',icons,bind,app].join('\n');
  const stylesText=css.replace(/url\((assets\/[\w./-]+)\)/g,(_,path)=>'url('+assets.get(path)+')');
  return template.replace(/  <link rel="preload".*\n/g,'')
    .replace(/<link rel="stylesheet" href="styles\.css(?:\?[^"]*)?">/,()=>'<style>'+stylesText+'</style>')
    .replace(/  <script src=.*\n/g,'')
    .replace('</body>',()=>'<script>'+js+'</script></body>');
}
