const {chromium}=require('@playwright/test');const fs=require('node:fs');
const app=require('../server'),release=require('../data/catalog-releases/hotwheels2-2026-12.json'),seed=require('../storefront/catalog.json');
(async()=>{
 const server=app.listen(0,'127.0.0.1');await new Promise(r=>server.once('listening',r));
 const base=process.env.VERIFY_BASE_URL||'http://127.0.0.1:'+server.address().port;
 const browser=await chromium.launch({headless:true});const context=await browser.newContext({viewport:{width:1440,height:1000}});const page=await context.newPage();page.setDefaultNavigationTimeout(60000);
 const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto(base+'/collections');await page.locator('.product-card').first().waitFor();
 const data=await page.evaluate(async()=>await (await fetch('/api/catalog')).json());const report={base,totalProducts:data.products.length,addedProducts:[],runtimeErrors:errors};
 for(const id of release.productIds){const expected=seed.find(p=>p.id===id),p=data.products.find(p=>p.id===id);if(!p||p.name!==expected.name||p.priceCents!==expected.priceCents||p.description!==expected.description||JSON.stringify(p.images)!==JSON.stringify(expected.images))throw Error('Published import mismatch '+id);
  const r=await page.goto(base+'/product?id='+id);await page.locator('.detail h1').waitFor();if(r.status()!==200||!(await page.locator('.detail h1').textContent()).includes(p.name))throw Error('Product page mismatch '+id);
  const decoded=await page.evaluate(async images=>{for(const url of images){const im=new Image();im.src=url;await im.decode();if(!im.naturalWidth)throw Error('Broken image '+url)}return images.length;},p.images);
  report.addedProducts.push({id,name:p.name,priceCents:p.priceCents,imagesDecoded:decoded,status:200});
 }
 await page.goto(base+'/product?id='+release.productIds[2]);await page.locator('.detail h1').waitFor();if(!(await page.locator('main').textContent()).includes('curved or wavy'))throw Error('Source card condition note missing');await page.screenshot({path:'.qa/import-pantone-desktop.png',fullPage:true});
 await page.setViewportSize({width:390,height:900});await page.screenshot({path:'.qa/import-pantone-phone.png',fullPage:true});if(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth))throw Error('Imported product phone overflow');
 await page.goto(base+'/product?id='+release.productIds[8]);await page.locator('.detail h1').waitFor();if(!(await page.locator('main').textContent()).includes('1:43'))throw Error('Larger-scale model mislabeled');
 report.imagesDecoded=report.addedProducts.reduce((n,p)=>n+p.imagesDecoded,0);report.verifiedAt=new Date().toISOString();fs.writeFileSync('.qa/import-verification.json',JSON.stringify(report,null,2));
 console.log(JSON.stringify({base,totalProducts:report.totalProducts,addedProducts:report.addedProducts.length,imagesDecoded:report.imagesDecoded,runtimeErrors:errors},null,2));await browser.close();server.close();if(errors.length)process.exitCode=1;
})().catch(e=>{console.error(e);process.exit(1)});
