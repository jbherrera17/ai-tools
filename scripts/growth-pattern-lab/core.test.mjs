import assert from "node:assert/strict";
import test from "node:test";
import {blank,publicLink,relativeMove,contentSignal,repeats,experiment,brief} from "../../public/scripts/growth-pattern-core.mjs";
const source = "https://example.com/public-video";
const row = {views:"200",recent:"70,100,120",channel:"One",format:"Teardown",source};
test("calculates dated proximity without assigning cause",()=>{
    assert.equal(relativeMove("2026-12-02","2026-12-01"),"1 day after the shift");
    assert.equal(relativeMove("2026-11-29","2026-12-01"),"2 days before the shift");
    assert.equal(relativeMove("2026-02-30","2026-03-01"),"Timing unknown");
    assert.equal(relativeMove("2026-12-01","2026-12-01"),"Same day as the shift");
});
test("uses median, covers even counts, insufficient data and zero baseline",()=>{
    assert.equal(contentSignal(row).ratio,2);
    assert.equal(contentSignal({...row,recent:"50,100,150,200"}).ratio,1.6);
    for(const recent of ["1,2","0,0,0","1,??? ,3",""]) assert.equal(contentSignal({...row,recent}).ratio,null);
    assert.equal(contentSignal({...row,views:"0"}).ratio,0);
});
test("requires distinct sourced channels and format for repeated signals",()=>{
    assert.deepEqual(repeats([row,{...row,channel:"one",source:source+"2"}]),[]);
    assert.deepEqual(repeats([row,{...row,channel:"Two"}]),[]);
    assert.deepEqual(repeats([row,{...row,channel:"Two",source:"javascript:alert(1)"}]),[]);
    assert.deepEqual(repeats([row,{...row,channel:"Two",format:"teardown",source:source+"2"}]),["Teardown"]);
});
test("defines inclusive 14-day window and needs an explicit improving target",()=>{
    const plan={channel:"Email",start:"2026-12-25",hypothesis:"One original idea",metric:"Bookings",guardrail:"Same channel and audience",direction:"higher",baseline:"1",target:"3"};
    assert.match(experiment(plan).window,/2026-12-25 through 2027-01-07 inclusive; review 2027-01-08/);
    assert.match(experiment(plan).text,/Test defined/);
    assert.match(experiment({...plan,start:""}).text,/Complete the test/);
    assert.match(experiment({...plan,target:"1"}).text,/threshold that improves/i);
    assert.match(experiment({...plan,actual:"3"}).text,/^Threshold met/);
    assert.match(experiment({...plan,direction:"lower",baseline:"3",target:"1",actual:"2"}).text,/^Threshold not met/);
});
test("does not present unsupported observations as fact; escapes text and keeps timeline sorted",()=>{
    const s=structuredClone(blank);
    s.example=true;
    s.context.subject="<script>bad</script> [bad](javascript:aaa)";
    s.product=[{confidence:"observed",note:"no source"},{confidence:"observed",note:"sourced",source}];
    s.distribution=[{date:"2026-12-03",note:"later"},{date:"2026-12-01",note:"earlier"}];
    const m=brief(s);
    assert.match(m,/fictional example/);
    assert.match(m,/Unverified.*no source/);
    assert.match(m,/Observed \(source supplied; verify it\).*sourced/);
    assert(!m.includes("<script>"));
    assert(m.indexOf("earlier")<m.indexOf("later"));
    assert.equal(publicLink("https://name:secret@example.com/"),"");
    assert.equal(publicLink("javascript:alert(1)"),"");
});
