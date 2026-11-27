import {loadToken} from '../src/ollama-transport.js';
import {createOllamaBridge} from '../src/ollama-bridge.js';
const token=loadToken(process.env.NUTNOAL_OLLAMA_TOKEN_FILE);
createOllamaBridge({token}).listen(11436,'127.0.0.1',()=>console.log('Authenticated assistant bridge ready on loopback.'));
