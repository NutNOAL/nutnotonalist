import {createAppServer} from '../src/http-server.js';
const port=Number(process.env.PORT||5173);
if(!Number.isInteger(port)||port<1||port>65535)throw Error('Invalid PORT');
const production=process.env.NODE_ENV==='production';
const host=process.env.HOST||(production?'0.0.0.0':'127.0.0.1');
const server=await createAppServer({production,publicOrigin:process.env.PUBLIC_ORIGIN,trustFlyClientIp:process.env.TRUST_FLY_CLIENT_IP==='1'});
server.listen(port,host,()=>console.log('NutNOAL web server ready.'));
