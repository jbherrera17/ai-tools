import { strict as assert } from "node:assert";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { columns, summarizeCSV } from "../../public/scripts/aeo-review.mjs";

const prompts = [{id:"sy-01",brand:"Synergi AI",mode:"discovery"},
    {id:"sy-04",brand:"Synergi AI",mode:"branded"},
    {id:"cc-01",brand:"Collaborative Capitalism",mode:"discovery"}];
const sample = readFileSync(new URL("./observations-example.csv", import.meta.url), "utf8");
const first = "run,sy-01,AI,consumer,en-US,ok,yes,yes,no,no";
const header = columns.slice(0, 10).join(",");

test("keeps branded, discovery and unmeasured counts separate", () => {
    const groups = summarizeCSV(sample, prompts);
    assert.deepEqual(groups.map(g => [g.mode, g.measured, g.owned_citations, g.material_errors, g.not_measured]),
        [["discovery",1,1,0,0],["branded",1,0,1,0],["discovery",0,0,0,1]]);
});
test("reads quoted values and ignores untouched placeholders", () => {
    const groups = summarizeCSV("\uFEFF" + columns.join(",") + "\r\n" +
        ',cc-01,,consumer,en-US,skipped,,,,,,,\r\n' +
        first + ',"v1, verified",,"one\nline ""here"""\r\n', prompts);
    assert.equal(groups.length, 1);
    assert.equal(groups[0].mentions, 1);
});
test("rejects duplicate or semantically invalid observations and bad quotes", () => {
    assert.throws(() => summarizeCSV([header, first, first].join("\n"), prompts), /duplicate/);
    assert.throws(() => summarizeCSV(header + "\nrun,sy-01,AI,consumer,en-US,ok,no,no,yes,no", prompts), /recommendation/);
    assert.throws(() => summarizeCSV(header + '\n"unterminated', prompts), /closing quote/);
});
