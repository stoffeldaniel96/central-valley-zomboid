// Local acceptance dependency only. Never install or download implicitly.
import {createRequire} from "node:module";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";

function resolvePlaywrightEntry({override=process.env.INSPECTOR_PLAYWRIGHT,resolvePackage=createRequire(import.meta.url).resolve}={}){
 if(override!==undefined&&override.trim()!=="")return resolve(override);
 try{return resolvePackage("playwright")}catch(error){
  if(error?.code!=="MODULE_NOT_FOUND")throw error;
  throw Error("Playwright is not installed locally. Install it in a local test workspace or set INSPECTOR_PLAYWRIGHT to its entry file. No browser tests have run.",{cause:error});
 }
}
async function loadInspectorPlaywright(){
 const entry=resolvePlaywrightEntry();
 const module=await import(pathToFileURL(entry).href);
 const chromium=module.chromium??module.default?.chromium;
 if(typeof chromium?.launch!=="function")throw Error("Playwright entry does not expose chromium.launch: "+entry);
 return {chromium};
}
export {resolvePlaywrightEntry,loadInspectorPlaywright};
