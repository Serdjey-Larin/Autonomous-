import {getStore} from '@netlify/blobs';
import {handleStatus} from '../../lib/api.mjs';

export default async function status(req){
 const config={
  uploadKey:process.env.LARIN_RELAY_UPLOAD_KEY,
  readKey:process.env.LARIN_RELAY_READ_KEY,
  allowedSender:process.env.LARIN_RELAY_ALLOWED_SENDER,
  allowedOrigin:process.env.LARIN_RELAY_ALLOWED_ORIGIN||'https://serdjey-larin.github.io'
 };
 try{
  return await handleStatus(req,getStore({name:'larin-status-pilot',region:'eu-central-1',consistency:'strong'}),config);
 }catch(_){
  return Response.json({error:'Temporary service error'},{status:503,headers:{'Cache-Control':'no-store'}});
 }
}
export const config={path:'/api/status'};
