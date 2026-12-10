import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { NodeHistoryPageStore } from "./history-page-store.node.mjs";
test("asynchronous page store shares immutable chunk namespace and verifies corruption",async()=>{
  const root=await mkdtemp(join(tmpdir(),"he-async-page-"));
  try{
    const store=new NodeHistoryPageStore(root,{chunkBytes:8}),encoded="a page with unicode é and more bytes";
    const a=await store.putAsync(encoded),b=store.put(encoded);
    assert.deepEqual(a,b);assert.equal(store.get(a),encoded);assert.equal(await store.getAsync(b),encoded);
    assert.equal(store.stats().newChunks,a.chunks.length);assert.equal(store.stats().reusedChunks,a.chunks.length);
    assert.equal(store.reusableReference(a,join(root,"historical-checkpoint-segments-v1"),8),a);
    const path=join(root,"historical-checkpoint-segments-v1",a.chunks[0].sha256);
    await writeFile(path,Buffer.alloc(a.chunks[0].bytes,0));
    await assert.rejects(store.getAsync(a),/corrupted chunk/);
    await assert.rejects(store.putAsync(encoded),/corrupted chunk/);
  }finally{await rm(root,{recursive:true,force:true})}
});
