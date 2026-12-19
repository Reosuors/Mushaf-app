import {test} from 'node:test';
import assert from 'node:assert/strict';
import {buildSync} from 'esbuild';
const {outputFiles}=buildSync({entryPoints:['src/utils/pageInput.ts'],bundle:true,write:false,format:'esm'});
const {parsePageInput}=await import('data:text/javascript;base64,'+Buffer.from(outputFiles[0].text).toString('base64'));
test('page input supports Western, Arabic-Indic and Persian numbers, including first and last page',()=>{
 for(const [source,page] of [['1',1],['  604  ',604],['٦٠٤',604],[' ۶۰۴ ',604],['0١',1],['٠٠۰٢',2]])assert.deepEqual(parsePageInput(source),{page},source);
});
test('page input rejects overflows, range errors, typed decimals, exponent notation and partial parsing',()=>{
 for(const source of ['0','605','999','1000','٩٩٩','۹۹۹','9'.repeat(50)])assert.deepEqual(parsePageInput(source),{error:'range'},source);
 for(const source of ['','  ','-1','+1','1.9','2e2','1 2','٤x','٢٫٣','٦٠٣\u200F'])assert.deepEqual(parsePageInput(source),{error:'format'},source);
});
