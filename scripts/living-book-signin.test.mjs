import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {load} from 'cheerio';
const html=readFileSync(new URL('../public/living-book-studio.html',import.meta.url),'utf8');
const script=readFileSync(new URL('../public/scripts/living-book/studio.js',import.meta.url),'utf8');
test('signed-out Studio provides a native same-origin login form without JavaScript',()=>{
 const $=load(html),form=$('#studio-signin-form');assert.equal(form.attr('method'),'post');assert.equal(form.attr('action'),'/api/digest-auth');assert.equal(form.find('input[name=returnTo]').val(),'/living-book/studio');assert.equal($('#studio-auth').attr('hidden'),undefined);assert.equal(form.find('#studio-login').attr('type'),'submit');
});
test('pending workspace checks cannot disable or block login; unsaved changes still warn',()=>{
 const handlers={},elements=new Map();
 const element=id=>{if(!elements.has(id))elements.set(id,{id,disabled:false,hidden:false,events:{},setAttribute(){},closest(selector){return selector==='#studio-signin-form'&&['studio-login','returnTo'].includes(id)?element('studio-signin-form'):null;},addEventListener(name,fn){this.events[name]=fn;}});return elements.get(id);};
 const context=vm.createContext({document:{getElementById:element,querySelectorAll:()=>[element('studio-login'),element('returnTo'),element('studio-save'),element('studio-pause')]},window:{addEventListener(name,fn){handlers[name]=fn;}},fetch:()=>new Promise(()=>{}),URLSearchParams,location:{search:''},console});
 vm.runInContext(script.replace(/^import .*book-summary\.js";/, ''),context);
 assert.equal(element('studio-pause').disabled,false,'An active build can expose pause');
 assert.equal(element('studio-login').disabled,false);assert.equal(element('returnTo').disabled,false);assert.equal(element('studio-save').disabled,true);
 let prevented=false;const event={preventDefault(){prevented=true;},returnValue:undefined};handlers.beforeunload(event);assert.equal(prevented,true);
 element('studio-signin-form').events.submit();prevented=false;handlers.beforeunload(event);assert.equal(prevented,false,'A pending workspace check must not cancel the OAuth navigation');
 vm.runInContext('busy=false;setBusy(false)',context);assert.equal(element('studio-pause').disabled,true,'An idle Pause button must not overwrite an error');
 vm.runInContext('draftDirty=true',context);prevented=false;handlers.beforeunload(event);assert.equal(prevented,true,'Actual unsaved edits still need a navigation warning');
});
