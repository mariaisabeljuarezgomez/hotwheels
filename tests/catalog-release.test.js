const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');const path=require('node:path');
const {createStore}=require('../lib/garage-store');
const release=require('../data/catalog-releases/hotwheels2-2026-12.json');
test('the archive release adds 30 records to an existing store once, backs up first, and preserves owner data',()=>{
 const directory=fs.mkdtempSync(path.join(__dirname,'../.qa/release-'));
 const fresh=createStore({directory,durable:true});const legacy=structuredClone(fresh.state);
 legacy.products=legacy.products.filter(p=>!release.productIds.includes(p.id));
 legacy.media=legacy.media.filter(m=>!m.url.includes('/hw2-'));delete legacy.catalogReleases;
 legacy.users=[{id:'preserved-owner',username:'owner.example',name:'Existing owner',role:'owner',active:true,passwordHash:'preserved-hash'}];
 legacy.sessions=[{tokenHash:'preserved-session',csrf:'preserved-csrf',userId:'preserved-owner',expires:Date.now()+100000}];
 legacy.settings.live.tagline='Owner-approved tagline';legacy.products[0].draft.priceCents=12345;
 const file=path.join(directory,'garage.json');fs.writeFileSync(file,JSON.stringify(legacy));
 const migrated=createStore({directory,durable:true});
 assert.equal(migrated.state.installationId,legacy.installationId);
 assert.equal(migrated.state.products.length,legacy.products.length+30);
 assert.deepEqual(migrated.state.users,legacy.users);assert.deepEqual(migrated.state.sessions,legacy.sessions);
 assert.deepEqual(migrated.state.settings,legacy.settings);
 assert.equal(migrated.state.products[0].draft.priceCents,12345);
 assert.deepEqual(migrated.state.catalogReleases,[release.id]);
 for(const id of release.productIds){const p=migrated.state.products.find(p=>p.id===id);assert.ok(p.live);assert.equal(p.draft.quantity,null);for(const img of p.draft.images)assert.ok(migrated.knownMedia(img,'image'));}
 const snapshot=JSON.parse(fs.readFileSync(path.join(directory,'backups',fs.readdirSync(path.join(directory,'backups'))[0])));
 assert.equal(snapshot.products.length,legacy.products.length);
 const revision=migrated.state.revision;const reopened=createStore({directory,durable:true});assert.equal(reopened.state.revision,revision);
 reopened.update('test-owner','Owner permanently removed an imported example',s=>s.products=s.products.filter(p=>p.id!==release.productIds[0]));
 assert.equal(createStore({directory,durable:true}).state.products.length,legacy.products.length+29);
});
test('the supplied archive has 30 distinct imports, matching provenance and real photos',()=>{
 const catalog=require('../storefront/catalog.json'),provenance=require('../CATALOG_PROVENANCE.json');
 assert.equal(release.productIds.length,30);assert.equal(new Set(release.productIds).size,30);
 for(const id of release.productIds){const p=catalog.find(p=>p.id===id),source=provenance.find(p=>p.id===id);assert.equal(p.brand,'Hot Wheels');assert.ok(p.description.length>=150);assert.equal(p.priceCents,source.priceCents);assert.equal(p.images.length,source.sourceImages.length);assert.ok(source.sourceProductId);assert.match(p.priceBasis,/supplied catalog snapshot/);}
});
