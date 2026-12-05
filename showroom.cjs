const fs = require('node:fs');
const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const {createStore, secret, hash} = require('./lib/garage-store');
const {adminApi, hasAdminSession} = require('./lib/admin-api');

const root = path.join(__dirname,'dist');
const admin = path.join(__dirname,'admin');
const source = JSON.parse(fs.readFileSync(path.join(root,'seed.json'),'utf8'));
const original = new Map(source.products.map(product => [idFor(product),product]));
const placeholder = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="480" height="480"><text x="240" y="244" text-anchor="middle" fill="#333" font-size="22">Photo coming soon</text></svg>');
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));

function idFor(product) { return 'archive-' + path.basename(product.image,'.webp'); }
function category(product) {
  if (/^matchbox/i.test(product.vendor) || /^matchbox /i.test(product.title)) return 'Matchbox';
  if (/^hot wheels/i.test(product.vendor) || /^hot wheels /i.test(product.title)) {
    const isCase = /factory sealed|case.*\(\d+ (?:cars|sets|pieces)/i.test(product.title)
      || product.tags.some(tag => /^cases?$/i.test(tag));
    return isCase ? 'Hot Wheels Cases' : 'Hot Wheels';
  }
  return 'Other diecast';
}

function createShowroom({directory,setupHash,secure=false}) {
  const seed = {
    products:source.products.map((p,order)=>({
      id:idFor(p),name:p.title.slice(0,160),brand:p.vendor||'',category:category(p),kind:'vehicle',
      series:'',scale:'',packaging:'',condition:'',sku:p.sku,description:p.description,priceCents:Math.round(p.price*100),
      quantity:p.sold?0:null,options:['Standard'],highlights:[],images:['/storefront'+p.image],order,
      featured:category(p)==='Hot Wheels'&&!p.sold,
    })),
    pages:source.pages,
    settings:{brandName:'Tim’s Diecast Garage',brandShort:'Tim’s',brandSubtitle:'Diecast Garage',
      location:'Arizona, United States',tagline:'Browse Hot Wheels, Matchbox and more diecast.',
      footerNote:'Independent collector showroom.',supportEmail:'',
      announcement:'Showroom preview. Sample listings in USD.',heroLine1:'All Products',heroLine2:'',
      heroDescription:'Browse Hot Wheels, Matchbox and more diecast.',heroProductId:'',featuredIds:[],
      homeFilmUrl:'',logoUrl:'',theme:'copper',shippingCents:0,freeShippingThresholdCents:0},
  };
  const mediaFile = url => path.join(root,'media',path.basename(url));
  const store = createStore({directory,durable:true,seed,mediaFile});
  const app = express();
  if (secure) app.set('trust proxy',1);
  app.disable('x-powered-by');
  app.use(helmet({contentSecurityPolicy:{directives:{'img-src':["'self'",'data:'],
    'script-src':["'self'"],'style-src':["'self'","'unsafe-inline'"],'media-src':["'self'"],
    'upgrade-insecure-requests':null}},strictTransportSecurity:secure ? undefined : false}));
  app.use((_req,res,next)=>{res.set('X-Robots-Tag','noindex, nofollow');next();});
  app.use(express.json({limit:'256kb'}));
  app.use('/api/admin',adminApi(store,{secure,setupHash}));
  app.get('/admin',(_req,res)=>res.set('Cache-Control','no-store').sendFile(path.join(admin,'index.html')));
  app.use('/admin-assets',express.static(admin,{index:false}));

  function canReadMedia(req,url) {
    return hasAdminSession(req,store,secure) || store.state.settings.live.homeFilmUrl===url || store.state.settings.live.logoUrl===url
      || store.state.products.some(p=>p.live&&!p.archived&&!p.deletedAt&&(p.live.images.includes(url)||p.live.videoUrl===url));
  }
  for(const [prefix,folder] of [['/storefront/media',path.join(root,'media')],['/media',path.join(store.directory,'uploads')]]) {
    app.use(prefix,(req,res,next)=>canReadMedia(req,prefix+req.path)?next():res.sendStatus(404),
      express.static(folder,{index:false,dotfiles:'deny',cacheControl:false,setHeaders:res=>res.set('Cache-Control','private, no-store')}));
  }

  function productsForStorefront(products) {
    return products.map(p=>{
      const archived = original.get(p.id);
      const record=store.state.products.find(record=>record.id===p.id);
      const created = archived?.created || record?.createdAt || record?.updatedAt || new Date(0).toISOString();
      return {...p,title:p.name,href:archived?.href||'/products/'+p.id,image:p.images[0]||placeholder,
        created,price:p.priceCents/100,sold:p.quantity===0,was:0};
    });
  }
  app.get('/catalogue.js',(_req,res)=>{
    const {products,settings,pages}=store.catalog();
    const publicPages=Object.fromEntries(Object.entries(pages).map(([id,page])=>[id,page[0]]));
    res.type('application/javascript').set('Cache-Control','no-store').send(
      'window.TIM_CATALOGUE='+JSON.stringify(productsForStorefront(products))+
      ';window.TIM_SETTINGS='+JSON.stringify(settings)+';window.TIM_PAGE_LABELS='+JSON.stringify(publicPages)+';');
  });
  app.get('/health',(_req,res)=>res.json({status:'ok',storageReady:store.durable,storageId:store.state.installationId}));
  app.get('/pages/:id',(req,res)=>{
    const {settings,pages}=store.catalog();
    const page=Object.hasOwn(pages,req.params.id)&&pages[req.params.id];
    if(!page)return res.sendStatus(404);
    const [,title,content]=page;
    const contact=req.params.id==='contact'&&settings.supportEmail
      ? '<p><a href="mailto:'+escape(settings.supportEmail)+'">'+escape(settings.supportEmail)+'</a></p>' : '';
    res.set('Cache-Control','no-store').type('html').send(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)} | ${escape(settings.brandName)}</title><link rel="stylesheet" href="/style.css"></head><body><header class="utility-header wrap"><a href="/" class="wordmark"><span>${escape(settings.brandShort)}</span> ${escape(settings.brandSubtitle)}</a><a href="/">Browse the collection</a></header><main class="utility wrap"><h1>${escape(title)}</h1>${contact}${content}</main><footer class="utility-footer wrap"><a href="/pages/contact">Contact &amp; FAQ</a> <a href="/pages/privacy">Privacy notice</a> <a href="/pages/terms">Terms of use</a></footer></body></html>`);
  });
  app.get('/products/:id',(req,res)=>{
    const products=productsForStorefront(store.catalog().products);
    const product=products.find(p=>p.id===req.params.id||p.href==='/products/'+req.params.id);
    if(!product)return res.status(404).type('text').send('This listing is no longer available.');
    if(product.href!=='/products/'+req.params.id)return res.redirect(product.href);
    res.sendFile(path.join(root,'index.html'));
  });
  app.get(['/','/collections/all-products','/collections/hot-wheels','/collections/hot-wheels-cases',
    '/collections/matchbox','/customer_authentication/redirect'],(_req,res)=>res.sendFile(path.join(root,'index.html')));
  app.get(['/main.js','/style.css'],(req,res)=>res.sendFile(path.join(root,req.path)));
  app.use((_req,res)=>res.sendStatus(404));
  app.use((error,_req,res,_next)=>{
    if(res.headersSent)return _next(error);
    const status=error.code==='LIMIT_FILE_SIZE'?413:error.status||500;
    if(status>=500)console.error(error.message);
    res.status(status).json({error:status===413?'The file is too large.':status<500?error.message:'Unable to complete the request.'});
  });
  return {app,store};
}

function start() {
  const directory=path.resolve(process.env.DATA_DIR||path.join(__dirname,'.runtime'));
  const port=Number(process.env.TIM_PREVIEW_PORT||process.env.PORT||56568);
  const secure=process.env.NODE_ENV==='production';
  const bind=secure?'0.0.0.0':'127.0.0.1';
  if(secure&&(!process.env.DATA_DIR||!process.env.ADMIN_SETUP_HASH))throw Error('Configure DATA_DIR and ADMIN_SETUP_HASH first.');
  if(process.env.RAILWAY_PROJECT_ID){
    const mount=process.env.RAILWAY_VOLUME_MOUNT_PATH;
    const relative=mount&&path.relative(path.resolve(mount),directory);
    if(!mount||!fs.existsSync(mount)||relative==='..'||relative.startsWith('..'+path.sep)||path.isAbsolute(relative)){
      throw Error('The showroom needs its Railway volume mounted at the configured DATA_DIR.');
    }
  }
  let setupHash=process.env.ADMIN_SETUP_HASH;
  const existing=path.join(directory,'garage.json');
  const claimed=fs.existsSync(existing)&&JSON.parse(fs.readFileSync(existing,'utf8')).users.length>0;
  if(!setupHash&&!claimed) {
    fs.mkdirSync(directory,{recursive:true});
    const access=path.join(directory,'Private owner setup.md');
    if(!fs.existsSync(access)) {
      const code=secret();
      fs.writeFileSync(access,`# Private owner setup\n\n[Create the owner account](http://127.0.0.1:${port}/admin#setup=${code})\n\nChoose your own password and store the recovery code shown after setup. Keep this file private.\n`,{flag:'wx',mode:0o600});
    }
    const code=fs.readFileSync(access,'utf8').match(/#setup=([a-f0-9]{64})/)?.[1];
    if(!code)throw Error('Local setup file is invalid.');
    setupHash=hash(code);
  }
  const {app}=createShowroom({directory,setupHash,secure});
  app.listen(port,bind,()=>console.log('Tim’s showroom and admin are listening on port '+port));
}
if(require.main===module)start();
module.exports={createShowroom,start};
