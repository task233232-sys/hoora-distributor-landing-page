// Export the last published page for review without the server.
import {readFileSync,writeFileSync} from 'node:fs';
import {offlinePage} from '../site/offline.js';

const site=new URL('../site/',import.meta.url);
const read=path=>readFileSync(new URL(path,site),'utf8');
const published=JSON.parse(read('content.js').replace(/^\s*window\.HOORA\s*=\s*/,'').replace(/;\s*$/,''));
const types={woff2:'font/woff2',png:'image/png',jpg:'image/jpeg',jpeg:'image/jpeg',webp:'image/webp'};
const uri=path=>'data:'+types[path.split('.').pop().toLowerCase()]+';base64,'+readFileSync(new URL(path,site)).toString('base64');
const html=await offlinePage(published,read,uri);
writeFileSync(new URL('../Hoora-Wholesale.html',import.meta.url),html);
