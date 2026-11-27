// User-initiated only. The external service sees the browser's public IP.
export async function checkIP(fetcher=fetch){
 const response=await fetcher('https://ipapi.co/json/',{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
 if(!response.ok)throw Error('IP check unavailable. VPN status remains unverified.');
 const data=await response.json();
 if(data.error||typeof data.ip!=='string'||data.ip.length>45||! /^[0-9a-fA-F:.]+$/.test(data.ip)||typeof data.country_name!=='string'||data.country_name.length>100)throw Error('Invalid IP-check response. VPN status remains unverified.');
 return {ip:data.ip,country:data.country_name,checkedAt:new Date().toISOString()};
}
export function compareIP(previous,current){
 if(!previous)return 'First reading saved for this tab. After switching VPN location, check again.';
 return `IP ${previous.ip===current.ip?'unchanged':'changed'}; approximate country ${previous.country===current.country?'unchanged':'changed'}. Neither result proves VPN protection.`;
}
