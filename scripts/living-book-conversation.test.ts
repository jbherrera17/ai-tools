import test from "node:test";
import assert from "node:assert/strict";
import { answerQuestion } from "../api/living-book-conversation.js";
import books from "../api/lib/livingBookVoiceSource.json";

const request = {bookId:books[0].id,sessionId:books[0].sessionId,guide:"author" as const,
  version:1,question:"What would this mean for a new company?",history:[]};
test("author applications are separate and citations come only from the edition", async()=>{
  const result=await answerQuestion(request,books,async(prompt,_,instructions)=>{
    assert.match(instructions!,/imagined applications/);
    assert.equal(JSON.parse(prompt).author,"Napoleon Hill");
    return {answer:"Set a definite aim.", application:"Define one customer outcome.",sources:[0],pdfPage:999};
  });
  assert.equal(result.application,"Define one customer outcome.");
  const citation=result.sources[0];
  assert.ok(books[0].source.passages.some(p=>p.text===citation.text && p.pdfPage===citation.pdfPage));
  assert.notEqual(citation.pdfPage,999);
});
test("invalid references, invented quotations and missing evidence fail closed", async()=>{
  for(const response of [{answer:"Unsupported",sources:[]},{answer:"Unsupported",sources:[999]},
    {answer:"He wrote “invented statement”",sources:[0]}]){
    const result=await answerQuestion(request,books,async()=>response);
    assert.match(result.answer,/can’t verify/);
    assert.deepEqual(result.sources,[]);
  }
});
test("book mode can cite another session but cannot supply an imagined application", async()=>{
  const result=await answerQuestion({...request,guide:"book",question:books[1].source.passages[0].text},books,
    async()=>({answer:"Consider the source.",sources:[0],application:"Invented"}));
  assert.equal(result.sources[0].session,books[1].principle);
  assert.equal(result.application,"");
});
