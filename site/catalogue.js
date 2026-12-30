// UI samples only. Unit rates, MRP and minimums are illustrative, with GST included.
const products = [
  {id:'wash',name:'Ceramic Wash',groups:['Chemicals','Car care'],pack:'500 ml',unit:'bottle',mrp:600,price:420,min:12,description:'A ceramic car shampoo for washing road grime off body panels and refreshing the finish.'},
  {id:'tyre',name:'Tyre Gleam',groups:['Chemicals','Car care'],pack:'500 ml',unit:'bottle',mrp:499,price:360,min:12,description:'A spray dressing for refreshing the look of clean tyre sidewalls and exterior trim.'},
  {id:'foam',name:'Foam Fusion',groups:['Chemicals','Car care'],pack:'500 ml',unit:'bottle',mrp:449,price:339,min:12,description:'A foaming car shampoo for a bucket wash or foam wash. Designed for removing road dust and grime.'},
  {id:'chain',name:'Chain Cleaner',groups:['Chemicals','Bike care'],pack:'100 ml',unit:'can',mrp:249,price:180,min:12,description:'A degreasing spray for removing old lubricant and road grime from motorcycle chains.'},
  {id:'coating',name:'Ceramic Spray Coating',groups:['Chemicals','Car care'],pack:'650 ml',unit:'bottle',mrp:999,price:749,min:6,description:'A spray-on finish for freshly washed automotive paintwork. Comes in a trigger spray bottle.'},
  {id:'duster',name:'Quick Clean Duster',groups:['Accessories','Car care'],pack:'1 piece',unit:'piece',mrp:899,price:699,min:6,description:'A long-handled car duster for lifting loose surface dust between washes. Includes a protective pouch.'},
  {id:'inflator',name:'Wired Tyre Inflator',groups:['Electronics'],pack:'12 V',unit:'unit',mrp:2999,price:2399,min:4,description:'A portable, vehicle-powered tyre inflator with a digital pressure display and automatic shut-off.'},
  {id:'vacuum',name:'Wet & Dry Vacuum',groups:['Vacuums'],pack:'12 L',unit:'unit',mrp:7999,price:6499,min:1,description:'A 12-litre vacuum with a flexible hose and floor nozzle for wet and dry cleaning.'},
  {id:'microfiber',name:'Microfiber Cloths',groups:['Microfibers','Accessories'],pack:'350 GSM',unit:'pack',mrp:399,price:290,min:12,ext:'png',description:'Soft yellow microfiber cloths for everyday wiping, dusting and polishing.'},
  {id:'drying',name:'Microfiber Drying Towel',groups:['Microfibers','Accessories'],pack:'1,200 GSM',unit:'towel',mrp:899,price:650,min:6,ext:'png',description:'A thick, dual-sided microfiber towel for drying large exterior surfaces after a wash.'},
  {id:'handheld',name:'2-in-1 Car Vacuum',groups:['Vacuums','Electronics'],pack:'12 V',unit:'unit',mrp:2499,price:1899,min:4,ext:'png',description:'A handheld vacuum cleaner and tyre inflator with a built-in LED light and accessories for small spaces.'},
  {id:'starter',name:'4-in-1 Jump Starter',groups:['Electronics'],pack:'6,000 mAh',unit:'unit',mrp:6499,price:5199,min:2,ext:'png',description:'A car and bike jump starter with a digital tyre inflator, power bank and LED torch.'}
].map((p,index)=>({ext:'jpg',...p, index, sku:'HR-'+String(index+1).padStart(3,'0'), margin:Math.round((1-p.price/p.mrp)*100)}));

// Preserve sample SKU numbers when changing the first four tiles shown on mobile.
const featured=['vacuum','wash','inflator','microfiber'];
const catalogue=[...featured.map(id=>products.find(p=>p.id===id)),...products.filter(p=>!featured.includes(p.id))];
const categories={
  'All products':'grid',Vacuums:'vacuum',Electronics:'bolt',Chemicals:'drops',Microfibers:'cloth',
  Accessories:'layers','Car care':'car','Bike care':'bike'
};

