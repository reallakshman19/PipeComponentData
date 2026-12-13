import {chromium} from 'playwright';
import {startStaticServer,enableAdvancedWorkspace} from './browserHarness.mjs';
import {runModalLive} from './fixtures/eb06-modal-live.mjs';
import {mkdir} from 'node:fs/promises';
import path from 'node:path';
const dir=process.env.PIPE_SPAN_TEST_DIR??path.join(process.cwd(),'.eb06-browser');await mkdir(dir,{recursive:true});
const {server,port}=await startStaticServer(),browser=await chromium.launch({headless:true});
try{const context=await browser.newContext({viewport:{width:1440,height:1000},acceptDownloads:true}),page=await context.newPage();await page.goto('http://127.0.0.1:'+port+'/pipetools/index.html?fresh=1');await enableAdvancedWorkspace(page);await page.locator('[data-module="3D Stress & Network"]').click();await runModalLive(page,dir);}finally{await browser.close();await new Promise(resolve=>server.close(resolve));}
