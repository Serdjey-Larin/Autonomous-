export default function health(req){
 if(req.method!=='GET')return new Response(null,{status:405});
 const configured=!!(process.env.LARIN_RELAY_UPLOAD_KEY?.length>=32&&process.env.LARIN_RELAY_READ_KEY?.length>=32&&process.env.LARIN_RELAY_ALLOWED_SENDER);
 return Response.json({service:'larin-gsm-relay-pilot',configured},{headers:{'Cache-Control':'no-store'}});
}
export const config={path:'/api/health'};