const warehousePhotos = [
    ['warehouse/03','Wet & dry vacuums','Hoora vacuum cleaner cartons stacked on wooden pallets'],
    ['warehouse/08','Vehicle care sprays','Shelves of red and black Hoora Rodent Repel cans'],
    ['warehouse/10','Branded packaging','Wrapped Hoora boxes on the warehouse racks'],
    ['warehouse/01','Bike care range','Shelves of Hoora chain cleaner and sprays'],
    ['warehouse/04','Equipment storage','Hoora vacuum cleaner cartons in the warehouse']
];

const iconPaths={
  menu:'M3 6h18M3 12h18M3 18h18',
  x:'M6 6l12 12M6 18 18 6',
  right:'M4 12h16M13 5l7 7-7 7',
  left:'M20 12H4m7-7-7 7 7 7',
  down:'M12 4v16M5 13l7 7 7-7',
  up:'M12 20V4M5 11l7-7 7 7',
  plus:'M5 12h14M12 5v14',
  minus:'M5 12h14',
  check:'M4 12l5 5L20 6',
  play:'M7 4l12 8L7 20Z',
  pause:'M8 5v14M16 5v14',
  info:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0ZM12 11v5M12 7.5v.2',
  help:'M22 12A10 10 0 1 1 2 12a10 10 0 1 1 20 0ZM9 9a3 3 0 1 1 4.7 2.47Q12 12.5 12 14m0 2.7v.1',
  list:'M8 5H5q-1 0-1 2v13q0 2 2 2h12q2 0 2-2V7q0-2-2-2h-2M9 3h6q1 0 1 1v2q0 1-1 1H9Q8 7 8 6V4q0-1 1-1ZM8 12h8M8 16h6',
  pin:'M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z',
  car:'M5 10l2-5h10l2 5m0 0H5l-3 3v5h20v-5l-3-3ZM5 14h2m10 0h2M4 18v2h3v-2m10 0v2h3v-2',
  tv:'M4 7h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2ZM7 2l5 5 5-5',
  grid:'M3 3h7v7H3ZM14 3h7v7h-7ZM3 14h7v7H3ZM14 14h7v7h-7Z',
  bike:'M8.5 16.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM22.5 16.5a3.5 3.5 0 1 1-7 0 3.5 3.5 0 0 1 7 0ZM5 16.5 9 10h7l-5 6.5H5M2 8h5l4 8.5m8 0L15 5h-3',
  layers:'M12 3 2 8l10 5 10-5-10-5ZM2 12l10 5 10-5M2 16l10 5 10-5',
  box:'M12 2 3 7v10l9 5 9-5V7l-9-5ZM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5',
  search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0ZM16 16l5.5 5.5',
  expand:'M14 4h6v6m0-6-7 7M4 14v6h6m-6 0 7-7',
  shield:'M12 2 21 5.5V11c0 5.3-3.6 8.4-9 11-5.4-2.6-9-5.7-9-11V5.5ZM8 11.5l2.8 2.8 5.4-5.5',
  trend:'m3 17 6-6 4 4 8-9M14 6h7v7',
  photos:'M6 16V4q0-2 2-2h12q2 0 2 2v12Zm0-3 5-5 4 4 3-3 4 4M2 7v14h15',
  shop:'M5 3h14l3 6q0 5-5 2-3 3-5 0-3 3-5 0-5 3-5-2ZM4 12v9h16v-9M10 21v-6h4v6',
  truck:'M6 18a2 2 0 1 1 4 0 2 2 0 1 1-4 0ZM16 18a2 2 0 1 1 4 0 2 2 0 1 1-4 0ZM6 18H2V5h12v13h-4m4 0h2m4 0h2v-6l-3-4h-5',
  lock:'M5 10h14v11H5ZM8 10V7a4 4 0 0 1 8 0v3m-4 4v3',
  mail:'M2 5h20v14H2ZM2 5l10 8L22 5',
  phone:'M5 3h4l1 5-2 2c1 3 3 5 6 6l2-2 5 1v4q0 3-4 2C9 19 5 15 3 7q-1-4 2-4Z',
  trash:'M3 6h18M6 6l1 15h10l1-15M9 6V3h6v3m-5 5v5m4-5v5',
  more:'M5 9l7 7 7-7'
};
