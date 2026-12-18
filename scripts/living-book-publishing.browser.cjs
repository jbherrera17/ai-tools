const {chromium}=require('playwright');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const base=process.env.LIVING_BOOK_BASE_URL||'http://127.0.0.1:3000';
const artifacts='/tmp/living-book-product-artifacts';fs.mkdirSync(artifacts,{recursive:true});
(async()=>{
 const original=(await import('../public/scripts/living-book/books/think-and-grow-rich.js')).default;
 const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE||undefined,args:['--no-sandbox']});
 const context=await browser.newContext({viewport:{width:1440,height:1000},reducedMotion:'reduce'});
 const page=await context.newPage(),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await context.route('https://www.test.i360system.app/**',r=>r.abort());
 const outlineRequest=Promise.withResolvers(), batchRequest=Promise.withResolvers();
 let sessionAttempts=0;
 let authenticated=false,selected=null,published=false,uploaded=false;
 const sessions=structuredClone(original.sessions.slice(1,3));
 const bookDocument={...structuredClone(original),id:'studio-example',title:'The Example Book',author:'Example Author',description:'A fictional book for testing the publisher workflow.',preface:undefined,sessions,session:sessions[0],principles:sessions.map(s=>s.title),branding:{accent:'#643e54',siteTitle:'The Example Book',tagline:'A reader’s companion'}};
 const csrf='test-only-csrf';
 const json=(route,data,status=200)=>route.fulfill({status,contentType:'application/json',body:JSON.stringify(data)});
 await context.route('https://private-upload.example/**',route=>{uploaded=true;return route.fulfill({status:200,headers:{'access-control-allow-origin':base,'access-control-allow-methods':'PUT, OPTIONS','access-control-allow-headers':'*'},body:'{}'});});
 await context.route('**/api/living-book-studio*',async route=>{
  const req=route.request();if(!authenticated)return json(route,{error:'Sign in with the configured owner Google account.'},401);
  if(req.method()==='GET')return json(route,new URL(req.url()).searchParams.has('id')?{...selected,csrf}:{books:selected?[selected.book]:[],csrf,generationAvailable:true});
  assert.equal(req.headers()['x-living-book-csrf'],csrf);
  const data=req.postDataJSON();
  if(data.action==='ai'){
    assert.equal(data.scope,'studio-example');
    if(data.operation==='save')assert.deepEqual(data.config,{author:'openai/gpt-4.1',budget:15});
    return json(route,{providers:['openai'],models:['managed','openai/gpt-4.1'],settings:data.config,usage:[]});
  }
  if(data.action==='create'){selected={book:{id:'11111111-1111-4111-8111-111111111111',slug:data.book.slug,title:data.book.title,author:data.book.author,year:data.book.year,draft:null,draft_version:0,published_revision_id:null},source:{filename:data.book.filename,bytes:data.book.bytes,pageCount:null},job:{stage:'uploaded',cursor:0,outline:null,outline_reviewed:false},revisions:[]};return json(route,{id:selected.book.id,upload:{url:'https://private-upload.example/source.pdf',origin:'https://private-upload.example',publishableKey:'public-test-key'}});}
  if(data.action==='run'){
   if(!selected.source.pageCount){assert.ok(uploaded);selected.source.pageCount=12;selected.job.stage='outline';return json(route,{stage:'outline',message:'PDF pages extracted.'});}
   if(!selected.job.outline){await outlineRequest.promise;selected.job.outline={sections:[{id:'faith',title:'Faith',startPage:1,endPage:5,summary:'First section'},{id:'autosuggestion',title:'Autosuggestion',startPage:6,endPage:12,summary:'Second section'}]};selected.job.stage='sessions';return json(route,{stage:'sessions',message:'Review the outline.'});}
   if (selected.job.cursor===1 && ++sessionAttempts<=4) {
    if(sessionAttempts===1) await batchRequest.promise;
    selected.job.stage='failed';
    selected.job.error='A generated quotation did not match its PDF page.';
    return json(route,{code:'quotation_mismatch',error:selected.job.error},422);
   }
   assert.equal(selected.job.outline_reviewed,true);selected.job.cursor++;selected.book.draft={...structuredClone(bookDocument),sessions:sessions.slice(0,selected.job.cursor),session:sessions[0]};selected.book.draft_version++;selected.job.stage=selected.job.cursor===2?'ready':'sessions';return json(route,{stage:selected.job.stage});
  }
  if(data.action==='outline'){selected.job.outline=data.outline;selected.job.outline_reviewed=true;return json(route,{saved:true});}
  if(data.action==='save'){assert.equal(data.expectedVersion,selected.book.draft_version);selected.book.draft=data.document;selected.book.draft_version++;return json(route,{saved:true});}
  if(data.action==='publish'){if(!data.confirmReviewed||!data.confirmRights)return json(route,{error:'Confirm source rights and editorial review before publishing.'},400);published=true;selected.book.published_revision_id='revision-one';selected.revisions=[{id:'revision-one',version:1,created_at:new Date().toISOString()}];return json(route,{published:true,url:'/living-book/studio-example',siteUrl:'/living-book/sites/studio-example'});}
  if(data.action==='unpublish'){published=false;selected.book.published_revision_id=null;return json(route,{unpublished:true});}
  return json(route,{error:'Unexpected test action'},400);
 });
 await context.route('**/api/living-book-library*',route=>{if(!published)return json(route,{books:[]},new URL(route.request().url()).searchParams.has('slug')?404:200);return json(route,new URL(route.request().url()).searchParams.has('slug')?{book:selected.book.draft}:{books:[{...selected.book.draft,sessionCount:2}]});});
 await context.route('**/api/living-book-voice',route=>json(route,{available:false,accessCodeRequired:true}));
 await page.goto(base+'/living-book/studio');await page.getByRole('button',{name:'Continue with Google'}).waitFor();assert.equal(await page.locator('#studio-workspace').isVisible(),false);
 authenticated=true;await page.reload();await page.getByRole('heading',{name:'Your books'}).waitFor();
 await page.getByRole('button',{name:'How To Build Your Living Book'}).click();
 await page.getByRole('dialog').getByText('3. Build one session or the whole book').click();
 await page.keyboard.press('Escape');
 assert.equal(await page.locator('dialog[open]').count(),0);
 await page.locator('#studio-workspace').getByText('Add a book',{exact:true}).click();
 await page.getByLabel('Book title',{exact:true}).fill('The Example Book');await page.getByLabel('Author',{exact:true}).fill('Example Author');await page.getByLabel('Edition / year').fill('2026');await page.getByLabel('Library address').fill('studio-example');
 await page.getByLabel('Text-searchable PDF').setInputFiles({name:'example.pdf',mimeType:'application/pdf',buffer:Buffer.from('%PDF-test-only')});
 await page.getByLabel('I have permission').check();await page.getByRole('button',{name:'Create private draft'}).click();
 await page.getByRole('button',{name:'Extract PDF',exact:true}).waitFor();
 await page.getByRole('button',{name:'AI settings'}).click();
 await page.locator('#ai-routes select[name=author]').selectOption('openai/gpt-4.1');
 await page.locator('#ai-budget').fill('15');
 await page.getByRole('button',{name:'Save AI settings'}).click();
 await page.getByText('AI settings saved.').waitFor();
 await page.locator('#ai-close').click();
 await page.getByRole('button',{name:'Extract PDF',exact:true}).click();await page.getByRole('button',{name:'Generate outline',exact:true}).click();
 await page.getByRole('progressbar',{name:/Generating chapter outline/}).waitFor();
 const banner=page.locator('#studio-activity');
 assert.equal(await banner.locator('.turning-page').evaluate(el=>getComputedStyle(el).animationName),'none');
 await page.emulateMedia({reducedMotion:'no-preference'});
 assert.equal(await banner.locator('.turning-page').evaluate(el=>getComputedStyle(el).animationName),'studio-turn');
 await page.setViewportSize({width:390,height:740});
 await page.mouse.wheel(0,1000);
 const bounds=await banner.boundingBox();
 assert.ok(bounds.x>=0 && bounds.x+bounds.width<=390 && bounds.y>=0 && bounds.y+bounds.height<=740);
 await page.setViewportSize({width:1440,height:1000});
 outlineRequest.resolve();
 await page.getByRole('heading',{name:'1. Faith'}).waitFor();
 assert.equal(await page.getByRole('progressbar',{name:/Generating chapter outline/}).count(),0);
 assert.equal(await page.getByRole('button',{name:'Build remaining sessions'}).count(),0);
 await page.getByText('Edit section 1',{exact:true}).click();
 await page.getByRole('textbox',{name:'Summary'}).fill('Practice with <examples>');
 const download=page.waitForEvent('download');
 await page.getByRole('button',{name:'Download Markdown'}).click();
 const md=fs.readFileSync(await (await download).path(),'utf8');
 assert.ok(md.includes('## 1. Faith') && md.includes('**PDF pages 6–12**') && md.includes('Practice with \\<examples\\>'));
 await page.getByRole('button',{name:'Approve outline'}).click();
 await page.getByRole('button',{name:'Build next session'}).click();
 await page.getByText('Build step saved.',{exact:true}).waitFor();
 assert.equal(selected.job.cursor,1);
 assert.equal(selected.job.outline.sections[0].summary,'Practice with <examples>');
 await page.getByRole('button',{name:'Build remaining sessions'}).click();
 await banner.getByText(/Building session 2 of 2/).waitFor();
 assert.equal(await banner.getByRole('button',{name:'Pause after current session'}).isEnabled(),true);
 await page.screenshot({path:artifacts+'/studio-processing.png'});
 batchRequest.resolve();
 await page.getByText(/still needs review after two retries/).waitFor();
 assert.equal(await banner.isVisible(),false);
 assert.equal(sessionAttempts,3);
 assert.equal(selected.job.cursor,1);
 assert.equal(await page.getByRole('button',{name:'Publish edition'}).count(),0);
 await page.getByText('1 of 2 sessions saved').waitFor();
 await page.getByRole('button',{name:'Retry and build remaining sessions'}).click();
 await page.getByText('2 of 2 sessions saved').waitFor();
 assert.equal(sessionAttempts,5);
 await page.getByText('All sessions built.',{exact:false}).waitFor();
 await page.locator('#book-summary').fill('A practical guide to building confidence.');
 const pixels=await page.locator('#studio-help').screenshot();
 await page.locator('#book-cover').setInputFiles({name:'cover.png',mimeType:'image/png',buffer:pixels});
 await page.locator('#cover-preview').waitFor();
 const initialCover=await page.locator('#cover-preview').getAttribute('src');
 await page.locator('#edit-cover').click();
 await page.locator('#crop-rotate').click();
 await page.setViewportSize({width:360,height:700});
 assert.ok(await page.locator('.cover-crop').evaluate(el=>el.scrollWidth<=el.clientWidth+1));
 await page.locator('#crop-cancel').click();
 await page.setViewportSize({width:1440,height:1000});
 assert.equal(await page.locator('#cover-preview').getAttribute('src'),initialCover);
 await page.locator('#edit-cover').click();
 await page.locator('#crop-rotate').click();
 await page.locator('.crop-layout input').first().fill('150');
 await page.locator('#crop-apply').click();
 await page.locator('.cover-crop').waitFor({state:'detached'});
 assert.notEqual(await page.locator('#cover-preview').getAttribute('src'),initialCover);
 assert.equal(await page.locator('#cover-preview').evaluate(async img=>{await img.decode();return img.naturalWidth/img.naturalHeight}),2/3);
 await page.getByLabel('Session title',{exact:true}).fill('Confidence through practice');await page.getByRole('button',{name:'Save draft',exact:true}).click();
 await page.getByText('Draft saved.',{exact:false}).waitFor();assert.equal(selected.book.draft.sessions[0].title,'Confidence through practice');
 assert.match(selected.book.draft.coverImage,/^data:image\/jpeg;base64,\/9j\//);
 const previewEvent=page.waitForEvent('popup');
 await page.getByRole('button',{name:/Preview saved draft/}).click();
 const preview=await previewEvent;
 await preview.getByText('A practical guide to building confidence.').waitFor();
 await preview.locator('.lb-cover-stage img').waitFor();
 await preview.getByRole('link',{name:'Choose a session'}).click();
 await preview.getByLabel('Choose a session').waitFor();
 assert.equal(new URL(preview.url()).searchParams.get('preview'), selected.book.id);
 await preview.close();
 await page.getByRole('button',{name:'Publish edition',exact:true}).click();await page.getByText('Confirm source rights',{exact:false}).waitFor();assert.equal(published,false);
 await page.getByLabel('I reviewed the complete').check();await page.getByLabel('I have the rights to publish').check();await page.getByRole('button',{name:'Publish edition',exact:true}).click();await page.getByRole('link',{name:'Book website ↗'}).waitFor();assert.equal(published,true);
 await page.screenshot({path:artifacts+'/publisher-studio-desktop.png',fullPage:true});
 await page.goto(base+'/living-book');await page.getByRole('heading',{name:'The Example Book',exact:true}).waitFor();
 await page.goto(base+'/living-book/sites/studio-example');
 await page.getByText('A practical guide to building confidence.').waitFor();
 assert.equal(await page.locator('#lb-session-select').count(),0);
 await page.setViewportSize({width:390,height:860});
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
 await page.getByRole('link',{name:'Choose a session'}).click();
 await page.getByLabel('Choose a session').waitFor();
 assert.ok((await page.locator('#lb-session-select').boundingBox()).y < 200);
 await page.getByRole('button',{name:'My notes',exact:true}).click();
 const notes=page.locator('#lb-notes');
 assert.equal(await notes.evaluate(el=>getComputedStyle(el).color),'rgb(0, 0, 0)');
 await notes.fill('One thought <b>for me</b>');
 await page.getByRole('button',{name:'Save notes'}).click();
 await page.reload();
 assert.equal(await notes.inputValue(),'One thought <b>for me</b>');
 const file=page.waitForEvent('download');
 await page.getByRole('button',{name:'Download notes'}).click();
 assert.ok(fs.readFileSync(await (await file).path(),'utf8').includes('One thought <b>for me</b>'));
 await page.setViewportSize({width:1440,height:1000});
 await page.getByRole('link',{name:/← The Example Book/}).waitFor();assert.equal(await page.locator('body').evaluate(el=>el.classList.contains('lb-standalone')),true);assert.equal(await page.locator('.site-nav').isVisible(),false);
 await page.getByRole('button',{name:'Continue',exact:false}).click();await page.locator('#field-goal').fill('First session response');
 await page.getByLabel('Choose a session').selectOption('autosuggestion');await page.getByRole('heading',{name:'The Medium for Influencing the Subconscious Mind'}).waitFor();await page.getByRole('button',{name:'Continue',exact:false}).click();assert.equal(await page.locator('#field-goal').inputValue(),'');assert.equal(await notes.inputValue(),'');
 await page.getByLabel('Choose a session').selectOption('faith');await page.locator('#field-goal').waitFor();assert.equal(await page.locator('#field-goal').inputValue(),'First session response');assert.equal(await notes.inputValue(),'One thought <b>for me</b>');
 for(const width of [1440,768,390]){await page.setViewportSize({width,height:1000});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),`overflow at ${width}`);await page.screenshot({path:artifacts+`/book-site-${width}.png`,fullPage:true});}
 await page.goto(base+'/living-book/studio');await page.getByRole('button',{name:'The Example Book',exact:false}).click();await page.getByRole('heading',{name:'The Example Book',exact:true}).waitFor();assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));await page.screenshot({path:artifacts+'/publisher-studio-mobile.png',fullPage:true});
 assert.deepEqual(errors,[]);await browser.close();console.log('Publisher workflow, publication gate, private sign-in, responsive book sites and session isolation passed. API and generation responses are mocked.');
})().catch(e=>{console.error(e);process.exit(1);});
