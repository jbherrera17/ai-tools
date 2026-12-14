const {chromium}=require("playwright");
const assert=require("node:assert/strict");
(async()=>{
 const browser=await chromium.launch({executablePath:process.env.BROWSER_EXECUTABLE,args:["--no-sandbox"]});
 try {
  const page=await browser.newPage({viewport:{width:1360,height:900}});
  page.setDefaultTimeout(5000);
  const calls=[];
  let fail=true;
  await page.route("**/api/living-book-conversation",route=>{
    if(fail){fail=false;return route.fulfill({status:503,json:{unavailable:true}});}
    calls.push(route.request().postDataJSON());
    return route.fulfill({json:{answer:"A definite aim gives direction.",application:"Pick a measurable goal.",sources:[{session:"Desire",pdfPage:35,text:"Source fixture."}]}});
  });
  await page.goto(process.env.LIVING_BOOK_BASE_URL+"/living-book/think-and-grow-rich?session=desire");
  await page.getByRole("button",{name:/Continue/}).click();
  await page.locator("#field-goal").fill("Private test goal");
  await page.getByRole("button",{name:"Ask the author"}).click();
  const chat=page.locator("#chat-panel");
  await chat.locator("textarea").fill("Why set an aim?");
  await chat.getByText("Send",{exact:true}).click();
  await chat.getByText("While you wait · From the book").waitFor();
  assert.equal(await chat.locator("textarea").inputValue(),"Why set an aim?");
  await chat.getByRole("button",{name:"Retry"}).click();
  await chat.getByText("Imagined application").waitFor();
  assert.equal(await chat.locator(".chat-outage").count(),0);
  assert.equal(calls[0].reflection,undefined);
  await chat.locator("summary").click();
  await chat.getByText("Source fixture.").waitFor();
  await chat.locator("select").selectOption("expert");
  await chat.locator("input").check();
  await chat.locator("textarea").fill("How can I apply that?");
  await chat.getByText("Send",{exact:true}).click();
  await chat.getByText("Try this today").waitFor();
  assert.equal(calls[1].history[0].guide,"author");
  assert.equal(calls[1].reflection,"Private test goal");
  assert.equal(calls[1].guide,"expert");
  await page.setViewportSize({width:390,height:800});
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await chat.getByText("Clear",{exact:true}).click();
  assert.equal(await chat.locator("article").count(),0);
  await chat.getByRole("button",{name:"Close conversation"}).click();
  assert.equal(await page.locator("#field-goal").inputValue(),"Private test goal");
 } finally { await browser.close(); }
})().catch(e=>{console.error(e);process.exitCode=1});
