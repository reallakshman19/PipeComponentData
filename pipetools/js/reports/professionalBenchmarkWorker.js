// Only loaded after a user chooses a benchmark; never calculate the entire registry on startup.
import {familyCases} from '../../../src/validation/professionalLibraryCases.js';
self.onmessage=e=>{try{const c=familyCases(e.data.family).find(x=>x.id===e.data.id);if(!c)throw Error('Unknown benchmark case');self.postMessage(c.run());}catch(err){self.postMessage({error:err.message});}};
